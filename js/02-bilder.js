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
  /* A new plant follows the same schema as a stored one, so that it can be used before the next reload */
  const plant=normalizePlant({id:uid(),name,createdAt:today(),photos:[],documents:[],group:activeGroup});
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


/* ───────── Documentation entries: create or edit ───────── */
const DOC_TEXT={height:"docHeight",leaves:"docLeaves",shoots:"docShoots",largestLeaf:"docLargestLeaf",ppfd:"docPpfd",humidity:"docHumidity",temperature:"docTemperature",note:"docNote"};
const DOC_CHECK={watered:"docWatered",fertilized:"docFertilized",repotted:"docRepotted",pruned:"docPruned"};
let editingDocId=null;
function openDocumentationDialog(id,docId=null){
  const p=plants.find(x=>x.id===id),d=p&&docId?p.documents.find(x=>x.id===docId):null;
  if(!p||(docId&&!d))return;
  activePlantId=id;
  editingDocId=docId;
  $("docDate").max=today();
  $("docDate").value=d?d.date:today();
  for(const k in DOC_TEXT)$(DOC_TEXT[k]).value=d&&d[k]!=null?d[k]:"";
  for(const k in DOC_CHECK)$(DOC_CHECK[k]).checked=!!(d&&d[k]);
  /* Show the previous value in empty fields to make comparison easy */
  METRICS.forEach(m=>{
    const el=$(DOC_TEXT[m.key]),last=metricPoints(p,m.key).pop();
    if(el.dataset.ph===undefined)el.dataset.ph=el.placeholder;
    el.placeholder=last?`senast ${dec(last.v)}`:el.dataset.ph;
  });
  resetDocPhoto();
  if(d&&d.damagePhoto){
    showPhoto($("docPreview"),d.id);
    $("docPreview").style.display="block";
    $("docPhotoClear").style.display="";
  }
  $("docTitle").textContent=d?"Ändra dokumentation":"Ny dokumentation";
  $("docDelete").hidden=!d;
  $("saveDocumentation").textContent=d?"Spara":"Spara dokumentation";
  $("documentationDialog").showModal();
}
$("docDelete").onclick=()=>{$("documentationDialog").close();deleteDocumentation(activePlantId,editingDocId)};
async function saveDocumentation(){
  const plant=plants.find(p=>p.id===activePlantId),btn=$("saveDocumentation");
  if(!plant||btn.disabled)return;
  const old=editingDocId?plant.documents.find(x=>x.id===editingDocId):null;
  if(editingDocId&&!old)return;
  const v={date:pastDate($("docDate").value)};
  for(const k in DOC_TEXT)v[k]=$(DOC_TEXT[k]).value.trim();
  for(const k in DOC_CHECK)v[k]=$(DOC_CHECK[k]).checked;
  const problem=readingProblem(v);
  if(problem){toast(problem);return}
  const hasPhoto=docFile||(old&&old.damagePhoto&&!docPhotoRemoved);
  if(!hasPhoto&&!Object.keys(v).some(k=>k!=="date"&&v[k])){toast("Fyll i något att spara");return}
  btn.disabled=true;
  try{
    let photo=null;
    if(docFile){
      try{photo=await resizeImage(docFile)}catch(e){toast("Kunde inte läsa bilden");return}
    }
    const gone=old&&old.damagePhoto&&docPhotoRemoved&&!photo;
    const doc=old||{id:uid()};
    Object.assign(doc,v);
    delete doc.quick;
    if(photo)doc.damagePhoto=photo;else if(gone)delete doc.damagePhoto;
    if(!old){stampPlace(plant,doc);plant.documents.push(doc)}
    if(doc.watered&&plant.water)plant.water.snooze=null;
    if(doc.fertilized&&plant.feed)plant.feed.snooze=null;
    await put(plant);
    if(gone)await dropImage(doc.id);
    $("documentationDialog").close();
    render();
    toast(old?"Dokumentationen ändrades":"Dokumentationen sparades");
  }finally{btn.disabled=false}
}

/* A future date would end up in the wrong place in the timeline and break every day count */
function pastDate(v){return goodDate(v)&&v<=today()?v:today()}

