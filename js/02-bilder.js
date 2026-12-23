function openPlantDialog(){
  $("plantName").value="";
  $("plantIsCutting").checked=false;
  plantDialogTexts();
  $("plantDialog").showModal();
  setTimeout(()=>$("plantName").focus(),50);
}
function closePlantDialog(){$("plantDialog").close()}
async function createPlant(){
  const name=$("plantName").value.trim();
  if(!name){$("plantName").focus();return}
  const plant={id:uid(),name,createdAt:today(),photos:[],group:activeGroup};
  plants.push(plant);
  await put(plant);
  const asCutting=$("plantIsCutting").checked;
  closePlantDialog();
  go(plant.id);
  toast("Växten skapades");
  if(asCutting)openCuttingDialog(plant.id,true);
}
let editingPhotoId = null;
let deletePhotoArmed = false;


function openDocumentationDialog(id){
  activePlantId=id;
  $("docDate").value=today();
  ["docHeight","docLeaves","docShoots","docLargestLeaf","docPpfd","docHumidity","docTemperature","docNote"]
    .forEach(x=>$(x).value="");
  ["docWatered","docFertilized","docRepotted","docPruned"].forEach(x=>$(x).checked=false);
  resetDocPhoto();
  $("documentationDialog").showModal();
}

async function saveDocumentation(){
  const plant=plants.find(p=>p.id===activePlantId);
  if(!plant)return;
  const doc={
    id:uid(),
    date:$("docDate").value||today(),
    height:$("docHeight").value.trim(),
    leaves:$("docLeaves").value.trim(),
    shoots:$("docShoots").value.trim(),
    largestLeaf:$("docLargestLeaf").value.trim(),
    ppfd:$("docPpfd").value.trim(),
    humidity:$("docHumidity").value.trim(),
    temperature:$("docTemperature").value.trim(),
    watered:$("docWatered").checked,
    fertilized:$("docFertilized").checked,
    repotted:$("docRepotted").checked,
    pruned:$("docPruned").checked,
    note:$("docNote").value.trim()
  };
  if(docFile){
    const btn=$("saveDocumentation");
    btn.disabled=true;
    try{doc.damagePhoto=await resizeImage(docFile)}
    catch(e){toast("Kunde inte läsa bilden");return}
    finally{btn.disabled=false}
  }
  plant.documents=plant.documents||[];
  plant.documents.push(doc);
  await put(plant);
  $("documentationDialog").close();
  render();
  toast("Dokumentationen sparades");
}

let lightboxPlantId=null, lightboxPhotoId=null, lightboxRoot=false, lightboxTouchX=0;
function openLightbox(src,dateText,plantId=null,photoId=null,isRoot=false){
  const box=$("lightbox"); $("lightboxImg").src=src; $("lightboxDate").textContent=dateText||"";
  lightboxPlantId=plantId; lightboxPhotoId=photoId; lightboxRoot=isRoot; box.classList.toggle("single",!plantId); box.classList.add("show");
}
function lightboxPhotos(){
  const p=plants.find(x=>x.id===lightboxPlantId);
  return (p?.photos||[]).filter(x=>!!x.rootPhoto===!!lightboxRoot).sort((a,b)=>a.date.localeCompare(b.date));
}
function moveLightbox(dir){
  const arr=lightboxPhotos(), i=arr.findIndex(x=>x.id===lightboxPhotoId);
  if(i<0)return; const next=arr[i+dir]; if(!next)return;
  lightboxPhotoId=next.id; $("lightboxImg").src=next.data; $("lightboxDate").textContent=formatDate(next.date)+(lightboxRoot?" · Rotbild":"");
}
function closeLightbox(){ $("lightbox").classList.remove("show"); $("lightboxImg").removeAttribute("src"); lightboxPlantId=null; lightboxPhotoId=null; }
$("lightbox").addEventListener("click",function(e){if(e.target===this)closeLightbox()});
$("lightboxImg").addEventListener("click",e=>e.stopPropagation());
$("lightbox").querySelector(".lightbox-close").addEventListener("click",e=>{e.stopPropagation();closeLightbox()});
$("lightboxImg").addEventListener("touchstart",e=>{lightboxTouchX=e.changedTouches[0].screenX},{passive:true});
$("lightboxImg").addEventListener("touchend",e=>{const dx=e.changedTouches[0].screenX-lightboxTouchX;if(Math.abs(dx)>45)moveLightbox(dx<0?1:-1)},{passive:true});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeLightbox();if(e.key==="ArrowLeft")moveLightbox(-1);if(e.key==="ArrowRight")moveLightbox(1)});

