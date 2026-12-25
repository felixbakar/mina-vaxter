/* ───────── The user's own reminders ─────────
   Anything that comes back: turning a plant, filling the humidifier, cleaning the cabinet. Kept in the META store under
   "chores" and in complete backups: {id, name, every (days, 0 = once), next (the day it is due, null = finished),
   plant (id, or null for the whole collection), group, log [the days it was done]}. */
let chores=[];
const CHORE_LOG=60,CHORES_MAX=300;
/* Suggestions, for a plant or for everything. One with care is the same thing as the care with that key: logging one does the other. */
const CHORE_PRESETS=[
  {name:"Vrid växten",every:14,plant:true,care:"turned"},
  {name:"Torka av bladen",every:30,plant:true,care:"cleaned"},
  {name:"Fukta mosspinnen",every:3,plant:true},
  {name:"Fyll på luftfuktaren",every:3},
  {name:"Rengör växtskåpet",every:30}
];
const CHORE_EVERY=[[0,"En gång"],[1,"Varje dag"],[3,"Var tredje dag"],[7,"Varje vecka"],[14,"Varannan vecka"],[30,"Varje månad"],[60,"Varannan månad"],[90,"Var tredje månad"],[180,"Varje halvår"],[365,"Varje år"]];
function normalizeChores(list){
  return objectsOf(list).slice(0,CHORES_MAX).map(c=>{
    const every=num(c.every);
    return {id:goodId(c.id)?c.id:uid(),name:textOf(c.name).trim().slice(0,60)||"Påminnelse",every:every>=1&&every<=730?Math.round(every):0,
      next:goodDate(c.next)?c.next:null,plant:goodId(c.plant)?c.plant:null,group:c.group==="other"?"other":"monstera",
      log:[...new Set((Array.isArray(c.log)?c.log:[]).filter(goodDate))].sort().slice(-CHORE_LOG)};
  });
}
/* Reminders about a plant that has been deleted for good are dropped */
function hasPlant(c){return !c.plant||!!plantById(c.plant)||trash.some(p=>p.id===c.plant)}
function saveChores(list){return saveShared("chores",list.filter(hasPlant))}
share("chores",{get:()=>chores,set:v=>{chores=v},clean:normalizeChores,merge:(mine,file)=>addMissing(mine,file.filter(hasPlant))});
/* Stands in for a plant in rows and lists when a reminder is about everything. One object each, so that rows can be grouped by it. */
const WHOLE=Object.fromEntries(Object.keys(GROUPS).map(group=>[group,{id:"",name:"Hela samlingen",group,photos:[],documents:[]}]));
function choreEveryText(n){const x=CHORE_EVERY.find(e=>e[0]===n);return x?x[1]:`Var ${n}:${ordinalEnd(n)} dag`}
function choreCare(c){const x=c.plant&&CHORE_PRESETS.find(q=>q.care&&q.name===c.name);return x?x.care:null}
/* The day it is due. Care that has been logged since in another way counts too. */
function choreDay(c){
  if(!c.next||!c.every||!choreCare(c))return c.next;
  const last=lastCare(plantById(c.plant),choreCare(c)),day=last&&plusDays(last,c.every);
  return day&&day>c.next?day:c.next;
}
/* The reminders of the collection that are still waiting, soonest first: {c, p, day} */
function activeChores(plantId=null){
  return chores.filter(c=>c.next&&(!plantId||c.plant===plantId)).map(c=>({c,p:c.plant?plantById(c.plant):WHOLE[c.group]}))
    .filter(x=>x.p&&!isGone(x.p)&&(x.c.plant?groupOf(x.p):x.c.group)===activeGroup)
    .map(x=>({...x,day:choreDay(x.c)})).sort((a,b)=>a.day<b.day?-1:a.day>b.day?1:a.c.name.localeCompare(b.c.name,"sv"));
}
function choresDue(plantId=null){return activeChores(plantId).filter(x=>x.day<=today())}
function choreDueRow({c,p,day}){
  const late=daysBetween(day,today()),when=late>0?`${plural(late,"dag","dagar")} sen`:"Idag";
  return dueCard("chore",{list:c.plant?[p]:[],title:escapeHtml(c.name),sub:currentPlant()?when:`${escapeHtml(p.name)}, ${when.toLowerCase()}`,
    done:["Klart",`choreDone('${c.id}')`],later:["Imorgon",`choreLater('${c.id}')`]});
}
async function choreDone(id){
  const c=chores.find(x=>x.id===id);
  if(!c||!c.next)return;
  const p=c.plant?plantById(c.plant):null,care=p&&choreCare(c),q=p&&quickDoc(p),fresh=care&&!(q&&q[care]);
  const next=Object.assign({},c,{next:c.every?plusDays(today(),c.every):null,log:[...new Set([...c.log,today()])].slice(-CHORE_LOG)});
  await saveChores(chores.map(x=>x===c?next:x));
  if(fresh)await setQuickCare(p,care,true);
  render();
  toast(c.every?`Klart. Nästa gång ${dayLabel(dayNum(next.next)).toLowerCase()}`:"Klart",{label:"Ångra",run:async()=>{
    await saveChores(chores.map(x=>x.id===id?c:x));
    const now=fresh&&plantById(p.id);
    if(now)await setQuickCare(now,care,false);
    render();
    toast("Påminnelsen är tillbaka");
  }});
}
async function choreLater(id){
  await saveChores(chores.map(x=>x.id===id?Object.assign({},x,{next:plusDays(today(),1)}):x));
  render();
  toast("Vi påminner igen imorgon");
}

