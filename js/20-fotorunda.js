/* ───────── Photo round: one shot per plant without leaving the camera ─────────
   Every shot is saved immediately with today's date. The summary at the end is where new leaves
   are marked and bad shots are removed. */
let round=null;
function photoDueRow(due){
  const names=due.map(x=>x.p.name),shown=names.slice(0,3).join(", "),more=names.length-3;
  return `<div class="due-row"><div><strong>${due.length} växter behöver ny bild</strong><span>${escapeHtml(shown)}${more>0?` och ${more} till`:""}</span></div>
    <div class="due-btns"><button class="due-btn" onclick="startRound()">Fotorunda</button><button class="due-btn ghost" onclick="togglePhotoDue()">${ui.open.photoDue?"Dölj":"En i taget"}</button></div></div>`;
}
function togglePhotoDue(){ui.open.photoDue=!ui.open.photoDue;render()}
/* Without arguments the round covers every plant with an overdue photo, oldest first */
async function startRound(ids=null){
  const list=ids||scope().map(p=>({p,i:reminderInfo(p)})).filter(x=>x.i).sort((a,b)=>b.i.days-a.i.days).map(x=>x.p.id);
  if(!list.length)return;
  round={ids:list,i:0,taken:[]};
  $("rootPhoto").checked=false;
  editingPhotoId=null;
  activePlantId=list[0];
  await openCamera("round");
}
function paintRound(){
  const on=camTarget==="round"&&!!round,p=on&&plants.find(x=>x.id===round.ids[round.i]);
  $("camRound").hidden=!on;
  $("camSkip").hidden=!on;
  $("camClose").textContent=on&&round.taken.length?"Klar":"Avbryt";
  if(p)$("camRound").innerHTML=`<strong>${escapeHtml(p.name)}</strong><span>${round.i+1} av ${round.ids.length}</span>`;
}
function nextInRound(){
  round.i++;
  while(round.i<round.ids.length&&!plants.some(p=>p.id===round.ids[round.i]))round.i++;
  if(round.i>=round.ids.length){$("cameraDialog").close();return}
  activePlantId=round.ids[round.i];
  showGhost();
  paintRound();
}
/* The camera moves on at once, and the photo is scaled and saved in the background */
function roundShot(blob){
  const plantId=round.ids[round.i],photoId=uid(),r=round;
  const entry={plantId,photoId,job:null};
  entry.job=(async()=>{
    const data=await resizeImage(blob),p=plants.find(x=>x.id===plantId);
    if(!p)throw new Error("Plant was removed during the round");
    p.photos.push({id:photoId,date:today(),data,newLeaf:false,newLeafPending:false,rootPhoto:false,note:""});
    await put(p);
    return true;
  })().catch(e=>{if(!e||!e.shown)toast("En bild kunde inte sparas");return false});
  r.taken.push(entry);
  toast("Bilden sparades");
  nextInRound();
}
async function finishRound(){
  const r=round;
  if(!r)return;
  round=null;
  const saved=[];
  for(const t of r.taken)if(await t.job)saved.push(t);
  render();
  if(!saved.length)return;
  $("roundList").innerHTML=saved.map(t=>{
    const p=plants.find(x=>x.id===t.plantId);
    return `<li class="round-row" data-plant="${t.plantId}" data-photo="${t.photoId}"><img data-pid="${t.photoId}" src="${imgSrc({id:t.photoId})}" alt="">
      <div><b>${escapeHtml(p.name)}</b><label><input type="checkbox"> Nytt blad syns</label>
      <button type="button" class="link-btn danger" onclick="dropRoundPhoto(this)">Ta bort bilden</button></div></li>`;
  }).join("");
  $("roundTitle").textContent=`${plural(saved.length,"ny bild","nya bilder")}`;
  $("roundDialog").showModal();
}
async function dropRoundPhoto(btn){
  const row=btn.closest("li"),p=plants.find(x=>x.id===row.dataset.plant);
  if(!p||btn.disabled)return;
  btn.disabled=true;
  p.photos=p.photos.filter(x=>x.id!==row.dataset.photo);
  await put(p);
  await dropImage(row.dataset.photo);
  row.remove();
  render();
  if(!$("roundList").children.length)$("roundDialog").close();
}
/* Leaf marks are saved however the summary is closed */
async function saveRound(){
  for(const row of $("roundList").querySelectorAll("li")){
    if(!row.querySelector("input").checked)continue;
    const p=plants.find(x=>x.id===row.dataset.plant),photo=p&&p.photos.find(x=>x.id===row.dataset.photo);
    if(!photo)continue;
    photo.newLeaf=true;
    await put(p);
  }
  $("roundList").innerHTML="";
  render();
}
$("camSkip").onclick=()=>{if(round)nextInRound()};
$("cameraDialog").addEventListener("close",()=>{if(round)finishRound()});
$("roundDone").onclick=()=>$("roundDialog").close();
$("roundDialog").addEventListener("close",saveRound);
$("roundDialog").addEventListener("click",e=>{if(e.target===$("roundDialog"))$("roundDialog").close()});
