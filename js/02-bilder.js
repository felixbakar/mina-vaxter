function openPlantDialog(){
  $("plantName").value="";
  $("plantIsCutting").checked=false;
  plantDialogTexts();
  $("plantDialog").showModal();
  setTimeout(()=>$("plantName").focus(),50);
}
function closePlantDialog(){$("plantDialog").close()}
/* A new plant follows the same schema as a stored one, so that it can be used before the next reload */
async function addPlant(name){
  const plant=normalizePlant({id:uid(),name,createdAt:today(),photos:[],documents:[],group:activeGroup});
  plants.push(plant);
  await put(plant);
  return plant;
}
async function createPlant(){
  const name=$("plantName").value.trim();
  if(!name){$("plantName").focus();return}
  const plant=await addPlant(name);
  const asCutting=$("plantIsCutting").checked;
  closePlantDialog();
  go(plant.id);
  toast("Växten skapades");
  if(asCutting)openCuttingDialog(plant.id,true);
}
let editingPhotoId = null;
let deletePhotoArmed = false;


/* ───────── Documentation entries: create or edit ───────── */
const DOC_TEXT={height:"docHeight",leaves:"docLeaves",shoots:"docShoots",largestLeaf:"docLargestLeaf",lost:"docLost",white:"docWhite",ppfd:"docPpfd",humidity:"docHumidity",temperature:"docTemperature",note:"docNote"};
const DOC_CHECK={watered:"docWatered",fertilized:"docFertilized",repotted:"docRepotted",pruned:"docPruned",cleaned:"docCleaned",turned:"docTurned"};
let editingDocId=null;
function openDocumentationDialog(id,docId=null){
  const p=plantById(id),d=p&&docId?p.documents.find(x=>x.id===docId):null;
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
  sheetFor("documentationDialog",p);
  $("docDelete").hidden=!d;
  $("saveDocumentation").textContent=d?"Spara":"Spara dokumentation";
  $("documentationDialog").showModal();
}
$("docDelete").onclick=()=>{$("documentationDialog").close();deleteDocumentation(activePlantId,editingDocId)};
async function saveDocumentation(){
  const plant=plantById(activePlantId);
  if(!plant)return;
  const old=editingDocId?plant.documents.find(x=>x.id===editingDocId):null;
  if(editingDocId&&!old)return;
  const v={date:pastDate($("docDate").value)};
  for(const k in DOC_TEXT)v[k]=$(DOC_TEXT[k]).value.trim();
  for(const k in DOC_CHECK)v[k]=$(DOC_CHECK[k]).checked;
  const problem=readingProblem(v);
  if(problem){toast(problem);return}
  const hasPhoto=docFile||(old&&old.damagePhoto&&!docPhotoRemoved);
  if(!hasPhoto&&!Object.keys(v).some(k=>k!=="date"&&v[k])){toast("Fyll i något att spara");return}
  let photo=null;
  if(docFile){
    try{photo=await resizeImage(docFile)}catch(e){toast("Kunde inte läsa bilden");return}
  }
  const gone=old&&old.damagePhoto&&docPhotoRemoved&&!photo;
  const doc=old||{id:uid()};
  Object.assign(doc,v);
  delete doc.quick;
  if(!doc.repotted)delete doc.pot;
  if(photo)doc.damagePhoto=photo;else if(gone)delete doc.damagePhoto;
  if(!old){stampPlace(plant,doc);plant.documents.push(doc)}
  if(doc.watered&&plant.water)plant.water.snooze=null;
  if(doc.fertilized&&plant.feed)plant.feed.snooze=null;
  await put(plant);
  if(gone)await dropImage(doc.id);
  $("documentationDialog").close();
  render();
  toast(old?"Dokumentationen ändrades":"Dokumentationen sparades");
}

