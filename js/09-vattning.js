/* ───────── Watering: a draining drop, one interval per plant, automatic seasonal adjustment ─────────
   plant.water = {every (days between waterings in spring and autumn), season (true = adjust for season),
                  log [dates], since (start date), snooze (hide the reminder until this date)}
   Soil dryness is accumulated day by day, so a change of season between two waterings is taken into
   account. A documentation entry marked as watered also counts as a watering. */
const WATER_PRESETS=[
  {name:"Porslinsblomma",days:12,re:/porslin|hoya/i},
  {name:"Rosstickling",days:4,re:/(^|\s)ros(en|or)?(\s|$)|rosstick/i},
  {name:"Fikus",days:9,re:/fikus|ficus/i},
  {name:"Monstera",days:8,re:/monstera|albo|thai|deliciosa/i},
  {name:"Bladväxt",days:7,re:null},
  {name:"Kaktus/suckulent",days:18,re:/kaktus|suckulent|aloe|echeveria/i}
];
const WEEKDAYS=["sön","mån","tis","ons","tors","fre","lör"];
const SEASON_NAMES=["vinter","vinter","vår","vår","vår","sommar","sommar","sommar","höst","höst","höst","vinter"];
const WATER_LOG_MAX=400;   /* more than a year, even for a plant that is watered every day */
let waterTarget=null;
let dropSeq=0;
/* The name on the photo. A long word (for example "Porslinsblomma") gets a size that fits on one line,
   and a long name a size that fits on three, so that the name never covers the plant. cqw is the width of the photo, which is narrower than the screen on a computer. */