/* ── The list, for the whole collection under "Planering" or for one plant under "Skötsel" ── */
function choresHtml(p=null){
  const list=activeChores(p&&p.id),row=({c,p:q,day})=>{
    const when=day<=today()?"dags nu":(c.every?"nästa ":"")+dayLabel(dayNum(day)).toLowerCase();
    return `<li><i>${ic(choreCare(c)?CARE.find(x=>x.key===choreCare(c)).icon:"bell")}</i><div><b>${escapeHtml(c.name)}</b><p>${p?"":escapeHtml(q.name)+". "}${choreEveryText(c.every)}, ${when}</p></div>
      <button class="icon-btn" aria-label="Ändra ${escapeHtml(c.name)}" onclick="openChoreDialog('${c.id}')">${ic("pencil")}</button></li>`;
  };
  return `<section class="sec" id="chores"><div class="sec-head"><h2 class="display">Egna påminnelser</h2></div>
    ${list.length?`<ul class="hints">${list.map(row).join("")}</ul>`:`<p class="muted" style="margin:0">${p?"Till exempel att vrida växten mot ljuset varannan vecka.":"Till exempel att fylla på luftfuktaren eller rengöra växtskåpet."}</p>`}
    <button class="compare-btn wide" onclick="openChoreDialog(null,'${p?p.id:""}')">${ic("bell")}Lägg till påminnelse</button></section>`;
}
function openChores(){
  ui.part="plan";
  go("stats");
  $("chores").scrollIntoView();
}