/* A future date would end up in the wrong place in the timeline and break every day count */
function pastDate(v){return goodDate(v)&&v<=today()?v:today()}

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
function openPhotoDialog(id,isRoot=false,issueId=null){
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
  $("closeUp").checked=!!issueId;
  paintPhotoIssue(plantById(id),issueId);
  $("photoPlantRow").hidden=true;
  $("photoNote").value="";
  $("photoDialogTitle").textContent=isRoot ? "Ny rotbild" : "Ny bild";
  sheetFor("photoDialog",plantById(id));
  $("pickHint").textContent="En eller flera";
  $("savePhoto").textContent="Lägg till bild";
  setPhotoHint("Datumet hämtas från bilden om det finns, annars blir det dagens.");
  deletePhotoArmed=false;
  resetDeletePhotoBtn("none");
  hidePreview();
  $("photoDialog").showModal();
}
function editPhoto(plantId,photoId){
  const p=plantById(plantId);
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
  $("closeUp").checked=!!photo.closeUp;
  paintPhotoIssue(p,photo.issue);
  $("photoNote").value=photo.note||"";
  $("photoPlant").innerHTML=Object.keys(GROUPS).map(g=>`<optgroup label="${GROUPS[g].name}">${plants.filter(x=>groupOf(x)===g).map(x=>`<option value="${x.id}">${escapeHtml(x.name)}</option>`).join("")}</optgroup>`).join("");
  $("photoPlant").value=plantId;
  $("photoPlantRow").hidden=plants.length<2;
  setTurnSource(null);
  clearPhoto($("preview"));
  showPhoto($("preview"),photo.id);
  previewShown(true);
  $("photoDialogTitle").textContent=photo.rootPhoto ? "Redigera rotbild" : "Redigera bild";
  sheetFor("photoDialog",p);
  $("savePhoto").textContent="Spara";
  setPhotoHint("Ta eller välj en ny bild bara om du vill byta ut den här.");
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
  previewShown(true);
}
/* With a photo in place, the two large buttons shrink to a row for replacing it */
function previewShown(on){
  $("preview").style.display=on?"block":"none";
  $("photoBox").hidden=$("turnPhoto").hidden=!on;
  $("fitPhoto").hidden=!on||!photoBefore($("photoDate").value||today());
  $("photoPick").classList.toggle("small",on);
}
function hidePreview(){
  setTurnSource(null);
  if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null}
  clearPhoto($("preview"));
  previewShown(false);
}
function closePhotoDialog(){
  $("photoDialog").close();
}
$("photoDialog").addEventListener("close",()=>{
  if($("photoDialog").open)return;   /* the event arrives late, and the dialog may already show another photo */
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
  const hint=day?`Bilden togs ${formatDate(day)}.`:"Bilden saknar datum, så dagens datum används. Ändra om det är fel.";
  setPhotoHint(hint);
  const had=day&&await loadImage(previewUrl).then(img=>alreadyIn(img,day)).catch(()=>null);
  if(had&&turnSource===file)setPhotoHint(`${hint} Den finns redan på ${had.name}.`);
});
async function savePhoto(){
  const plant=plantById(activePlantId),btn=$("savePhoto");
  if(!plant)return;
  const editing=editingPhotoId,file=selectedFile,many=selectedMany;
  if(!editing&&!file&&!many.length){toast("Välj en bild först");return}
  const label=btn.textContent;
  try{
    const fields={newLeaf:$("newLeaf").checked,newLeafPending:$("newLeafPending").checked,rootPhoto:$("rootPhoto").checked,closeUp:$("closeUp").checked,issue:$("photoIssue").value||undefined,note:$("photoNote").value.trim()};
    if(editing){
      const photo=plant.photos.find(x=>x.id===editing);
      if(!photo)return;
      const newLeaf=fields.newLeaf&&!photo.newLeaf;
      if(file){photo.data=await resizeImage(file);forgetFit(plant.id,photo.id)}
      Object.assign(photo,fields,{date:pastDate($("photoDate").value)});
      await put(plant);
      const to=plantById($("photoPlant").value);
      closePhotoDialog();
      if(to&&to!==plant){await movePhotos([editing],plant.id,to.id);return}
      render();
      if(!newLeaf||!leafToast(plant))toast("Bilden uppdaterades");
      return;
    }
    if(many.length){await saveMany(plant,many,fields,btn);return}
    const added=Object.assign({id:uid(),date:pastDate($("photoDate").value),data:await resizeImage(file)},fields);
    plant.photos.push(added);
    if(added.rootPhoto)ui.open.roots=true;else ui.sel[plant.id]=added.id;
    await put(plant);
    closePhotoDialog();
    render();
    if(!added.newLeaf||!leafToast(plant))toast("Bilden lades till");
  }catch(e){
    if(!e||!e.shown)toast("Kunde inte läsa bilden");
  }finally{if($("photoDialog").open)btn.textContent=label}
}
/* A new leaf is what the app is about, so it gets a message of its own */
function leafToast(p){
  const n=plantPhotos(p).filter(x=>x.newLeaf).length;
  if(n)toast(n===1?`Första nya bladet på ${p.name}`:`Nytt blad! Nummer ${n} på ${p.name}`,null,groupOf(p)==="other"?sproutmark():leafmark());
  return !!n;
}
/* Moves photos to another plant. Both plants are written together, so no photo can be lost or doubled. */
async function movePhotos(ids,fromId,toId,back=false){
  const from=plantById(fromId),to=plantById(toId),moving=from?from.photos.filter(x=>ids.includes(x.id)):[];
  if(!moving.length||!to)return;
  from.photos=from.photos.filter(x=>!moving.includes(x));
  to.photos.push(...moving);
  delete ui.sel[fromId];
  await putTogether([from,to]);
  render();
  const one=moving.length===1,what=one?"Bilden":`${moving.length} bilder`;
  if(back){toast(`${what} är tillbaka`);return}
  toast(`${what} flyttades till ${to.name}`,{label:"Ångra",run:()=>movePhotos(ids,toId,fromId,true)});
}
/* The images are kept in memory for as long as the deletion can be undone */
async function deletePhotos(plantId,ids){
  const plant=plantById(plantId),gone=plant?plant.photos.filter(x=>ids.includes(x.id)):[];
  if(!gone.length)return;
  const images=await Promise.all(gone.map(x=>imageBlob(x.id))),what=gone.length===1?"Bilden":`${gone.length} bilder`;
  plant.photos=plant.photos.filter(x=>!gone.includes(x));
  await put(plant);
  for(const x of gone)await dropImage(x.id);
  render();
  toast(`${what} togs bort`,images.some(Boolean)?{label:"Ångra",run:()=>undoOn(plantId,p=>{
    gone.forEach((x,i)=>{if(images[i])p.photos.push(Object.assign({},x,{data:images[i]}))});
  },`${what} är tillbaka`)}:null);
}
/* Saves several photos one at a time. If one fails, the photos already saved are kept. A photo that the plant has had
   since before is left out, which happens when the same photos are chosen again in the phone. */
