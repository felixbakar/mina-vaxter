/* ───────── Sorting photos in ─────────
   Photos of several plants, taken with the phone's own camera. Each one is shown large, a tap on a plant saves it there
   with the day it was taken, and the next one appears. New leaves are marked in the summary, as after a photo round. */
const SAME_SIDE=16,SAME_LIMIT=5,SAME_MAX=40;   /* two photos are the same when their brightness differs less than SAME_LIMIT of 255 */
let sorting=null;   /* {files, i, url, day, typed, added: [{i, plantId, photoId, job}], queue, failed, letGo} */
function openSorter(files){
  if(!files.length)return;
  sorting={files,i:0,url:"",day:null,typed:"",added:[],queue:Promise.resolve(),letGo:keepScreenOn()};
  $("sortDate").max=today();
  showSorted();
  $("sortDialog").showModal();
}
/* The plants of the open collection come first. The number says how many photos a plant has been given this time. */
function paintSortPlants(){
  const alive=plants.filter(p=>!isGone(p)).sort(byOwnOrder),given=id=>sorting.added.filter(a=>a.plantId===id).length;
  $("sortPlants").innerHTML=[activeGroup,...Object.keys(GROUPS).filter(g=>g!==activeGroup)].flatMap(g=>alive.filter(p=>groupOf(p)===g)).map(p=>{
    const n=given(p.id);
    return `<button type="button" data-id="${p.id}"${n?` aria-label="${escapeHtml(p.name)}, har fått ${plural(n,"bild","bilder")}"`:""}><span class="prow-pic">${plantPic(p)}</span>${n?`<i>${n}</i>`:""}<b>${escapeHtml(p.name)}</b></button>`;
  }).join("")+`<button type="button" class="new"><span class="prow-pic"><span class="no-pic">${ICONS.plus}</span></span><b>Ny växt</b></button>`;
}
/* A plant that the app does not have yet */
async function sortToNew(){
  const s=sorting,at=s.i,name=(await ask({title:"Ny växt",text:"Ge växten ett namn, så läggs bilden där.",input:"",ok:"Skapa"})||"").trim();
  if(!name||sorting!==s||s.i!==at)return;
  sortTo((await addPlant(name)).id);
}
function showSorted(){
  const s=sorting,f=s.files[s.i];
  if(!f){$("sortDialog").close();return}
  if(s.url)URL.revokeObjectURL(s.url);
  s.url=URL.createObjectURL(f);
  s.typed="";
  s.day=photoTakenDate(f);
  /* The plants cannot be tapped until the photo is on the screen, or a double tap would sort a photo nobody has seen */
  $("sortPlants").inert=true;
  $("sortPhoto").onload=$("sortPhoto").onerror=()=>setTimeout(()=>{if(sorting===s&&s.files[s.i]===f)$("sortPlants").inert=false},250);
  $("sortPhoto").src=s.url;
  $("sortCount").textContent=`Bild ${s.i+1} av ${s.files.length}`;
  $("sortBack").disabled=!s.i;
  $("sortNote").textContent="";
  paintSortPlants();
  describeSorted(s,f).catch(()=>{});
}
/* The day of the photo, and whether the app already has it. Both take a moment, and the user may already have moved on. */
async function describeSorted(s,f){
  const here=()=>sorting===s&&s.files[s.i]===f,day=await s.day;
  if(!here())return;
  $("sortDate").value=day||today();
  if(!day)$("sortNote").textContent="Bilden saknar datum. Ändra det om den är äldre.";
  const had=day&&await alreadyIn(f,day);
  if(had&&here())$("sortNote").textContent=`Bilden finns redan på ${had.name}.`;
}
/* The brightness of a photo in 16 × 16 squares, and whether two photos are the same when compared that way */
async function brightnessOf(url){
  const cv=document.createElement("canvas"),c=cv.getContext("2d",{willReadFrequently:true});
  cv.width=cv.height=SAME_SIDE;
  c.imageSmoothingQuality="high";
  c.drawImage(await loadImage(url),0,0,SAME_SIDE,SAME_SIDE);
  const px=c.getImageData(0,0,SAME_SIDE,SAME_SIDE).data;
  return Array.from({length:SAME_SIDE*SAME_SIDE},(_,i)=>px[i*4]*.3+px[i*4+1]*.59+px[i*4+2]*.11);
}
function sameBrightness(a,b){return a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length<SAME_LIMIT}
/* The plant that already has this photo. Only photos from the same day are compared. */
async function alreadyIn(file,day){
  const list=plants.flatMap(p=>p.photos.filter(x=>x.date===day).map(x=>({p,x}))).slice(0,SAME_MAX);
  if(!list.length)return null;
  const thumb=URL.createObjectURL(await resizeImage(file,THUMB_SIDE));
  try{
    const mine=await brightnessOf(thumb);
    for(const {p,x} of list){
      const other=await photoUrl(x.id,"thumb").then(brightnessOf).catch(()=>null);
      if(other&&sameBrightness(mine,other))return p;
    }
  }finally{URL.revokeObjectURL(thumb)}
  return null;
}
/* The next photo is shown at once. Saving goes on behind it, one photo at a time. */
function sortTo(plantId){
  const s=sorting,file=s.files[s.i],day=s.typed||s.day,entry={i:s.i,plantId,photoId:uid()};
  entry.job=s.queue.then(async()=>{
    if(s.failed)return false;
    const data=await resizeImage(file),p=plantById(plantId);
    if(!p)return false;
    p.photos.push({id:entry.photoId,date:pastDate(await day),data,newLeaf:false,newLeafPending:false,rootPhoto:false,note:""});
    await put(p);
    return true;
  }).catch(e=>{
    if(e&&e.shown){   /* the phone is full, so the rest would fail as well */
      s.failed=e;
      if(sorting===s)$("sortDialog").close();
    }
    return false;
  });
  s.queue=entry.job;
  s.added.push(entry);
  s.i++;
  showSorted();
}
/* Back to the photo before, which is taken away from the plant if it was given to one */
function sortBack(){
  const s=sorting;
  if(!s.i)return;
  s.i--;
  const last=s.added[s.added.length-1];
  if(last&&last.i===s.i){
    s.added.pop();
    s.queue=s.queue.then(async()=>{
      const p=plantById(last.plantId);
      if(!await last.job||!p)return;
      p.photos=p.photos.filter(x=>x.id!==last.photoId);
      await put(p);
      await dropImage(last.photoId);
    }).catch(()=>{});
  }
  showSorted();
}
async function finishSorting(){
  const s=sorting;
  if(!s)return;
  sorting=null;
  URL.revokeObjectURL(s.url);
  $("sortPhoto").removeAttribute("src");
  if(s.added.length&&!s.failed)toast("Sparar bilderna");
  await s.queue;
  s.letGo();
  const saved=[];
  for(const a of s.added)if(await a.job)saved.push(a);
  hideToast();
  render();
  if(saved.length)showTaken(saved);
  const lost=s.added.length-saved.length;
  if(s.failed)savedPartly(`${saved.length} av ${s.files.length} bilder lades in.`,s.failed);
  else if(lost)toast(`${plural(lost,"bild","bilder")} gick inte att läsa`);
}
function pickSortFiles(){$("sortFiles").click()}
$("sortFiles").onchange=()=>{const files=[...$("sortFiles").files];$("sortFiles").value="";openSorter(files)};
$("sortPlants").onclick=e=>{const b=e.target.closest("button");if(b)b.dataset.id?sortTo(b.dataset.id):sortToNew()};
$("sortDate").onchange=()=>{if(sorting)sorting.typed=$("sortDate").value};
$("sortSkip").onclick=()=>{sorting.i++;showSorted()};
$("sortBack").onclick=sortBack;
$("sortDone").onclick=()=>dismissSheet($("sortDialog"));
$("sortDialog").addEventListener("close",e=>{if(e.target===$("sortDialog")&&!$("sortDialog").open)finishSorting()});