/* ───────── Image viewer: swipe, pinch to zoom, double tap ───────── */
let lightboxPlantId=null, lightboxPhotoId=null, lightboxRoot=false;
let lbReturn=null;   /* the element that had focus before the viewer was opened */
const lbZoom={s:1,x:0,y:0,pts:new Map(),dist:0,mid:null,startX:0,startY:0,moved:false,lastTap:-1e9};
function openLightbox(id,dateText,plantId=null,photoId=null,isRoot=false){
  const box=$("lightbox");
  clearPhoto($("lightboxImg"));
  resetZoom();
  showPhoto($("lightboxImg"),id);
  $("lightboxDate").textContent=dateText||"";
  lightboxPlantId=plantId; lightboxPhotoId=photoId; lightboxRoot=isRoot;
  box.classList.toggle("single",!plantId);
  box.classList.add("show");
  lbReturn=document.activeElement;
  box.querySelector(".lightbox-close").focus({preventScroll:true});
  warmLightbox();
}
function lightboxPhotos(){
  const p=plants.find(x=>x.id===lightboxPlantId);
  return (p?.photos||[]).filter(x=>!!x.rootPhoto===!!lightboxRoot).sort((a,b)=>a.date.localeCompare(b.date));
}
function warmLightbox(){
  const arr=lightboxPhotos(),i=arr.findIndex(x=>x.id===lightboxPhotoId);
  if(i>=0)[i+1,i-1].forEach(k=>{if(arr[k])photoUrl(arr[k].id).catch(()=>{})});
}
function moveLightbox(dir){
  const arr=lightboxPhotos(), i=arr.findIndex(x=>x.id===lightboxPhotoId);
  if(i<0)return; const next=arr[i+dir]; if(!next)return;
  lightboxPhotoId=next.id;
  resetZoom();
  showPhoto($("lightboxImg"),next.id);
  $("lightboxDate").textContent=formatDate(next.date)+(lightboxRoot?" · Rotbild":"");
  warmLightbox();
}
function closeLightbox(){
  $("lightbox").classList.remove("show");
  clearPhoto($("lightboxImg"));
  resetZoom();
  lightboxPlantId=null; lightboxPhotoId=null;
  if(lbReturn&&lbReturn.isConnected)lbReturn.focus({preventScroll:true});
  lbReturn=null;
}
/* Shares the photo on screen, or downloads it if sharing is not available */
async function lightboxShare(){
  const id=$("lightboxImg").dataset.pid,p=plants.find(x=>imageIds(x).includes(id)),x=p&&[...p.photos,...p.documents].find(q=>q.id===id);
  if(!x)return;
  try{
    const b=await imageBlob(id),name=p.name.replace(/[^\p{L}\p{N} _-]/gu,"").trim()||"vaxt";
    if(await shareOrSave(b,`${name}-${x.date}.${b.type==="image/png"?"png":"jpg"}`,"Bilden sparades")==="tap")toast("Tryck en gång till för att dela bilden");
  }catch(e){toast("Kunde inte dela bilden")}
}
function resetZoom(){Object.assign(lbZoom,{s:1,x:0,y:0,dist:0,mid:null,moved:false});lbZoom.pts.clear();paintZoom()}
function paintZoom(){
  const img=$("lightboxImg"),z=lbZoom;
  /* Never let the image be dragged completely out of view */
  const mx=img.offsetWidth*(z.s-1)/2,my=img.offsetHeight*(z.s-1)/2;
  z.x=Math.max(-mx,Math.min(mx,z.x));z.y=Math.max(-my,Math.min(my,z.y));
  img.style.transform=z.s===1?"":`translate(${z.x}px,${z.y}px) scale(${z.s})`;
}
function zoomTo(s,cx,cy){
  const z=lbZoom,r=$("lightboxImg").getBoundingClientRect(),n=Math.max(1,Math.min(5,s));
  const dx=cx-(r.left+r.width/2),dy=cy-(r.top+r.height/2);
  z.x-=dx*(n/z.s-1);z.y-=dy*(n/z.s-1);z.s=n;
  paintZoom();
}
/* Listen on the entire viewer so that pinching works even when one finger is outside the image */
$("lightbox").addEventListener("pointerdown",e=>{
  if(e.target.closest("button"))return;
  const z=lbZoom;
  z.pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
  try{e.target.setPointerCapture(e.pointerId)}catch(_){}
  if(z.pts.size===1){z.startX=e.clientX;z.startY=e.clientY;z.moved=false}
  z.dist=0;
});
$("lightbox").addEventListener("pointermove",e=>{
  const z=lbZoom,was=z.pts.get(e.pointerId);
  if(!was)return;
  z.pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(z.pts.size===2){
    const [a,b]=[...z.pts.values()],dist=Math.hypot(a.x-b.x,a.y-b.y),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    if(z.dist){z.x+=mid.x-z.mid.x;z.y+=mid.y-z.mid.y;zoomTo(z.s*dist/z.dist,mid.x,mid.y)}
    z.dist=dist;z.mid=mid;z.moved=true;
  }else if(z.s>1){
    z.x+=e.clientX-was.x;z.y+=e.clientY-was.y;z.moved=true;paintZoom();
  }
});
function lbUp(e){
  const z=lbZoom,one=z.pts.size===1;
  if(!z.pts.delete(e.pointerId))return;
  z.dist=0;
  if(!one||e.type==="pointercancel")return;
  const dx=e.clientX-z.startX,dy=e.clientY-z.startY;
  if(z.s===1&&!z.moved&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)){moveLightbox(dx<0?1:-1);return}
  if(Math.hypot(dx,dy)<12&&!z.moved&&e.target===$("lightboxImg")){
    /* Use the time of the event, not the time the handler ran. Otherwise double taps are missed on a busy device. */
    const now=e.timeStamp;
    if(now-z.lastTap<320){z.lastTap=-1e9;if(z.s>1){resetZoom()}else zoomTo(2.5,e.clientX,e.clientY)}
    else z.lastTap=now;
  }
}
["pointerup","pointercancel"].forEach(n=>$("lightbox").addEventListener(n,lbUp));
$("lightbox").addEventListener("click",function(e){if(e.target===this&&!lbZoom.moved&&Math.hypot(e.clientX-lbZoom.startX,e.clientY-lbZoom.startY)<12)closeLightbox()});
$("lightboxImg").addEventListener("click",e=>e.stopPropagation());
$("lightboxImg").addEventListener("dragstart",e=>e.preventDefault());
$("lightbox").querySelector(".lightbox-close").addEventListener("click",e=>{e.stopPropagation();closeLightbox()});
document.addEventListener("keydown",e=>{
  if(!$("lightbox").classList.contains("show"))return;
  if(e.key==="Escape")closeLightbox();
  if(e.key==="ArrowLeft")moveLightbox(-1);
  if(e.key==="ArrowRight")moveLightbox(1);
});

