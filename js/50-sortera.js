/* ───────── Sorting photos in ─────────
   Photos of several plants, taken with the phone's own camera. Each one is shown large, a tap on a plant saves it there
   with the day it was taken, and the next one appears. New leaves are marked in the summary, as after a photo round. */
const SAME_SIDE=16,SAME_PART=16,SAME_LIMIT=5,SAME_FILE=2,SAME_FAR=32,SAME_MAX=40;
/* Two photos are the same when their colours differ less than SAME_LIMIT of 255 on average, and hardly any square more than
   SAME_FAR. The second is what tells two plants in front of the same wall apart. */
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
  s.seen=new Promise(resolve=>{$("sortPhoto").onload=()=>resolve(true);$("sortPhoto").onerror=()=>resolve(false)});
  s.seen.then(()=>setTimeout(()=>{if(sorting===s&&s.files[s.i]===f)$("sortPlants").inert=false},250));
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
  const had=day&&await s.seen&&here()&&await alreadyIn($("sortPhoto"),day);
  if(had&&here())$("sortNote").textContent=`Bilden finns redan på ${had.name}.`;
}
/* The colours of a photo in 16 × 16 squares, and whether two photos are the same when compared that way */
async function coloursOf(url){return squaresOf(await loadImage(url))}
function squaresOf(img){
  /* Drawn larger than the squares and averaged here, since a canvas skips pixels when it shrinks a picture a lot */
  const side=SAME_SIDE*SAME_PART,cv=document.createElement("canvas"),c=cv.getContext("2d",{willReadFrequently:true}),out=new Array(SAME_SIDE*SAME_SIDE*3).fill(0);
  cv.width=cv.height=side;
  c.imageSmoothingQuality="high";
  c.drawImage(img,0,0,side,side);
  const px=c.getImageData(0,0,side,side).data;
  for(let y=0,i=0;y<side;y++)for(let x=0;x<side;x++,i+=4){
    const at=(Math.floor(y/SAME_PART)*SAME_SIDE+Math.floor(x/SAME_PART))*3;
    for(let k=0;k<3;k++)out[at+k]+=px[i+k]/(SAME_PART*SAME_PART);
  }
  return out;
}
function sameColours(a,b,limit=SAME_LIMIT){
  let sum=0,far=0;
  a.forEach((v,i)=>{const d=Math.abs(v-b[i]);sum+=d;if(d>SAME_FAR)far++});
  return sum/a.length<limit&&far<a.length*.01;
}
/* The plant that already has this photo. Only photos from the same day are compared. ids are the photos to compare with,
   when they are not all of them, and SAME_FILE as the limit finds the same file but not another shot of the same thing. */
async function alreadyIn(img,day,ids=null,limit=SAME_LIMIT){
  const list=plants.flatMap(p=>p.photos.filter(x=>x.date===day&&(!ids||ids.has(x.id))).map(x=>({p,x}))).slice(0,SAME_MAX);
  if(!list.length)return null;
  /* By way of the size of a thumbnail, since shrinking a large photo in one step gives another result */
  const small=document.createElement("canvas"),[w,h]=sizeOf(img),k=THUMB_SIDE/Math.max(w,h),c=small.getContext("2d");
  small.width=Math.max(1,Math.round(w*k));small.height=Math.max(1,Math.round(h*k));
  c.imageSmoothingQuality="high";
  c.drawImage(img,0,0,small.width,small.height);
  const mine=squaresOf(small);
  for(const {p,x} of list){
    const other=await photoUrl(x.id,"thumb").then(coloursOf).catch(()=>null);
    if(other&&sameColours(mine,other,limit))return p;
  }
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
