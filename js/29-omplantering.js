/* ───────── Repotting ─────────
   The documentation entry marked "Omplanterad" carries the size of the new pot in doc.pot (cm across the top).
   plant.repot = {every (months), since, snooze} is the optional reminder.
   mix is the soil mix, [{name, parts}], shared by all plants and stored in the META store. */
const MONTH=365.25/12;
const REPOT_CHOICES=[[0,"Ingen påminnelse"],[12,"Efter ett år"],[18,"Efter ett och ett halvt år"],[24,"Efter två år"],[36,"Efter tre år"]];
const MIX_START=[{name:"Krukjord",parts:2},{name:"Orkidébark",parts:2},{name:"Perlit",parts:1}];
let mix=null,repotTarget=null;
share("mix",{get:()=>mix,set:v=>{mix=v},clean:v=>normalizeMix(v),merge:keepMine});
function normalizeMix(list){
  const out=objectsOf(list).slice(0,12).map(x=>({name:textOf(x.name).trim().slice(0,40),parts:num(x.parts)})).filter(x=>x.name&&x.parts>0&&x.parts<=100);
  return out.length?out:null;
}
/* Litres in a common plastic pot, which is 0.9 times as high as it is wide and tapers to 0.75 of the width:
   π/12 · height · (top² + top · bottom + bottom²). Gives 1 litre for 12 cm, 2.7 for 17 cm and 5 for 21 cm. */
function potLitres(cm){return Math.PI/12*.9*(1+.75+.75*.75)*cm**3/1000}
/* What has to be mixed. The old root ball fills part of the new pot unless all soil is replaced. */
function soilNeeded(from,to,all){
  if(!(to>0))return 0;
  return potLitres(to)-(!all&&from>0&&from<to?potLitres(from):0);
}
function litres(v){return v<1?`${dec(Math.max(1,Math.round(v*10)),0)} dl`:`${dec(v)} liter`}
function mixText(m){return m.map(x=>`${x.name} ${dec(x.parts)} ${x.parts===1?"del":"delar"}`).join(", ")}

/* The latest repotting. A cutting that has been potted counts from that day. */
function lastRepotted(p){
  return [lastCare(p,"repotted"),p.cutting&&p.cutting.pottedDate].filter(Boolean).sort().pop()||null;
}
function repotInfo(p){
  const r=p&&p.repot;
  if(!r||isGone(p))return null;
  const last=lastRepotted(p),due=plusDays(last||r.since,Math.round(r.every*MONTH));
  return {last,due,daysLeft:dayNum(due)-dayNum(today())};
}
function repotDue(p){
  const i=repotInfo(p);
  return !i||i.daysLeft>0||(p.repot.snooze&&p.repot.snooze>today())?null:i;
}
function repotDueRow(p,i){
  return dueCard("repot",{list:[p],title:currentPlant()?"Planta om":`Planta om ${escapeHtml(p.name)}`,sub:i.last?`Senast ${dm(i.last)}, ${agoText(i.last)}`:"Det är dags enligt din påminnelse",
    done:["Planta om",`openRepotDialog('${p.id}')`],later:["Senare",`snoozeRepot('${p.id}')`]});
}
async function snoozeRepot(id){
  const p=plantById(id);
  if(!p||!p.repot)return;
  p.repot.snooze=plusDays(today(),14);
  await put(p);
  render();
  toast("Vi påminner igen om två veckor");
}

/* The pot, drawn to scale. While repotting, the old one is outlined inside the new one. */
function potSvg(to,from=0){
  const max=Math.max(to,from,1),shape=cm=>{
    const w=cm/max*100,h=w*.9,l=60-w/2,b=w*.125,y=106-h;
    return `M${l} ${y}h${w}l${-w*.02} ${h*.16}h${-w*.05}l${-(b-w*.07)} ${h*.84}h${-(w-2*b)}l${-(b-w*.07)} ${-h*.84}h${-w*.05}z`;
  };
  return `<svg class="pot-svg" viewBox="0 0 120 112" aria-hidden="true"><path class="pot-new" d="${shape(to||max)}"/>${from>0&&to>0&&from!==to?`<path class="pot-old" d="${shape(from)}"/>`:""}</svg>`;
}
function potHtml(p){
  const ci=cuttingInfo(p);
  if(ci&&!ci.potted)return "";   /* still rooting, there is no pot yet */
  const cm=num(p.info&&p.info.kruka),soil=p.info&&p.info.jord,last=lastRepotted(p),r=repotInfo(p);
  const next=!r?"Ingen påminnelse":r.daysLeft>0?`${cap(MONTHS_LONG[+r.due.slice(5,7)-1])} ${r.due.slice(0,4)}`:"Dags nu";
  return `<section class="sec" id="potCard"><div class="sec-head"><h2 class="display">Kruka och jord</h2></div>
    <div class="pot-row">${potSvg(cm||0)}<div>${cm>0?`<strong class="display">${dec(cm)} cm</strong><span>Rymmer ungefär ${litres(potLitres(cm))}</span>`:"<strong class=\"display\">Okänd storlek</strong><span>Fylls i när du planterar om</span>"}${soil?`<span>${escapeHtml(soil)}</span>`:""}</div></div>
    <dl class="facts"><div><dt>Senast omplanterad</dt><dd>${last?`${dm(last)}, ${agoText(last)}`:"Inte loggat"}</dd></div>
      <div><dt>Nästa gång</dt><dd>${next}</dd></div></dl>
    <button class="compare-btn wide" onclick="openRepotDialog('${p.id}')">${ic("pot")}Planta om</button></section>`;
}

