/* ───────── Care: quick log, feeding, plant card, light and bulk logging ───────── */
const CARE=[
  {key:"watered",label:"Vattnad",icon:"water"},
  {key:"fertilized",label:"Gödslad",icon:"feed"},
  {key:"repotted",label:"Omplanterad",icon:"pot"},
  {key:"pruned",label:"Beskuren",icon:"scissors"},
  {key:"cleaned",label:"Avtorkad",icon:"clean"},
  {key:"turned",label:"Vriden",icon:"turn"}
];
function num(v){
  if(v===null||v===undefined||String(v).trim()==="")return null;
  const n=Number(String(v).replace(",","."));
  return isFinite(n)?n:null;
}
/* Creating a formatter is slow, so there is one for each number of decimals */
const FORMATS=new Map();
function dec(n,d=1){
  if(!FORMATS.has(d))FORMATS.set(d,new Intl.NumberFormat("sv-SE",{maximumFractionDigits:d}));
  return FORMATS.get(d).format(Number(n));
}
function agoText(iso){
  const d=daysBetween(iso,today());
  if(d===0)return "idag";
  if(d===1)return "igår";
  if(d<60)return `${d} dagar sedan`;
  const months=Math.round(d/30.4);
  return months<24?`${months} månader sedan`:`${Math.floor(d/365.25)} år sedan`;
}
function emptyDoc(date){
  return Object.assign({id:uid(),date,note:""},...DOC_NUMBERS.filter(k=>k!=="pot").map(k=>({[k]:""})),...CARE.map(c=>({[c.key]:false})));
}
function isEmptyDoc(d){return !d.damagePhoto&&!d.note&&!DOC_NUMBERS.some(k=>d[k])&&!CARE.some(c=>d[c.key])}
/* Most recent date an action was performed. Watering also takes the drop's own log into account. */
function lastCare(p,key){
  const t=today();
  const ds=(p.documents||[]).filter(d=>d[key]&&d.date&&d.date<=t).map(d=>d.date);
  if(key==="watered"&&p.water)(p.water.log||[]).forEach(x=>{if(x<=t)ds.push(x)});
  return ds.length?ds.sort()[ds.length-1]:null;
}

/* Quick log: one tap logs today's care, a second tap undoes it */
function quickDoc(p){return (p.documents||[]).find(d=>d.quick&&d.date===today())||null}
function markCare(p,key,on){
  let d=quickDoc(p);
  if(!d&&!on)return;
  if(!d){d=Object.assign(emptyDoc(today()),{quick:true});p.documents.push(d)}
  d[key]=on;
  if(!CARE.some(c=>d[c.key]))p.documents=p.documents.filter(x=>x!==d);
  if(on&&key==="watered"&&p.water)p.water.snooze=null;
  if(on&&key==="fertilized"&&p.feed)p.feed.snooze=null;
}
async function setQuickCare(p,key,on){
  markCare(p,key,on);
  await put(p);
}
async function quickLog(id,key){
  const p=plantById(id);
  if(!p)return;
  const on=!(quickDoc(p)||{})[key];
  await setQuickCare(p,key,on);
  render();
  /* The page has been redrawn, so the tile that was tapped shows its answer itself */
  const tile=[...document.querySelectorAll(".ql-btn")][CARE.findIndex(c=>c.key===key)];
  if(on&&tile&&!calmMotion())tile.animate([{transform:"scale(.94)"},{transform:"scale(1.04)"},{transform:"none"}],{duration:260,easing:"ease-out"});
  const label=CARE.find(c=>c.key===key).label;
  toast(on?`${label} idag, loggat`:`${label} idag är ångrat`,on&&key==="repotted"?{label:"Ange kruka",run:()=>openRepotDialog(id)}:null);
}

/* Logs watering or feeding for every plant that needs it right now, everywhere or at one place */
async function careAllDue(kind,place=""){
  const list=scope().filter(p=>!isGone(p)&&(!place||p.info&&p.info.plats===place)&&(kind==="water"?waterDue(p):feedDue(p))),undo=[];
  if(!list.length)return;
  for(const p of list){
    const old=p[kind].snooze||null;
    if(kind==="water"){logWater(p);undo.push(q=>{if(q.water){q.water.log=q.water.log.filter(x=>x!==today());q.water.snooze=old}})}
    else{
      const had=quickDoc(p),d=had||Object.assign(emptyDoc(today()),{quick:true});
      if(!had)p.documents.push(d);
      d.fertilized=true;
      p.feed.snooze=null;
      undo.push(q=>{
        const x=q.documents.find(y=>y.id===d.id);
        if(x)x.fertilized=false;
        q.documents=q.documents.filter(y=>y!==x||!isEmptyDoc(y));
        if(q.feed)q.feed.snooze=old;
      });
    }
  }
  await putTogether(list);
  render();
  toast(list.length===1?`${list[0].name} ${kind==="water"?"vattnad":"gödslad"}`:`${list.length} växter ${kind==="water"?"vattnade":"gödslade"}`,{label:"Ångra",run:async()=>{
    const steps=new Map(list.map((p,i)=>[p.id,undo[i]]));
    await changeTogether(list.map(p=>plantById(p.id)),q=>{steps.get(q.id)(q)});
    render();
    toast("Loggningen är ångrad");
  }});
}