async function saveMany(plant,files,fields,btn){
  const fallback=pastDate($("photoDate").value),letGo=keepScreenOn(),before=new Set(plant.photos.map(x=>x.id));
  let done=0,failed=0,had=0;
  try{
    for(const f of files){
      btn.textContent=`Sparar ${done+failed+had+1} av ${files.length}`;
      let data;
      try{data=await resizeImage(f)}catch(e){failed++;continue}
      const day=await photoTakenDate(f);
      if(day&&await hasPhoto(data,day,before)){had++;continue}
      plant.photos.push(Object.assign({id:uid(),date:day||fallback,data},fields,{newLeaf:false,newLeafPending:false}));
      await put(plant);
      done++;
    }
  }catch(e){
    if(!e||!e.shown||!done)throw e;
    /* The form is closed, since saving again would add the first photos twice */
    closePhotoDialog();
    render();
    savedPartly(`${done} av ${files.length} bilder lades till.`,e);
    return;
  }finally{letGo()}
  if(fields.rootPhoto)ui.open.roots=true;else delete ui.sel[plant.id];
  closePhotoDialog();
  render();
  toast([`${plural(done,"bild","bilder")} lades till`,had?`${had} fanns redan`:"",failed?`${failed} gick inte att läsa`:""].filter(Boolean).join(", "));
}
async function hasPhoto(blob,day,ids){
  const url=URL.createObjectURL(blob);
  try{return !!await alreadyIn(await loadImage(url),day,ids,SAME_FILE)}
  catch(e){return false}
  finally{URL.revokeObjectURL(url)}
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
  await deletePhotos(plantId,[photoId]);
  closePhotoDialog();
}
