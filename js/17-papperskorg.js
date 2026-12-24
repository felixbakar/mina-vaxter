/* ───────── Trash: deleted plants can be restored for 30 days ───────── */
const TRASH_DAYS=30;
async function eraseForever(id){
  await remove(id);
  trash=trash.filter(p=>p.id!==id);
  for(const kid of plants.filter(p=>p.parentId===id)){kid.parentId=null;await put(kid)}
}
async function emptyOldTrash(){
  for(const p of trash.filter(x=>daysBetween(x.trashedAt,today())>=TRASH_DAYS))await eraseForever(p.id);
}
function renderTrash(){
  $("trashList").innerHTML=trash.length
    ?trash.slice().sort((a,b)=>b.trashedAt.localeCompare(a.trashedAt)).map(p=>{
      const left=TRASH_DAYS-daysBetween(p.trashedAt,today());
      return `<li class="sold-row"><span class="prow-pic">${plantPic(p)}</span><div><b>${escapeHtml(p.name)}</b><span>${plural((p.photos||[]).length,"bild","bilder")}, raderas om ${plural(left,"dag","dagar")}</span>
        <button class="link-btn danger" onclick="trashErase('${p.id}')">Radera nu</button></div><button class="due-btn" onclick="trashRestore('${p.id}')">Återställ</button></li>`;
    }).join("")
    :'<li class="tree-note">Papperskorgen är tom.</li>';
  $("trashCount").textContent=trash.length?`${plural(trash.length,"växt","växter")} kan återställas`:"Tom";
}
async function trashRestore(id){
  const p=trash.find(x=>x.id===id);
  if(!p)return;
  delete p.trashedAt;
  await put(p);
  await loadPlants();
  renderTrash();
  render();
  toast(`${p.name} är tillbaka`);
}
async function trashErase(id){
  const p=trash.find(x=>x.id===id);
  if(!p)return;
  if(!(await ask({title:`Radera ${p.name}?`,text:"Alla bilder och all dokumentation försvinner. Det går inte att ångra.",ok:"Radera",danger:true})))return;
  try{await eraseForever(id)}catch(e){toast("Kunde inte radera växten");return}
  renderTrash();
  toast("Växten raderades");
}
$("openTrash").onclick=()=>{renderTrash();$("trashDialog").showModal()};
$("trashClose").onclick=()=>$("trashDialog").close();
$("trashDialog").addEventListener("click",e=>{if(e.target===$("trashDialog"))$("trashDialog").close()});