function longNameStyle(name){
  const text=String(name||""),word=Math.max(0,...text.split(/\s+/).map(w=>w.length)),sizes=[];
  if(word>9)sizes.push(`max(26px,min(15cqw,calc((100cqw - 48px) / ${(word*0.56).toFixed(2)})))`);
  if(text.length>18)sizes.push(Math.max(27,Math.min(46,Math.round(1700/text.length)))+"px");
  return sizes.length?` style="font-size:min(${[...sizes,"80px"].join(",")})"`:"";
}
/* The watering drop is only available for the "other" collection, not for monsteras */
function waterAllowed(p){return groupOf(p)==="other"&&!isGone(p)}
function waterSuggestion(name){
  return WATER_PRESETS.find(x=>x.re&&x.re.test(name||""))||null;
}
function dm(iso){
  const [y,m,d]=iso.split("-");
  return `${Number(d)} ${MON[Number(m)-1]}`;
}
/* 0.75 in midsummer, 1.6 in midwinter (peak on 15 January) */
function seasonFactor(n){
  const y=new Date(n*864e5).getUTCFullYear();
  const doy=n-Math.floor(Date.UTC(y,0,0)/864e5);
  return 1.175+0.425*Math.cos(2*Math.PI*(doy-15)/365);
}
function waterGap(w,n){return w.season===false?w.every:w.every*seasonFactor(n)}
function waterDates(p){
  const w=p.water;
  if(!w)return [];
  const ds=(w.log||[]).slice();
  (p.documents||[]).forEach(d=>{if(d.watered&&d.date)ds.push(d.date)});
  return [...new Set(ds)].sort();
}
function lastWatered(p){
  const w=p.water;
  if(!w)return null;
  const t=today();
  const past=waterDates(p).filter(x=>x<=t);
  return past.length?past[past.length-1]:(w.since||null);
}
function waterInfo(p){
  const w=p&&p.water;
  if(!w||!(w.every>0)||!waterAllowed(p))return null;
  const last=lastWatered(p);
  if(!last)return null;
  const n0=dayNum(last),nt=dayNum(today());
  let acc=0,level=null,dueN=null;
  for(let n=n0,g=0;g<1500;n++,g++){
    if(n===nt)level=Math.max(0,1-acc);
    acc+=1/waterGap(w,n);
    if(acc>=1-1e-9&&dueN===null)dueN=n+1;
    if(level!==null&&dueN!==null)break;
  }
  if(level===null)level=0;
  if(level<1e-6)level=0;
  if(dueN===null)dueN=nt+1;
  const daysLeft=dueN-nt;
  return {level,daysLeft,dueDate:numIso(dueN),last,empty:daysLeft<=0,gap:waterGap(w,nt)};
}
function waterState(i){
  if(!i)return "unset";
  return i.empty?"empty":i.level<0.34?"low":i.level<0.67?"mid":"full";
}
function waterWhen(i){
  if(i.daysLeft<=0)return "nu";
  if(i.daysLeft===1)return "imorgon";
  const dt=new Date(dayNum(i.dueDate)*864e5);
  return `om ca ${i.daysLeft} dagar (${WEEKDAYS[dt.getUTCDay()]} ${dm(i.dueDate)})`;
}
function waterStatus(i,long){
  if(!i)return "Ställ in hur ofta växten ska vattnas";
  if(i.empty){
    const over=-i.daysLeft;
    return over>0?`Dags att vattna, ${plural(over,"dag","dagar")} över tiden`:"Dags att vattna idag";
  }
  if(long)return `Vattna ${waterWhen(i)}`;
  return i.daysLeft===1?"Vattna imorgon":`Vattna om ca ${i.daysLeft} dagar`;
}
function dropSvg(level){
  const id="wd"+(++dropSeq);
  const path="M12 2.5C12 2.5 4.5 11.2 4.5 17.2a7.5 7.5 0 0 0 15 0C19.5 11.2 12 2.5 12 2.5Z";
  const y=(24.8-22.3*level).toFixed(2);
  const fill=level>0?`<rect class="wd-fill" x="0" y="${y}" width="24" height="28" clip-path="url(#${id})"/>`:"";
  return `<svg viewBox="0 0 24 28" aria-hidden="true"><defs><clipPath id="${id}"><path d="${path}"/></clipPath></defs><path class="wd-bg" d="${path}"/>${fill}<path class="wd-edge" d="${path}"/><path class="wd-shine" d="M8.6 14.2c-.7 1.3-1 2.5-.9 3.7"/></svg>`;
}
function waterChipHtml(p,cls){
  if(!waterAllowed(p))return "";
  const i=waterInfo(p);
  const label=i?`Vattennivå ${Math.round(i.level*100)} procent. ${waterStatus(i)}`:`Ställ in vattning för ${p.name}`;
  return `<span class="wd-btn ${cls} ${waterState(i)}" role="button" tabindex="0" aria-label="${escapeHtml(label)}" onclick="openWaterDialog('${p.id}',event)" onkeydown="if(event.key==='Enter'||event.key===' ')openWaterDialog('${p.id}',event)">${dropSvg(i?i.level:0)}</span>`;
}
function waterCardHtml(p){
  if(!waterAllowed(p))return "";
  const i=waterInfo(p);
  if(!i){
    return `<section class="water-card unset" aria-label="Vattning"><div class="wc-drop">${dropSvg(0)}</div><div class="wc-txt"><strong>Vattning</strong><span>Ställ in hur ofta ${escapeHtml(p.name)} ska vattnas, så töms droppen när det är dags.</span></div><button class="due-btn" onclick="openWaterDialog('${p.id}')">Ställ in</button></section>`;
  }
  const dt=new Date(dayNum(i.dueDate)*864e5);
  const sub=i.empty?`${i.daysLeft<0?`${plural(-i.daysLeft,"dag","dagar")} över tiden, senast`:"Senast vattnad"} ${dm(i.last)}`:`${WEEKDAYS[dt.getUTCDay()]} ${dm(i.dueDate)} · senast ${dm(i.last)}`;
  return `<section class="water-card ${waterState(i)}" aria-label="Vattning"><button class="wc-drop" aria-label="Ändra vattning" onclick="openWaterDialog('${p.id}')">${dropSvg(i.level)}</button><div class="wc-txt"><strong>${i.empty?"Dags att vattna":escapeHtml(waterStatus(i))}</strong><span>${escapeHtml(sub)}</span></div><button class="due-btn" onclick="waterNow('${p.id}')">Vattnad</button></section>`;
}
function waterDue(p){
  const i=waterInfo(p);
  if(!i||!i.empty)return null;
  if(p.water.snooze&&p.water.snooze>today())return null;
  return i;
}
function waterDueRow(p,i){
  const over=-i.daysLeft;
  return dueCard("water",{list:[p],title:`Vattna ${escapeHtml(p.name)}`,sub:`${over>0?`${plural(over,"dag","dagar")} över tiden`:"Droppen är tom"}, senast ${dm(i.last)}`,
    done:["Vattnad",`waterNow('${p.id}')`],later:["Senare",`snoozeWater('${p.id}')`]});
}
function logWater(p){
  p.water.log=[...new Set([...(p.water.log||[]),today()])].sort().slice(-WATER_LOG_MAX);
  p.water.snooze=null;
}
async function waterNow(id){
  const p=plants.find(x=>x.id===id);
  if(!p||!p.water)return;
  const had=(p.water.log||[]).includes(today()),snooze=p.water.snooze||null;
  logWater(p);
  await put(p);
  if($("waterDialog").open)$("waterDialog").close();
  render();
  const i=waterInfo(p);
  toast(i?`${p.name} vattnad. Nästa gång ${waterWhen(i)}`:`${p.name} vattnad`,had?null:{label:"Ångra",run:()=>undoOn(id,q=>{if(q.water){q.water.log=q.water.log.filter(x=>x!==today());q.water.snooze=snooze}},"Vattningen är ångrad")});
}
async function snoozeWater(id){
  const p=plants.find(x=>x.id===id);
  if(!p||!p.water)return;
  p.water.snooze=plusDays(today(),1);
  await put(p);
  render();
  toast("Vi påminner igen imorgon");
}
async function undoWater(){
  const p=plants.find(x=>x.id===waterTarget);
  if(!p||!p.water)return;
  /* The latest watering can come from the drop, from the quick log or from a documentation entry */
  const last=waterDates(p).filter(x=>x<=today()).pop();
  if(!last){toast("Ingen vattning att ångra");return}
  const inLog=(p.water.log||[]).includes(last),docs=p.documents.filter(d=>d.watered&&d.date===last);
  p.water.log=(p.water.log||[]).filter(x=>x!==last);
  docs.forEach(d=>{d.watered=false});
  p.documents=p.documents.filter(d=>!(docs.includes(d)&&isEmptyDoc(d)));
  await put(p);
  $("waterDialog").close();
  render();
  toast(`Vattningen ${dm(last)} är borttagen`,{label:"Ångra",run:()=>undoOn(p.id,q=>{
    if(inLog&&q.water)q.water.log=[...new Set([...(q.water.log||[]),last])].sort();
    docs.forEach(d=>{
      const have=q.documents.find(x=>x.id===d.id);
      if(have)have.watered=true;else q.documents.push(Object.assign({},d,{watered:true}));
    });
  },"Vattningen är tillbaka")});
}
/* What the user really does: the average of the latest gaps between waterings, turned into the interval for spring
   and autumn if the season is taken into account. Null until there are three gaps. */