/* Feeding: one interval per plant, available in both collections */
function feedInfo(p){
  const f=p&&p.feed;
  if(!f||!(f.every>0)||isGone(p))return null;
  const last=lastCare(p,"fertilized")||f.since||today();
  const due=plusDays(last,f.every);
  return {last,due,daysLeft:dayNum(due)-dayNum(today()),logged:!!lastCare(p,"fertilized")};
}
function feedDue(p){
  const i=feedInfo(p);
  if(!i||i.daysLeft>0)return null;
  if(p.feed.snooze&&p.feed.snooze>today())return null;
  return i;
}
function feedDueRow(p,i){
  const over=-i.daysLeft;
  return dueCard("feed",{list:[p],title:currentPlant()?"Ge näring":`Ge näring till ${escapeHtml(p.name)}`,sub:(over>0?`${plural(over,"dag","dagar")} över tiden`:"Dags idag")+(dose?`. Blanda ${doseText()}`:""),
    done:["Gödslad",`feedNow('${p.id}')`],later:["Senare",`snoozeFeed('${p.id}')`]});
}
async function feedNow(id){
  const p=plantById(id);
  if(!p)return;
  if((quickDoc(p)||{}).fertilized){toast(`${p.name} är redan gödslad idag`);return}
  const snooze=p.feed&&p.feed.snooze||null;
  await setQuickCare(p,"fertilized",true);
  render();
  toast(`${p.name} gödslad`,{label:"Ångra",run:()=>undoOn(id,q=>{markCare(q,"fertilized",false);if(q.feed)q.feed.snooze=snooze},"Gödslingen är ångrad")});
}
async function snoozeFeed(id){
  const p=plantById(id);
  if(!p||!p.feed)return;
  p.feed.snooze=plusDays(today(),3);
  await put(p);
  render();
  toast("Vi påminner igen om 3 dagar");
}
let feedTarget=null;
function openFeedDialog(id){
  const p=plantById(id);
  if(!p)return;
  feedTarget=id;
  sheetFor("feedDialog",p);
  $("feedEvery").value=p.feed?p.feed.every:30;
  $("feedOff").style.display=p.feed?"":"none";
  $("feedSave").textContent=p.feed?"Spara":"Starta påminnelse";
  paintFeedPresets();
  openDose();
  $("feedDialog").showModal();
}
function paintFeedPresets(){
  const cur=Math.round(Number($("feedEvery").value));
  $("feedPresets").innerHTML=[[7,"Varje vecka"],[14,"Varannan vecka"],[30,"En gång i månaden"],[60,"Varannan månad"]]
    .map(([d,l])=>`<button type="button" class="preset${d===cur?" on":""}" data-d="${d}">${l}</button>`).join("");
}
async function saveFeed(){
  const p=plantById(feedTarget);
  if(!p)return;
  const every=Math.round(Number($("feedEvery").value));
  if(!isFinite(every)||every<1||every>180){toast("Skriv antal dagar mellan 1 och 180");return}
  p.feed={every,since:(p.feed&&p.feed.since)||today(),snooze:null};
  await put(p);
  $("feedDialog").close();
  render();
  toast("Näringspåminnelsen är sparad");
}
async function feedOff(){
  const p=plantById(feedTarget);
  if(!p)return;
  delete p.feed;
  await put(p);
  $("feedDialog").close();
  render();
  toast("Näringspåminnelsen är avstängd");
}
$("feedEvery").addEventListener("input",paintFeedPresets);
$("feedPresets").addEventListener("click",e=>{
  const b=e.target.closest(".preset");
  if(!b)return;
  $("feedEvery").value=b.dataset.d;
  paintFeedPresets();
});
savesForm("feedSave",saveFeed);
$("feedOff").onclick=feedOff;
$("feedCancel").onclick=()=>$("feedDialog").close();