/* ───────── Date from image metadata ─────────
   Reads the capture date from the EXIF data so that older photos end up in the right place in the timeline */
async function photoTakenDate(file){
  try{
    const v=new DataView(await file.slice(0,262144).arrayBuffer());
    if(v.getUint16(0)!==0xFFD8)return null;
    for(let o=2;o+10<v.byteLength;){
      const mark=v.getUint16(o),len=v.getUint16(o+2);
      if(mark===0xFFE1&&v.getUint32(o+4)===0x45786966)return exifDay(v,o+10);
      if(mark<0xFF00||mark===0xFFDA||len<2)break;
      o+=2+len;
    }
  }catch(e){}
  return null;
}
function exifDay(v,t){
  const le=v.getUint16(t)===0x4949,u16=o=>v.getUint16(t+o,le),u32=o=>v.getUint32(t+o,le);
  const find=(dir,tag)=>{
    for(let i=0,n=u16(dir);i<n;i++){const e=dir+2+i*12;if(u16(e)===tag)return e}
    return 0;
  };
  const first=u32(4),sub=find(first,0x8769);
  const e=(sub&&find(u32(sub+8),0x9003))||find(first,0x0132);
  if(!e)return null;
  let s="";
  for(let i=0,o=u32(e+8);i<10;i++)s+=String.fromCharCode(v.getUint8(t+o+i));
  const day=s.replace(/:/g,"-");
  return goodDate(day)&&day>="1990-01-01"&&day<=today()?day:null;
}

