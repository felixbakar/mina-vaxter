/* ───────── A steady timeline ─────────
   Every photo is fitted to the one before, so that the plant stays in place while the days go by. The photos
   themselves are not changed: only how they are placed when the timeline is played, compared, shared or made into a film.

   The result is kept in the META store under "fits", {plantId: {ratio, list: [[photoId, previousId, z, r, x, y]]}},
   where the numbers are those of 34-passa-in.js in a frame with the shape of the first photo. A photo that could not
   be placed, or that has another shape, is stored as it is. */
const STEADY_KEY="mina-vaxter-stilla",STEADY_WIDTH=360,STEADY_ZOOM=1.2;
let fitStore=null,steadyOn=lsGet(STEADY_KEY)==="1",steadyRun=0;
async function loadFits(){
  if(!fitStore){const v=await metaGet("fits");fitStore=isObject(v)?v:{}}
  return fitStore;
}
async function forgetAllFits(){
  fitStore={};
  await metaPut("fits",fitStore);
}
/* The entries that still hold: the same photos in the same order from the start */
function validFits(p){
  const have=fitStore&&fitStore[p.id],photos=mainPhotos(p),list=[];
  if(have&&Array.isArray(have.list))for(let i=0;i<photos.length;i++){
    const e=have.list[i];
    if(!Array.isArray(e)||e[0]!==photos[i].id||e[1]!==(i?photos[i-1].id:""))break;
    list.push(e);
  }
  return {ratio:have&&have.ratio||0,list,complete:list.length===photos.length&&list.length>0};
}
const fitOf=e=>({z:e[2],r:e[3],x:e[4],y:e[5]});
/* Places the photos that have no valid entry yet. each(done, all) is called along the way. */
async function makeFits(p,alive=()=>true,each=()=>{}){
  await loadFits();
  const photos=mainPhotos(p),have=validFits(p),list=have.list.slice();
  if(have.complete)return have;
  const pic=async x=>loadImage(await photoUrl(x.id,"thumb"));
  let ratio=have.ratio,before=null;
  const frame=(img,t)=>{
    const cv=document.createElement("canvas");
    cv.width=STEADY_WIDTH;cv.height=Math.round(STEADY_WIDTH/ratio);
    drawFit(cv.getContext("2d"),cv.width,cv.height,img,t);
    return cv;
  };
  if(!list.length){
    const img=await pic(photos[0]),[w,h]=sizeOf(img);
    ratio=w/h;
    before=frame(img,FIT_START);
    list.push([photos[0].id,"",1,0,0,0]);
  }else before=frame(await pic(photos[list.length-1]),fitOf(list[list.length-1]));
  for(let i=list.length;i<photos.length&&alive();i++){
    each(i+1,photos.length);
    await new Promise(r=>setTimeout(r,20));   /* the page stays responsive between the photos */
    const img=await pic(photos[i]).catch(()=>null),[w,h]=img?sizeOf(img):[0,1];
    const found=img&&Math.abs(w/h/ratio-1)<.02?matchPhotos(before,img):null,t=found?tamed(found):FIT_START;
    list.push([photos[i].id,photos[i-1].id,...[t.z,t.r,t.x,t.y].map(v=>Math.round(v*1e4)/1e4)]);
    if(img)before=frame(img,t);
  }
  if(!plantById(p.id))return {ratio,list,complete:false};
  for(const id in fitStore)if(!plantById(id)&&!trash.some(x=>x.id===id))delete fitStore[id];
  fitStore[p.id]={ratio,list};
  await metaPut("fits",fitStore);
  return validFits(p);
}
/* A photo that has been replaced has to be placed again, and so do those after it */
function forgetFit(plantId,photoId){
  loadFits().then(()=>{
    const have=fitStore[plantId],at=have?have.list.findIndex(e=>e[0]===photoId):-1;
    if(at<0)return;
    have.list=have.list.slice(0,at);
    return metaPut("fits",fitStore);
  }).catch(()=>{});
}
/* From the frame of the first photo to a box of another shape. zoom enlarges everything equally, so that moved photos
   reach the edges of the box. More than STEADY_ZOOM is not used, since too much of the plant would be lost. ids are the
   photos that are shown together, when they are not all of them. */