/* ── The form ── */
function openRepotDialog(id){
  const p=plantById(id);
  if(!p)return;
  repotTarget=id;
  const old=num(p.info&&p.info.kruka);
  sheetFor("repotDialog",p);
  $("repotOld").value=old>0?old:"";
  $("repotNew").value=old>0?old+3:"";
  $("repotDate").max=today();
  $("repotDate").value=today();
  $("repotNote").value="";
  $("repotAll").checked=false;
  $("repotEvery").innerHTML=REPOT_CHOICES.map(([v,l])=>`<option value="${v}">${l}</option>`).join("");
  $("repotEvery").value=p.repot?p.repot.every:0;
  if(!$("repotEvery").value){$("repotEvery").add(new Option(`Efter ${p.repot.every} månader`,p.repot.every));$("repotEvery").value=p.repot.every}
  $("mixRows").innerHTML="";
  (mix||MIX_START).forEach(addMixRow);
  paintRepot();
  $("repotDialog").showModal();
}
function addMixRow(x={name:"",parts:1}){
  const row=document.createElement("div");
  row.className="mix-row";
  row.innerHTML=`<input type="text" maxlength="40" autocomplete="off" aria-label="Ingrediens" placeholder="T.ex. Kokos"><input type="number" min="0" max="100" step="0.5" inputmode="decimal" aria-label="Delar"><output></output><button type="button" aria-label="Ta bort ingrediensen">${ic("close")}</button>`;
  const [name,parts]=row.querySelectorAll("input");
  name.value=x.name;
  parts.value=x.parts;
  $("mixRows").append(row);
  return name;
}
function readMix(){
  return [...$("mixRows").children].map(row=>{const [name,parts]=row.querySelectorAll("input");return {row,name:name.value,parts:parts.value}});
}
function paintRepot(){
  const from=num($("repotOld").value)||0,to=num($("repotNew").value)||0,all=$("repotAll").checked,need=soilNeeded(from,to,all);
  $("repotFig").innerHTML=potSvg(to,from);
  $("repotAllRow").hidden=!(from>0&&to>from);
  const rows=readMix(),total=rows.reduce((s,x)=>s+(num(x.parts)>0?num(x.parts):0),0);
  rows.forEach(x=>{x.row.querySelector("output").textContent=need&&num(x.parts)>0?litres(need*num(x.parts)/total):""});
  $("mixResult").textContent=!need?"Fyll i den nya krukans storlek så räknas mängden ut."
    :`Blanda ungefär ${litres(need)}${from>0&&to>from&&!all?`. Den gamla jordklumpen fyller resten.`:"."}`;
}
async function saveRepot(){
  const p=plantById(repotTarget),btn=$("repotSave");
  if(!p||btn.disabled)return;
  const cm=num($("repotNew").value),old=num($("repotOld").value),date=pastDate($("repotDate").value),every=Number($("repotEvery").value),note=$("repotNote").value.trim();
  if(!(cm>=1&&cm<=200)){toast("Skriv den nya krukans storlek i cm");$("repotNew").focus();return}
  btn.disabled=true;
  try{
    const before=structuredClone({documents:p.documents,info:p.info,repot:p.repot}),m=normalizeMix(readMix());
    /* "Omplanterad" may already have been logged with one tap the same day */
    let d=p.documents.find(x=>x.repotted&&x.date===date);
    if(!d){d=Object.assign(emptyDoc(date),{repotted:true});stampPlace(p,d);p.documents.push(d)}
    d.pot=String(cm);
    if(old>0&&old!==cm)d.note=[d.note,`Från ${dec(old)} till ${dec(cm)} cm`].filter(Boolean).join(". ");
    if(note)d.note=[d.note,note].filter(Boolean).join(". ");
    /* An older repotting that is filled in afterwards does not change what the plant stands in now */
    if(lastRepotted(p)===date){
      p.info=Object.assign({},p.info,{kruka:String(cm)});
      if(m)p.info.jord=mixText(m);
    }
    if(every)p.repot={every,since:p.repot?p.repot.since:today(),snooze:null};else delete p.repot;
    await put(p);
    if(m&&JSON.stringify(m)!==JSON.stringify(mix))await saveShared("mix",m)
    $("repotDialog").close();
    render();
    toast(`${p.name} är omplanterad`,{label:"Ångra",run:()=>undoOn(p.id,q=>{
      for(const k in before)if(before[k]===undefined)delete q[k];else q[k]=before[k];
    },"Omplanteringen är ångrad")});
  }finally{btn.disabled=false}
}
$("repotSave").onclick=saveRepot;
$("repotCancel").onclick=()=>$("repotDialog").close();
$("mixAdd").onclick=()=>{addMixRow().focus();paintRepot()};
$("mixRows").addEventListener("click",e=>{const b=e.target.closest("button");if(b){b.closest(".mix-row").remove();$("repotDialog").dataset.changed="1";paintRepot()}});
$("repotDialog").addEventListener("input",paintRepot);
