/* ───────── Plants that are no longer here ─────────
   plant.left = {date, reason, note}. A plant that died or was given away leaves the collection, the reminders and
   the averages, but keeps its photos and history. Sold plants are handled under "Till salu". */
const LEFT_REASONS={dead:{choice:"Har dött",done:"Dog",icon:"leaf"},gift:{choice:"Bortskänkt",done:"Bortskänkt",icon:"share"}};
function normalizeLeft(v,since){
  if(!isObject(v)||!LEFT_REASONS[v.reason])return null;
  return {reason:v.reason,date:goodDate(v.date)?v.date:since,note:textOf(v.note).slice(0,300)};
}
/* True for every plant the user no longer has. Reminders, lists and averages leave these out. */
function isGone(p){return isSold(p)||!!p.left}
let leftTarget=null,leftReason="dead";
function openLeftDialog(id){
  const p=plants.find(x=>x.id===id);
  if(!p)return;
  leftTarget=id;
  sheetFor("leftDialog",p);
  $("leftDate").max=today();
  $("leftDate").value=p.left?p.left.date:today();
  $("leftNote").value=p.left?p.left.note:"";
  paintLeft(p.left?p.left.reason:"dead");
  $("leftDialog").showModal();
}
function paintLeft(reason){
  leftReason=reason;
  $("leftReasons").innerHTML=Object.entries(LEFT_REASONS).map(([k,r])=>`<button type="button" class="${k===reason?"on":""}" aria-pressed="${k===reason}" data-reason="${k}">${r.choice}</button>`).join("");
  $("leftNote").placeholder=reason==="dead"?"T.ex. rotröta efter omplanteringen":"T.ex. till mamma";
}
async function saveLeft(){
  const p=plants.find(x=>x.id===leftTarget);
  if(!p)return;
  const before={left:p.left,sale:p.sale};
  p.left={reason:leftReason,date:pastDate($("leftDate").value),note:$("leftNote").value.trim()};
  delete p.sale;
  await put(p);
  $("leftDialog").close();
  go("home");
  toast(`${p.name} ligger under Tidigare växter i Översikt`,{label:"Ångra",run:()=>undoOn(p.id,q=>{for(const k in before)if(before[k])q[k]=before[k];else delete q[k]},`${p.name} är tillbaka i samlingen`)});
}
async function bringBack(id){
  const p=plants.find(x=>x.id===id);
  if(!p||!p.left)return;
  delete p.left;
  await put(p);
  render();
  toast(`${p.name} är tillbaka i samlingen`);
}
function leftText(p){
  const from=p.photos.map(x=>x.date).concat(p.createdAt).sort()[0],days=daysBetween(from,p.left.date);
  return `${LEFT_REASONS[p.left.reason].done} ${shortDate(p.left.date)}${days>0?`, efter ${plural(days,"dag","dagar")}`:""}${p.left.note?`. ${p.left.note}`:""}`;
}
function formerHtml(){
  const list=scope().filter(p=>p.left).sort((a,b)=>b.left.date.localeCompare(a.left.date));
  if(!list.length)return "";
  return `<section class="sec" id="former"><div class="sec-head"><h2 class="display">Tidigare växter</h2><span class="count">${list.length}</span></div>
    <div class="rank">${list.map(p=>plantRow(p,leftText(p))).join("")}</div></section>`;
}
$("leftReasons").addEventListener("click",e=>{const b=e.target.closest("button");if(b){paintLeft(b.dataset.reason);$("leftDialog").dataset.changed="1"}});
$("leftSave").onclick=saveLeft;
$("leftCancel").onclick=()=>$("leftDialog").close();