function openPhotoDialog(id,isRoot=false){
  activePlantId=id;
  editingPhotoId=null;
  selectedFile=null;
  $("photoFile").value="";
  $("photoDate").value=today();
  $("newLeaf").checked=false;
  $("newLeafPending").checked=false;
  $("rootPhoto").checked=!!isRoot;
  $("photoNote").value="";
  $("photoDialogTitle").textContent=isRoot ? "Ny rotbild" : "Ny bild";
  deletePhotoArmed=false;
  resetDeletePhotoBtn("none");
  $("preview").style.display="none";
  $("photoDialog").showModal();
}
function editPhoto(plantId,photoId){
  const p=plants.find(x=>x.id===plantId);
  const photo=(p?.photos||[]).find(x=>x.id===photoId);
  if(!photo)return;
  activePlantId=plantId;
  editingPhotoId=photoId;
  selectedFile=null;
  $("photoFile").value="";
  $("photoDate").value=photo.date;
  $("newLeaf").checked=!!photo.newLeaf;
  $("newLeafPending").checked=!!photo.newLeafPending;
  $("rootPhoto").checked=!!photo.rootPhoto;
  $("photoNote").value=photo.note||"";
  $("preview").src=photo.data;
  $("preview").style.display="block";
  $("photoDialogTitle").textContent=photo.rootPhoto ? "Redigera rotbild" : "Redigera bild";
  deletePhotoArmed=false;
  resetDeletePhotoBtn("inline-block");
  $("deletePhotoBtn").onclick=()=>deletePhotoFromDialog(plantId,photoId);
  $("photoDialog").showModal();
}
/* Återställer även färgen från "Tryck igen", som annars låg kvar till nästa bild */
function resetDeletePhotoBtn(display){
  const b=$("deletePhotoBtn");
  b.style.display=display;
  b.style.background="";
  b.style.color="";
  b.textContent="Ta bort bild";
}
function closePhotoDialog(){
  $("photoDialog").close();
  editingPhotoId=null;
  deletePhotoArmed=false;
}
$("photoFile").addEventListener("change",e=>{
  selectedFile=e.target.files[0] || null;
  if(!selectedFile)return;
  const reader=new FileReader();
  reader.onload=()=>{$("preview").src=reader.result;$("preview").style.display="block"};
  reader.readAsDataURL(selectedFile);
});
function resizeImage(file,maxSide=1800,quality=.88){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=reject;
    reader.onload=()=>{
      const img=new Image();
      img.onload=()=>{
        const scale=Math.min(1,maxSide/Math.max(img.width,img.height));
        const canvas=document.createElement("canvas");
        canvas.width=Math.round(img.width*scale);
        canvas.height=Math.round(img.height*scale);
        canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
        resolve(canvas.toDataURL("image/jpeg",quality));
      };
      img.onerror=reject;
      img.src=reader.result;
    };
    reader.readAsDataURL(file);
  });
}
async function savePhoto(){
  const plant=plants.find(p=>p.id===activePlantId);
  if(!plant)return;
  try{
    plant.photos=plant.photos||[];
    if(editingPhotoId){
      const photo=plant.photos.find(x=>x.id===editingPhotoId);
      if(!photo)return;
      if(selectedFile) photo.data=await resizeImage(selectedFile);
      photo.date=$("photoDate").value||today();
      photo.newLeaf=$("newLeaf").checked;
      photo.newLeafPending=$("newLeafPending").checked;
      photo.rootPhoto=$("rootPhoto").checked;
      photo.note=$("photoNote").value.trim();
      await put(plant);
      closePhotoDialog();
      render();
      toast("Bilden uppdaterades");
      return;
    }
    if(!selectedFile){toast("Välj en bild först");return}
    const data=await resizeImage(selectedFile);
    plant.photos.push({
      id:uid(),
      date:$("photoDate").value||today(),
      data,
      newLeaf:$("newLeaf").checked,
      newLeafPending:$("newLeafPending").checked,
      rootPhoto:$("rootPhoto").checked,
      note:$("photoNote").value.trim()
    });
    const added=plant.photos[plant.photos.length-1];
    if(added.rootPhoto)ui.open.roots=true;else ui.sel[plant.id]=added.id;
    await put(plant);
    closePhotoDialog();
    render();
    toast("Bilden lades till");
  }catch(e){toast("Kunde inte läsa bilden")}
}
async function deletePhotoFromDialog(plantId,photoId){
  const btn=$("deletePhotoBtn");
  if(!deletePhotoArmed){
    deletePhotoArmed=true;
    btn.textContent="Tryck igen för att ta bort";
    btn.style.background="#a05b5b";
    btn.style.color="#fff";
    return;
  }

  const plant=plants.find(p=>p.id===plantId);
  if(!plant)return;

  plant.photos=(plant.photos||[]).filter(x=>x.id!==photoId);
  await put(plant);

  deletePhotoArmed=false;
  closePhotoDialog();
  render();
  toast("Bilden togs bort");
}
async function deletePhoto(plantId,photoId){
  const plant=plants.find(p=>p.id===plantId);
  if(!plant)return;
  if(!confirm("Ta bort den här bilden?"))return;
  plant.photos=plant.photos.filter(x=>x.id!==photoId);
  await put(plant);
  render();
}