function ownInterval(p,season=p.water.season!==false){
  const ds=waterDates(p).filter(x=>x<=today()).slice(-7).map(dayNum),gaps=[];
  for(let i=1;i<ds.length;i++){
    let every=0;   /* the interval that would have made the drop empty on exactly that day, see waterInfo */
    for(let n=ds[i-1];n<ds[i];n++)every+=1/(season?seasonFactor(n):1);
    gaps.push(every);
  }
  if(gaps.length<3)return null;
  return Math.max(1,Math.min(90,Math.round(gaps.reduce((a,b)=>a+b,0)/gaps.length)));
}
function paintWaterDialog(){
  const p=plants.find(x=>x.id===waterTarget);
  if(!p)return;
  const i=waterInfo(p);
  $("waterBig").innerHTML=dropSvg(i?i.level:0);
  $("waterBig").className="water-big "+waterState(i);
  $("waterStatus").textContent=waterStatus(i,true);
  const ds=waterDates(p).filter(x=>x<=today());
  const recent=ds.slice(-4).reverse().map(dm);
  let hist=recent.length?`Vattnad: ${recent.join(", ")}`:"";
  if(ds.length>=3){
    const gaps=[];
    for(let k=1;k<ds.length;k++)gaps.push(dayNum(ds[k])-dayNum(ds[k-1]));
    const avg=Math.round(gaps.reduce((a,b)=>a+b,0)/gaps.length);
    hist+=`${hist?". ":""}Snitt mellan dina vattningar: ${avg} dagar.`;
  }
  $("waterHist").textContent=hist;
  $("waterHist").style.display=hist?"":"none";
  $("waterUndo").style.display=ds.length?"":"none";
  updateWaterPreview();
}
function updateWaterPreview(){
  const every=Math.round(Number($("waterEvery").value));
  const on=$("waterSeason").checked;
  const el=$("waterSeasonInfo");
  if(!(every>0)){el.textContent="";return}
  const f=seasonFactor(dayNum(today()));
  const season=SEASON_NAMES[new Date().getMonth()];
  if(!on){el.textContent=`Årstiden räknas inte in. Det blir ${plural(every,"dag","dagar")} mellan vattningarna hela året.`;return}
  const pct=Math.round((f-1)*100);
  const sign=pct>0?`+${pct} %`:pct<0?`−${Math.abs(pct)} %`:"±0 %";
  el.textContent=`Just nu är det ${season}. Det blir ca ${plural(Math.round(every*f),"dag","dagar")} mellan vattningarna (${sign}). Appen ändrar det själv: längre på vintern, kortare på sommaren.`;
}
function paintWaterPresets(){
  const cur=Math.round(Number($("waterEvery").value));
  const p=plants.find(x=>x.id===waterTarget);
  const sug=p?waterSuggestion(p.name):null;
  const own=p&&p.water?ownInterval(p,$("waterSeason").checked):null;
  $("waterPresets").innerHTML=(own?`<button type="button" class="preset own${own===cur?" on":""}" data-days="${own}">Som du brukar <small>${plural(own,"dag","dagar")}</small></button>`:"")+WATER_PRESETS.map(x=>`<button type="button" class="preset${x.days===cur?" on":""}${sug&&sug===x?" sug":""}" data-days="${x.days}">${escapeHtml(x.name)} <small>${plural(x.days,"dag","dagar")}</small></button>`).join("");
}
function openWaterDialog(id,ev){
  if(ev){ev.preventDefault();ev.stopPropagation()}
  const p=plants.find(x=>x.id===id);
  if(!p||!waterAllowed(p))return;
  closeMenu();
  waterTarget=id;
  const w=p.water;
  const sug=waterSuggestion(p.name);
  sheetFor("waterDialog",p);
  $("waterEvery").value=w?w.every:(sug?sug.days:7);
  $("waterLast").max=today();
  $("waterLast").value=w?(lastWatered(p)||today()):today();
  $("waterSeason").checked=w?w.season!==false:true;
  $("waterNow").style.display=w?"":"none";
  $("waterOff").style.display=w?"":"none";
  $("waterSave").textContent=w?"Spara":"Starta vattning";
  paintWaterPresets();
  paintWaterDialog();
  $("waterDialog").showModal();
}
async function saveWater(){
  const p=plants.find(x=>x.id===waterTarget);
  if(!p)return;
  const every=Math.round(Number($("waterEvery").value));
  if(!isFinite(every)||every<1||every>90){
    toast("Skriv antal dagar mellan 1 och 90");
    $("waterEvery").focus();
    return;
  }
  const t=today();
  let d=$("waterLast").value||t;
  if(d>t)d=t;
  const had=!!p.water;
  const prevLast=had?lastWatered(p):null;
  const w=p.water||{every,season:true,log:[],since:t};
  w.every=every;
  w.season=$("waterSeason").checked;
  w.log=w.log||[];
  const later=p.documents.find(x=>x.watered&&x.date>d&&x.date<=t);
  if(had&&d<prevLast&&later){toast(`Under Dokumentation står det att den vattnades ${dm(later.date)}. Ändra där först.`);return}
  if(d!==prevLast){
    w.log=w.log.filter(x=>x<=d);
    if(!w.log.includes(d))w.log.push(d);
    w.log.sort();
  }
  w.snooze=null;
  p.water=w;
  await put(p);
  $("waterDialog").close();
  render();
  const i=waterInfo(p);
  toast(i?`Vattning sparad. Nästa gång ${waterWhen(i)}`:"Vattning sparad");
}
async function waterOff(){
  const p=plants.find(x=>x.id===waterTarget);
  if(!p||!p.water)return;
  $("waterDialog").close();
  const yes=await ask({title:"Stänga av vattning?",text:`Droppen försvinner för ${p.name} och vattningshistoriken i appen tas bort. Du kan starta den igen när som helst.`,ok:"Stäng av",danger:true});
  if(!yes)return;
  delete p.water;
  await put(p);
  render();
  toast("Vattning avstängd");
}
$("waterNow").onclick=()=>waterNow(waterTarget);
$("waterSave").onclick=saveWater;
$("waterOff").onclick=waterOff;
$("waterUndo").onclick=undoWater;
$("waterCancel").onclick=()=>$("waterDialog").close();
$("waterEvery").addEventListener("input",()=>{paintWaterPresets();updateWaterPreview()});
$("waterEvery").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();saveWater()}});
$("waterSeason").addEventListener("change",()=>{paintWaterPresets();updateWaterPreview()});
$("waterPresets").addEventListener("click",e=>{
  const b=e.target.closest(".preset");
  if(!b)return;
  $("waterEvery").value=b.dataset.days;
  paintWaterPresets();
  updateWaterPreview();
});