/* ───────── Adding and editing photos ───────── */
let selectedMany=[];
function setPhotoHint(t){$("photoHint").textContent=t}
function openPhotoDialog(id,isRoot=false){
  activePlantId=id;
  editingPhotoId=null;
  selectedFile=null;
  selectedMany=[];
  $("photoFile").value="";
  $("photoFile").multiple=true;
  $("photoDate").max=today();
  $("photoDate").value=today();
  $("newLeaf").checked=false;
  $("newLeafPending").checked=false;
  $("rootPhoto").checked=!!isRoot;
  $("photoPlantRow").hidden=true;
  $("photoNote").value="";
  $("photoDialogTitle").textContent=isRoot ? "Ny rotbild" : "Ny bild";
  $("savePhoto").textContent="Lägg till bild";
  setPhotoHint("Datumet hämtas från bilden om det finns, annars blir det dagens. Du kan välja flera bilder samtidigt.");
  deletePhotoArmed=false;
  resetDeletePhotoBtn("none");
  hidePreview();
  $("photoDialog").showModal();
}
function editPhoto(plantId,photoId){
  const p=plants.find(x=>x.id===plantId);
  const photo=(p?.photos||[]).find(x=>x.id===photoId);
  if(!photo)return;
  activePlantId=plantId;
  editingPhotoId=photoId;
  selectedFile=null;
  selectedMany=[];
  $("photoFile").value="";
  $("photoFile").multiple=false;
  $("photoDate").max=today();
  $("photoDate").value=photo.date;
  $("newLeaf").checked=!!photo.newLeaf;
  $("newLeafPending").checked=!!photo.newLeafPending;
  $("rootPhoto").checked=!!photo.rootPhoto;
  $("photoNote").value=photo.note||"";
  $("photoPlant").innerHTML=Object.keys(GROUPS).map(g=>`<optgroup label="${GROUPS[g].name}">${plants.filter(x=>groupOf(x)===g).map(x=>`<option value="${x.id}">${escapeHtml(x.name)}</option>`).join("")}</optgroup>`).join("");
  $("photoPlant").value=plantId;
  $("photoPlantRow").hidden=plants.length<2;
  setTurnSource(null);
  clearPhoto($("preview"));
  showPhoto($("preview"),photo.id);
  $("preview").style.display="block";
  $("turnPhoto").hidden=false;
  $("photoDialogTitle").textContent=photo.rootPhoto ? "Redigera rotbild" : "Redigera bild";
  $("savePhoto").textContent="Spara";
  setPhotoHint("Välj en ny bild bara om du vill byta ut den här.");
  deletePhotoArmed=false;
  resetDeletePhotoBtn("inline-block");
  $("deletePhotoBtn").onclick=()=>deletePhotoFromDialog(plantId,photoId);
  $("photoDialog").showModal();
}
/* Also resets the colour of the "tap again to confirm" state, which previously carried over to the next photo */
function resetDeletePhotoBtn(display){
  const b=$("deletePhotoBtn");
  b.style.display=display;
  b.style.background="";
  b.style.color="";
  b.textContent="Ta bort bild";
}
let previewUrl=null;
/* Turning always starts from the original, so that repeated taps do not reduce the quality */
let turnSource=null,turns=0;
function setTurnSource(file){turnSource=file;turns=0}
async function turnPhoto(){
  const btn=$("turnPhoto"),id=editingPhotoId;
  if(btn.disabled)return;
  btn.disabled=true;
  try{
    if(!turnSource&&id)turnSource=await imageBlob(id);
    const src=turnSource;
    if(!src)return;
    const turned=await resizeImage(src,PHOTO_SIDE,.92,(turns+1)%4);
    if(turnSource!==src||!$("photoDialog").open)return;
    turns=(turns+1)%4;
    selectedFile=turned;
    showPreview(turned);
  }catch(e){toast("Kunde inte rotera bilden")}
  finally{btn.disabled=false}
}
$("turnPhoto").onclick=turnPhoto;
function showPreview(file){
  const pv=$("preview");
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=URL.createObjectURL(file);
  clearPhoto(pv);
  pv.src=previewUrl;
  pv.style.display="block";
  $("turnPhoto").hidden=false;
}
function hidePreview(){
  setTurnSource(null);
  $("turnPhoto").hidden=true;
  if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null}
  clearPhoto($("preview"));
  $("preview").style.display="none";
}
function closePhotoDialog(){
  $("photoDialog").close();
}
$("photoDialog").addEventListener("close",()=>{
  editingPhotoId=null;
  deletePhotoArmed=false;
  selectedFile=null;
  selectedMany=[];
  hidePreview();
});
$("photoFile").addEventListener("change",async e=>{
  const files=[...e.target.files];
  if(!files.length)return;
  if(files.length>1){
    selectedMany=files;
    selectedFile=null;
    hidePreview();
    $("savePhoto").textContent=`Lägg till ${files.length} bilder`;
    setPhotoHint(`${files.length} bilder är valda. Varje bild får datumet då den togs. Saknas det används datumet nedan.`);
    return;
  }
  selectedMany=[];
  selectedFile=files[0];
  setTurnSource(selectedFile);
  showPreview(selectedFile);
  if(editingPhotoId)return;
  $("savePhoto").textContent="Lägg till bild";
  const file=selectedFile,day=await photoTakenDate(file);
  if(turnSource!==file)return;
  if(day)$("photoDate").value=day;
  setPhotoHint(day?`Bilden togs ${formatDate(day)}.`:"Bilden saknar datum, så dagens datum används. Ändra om det är fel.");
});
async function savePhoto(){
  const plant=plants.find(p=>p.id===activePlantId),btn=$("savePhoto");
  if(!plant||btn.disabled)return;
  const editing=editingPhotoId,file=selectedFile,many=selectedMany;
  if(!editing&&!file&&!many.length){toast("Välj en bild först");return}
  const label=btn.textContent;
  btn.disabled=true;
  try{
    const fields={newLeaf:$("newLeaf").checked,newLeafPending:$("newLeafPending").checked,rootPhoto:$("rootPhoto").checked,note:$("photoNote").value.trim()};
    if(editing){
      const photo=plant.photos.find(x=>x.id===editing);
      if(!photo)return;
      if(file)photo.data=await resizeImage(file);
      Object.assign(photo,fields,{date:pastDate($("photoDate").value)});
      await put(plant);
      const to=plants.find(x=>x.id===$("photoPlant").value);
      closePhotoDialog();
      if(to&&to!==plant){await movePhoto(editing,plant.id,to.id);return}
      render();
      toast("Bilden uppdaterades");
      return;
    }
    if(many.length){await saveMany(plant,many,fields,btn);return}
    const added=Object.assign({id:uid(),date:pastDate($("photoDate").value),data:await resizeImage(file)},fields);
    plant.photos.push(added);
    if(added.rootPhoto)ui.open.roots=true;else ui.sel[plant.id]=added.id;
    await put(plant);
    closePhotoDialog();
    render();
    toast("Bilden lades till");
  }catch(e){
    if(!e||!e.shown)toast("Kunde inte läsa bilden");
  }finally{
    btn.disabled=false;
    if($("photoDialog").open)btn.textContent=label;
  }
}
/* Moves a photo to another plant. Both plants are written together, so the photo can neither be lost nor doubled. */
async function movePhoto(photoId,fromId,toId,back=false){
  const from=plants.find(x=>x.id===fromId),to=plants.find(x=>x.id===toId),photo=from&&from.photos.find(x=>x.id===photoId);
  if(!photo||!to)return;
  from.photos=from.photos.filter(x=>x!==photo);
  to.photos.push(photo);
  delete ui.sel[fromId];
  await putTogether([from,to]);
  render();
  if(back){toast("Bilden är tillbaka");return}
  toast(`Bilden flyttades till ${to.name}`,{label:"Ångra",run:()=>movePhoto(photoId,toId,fromId,true)});
}
/* Saves several photos one at a time. If one fails, the photos already saved are kept. */
async function saveMany(plant,files,fields,btn){
  const fallback=pastDate($("photoDate").value);
  let done=0,failed=0;
  for(const f of files){
    btn.textContent=`Sparar ${done+failed+1} av ${files.length}`;
    let data;
    try{data=await resizeImage(f)}catch(e){failed++;continue}
    plant.photos.push(Object.assign({id:uid(),date:(await photoTakenDate(f))||fallback,data},fields,{newLeaf:false,newLeafPending:false}));
    await put(plant);
    done++;
  }
  if(fields.rootPhoto)ui.open.roots=true;else delete ui.sel[plant.id];
  closePhotoDialog();
  render();
  toast(failed?`${done} bilder lades till, ${failed} gick inte att läsa`:`${plural(done,"bild","bilder")} lades till`);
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
  const photo=plant.photos.find(x=>x.id===photoId),image=await imageBlob(photoId);
  plant.photos=plant.photos.filter(x=>x.id!==photoId);
  await put(plant);
  await dropImage(photoId);
  closePhotoDialog();
  render();
  toast("Bilden togs bort",photo&&image?{label:"Ångra",run:()=>undoOn(plantId,p=>{p.photos.push(Object.assign({},photo,{data:image}))},"Bilden är tillbaka")}:null);
}