function careHtml(p){
  const q=quickDoc(p)||{};
  const btns=CARE.map(c=>`<button class="ql-btn${q[c.key]?" on":""}" aria-pressed="${!!q[c.key]}" onclick="quickLog('${p.id}','${c.key}')">${ic(c.icon)}${c.label}</button>`).join("");
  const rows=CARE.map(c=>{
    const l=c.key==="repotted"?null:lastCare(p,c.key);   /* shown together with the pot, see potHtml */
    return l?`<div><dt>Senast ${c.label.toLowerCase()}</dt><dd>${dm(l)}, ${agoText(l)}</dd></div>`:"";
  }).join("");
  const f=feedInfo(p);
  const feedTxt=!f?"Ingen påminnelse":f.daysLeft>0?`om ${plural(f.daysLeft,"dag","dagar")}, ${dm(f.due)}`:"dags nu";
  return `<section class="sec" id="care">
    <div class="sec-head"><h2 class="display">Gjort idag</h2></div>
    <div class="ql">${btns}</div>
    <dl class="facts">${rows}
      <div><dt>Nästa näring</dt><dd>${feedTxt} <button class="lnk" onclick="openFeedDialog('${p.id}')">${f?"Ändra":"Ställ in"}</button></dd></div>
    </dl>
  </section>`;
}

/* Plant card: static facts about the plant */
const INFO_FIELDS=[
  ["sort","Sort"],["plats","Plats"],["kruka","Kruka"],["jord","Jord"],["lampa","Lampa"],
  ["kopt","Köpt"],["fran","Köpt från"],["pris","Inköpspris"]
];
function infoText(p,k){
  const v=p.info&&p.info[k];
  if(v===undefined||v===null||v==="")return "";
  if(k==="kruka")return `${dec(num(v))} cm`;
  if(k==="lampa")return `${dec(num(v))} timmar per dygn`;
  if(k==="kopt")return shortDate(v);
  if(k==="pris")return kr(num(v));
  return String(v);
}
function infoHtml(p){
  const rows=INFO_FIELDS.map(([k,l])=>{const t=infoText(p,k);return t?`<div><dt>${l}</dt><dd>${escapeHtml(t)}</dd></div>`:""}).join("");
  const note=p.info&&p.info.not?`<p class="log-note">${escapeHtml(p.info.not)}</p>`:"";
  return `${rows?`<dl class="facts">${rows}</dl>`:""}${note}${whereHtml(p)}
    <button class="compare-btn wide" onclick="openInfoDialog('${p.id}')">${ic("pencil")}${rows||note?"Ändra växtkort":"Fyll i växtkort"}</button>`;
}
let infoTarget=null;
const INFO_KEYS=["sort","plats","kruka","jord","lampa","kopt","fran","pris","not"];
function openInfoDialog(id){
  const p=plantById(id);
  if(!p)return;
  infoTarget=id;
  const v=p.info||{};
  sheetFor("infoDialog",p);
  INFO_KEYS.forEach(k=>$("info_"+k).value=v[k]===undefined||v[k]===null?"":v[k]);
  fillPlaceList();
  $("infoDialog").showModal();
}
/* Suggestions for the location fields, taken from both collections */
function fillPlaceList(){
  $("placeList").innerHTML=placesOf(plants).map(x=>`<option value="${escapeHtml(x.name)}"></option>`).join("");
}
/* Returns a message if a measured value is impossible, otherwise null */
function readingProblem(v){
  if(DOC_NUMBERS.some(k=>k!=="temperature"&&num(v[k])<0))return "Bara temperaturen kan vara negativ";
  if(num(v.humidity)>100)return "Luftfuktigheten kan vara högst 100 %";
  if(num(v.white)>100)return "Bladet kan vara högst 100 % vitt";
  return null;
}
async function saveInfo(){
  const p=plantById(infoTarget);
  if(!p)return;
  const v={};
  INFO_KEYS.forEach(k=>{const t=$("info_"+k).value.trim();if(t)v[k]=t});
  const h=num(v.lampa);
  if(v.lampa&&(h===null||h<0||h>24)){toast("Lampans timmar ska vara mellan 0 och 24");return}
  if([v.kruka,v.pris].some(x=>x&&!(num(x)>=0))){toast("Kruka och pris kan inte vara negativa");return}
  if(v.plats)v.plats=knownPlace(v.plats,[p.id]);
  noteMove(p,v.plats||"");
  if(Object.keys(v).length)p.info=v;else delete p.info;
  await put(p);
  $("infoDialog").close();
  render();
  toast("Växtkortet sparades");
}
savesForm("infoSave",saveInfo);
$("infoCancel").onclick=()=>$("infoDialog").close();

