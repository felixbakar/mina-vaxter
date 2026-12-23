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
    d.innerHTML=`<a class="dk" href="#/" onclick="go('home');return false">${ICONS.grid}<span>Alla växter</span></a>
      <button class="dk main" onclick="openPhotoDialog(view)">${ICONS.camera}<span>Ny bild</span></button>
      <button class="dk" id="dkMore" aria-haspopup="true" onclick="toggleMenu(event)">${ICONS.more}<span>Mer</span></button>`;
  }
}
function renderMenu(){
  const m=$("plantMenu");
  const cp=currentPlant();
  if(!cp){m.innerHTML="";return}
  const saleItems=isSold(cp)
    ? `<button class="menu-item" onclick="closeMenu();unsell(view)">Till salu igen</button>`
    : isForSale(cp)
      ? `<button class="menu-item" onclick="closeMenu();markSold(view)">Markera som såld</button>
    <button class="menu-item" onclick="closeMenu();openSaleDialog(view)">Ändra försäljning</button>`
      : `<button class="menu-item" onclick="closeMenu();openSaleDialog(view)">Sätt till salu</button>`;
  m.innerHTML=`<button class="menu-item" onclick="closeMenu();openDocumentationDialog(view)">Dokumentera</button>
    ${waterAllowed(cp)?`<button class="menu-item" onclick="closeMenu();openWaterDialog(view)">Vattning</button>`:""}
    <button class="menu-item" onclick="closeMenu();openPhotoDialog(view,true)">Lägg till rotbild</button>
    <button class="menu-item" onclick="closeMenu();openInfoDialog(view)">Växtkort</button>
    <button class="menu-item" onclick="closeMenu();openFeedDialog(view)">Näring</button>
    ${mainPhotos(cp).length>1?`<button class="menu-item" onclick="closeMenu();openFilmDialog(view)">Gör film av tidslinjen</button>`:""}
    <button class="menu-item" onclick="closeMenu();openSplitDialog(view)">Nya sticklingar härifrån</button>
    <button class="menu-item" onclick="closeMenu();openCuttingDialog(view)">Stickling och släkt</button>
    ${saleItems}
    <button class="menu-item" onclick="closeMenu();$('profile').scrollIntoView({behavior:'smooth'})">Växtprofil</button>
    <button class="menu-item" onclick="closeMenu();toggleRemind(view)">${cp.remind===false?"Slå på påminnelse":"Stäng av påminnelse"}</button>
    <button class="menu-item" onclick="closeMenu();movePlant(view)">Flytta till ${GROUPS[groupOf(cp)==="other"?"monstera":"other"].name}</button>
    <button class="menu-item" onclick="closeMenu();renamePlant(view)">Byt namn</button>
    <button class="menu-item menu-danger" onclick="closeMenu();deletePlant(view)">Ta bort växt</button>`;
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
  const p=plants.find(x=>x.id===id);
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
  const plant=plants.find(p=>p.id===id);
  if(!plant)return;
  const yes=await ask({title:`Ta bort ${plant.name}?`,text:"Växten flyttas till papperskorgen. Du kan återställa den i 30 dagar under Backup.",ok:"Ta bort",danger:true});
  if(!yes)return;
  plant.trashedAt=today();
  await put(plant);
  plants=plants.filter(p=>p.id!==id);
  trash.push(plant);
  if(view===id)go("home");else render();
  toast("Växten ligger i papperskorgen");
}
async function deleteDocumentation(plantId,docId){
  const plant=plants.find(p=>p.id===plantId);
  if(!plant)return;
  const doc=(plant.documents||[]).find(x=>x.id===docId);
  const yes=await ask({title:"Ta bort dokumentationen?",text:doc&&doc.damagePhoto?"Posten och bilden av det skadade bladet försvinner från växtens logg.":"Posten försvinner från växtens logg.",ok:"Ta bort",danger:true});
  if(!yes)return;
  plant.documents=(plant.documents||[]).filter(x=>x.id!==docId);
  await put(plant);
  if(doc&&doc.damagePhoto)await dropImage(docId);
  render();
  toast("Dokumentationen togs bort");
}

/* ───────── Damaged leaf: a photo that belongs to a documentation entry only ───────── */
/* The image belongs to the documentation entry (damagePhoto), not to plant.photos, so it never
   appears in the timeline, playback, comparison, reminders or photo count. */
function docPhoto(d){return {id:d.id}}
function openDocPhoto(plantId,docId){
  const p=plants.find(x=>x.id===plantId);
  const d=p&&(p.documents||[]).find(x=>x.id===docId);
  if(!d||!d.damagePhoto)return;
  stopPlay();
  openLightbox(d.id,formatDate(d.date)+" · Skadat blad");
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