/* ── The form ── */
let choreTarget=null;
function paintChorePresets(){
  const name=$("choreName").value.trim(),forPlant=!!$("chorePlant").value;
  $("chorePresets").innerHTML=CHORE_PRESETS.filter(x=>!!x.plant===forPlant).map(x=>`<button type="button" class="preset${x.name===name?" on":""}" aria-pressed="${x.name===name}" data-name="${x.name}">${x.name}</button>`).join("");
}
function openChoreDialog(id=null,plantId=""){
  const c=id?chores.find(x=>x.id===id):null;
  if(id&&!c)return;
  closeMenu();
  choreTarget=c?id:null;
  $("choreTitle").textContent=c?"Ändra påminnelse":"Ny påminnelse";
  $("choreName").value=c?c.name:"";
  $("chorePlant").innerHTML=`<option value="">Hela samlingen</option>`+scope().filter(p=>!isGone(p)).sort(byOwnOrder).map(p=>`<option value="${p.id}">${escapeHtml(p.name)}</option>`).join("");
  $("chorePlant").value=c?c.plant||"":plantId;
  const every=c?c.every:14,list=CHORE_EVERY.some(x=>x[0]===every)?CHORE_EVERY:[...CHORE_EVERY,[every,choreEveryText(every)]];
  $("choreEvery").innerHTML=list.map(([n,label])=>`<option value="${n}">${label}</option>`).join("");
  $("choreEvery").value=every;
  $("choreNext").min=today();
  $("choreNext").value=c?[choreDay(c),today()].sort()[1]:today();
  $("choreDelete").hidden=!c;
  paintChorePresets();
  $("choreDialog").showModal();
}
async function saveChore(){
  const name=$("choreName").value.trim(),old=chores.find(x=>x.id===choreTarget),day=$("choreNext").value;
  if(!name){toast("Skriv vad du vill bli påmind om");$("choreName").focus();return}
  if(!old&&chores.length>=CHORES_MAX){toast("Det finns inte plats för fler påminnelser");return}
  const c=normalizeChores([Object.assign({id:uid(),log:[]},old,{name,plant:$("chorePlant").value||null,group:activeGroup,every:$("choreEvery").value,next:goodDate(day)&&day>today()?day:today()})])[0];
  await saveChores(old?chores.map(x=>x===old?c:x):[...chores,c]);
  $("choreDialog").close();
  render();
  toast(old?"Påminnelsen ändrades":`Vi påminner ${dayLabel(dayNum(choreDay(c))).toLowerCase()}`);
}
async function deleteChore(){
  const c=chores.find(x=>x.id===choreTarget);
  if(!c)return;
  await saveChores(chores.filter(x=>x!==c));
  $("choreDialog").close();
  render();
  toast("Påminnelsen togs bort",{label:"Ångra",run:async()=>{await saveChores([...chores,c]);render();toast("Påminnelsen är tillbaka")}});
}
$("chorePresets").addEventListener("click",e=>{
  const b=e.target.closest(".preset"),x=b&&CHORE_PRESETS.find(q=>q.name===b.dataset.name);
  if(!x)return;
  $("choreName").value=x.name;
  $("choreEvery").value=x.every;
  paintChorePresets();
});
$("choreName").addEventListener("input",paintChorePresets);
$("chorePlant").addEventListener("change",paintChorePresets);
savesForm("choreSave",saveChore);
$("choreDelete").onclick=deleteChore;
$("choreCancel").onclick=()=>$("choreDialog").close();

/* ── How often a new photo is asked for: plant.remindEvery (days), or plant.remind = false for never ── */
const REMIND_CHOICES=[[7,"Varje vecka"],[14,"Varannan vecka"],[30,"Varje månad"],[0,"Aldrig"]];
let remindTarget=null,remindChoice=REMIND_DAYS;
function remindOf(p){return p.remind===false?0:remindDays(p)}
function paintRemind(n){
  remindChoice=n;
  $("remindChoices").innerHTML=REMIND_CHOICES.map(([days,label])=>`<button type="button" class="preset${days===n?" on":""}" aria-pressed="${days===n}" data-days="${days}">${label}</button>`).join("");
}
function openRemindDialog(id){
  const p=plantById(id);
  if(!p)return;
  remindTarget=id;
  sheetFor("remindDialog",p);
  paintRemind(remindOf(p));
  $("remindAll").checked=false;
  $("remindDialog").showModal();
}
async function saveRemind(){
  const p=plantById(remindTarget);
  if(!p)return;
  const list=$("remindAll").checked?scope().filter(q=>!isGone(q)):[p],before=list.map(q=>[q.id,q.remind,q.remindEvery]);
  list.forEach(q=>{
    delete q.remind;delete q.remindEvery;
    if(!remindChoice)q.remind=false;
    else if(remindChoice!==REMIND_DAYS)q.remindEvery=remindChoice;
  });
  await putTogether(list);
  $("remindDialog").close();
  render();
  toast(list.length>1?`Sparat för ${list.length} växter`:"Bildpåminnelsen är sparad",{label:"Ångra",run:async()=>{
    const back=before.map(([id,remind,every])=>{
      const q=plantById(id);
      if(q){delete q.remind;delete q.remindEvery;if(remind!==undefined)q.remind=remind;if(every)q.remindEvery=every}
      return q;
    }).filter(Boolean);
    await putTogether(back);
    render();
    toast("Bildpåminnelsen är som förut");
  }});
}
$("remindChoices").addEventListener("click",e=>{const b=e.target.closest("button");if(b)paintRemind(+b.dataset.days)});
savesForm("remindSave",saveRemind);
$("remindCancel").onclick=()=>$("remindDialog").close();