/* Daily light integral (DLI) = PPFD × hours × 0.0036. The zones are guideline values for monstera. */
function dliInfo(p){
  const q=latestClimate(p,"ppfd"),d=q&&q.v>0?q:null,h=num(p.info&&p.info.lampa);
  return {ppfd:d?d.v:null,date:d?d.date:null,h:h>0?h:null,dli:d&&h>0?d.v*h*0.0036:null};
}
function lightHtml(p){
  const i=dliInfo(p);
  if(i.ppfd===null&&i.h===null)return "";
  const head='<h3 class="sub-h display">Ljus</h3>';
  if(i.dli===null){
    const t=i.ppfd===null
      ?"Mät ljuset vid bladen och skriv in PPFD under Dokumentera, så räknar appen ut hur mycket ljus växten får per dygn."
      :"Fyll i hur många timmar lampan lyser i växtkortet, så räknar appen ut hur mycket ljus växten får per dygn.";
    const b=i.ppfd===null
      ?`<button class="link-btn" onclick="openDocumentationDialog('${p.id}')">Dokumentera</button>`
      :`<button class="link-btn" onclick="openInfoDialog('${p.id}')">Öppna växtkortet</button>`;
    return `<div class="light">${head}<p class="rg-note">${t}</p>${b}</div>`;
  }
  const calc=`<p class="rg-note">${dec(i.ppfd,0)} PPFD (${dm(i.date)}) i ${dec(i.h)} timmar.</p>`;
  const big=`<div class="rg-verdict"><strong class="display">${dec(i.dli)}</strong> <span>mol per dygn</span></div>`;
  if(groupOf(p)==="other")return `<div class="light">${head}${big}${calc}</div>`;
  const T=25,Z=[["slow","Lågt",0,5],["fast","Okej",5,10],["norm","Bra",10,15],["big","Stora blad",15,25]];
  const pos=Math.max(3,Math.min(97,i.dli/T*100));
  const need=Math.round(15/(i.h*0.0036)/10)*10;
  const tip=i.dli<14.5?`<p class="rg-note">För 15 mol med samma tid behövs ungefär ${need} PPFD vid bladen.</p>`:"";
  return `<div class="light">${head}${big}
    <div class="rg" role="img" aria-label="${dec(i.dli)} mol per dygn på en skala där 0 till 5 är lågt, 5 till 10 okej, 10 till 15 bra och över 15 ger stora blad">
      <div class="rg-labels">${Z.map(z=>`<div class="rg-zone ${z[0]}" style="width:${(z[3]-z[2])/T*100}%"><span>${z[1]}</span></div>`).join("")}</div>
      <div class="rg-bar"><div class="rg-track">${Z.map(z=>`<div class="rg-zone ${z[0]}" style="width:${(z[3]-z[2])/T*100}%"></div>`).join("")}</div>
      <div class="rg-marks"><i class="rg-mk today" style="left:${pos}%"></i></div></div>
    </div>
    <div class="rg-scale" aria-hidden="true">${[0,5,10,15,25].map(n=>`<span style="left:${n/T*100}%"${n===25?' class="end"':""}>${n}</span>`).join("")}</div>
    ${calc}${tip}<p class="rg-note small">Zonerna är riktvärden för monstera.</p></div>`;
}

