/* ───────── Health: problems, treatments and reminders ─────────
   plant.issues = [{id, type, since, every (days between treatments, 0 = no reminder),
                    treatments [dates], solved (date or null), snooze, note}] */
const ISSUE_TYPES=["Trips","Spinnkvalster","Ullöss","Sköldlöss","Sorgmyggor","Rotröta","Mögel","Gula blad","Bruna blad","Annat problem"];
const PESTS=new Set(ISSUE_TYPES.slice(0,5));   /* may spread to plants standing nearby */
const ISSUE_EVERY=7;
function lowerType(i){return i.type.toLowerCase()}
function issueInfo(i){
  const last=i.treatments.length?i.treatments[i.treatments.length-1]:null;
  const due=i.every>0&&!i.solved?plusDays(last||i.since,last?i.every:0):null;
  return {last,due,days:daysBetween(i.since,i.solved||today())};
}
function activeIssues(p){return (p.issues||[]).filter(i=>!i.solved)}
function issuesDue(p){
  if(isGone(p))return [];
  return activeIssues(p).filter(i=>{const d=issueInfo(i).due;return d&&d<=today()&&!(i.snooze&&i.snooze>today())});
}
function issueDueRow(p,i){
  const x=issueInfo(i);
  const when=x.last?`senast behandlad ${dm(x.last)}`:`upptäckt ${dm(i.since)}`;
  return dueCard("issue",{list:[p],title:currentPlant()?`Behandla mot ${escapeHtml(lowerType(i))}`:`Behandla ${escapeHtml(p.name)}`,sub:currentPlant()?cap(when):`${escapeHtml(i.type)}, ${when}`,
    done:["Behandlad",`treatIssue('${p.id}','${i.id}')`],later:["Senare",`snoozeIssue('${p.id}','${i.id}')`]});
}
function withIssue(plantId,issueId){
  const p=plantById(plantId),i=p&&(p.issues||[]).find(x=>x.id===issueId);
  return i?{p,i}:null;
}
/* Applies a change to one problem and offers to restore the previous version */
async function changeIssue(plantId,issueId,change,msg){
  const x=withIssue(plantId,issueId);
  if(!x)return;
  const before=JSON.parse(JSON.stringify(x.i));
  change(x.i);
  await put(x.p);
  render();
  toast(msg,{label:"Ångra",run:()=>undoOn(plantId,p=>{p.issues=(p.issues||[]).map(i=>i.id===issueId?before:i)},"Ändringen är ångrad")});
}
function treatIssue(plantId,issueId){
  return changeIssue(plantId,issueId,i=>{i.treatments=[...new Set([...i.treatments,today()])].sort();i.snooze=null},"Behandlingen är loggad");
}
function solveIssue(plantId,issueId){
  return changeIssue(plantId,issueId,i=>{i.solved=today();i.snooze=null},"Problemet är löst");
}
function reopenIssue(plantId,issueId){
  return changeIssue(plantId,issueId,i=>{i.solved=null},"Problemet är aktivt igen");
}
function snoozeIssue(plantId,issueId){
  return changeIssue(plantId,issueId,i=>{i.snooze=plusDays(today(),2)},"Vi påminner igen om 2 dagar");
}

/* ── Photos of a problem: photo.issue = the ID of the problem. Taken over time they show whether it gets better. ── */
function issuePhotos(p,i){return p.photos.filter(x=>x.issue===i.id).sort(byDate)}
function paintPhotoIssue(p,chosen=null){
  const list=p?(p.issues||[]).filter(i=>!i.solved||i.id===chosen):[];
  $("photoIssueRow").hidden=!list.length;
  $("photoIssue").innerHTML=`<option value="">Inget problem</option>`+list.map(i=>`<option value="${i.id}">${escapeHtml(i.type)}, ${dm(i.since)}</option>`).join("");
  $("photoIssue").value=list.some(i=>i.id===chosen)?chosen:"";
}
/* A photo of a problem is nearly always a close-up */
$("photoIssue").addEventListener("change",()=>{if($("photoIssue").value&&!$("rootPhoto").checked)$("closeUp").checked=true});