function fitsInBox(fits,W,H,ids){
  const list=ids?fits.list.filter(e=>ids.includes(e[0])):fits.list;
  const wide=Math.max(W,H*fits.ratio),high=wide/fits.ratio,ts=list.map(fitOf);
  const covers=(t,s)=>[[-1,-1],[1,-1],[-1,1],[1,1]].every(([a,b])=>{
    const dx=a*W/2-s*t.x*wide,dy=b*H/2-s*t.y*wide,c=Math.cos(t.r),n=Math.sin(t.r),k=s*t.z;
    return Math.abs(dx*c+dy*n)/k<=wide/2+.5&&Math.abs(dy*c-dx*n)/k<=high/2+.5;
  });
  let zoom=1;
  while(zoom<STEADY_ZOOM&&!ts.every(t=>covers(t,zoom)))zoom+=.01;
  return new Map(list.map((e,i)=>[e[0],{z:ts[i].z*zoom,r:ts[i].r,x:ts[i].x*zoom*wide/W,y:ts[i].y*zoom*wide/W}]));
}

/* The same for pictures that are drawn. Without a steady timeline there are no places, and each photo fills its box. */
async function steadyPlaces(p,W,H,ids){return steadyOn?fitsInBox(await makeFits(p),W,H,ids):new Map()}

/* ── In the timeline, and in the comparison of two photos ── */
function steadyButton(p){
  return `<button class="steady" id="steadyBtn" aria-pressed="${steadyOn}" aria-label="Håll växten stilla" title="Håll växten stilla" onclick="toggleSteady()">${ic("still")}</button>`;
}
/* Places photos in a box on the page: shown is [[image, photoId]]. Does nothing until the fits have been made.
   Edges that a moved photo does not reach show the thumbnail of the same photo, which lies unmoved behind it. */
function placeIn(box,p,shown,ids){
  const fits=steadyOn&&fitStore?validFits(p):null,W=box.clientWidth;
  const places=fits&&fits.list.length&&W?fitsInBox(fits,W,box.clientHeight,ids):new Map();
  shown.forEach(([img,id])=>{
    const t=places.get(id),behind=img.parentElement.style;
    if(!t)behind.backgroundImage="";
    else photoUrl(id,"thumb").then(u=>{if(img.dataset.pid===id&&img.style.transform)behind.backgroundImage=`url("${u}")`}).catch(()=>{});
    img.style.transform=t?`translate(${(t.x*W).toFixed(1)}px,${(t.y*W).toFixed(1)}px) rotate(${t.r.toFixed(4)}rad) scale(${t.z.toFixed(4)})`:"";
  });
}
function placeHero(p,photoId){
  if($("heroImg")&&$("hero"))placeIn($("hero"),p,[[$("heroImg"),photoId]]);
}
function placeCompare(){
  const p=currentPlant(),c=p&&ui.cmp[p.id];
  if(c&&$("cmpBox"))placeIn($("cmpBox"),p,[[$("cmpA"),c.a],[$("cmpB"),c.b]],[c.a,c.b]);
}
function placeShown(){
  const p=currentPlant();
  if(p&&mainPhotos(p).length)placeHero(p,mainPhotos(p)[frameState(p).i].id);
  placeCompare();
}
async function steadyPlant(p,tell){
  const run=++steadyRun,alive=()=>run===steadyRun&&steadyOn&&currentPlant()===p;
  await loadFits();
  if(!validFits(p).complete){
    const btn=$("steadyBtn");
    if(btn)btn.classList.add("busy");
    try{
      const fits=await makeFits(p,alive,(i,n)=>{if(tell)toast(`Passar in bild ${i} av ${n}`)});
      if(!alive())return;
      const moved=fits.list.slice(1).filter(e=>e[2]!==1||e[3]||e[4]||e[5]).length;
      if(tell)toast(moved?`Klart. Växten står stilla på ${moved+1} av ${fits.list.length} bilder.`:"Bilderna är för olika för att passas in");
    }catch(e){if(tell&&alive())toast("Kunde inte passa in bilderna")}
    finally{if($("steadyBtn"))$("steadyBtn").classList.remove("busy")}
  }
  if(alive())placeShown();
}
function toggleSteady(){
  const p=currentPlant();
  if(!p)return;
  steadyOn=!steadyOn;
  lsSet(STEADY_KEY,steadyOn?"1":"0");
  $("steadyBtn").setAttribute("aria-pressed",steadyOn);
  if(steadyOn)steadyPlant(p,true);
  else{steadyRun++;placeShown()}
}
window.addEventListener("resize",placeShown);