/* Log care for several plants at once */
let bulkSel=new Set(),bulkPlants=[];
const BULK_READINGS={ppfd:"bulkPpfd",humidity:"bulkHumidity",temperature:"bulkTemperature"};
function openBulkDialog(place=null){
  const list=scope().filter(p=>!isGone(p)).sort(byOwnOrder);
  if(!list.length)return;
  bulkSel=new Set();
  bulkPlants=list;
  $("bulkDate").value=today();
  $("bulkDate").max=today();
  $("bulkNote").value="";
  CARE.forEach(c=>$("bulk_"+c.key).checked=false);
  $("bulkList").innerHTML=list.map(p=>`<label class="check-row"><input type="checkbox" value="${p.id}"><span class="prow-pic">${plantPic(p)}</span>${escapeHtml(p.name)}</label>`).join("");
  for(const k in BULK_READINGS)$(BULK_READINGS[k]).value="";
  $("bulkPlace").value="";
  fillPlaceList();
  if(place)bulkPick(place,true);
  paintBulk();
  $("bulkDialog").showModal();
}
function paintBulk(){
  const n=bulkSel.size,all=$("bulkList").querySelectorAll("input").length;
  $("bulkSave").textContent=n?`Logga ${plural(n,"växt","växter")}`:"Logga";
  $("bulkPhotos").hidden=!n;
  $("bulkPhotos").querySelector("span").textContent=n<2?"Fotografera vald växt":`Fotografera ${n} växter`;
  $("bulkMeasure").hidden=!n;
  $("bulkMeasure").querySelector("span").textContent=n<2?"Mät vald växt":`Mät ${n} växter`;
  $("bulkAll").textContent=n===all?"Avmarkera alla":"Markera alla";
  /* One chip per location. It is active when every plant at the location is selected. */
  $("bulkPlaces").innerHTML=placesOf(bulkPlants).map(x=>{
    const on=x.list.every(p=>bulkSel.has(p.id));
    return `<button type="button" class="preset${on?" on":""}" aria-pressed="${on}" data-place="${escapeHtml(x.name)}">${escapeHtml(x.name)}</button>`;
  }).join("");
}
function bulkPick(place,on){
  bulkPlants.filter(p=>p.info&&p.info.plats===place).forEach(p=>{if(on)bulkSel.add(p.id);else bulkSel.delete(p.id)});
  $("bulkList").querySelectorAll("input").forEach(b=>{b.checked=bulkSel.has(b.value)});
}
$("bulkPlaces").addEventListener("click",e=>{
  const b=e.target.closest(".preset");
  if(!b)return;
  bulkPick(b.dataset.place,!b.classList.contains("on"));
  paintBulk();
});
$("bulkList").addEventListener("change",e=>{
  if(e.target.checked)bulkSel.add(e.target.value);else bulkSel.delete(e.target.value);
  paintBulk();
});
$("bulkAll").onclick=()=>{
  const boxes=[...$("bulkList").querySelectorAll("input")];
  const on=bulkSel.size!==boxes.length;
  boxes.forEach(b=>{b.checked=on;if(on)bulkSel.add(b.value);else bulkSel.delete(b.value)});
  paintBulk();
};
/* A photo of each chosen plant, one after the other in the same camera */
$("bulkPhotos").onclick=()=>{
  const ids=bulkPlants.map(p=>p.id).filter(id=>bulkSel.has(id));
  $("bulkDialog").close();
  startRound(ids);
};
async function saveBulk(){
  const acts=CARE.filter(c=>$("bulk_"+c.key).checked);
  const note=$("bulkNote").value.trim();
  const typed=$("bulkPlace").value.trim(),place=typed&&knownPlace(typed,[...bulkSel]),read={};
  for(const k in BULK_READINGS){const t=$(BULK_READINGS[k]).value.trim();if(num(t)!==null)read[k]=t}
  const problem=readingProblem(read);
  if(problem){toast(problem);return}
  const log=acts.length||note||Object.keys(read).length;
  if(!log&&!place){toast("Välj vad du vill logga");return}
  if(!bulkSel.size){toast("Välj minst en växt");return}
  let date=$("bulkDate").value||today();
  if(date>today())date=today();
  const n=bulkSel.size,done=[];
  for(const id of bulkSel){
    const p=plantById(id);
    if(!p)continue;
    const step={id,docId:null,place:p.info&&p.info.plats||null,moves:p.moves};
    done.push(step);
    if(place){noteMove(p,place);p.info=Object.assign({},p.info,{plats:place})}
    if(log){
      const d=Object.assign(emptyDoc(date),read,{note});
      stampPlace(p,d);
      acts.forEach(a=>d[a.key]=true);
      p.documents.push(d);
      step.docId=d.id;
      if(d.watered&&p.water)p.water.snooze=null;
      if(d.fertilized&&p.feed)p.feed.snooze=null;
    }
  }
  await putTogether(done.map(x=>plantById(x.id)));
  $("bulkDialog").close();
  render();
  toast(`${plural(n,"växt","växter")} ${log?"loggades":"fick ny plats"}`,{label:"Ångra",run:()=>undoBulk(done,!!place)});
}
async function undoBulk(steps,moved){
  const by=new Map(steps.map(s=>[s.id,s]));
  await changeTogether(steps.map(s=>plantById(s.id)),p=>{
    const s=by.get(p.id);
    p.documents=p.documents.filter(d=>d.id!==s.docId);
    if(moved){
      p.info=Object.assign({},p.info,{plats:s.place});
      if(!s.place)delete p.info.plats;
      if(!Object.keys(p.info).length)delete p.info;
      if(s.moves)p.moves=s.moves;else delete p.moves;
    }
  });
  render();
  toast("Loggningen är ångrad");
}
savesForm("bulkSave",saveBulk);
$("bulkCancel").onclick=()=>$("bulkDialog").close();
