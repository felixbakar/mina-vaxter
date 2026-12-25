/* ───────── Dock and menu ───────── */
function renderDock(){
  const d=$("dock");
  if(view==="home"){
    if(!scope().length){d.style.display="none";return}
    d.style.display="";
    d.innerHTML=`<button class="dk" onclick="openTree()">${ICONS.tree}<span>Släktträd</span></button>
      <button class="dk main" onclick="openPlantDialog()">${ICONS.plus}<span>Ny växt</span></button>
      <button class="dk" onclick="openBackupDialog()">${ICONS.save}<span>Backup</span></button>`;
  }else if(view==="stats"){
    d.style.display="";
    d.innerHTML=`<a class="dk" href="#/" onclick="go('home');return false">${ICONS.grid}<span>Samling</span></a>
      <button class="dk main" onclick="openBulkDialog()">${ICONS.plus}<span>Logga skötsel</span></button>
      <button class="dk" onclick="openBackupDialog()">${ICONS.save}<span>Backup</span></button>`;
  }else if(view==="sale"){
    d.style.display="";
    d.innerHTML=`<a class="dk" href="#/" onclick="go('home');return false">${ICONS.grid}<span>Samling</span></a>
      <button class="dk main" onclick="openSaleDialog(null)">${ICONS.plus}<span>Sätt till salu</span></button>
      <button class="dk" onclick="openBackupDialog()">${ICONS.save}<span>Backup</span></button>`;
  }else{
    d.style.display="";
    d.innerHTML=`<a class="dk" href="#/" onclick="backToList();return false">${ICONS.grid}<span>Alla växter</span></a>
      <button class="dk main" onclick="openPhotoDialog(view)">${ICONS.camera}<span>Ny bild</span></button>
      <button class="dk" id="dkMore" aria-haspopup="true" onclick="toggleMenu(event)">${ICONS.more}<span>Mer</span></button>`;
  }
}
function renderMenu(){
  const m=$("plantMenu");
  const cp=currentPlant();
  if(!cp){m.innerHTML="";return}
  const item=(icon,label,action,cls="")=>`<button class="menu-item${cls}" onclick="closeMenu();${action}">${ic(icon)}${label}</button>`;
  const sale=cp.left?[]:isSold(cp)?[item("tag","Till salu igen","unsell(view)")]
    :isForSale(cp)?[item("check","Markera som såld","markSold(view)"),item("doc","Skriv annons","openAd(view)"),item("tag","Ändra försäljning","openSaleDialog(view)")]
    :[item("tag","Sätt till salu","openSaleDialog(view)")];
  const other=GROUPS[groupOf(cp)==="other"?"monstera":"other"].name;
  const groups=[
    ["Skötsel",[
      item("doc","Dokumentera","openDocumentationDialog(view)"),
      waterAllowed(cp)?item("water","Vattning","openWaterDialog(view)"):"",
      item("feed","Näring","openFeedDialog(view)"),
      item("pot","Planta om","openRepotDialog(view)"),
      item("bug","Problem","openIssueDialog(view)"),
      item("root","Ny rotbild","openPhotoDialog(view,true)")]],
    ["Sticklingar",[
      item("cutting","Nya sticklingar","openSplitDialog(view)"),
      item("tree","Stickling och släkt","openCuttingDialog(view)")]],
    ["Dela och sälj",[
      ...sale,
      mainPhotos(cp).length>1?item("film","Gör film","openFilmDialog(view)"):"",
      mainPhotos(cp).length>2?item("gallery","Tidslinjen som bild","shareSeries(this,view)"):"",
      `<button class="menu-item" onclick="exportPlant(view)">${ic("file")}Spara som fil</button>`]],
    ["Växten",[
      item("card","Växtkort","openInfoDialog(view)"),
      cp.left||isSold(cp)?"":item("bell","Bildpåminnelse","openRemindDialog(view)"),
      item("move",`Flytta till ${other}`,"movePlant(view)"),
      item("pencil","Byt namn","renamePlant(view)"),
      cp.left?item("restore","Tillbaka i samlingen","bringBack(view)"):item("archive","Dött eller bortskänkt","openLeftDialog(view)"),
      item("trash","Ta bort växt","deletePlant(view)"," menu-danger")]]
  ];
  m.innerHTML=groups.map(([title,items])=>`<section><h3>${title}</h3><div class="menu-grid">${items.join("")}</div></section>`).join("");
}
function toggleMenu(e){
  if(e)e.stopPropagation();
  $("plantMenu").classList.toggle("show");
}
function closeMenu(){
  const m=$("plantMenu");
  if(m)m.classList.remove("show");
}
document.addEventListener("click",e=>{
  if(!e.target.closest("#plantMenu")&&!e.target.closest("#dkMore"))closeMenu();
});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMenu()});