/* ── Plant view ── */
function issueCard(p,i){
  const x=issueInfo(i),facts=[`Upptäckt ${dm(i.since)}, ${agoText(i.since)}`];
  facts.push(i.treatments.length?`Behandlad ${plural(i.treatments.length,"gång","gånger")}, senast ${dm(x.last)}`:"Inte behandlad ännu");
  if(x.due)facts.push(x.due<=today()?"Dags att behandla nu":`Nästa behandling ${dm(x.due)}`);
  const place=p.info&&p.info.plats,near=PESTS.has(i.type)&&place?scope().filter(q=>q.id!==p.id&&!isGone(q)&&q.info&&q.info.plats===place):[];
  return `<article class="issue-card"><div class="issue-head"><i>${ic("bug")}</i><h3>${escapeHtml(i.type)}</h3><button class="link-btn" onclick="openIssueDialog('${p.id}','${i.id}')">Ändra</button></div><p>${facts.join(". ")}.</p>${i.note?`<p>${escapeHtml(i.note)}</p>`:""}
    ${near.length?`<p>På samma plats står ${near.map(plantLink).join(", ")}. Titta på ${near.length===1?"den":"dem"} också.</p>`:""}
    ${photoStrip(p,issuePhotos(p,i),x=>`dag ${Math.max(0,daysBetween(i.since,x.date))}`)}
    <div class="issue-btns"><button class="due-btn" onclick="treatIssue('${p.id}','${i.id}')">Behandlad idag</button><button class="due-btn ghost" onclick="openPhotoDialog('${p.id}',false,'${i.id}')">Fota</button><button class="due-btn ghost" onclick="solveIssue('${p.id}','${i.id}')">Löst</button></div></article>`;
}
function healthHtml(p){
  const all=p.issues||[];
  if(!all.length)return "";
  const solved=all.filter(i=>i.solved).sort((a,b)=>b.solved.localeCompare(a.solved));
  return `<section class="sec" id="health"><div class="sec-head"><h2 class="display">Hälsa</h2></div>
    <div class="issues">${activeIssues(p).map(i=>issueCard(p,i)).join("")}</div>
    ${solved.length?`<dl class="facts">${solved.map(i=>`<div><dt>${escapeHtml(i.type)}</dt><dd>löst ${dm(i.solved)} efter ${plural(issueInfo(i).days,"dag","dagar")} <button class="lnk" onclick="openIssueDialog('${p.id}','${i.id}')">Ändra</button></dd></div>`).join("")}</dl>`:""}
    <button class="compare-btn info-btn" onclick="openIssueDialog('${p.id}')">Lägg till problem</button></section>`;
}
function issueEvents(p){
  return (p.issues||[]).flatMap(i=>[{date:i.since,k:"issue",icon:"bug",type:`${i.type} upptäckt`,note:i.note||""},
    ...i.treatments.map(d=>({date:d,k:"issue",icon:"bug",type:`Behandlad mot ${lowerType(i)}`,note:""})),
    ...(i.solved?[{date:i.solved,k:"leaf",icon:"check",type:`${i.type} löst`,note:""}]:[])]);
}

/* ── Dialog ── */
let issueTarget=null;
function openIssueDialog(plantId,issueId=null){
  const p=plantById(plantId),i=issueId&&withIssue(plantId,issueId);
  if(!p||(issueId&&!i))return;
  const v=i?i.i:{type:ISSUE_TYPES[0],since:today(),every:ISSUE_EVERY,note:""};
  issueTarget={plantId,issueId};
  sheetFor("issueDialog",p);
  $("issueTitle").textContent=i?"Ändra problem":"Nytt problem";
  const types=ISSUE_TYPES.includes(v.type)?ISSUE_TYPES:[...ISSUE_TYPES,v.type];
  $("issueType").innerHTML=types.map(t=>`<option${t===v.type?" selected":""}>${escapeHtml(t)}</option>`).join("");
  $("issueSince").max=today();
  $("issueSince").value=v.since;
  $("issueEvery").value=v.every||"";
  $("issueNote").value=v.note||"";
  $("issueDelete").style.display=i?"":"none";
  $("issueReopen").style.display=i&&v.solved?"":"none";
  $("issueDialog").showModal();
}
async function saveIssue(){
  const p=issueTarget&&plantById(issueTarget.plantId);
  if(!p)return;
  const text=$("issueEvery").value.trim(),every=text===""?0:Math.round(num(text));
  if(!(every>=0&&every<=60)){toast("Skriv antal dagar mellan 1 och 60, eller lämna tomt");return}
  const v={type:$("issueType").value,since:pastDate($("issueSince").value),every,note:$("issueNote").value.trim()};
  const old=issueTarget.issueId&&withIssue(p.id,issueTarget.issueId);
  if(old)Object.assign(old.i,v,{snooze:null});
  else (p.issues=p.issues||[]).push(Object.assign({id:uid(),treatments:[],solved:null,snooze:null},v));
  await put(p);
  $("issueDialog").close();
  ui.tab="skotsel";   /* where the problem is shown */
  render();
  toast(old?"Ändringen sparades":"Problemet är tillagt");
}
async function deleteIssue(){
  const x=issueTarget&&withIssue(issueTarget.plantId,issueTarget.issueId);
  if(!x)return;
  x.p.issues=x.p.issues.filter(i=>i!==x.i);
  await put(x.p);
  $("issueDialog").close();
  render();
  toast("Problemet togs bort",{label:"Ångra",run:()=>undoOn(x.p.id,p=>{(p.issues=p.issues||[]).push(x.i)},"Problemet är tillbaka")});
}
$("issueSave").onclick=saveIssue;
$("issueDelete").onclick=deleteIssue;
$("issueReopen").onclick=()=>{const t=issueTarget;$("issueDialog").close();reopenIssue(t.plantId,t.issueId)};
$("issueCancel").onclick=()=>$("issueDialog").close();