/* ───────── Plants and documentation ───────── */
async function renamePlant(id){
  const p=plantById(id);
  if(!p)return;
  const name=await ask({title:"Byt namn",text:"Nytt namn på växten",input:p.name,ok:"Spara"});
  if(name&&name.trim()){
    p.name=name.trim();
    await put(p);
    render();
    toast("Växtnamnet uppdaterades");
  }
}
async function deletePlant(id){
  const plant=plantById(id);
  if(!plant)return;
  const yes=await ask({title:`Ta bort ${plant.name}?`,text:"Växten flyttas till papperskorgen. Du kan återställa den i 30 dagar under Backup. Har den dött eller fått ett nytt hem? Välj det i menyn i stället, så finns bilderna kvar.",ok:"Ta bort",danger:true});
  if(!yes)return;
  plant.trashedAt=today();
  await put(plant);
  plants=plants.filter(p=>p.id!==id);
  trash.push(plant);
  if(view===id)go("home");else render();
  toast("Växten ligger i papperskorgen",{label:"Ångra",run:()=>trashRestore(id)});
}
async function deleteDocumentation(plantId,docId){
  const plant=plantById(plantId);
  if(!plant)return;
  const doc=(plant.documents||[]).find(x=>x.id===docId);
  if(!doc)return;
  const image=doc.damagePhoto?await imageBlob(docId):null;
  plant.documents=plant.documents.filter(x=>x.id!==docId);
  await put(plant);
  if(image)await dropImage(docId);
  render();
  toast("Dokumentationen togs bort",{label:"Ångra",run:()=>undoOn(plantId,p=>{p.documents.push(image?Object.assign(doc,{damagePhoto:image}):doc)},"Dokumentationen är tillbaka")});
}

/* ───────── Damaged leaf: a photo that belongs to a documentation entry only ───────── */
/* The image belongs to the documentation entry (damagePhoto), not to plant.photos, so it never
   appears in the timeline, playback, comparison, reminders or photo count. */
function docPhoto(d){return {id:d.id}}
function openDocPhoto(plantId,docId){
  const p=plantById(plantId);
  const d=p&&(p.documents||[]).find(x=>x.id===docId);
  if(!d||!d.damagePhoto)return;
  stopPlay();
  openLightbox(d.id,`Skadat blad, ${formatDate(d.date)}`);
}
let docFile=null,docPhotoRemoved=false;
let docPreviewUrl=null;
function showDocPreview(file){
  const pv=$("docPreview");
  if(docPreviewUrl)URL.revokeObjectURL(docPreviewUrl);
  docPreviewUrl=URL.createObjectURL(file);
  clearPhoto(pv);
  pv.src=docPreviewUrl;
  pv.style.display="block";
  $("docPhotoClear").style.display="";
}
function resetDocPhoto(removed){
  docFile=null;
  docPhotoRemoved=removed===true;
  if(docPreviewUrl){URL.revokeObjectURL(docPreviewUrl);docPreviewUrl=null}
  $("docFileInput").value="";
  const pv=$("docPreview");
  clearPhoto(pv);
  pv.style.display="none";
  $("docPhotoClear").style.display="none";
}
$("docFileInput").addEventListener("change",e=>{
  const f=e.target.files[0]||null;
  if(!f)return;
  docFile=f;
  showDocPreview(f);
});
$("docCamBtn").onclick=()=>openCamera("doc");
$("docPhotoClear").onclick=()=>resetDocPhoto(true);

