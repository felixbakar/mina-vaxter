/* ───────── Image viewer ─────────
   Swipe sideways to browse, pull down to close, pinch or double tap to zoom. The photo follows the finger. */
let lightboxPlantId=null, lightboxPhotoId=null, lightboxRoot=false;
let lbReturn=null;   /* the element that had focus before the viewer was opened */
const lbDrag={axis:"",dir:0,next:null,side:null,settle:null};
const lbZoom={s:1,x:0,y:0,pts:new Map(),dist:0,mid:null,startX:0,startY:0,moved:false,lastTap:-1e9};
/* Date on the first line. Below it the position among the photos, the day in the timeline and the note. */
function lightboxCaption(){
  const p=plantById(lightboxPlantId),arr=lightboxPhotos(),i=arr.findIndex(x=>x.id===lightboxPhotoId),x=arr[i];
  if(!p||!x){$("lightboxNote").textContent="";return}
  $("lightboxDate").textContent=formatDate(x.date);
  const parts=[`${lightboxRoot?"Rotbild":"Bild"} ${i+1} av ${arr.length}`];
  if(i>0)parts.push(`dag ${daysBetween(arr[0].date,x.date)}`);
  $("lightboxNote").textContent=parts.join(", ")+(x.note?`. ${x.note}`:"");
  $("lightbox").querySelector(".prev").hidden=i===0;
  $("lightbox").querySelector(".next").hidden=i===arr.length-1;
}
function openLightbox(id,dateText,plantId=null,photoId=null,isRoot=false){
  const box=$("lightbox");
  clearPhoto($("lightboxImg"));
  resetZoom();
  showPhoto($("lightboxImg"),id);
  $("lightboxDate").textContent=dateText||"";
  lightboxPlantId=plantId; lightboxPhotoId=photoId; lightboxRoot=isRoot;
  lightboxCaption();
  box.classList.toggle("single",!plantId);
  box.classList.add("show");
  lbReturn=document.activeElement;
  box.querySelector(".lightbox-close").focus({preventScroll:true});
  warmLightbox();
}
function lightboxPhotos(){
  const p=plantById(lightboxPlantId);
  return (p?.photos||[]).filter(x=>!!x.rootPhoto===!!lightboxRoot).sort((a,b)=>a.date.localeCompare(b.date));
}
function warmLightbox(){
  const arr=lightboxPhotos(),i=arr.findIndex(x=>x.id===lightboxPhotoId);
  if(i>=0)[i+1,i-1].forEach(k=>{if(arr[k])photoUrl(arr[k].id).catch(()=>{})});
}
function lightboxNeighbour(dir){
  const arr=lightboxPhotos(),i=arr.findIndex(x=>x.id===lightboxPhotoId);
  return i<0?null:arr[i+dir]||null;
}
function moveLightbox(dir){
  settleDrag();
  const next=lightboxNeighbour(dir);
  if(!next)return;
  lightboxPhotoId=next.id;
  resetZoom();
  showPhoto($("lightboxImg"),next.id);
  lightboxCaption();
  warmLightbox();
}
function closeLightbox(){
  settleDrag();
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
/* ── Following the finger ── */
const calmMotion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
/* Ends a drag or a running slide at once, so that the next gesture always starts from a clean state */
function settleDrag(){
  const d=lbDrag,settle=d.settle;
  d.settle=null;
  if(settle)settle();
  if(d.side)d.side.remove();
  Object.assign(d,{axis:"",dir:0,next:null,side:null});
  $("lightbox").style.removeProperty("--dim");
  paintZoom();
}
function dragLightbox(dx,dy){
  const d=lbDrag,img=$("lightboxImg"),stage=$("lbStage");
  if(!d.axis){
    if(Math.hypot(dx,dy)<10)return;
    d.axis=Math.abs(dx)>Math.abs(dy)?"x":"y";
  }
  if(d.axis==="y"){
    const y=Math.max(0,dy);
    img.style.transform=`translateY(${y}px) scale(${1-Math.min(y,400)/1400})`;
    $("lightbox").style.setProperty("--dim",1-Math.min(y,300)/360);
    return;
  }
  const dir=dx<0?1:-1;
  if(d.dir!==dir){
    if(d.side)d.side.remove();
    d.side=null;d.dir=dir;d.next=lightboxNeighbour(dir);
    if(d.next){
      d.side=document.createElement("div");
      d.side.className="lb-side";
      const pic=document.createElement("img");
      pic.alt="";
      d.side.append(pic);
      stage.append(d.side);
      showPhoto(pic,d.next.id);
    }
  }
  /* Without a photo in that direction the picture gives way a little, which shows that this is the end */
  img.style.transform=`translateX(${d.next?dx:dx*.28}px)`;
  if(d.side)d.side.style.transform=`translateX(${dx+dir*(stage.clientWidth+24)}px)`;
}
/* The date changes at once. The two photos then glide into place. */
function dropLightbox(dx,dy){
  const d=lbDrag,img=$("lightboxImg"),W=$("lbStage").clientWidth+24;
  if(d.axis==="y"&&dy>90){closeLightbox();return}
  const change=d.axis==="x"&&d.next&&Math.abs(dx)>45,opts={duration:calmMotion()?1:220,easing:"cubic-bezier(.2,.8,.2,1)",fill:"forwards"};
  const moves=[];
  const glide=(el,to)=>{if(el)moves.push(el.animate([{transform:el.style.transform||"none"},{transform:to}],opts))};
  glide(img,change?`translateX(${-d.dir*W}px)`:"translateX(0px)");
  if(d.side)glide(d.side,change?"translateX(0px)":`translateX(${d.dir*W}px)`);
  const next=change?d.next:null;
  if(next){lightboxPhotoId=next.id;lightboxCaption()}
  $("lightbox").style.removeProperty("--dim");
  d.settle=()=>{
    moves.forEach(m=>m.cancel());
    if(!next)return;
    const side=d.side;
    d.side=null;
    /* The copy stays on top until the real image has been decoded, otherwise the screen blinks */
    img.style.transform="";
    showPhoto(img,next.id).then(()=>img.decode()).catch(()=>{}).then(()=>side&&side.remove());
    warmLightbox();
  };
  const mine=d.settle;
  Promise.all(moves.map(m=>m.finished)).then(()=>{if(d.settle===mine)settleDrag()}).catch(()=>{});
}
/* Listen on the entire viewer so that pinching works even when one finger is outside the image */
$("lightbox").addEventListener("pointerdown",e=>{
  if(e.target.closest("button"))return;
  const z=lbZoom;
  if(lbDrag.settle)settleDrag();
  if(z.pts.size)settleDrag();   /* a second finger turns the drag into a pinch */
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
  }else if(!z.moved)dragLightbox(e.clientX-z.startX,e.clientY-z.startY);
});
function lbUp(e){
  const z=lbZoom,one=z.pts.size===1;
  if(!z.pts.delete(e.pointerId))return;
  z.dist=0;
  if(!one||e.type==="pointercancel"){settleDrag();return}
  const dx=e.clientX-z.startX,dy=e.clientY-z.startY;
  if(z.s===1&&!z.moved){
    dragLightbox(dx,dy);
    if(lbDrag.axis){dropLightbox(dx,dy);return}
  }
  if(Math.hypot(dx,dy)<12&&!z.moved&&e.target===$("lightboxImg")){
    /* Use the time of the event, not the time the handler ran. Otherwise double taps are missed on a busy device. */
    const now=e.timeStamp;
    if(now-z.lastTap<320){z.lastTap=-1e9;if(z.s>1){resetZoom()}else zoomTo(2.5,e.clientX,e.clientY)}
    else z.lastTap=now;
  }
}
["pointerup","pointercancel"].forEach(n=>$("lightbox").addEventListener(n,lbUp));
$("lightbox").addEventListener("click",function(e){if((e.target===this||e.target===$("lbStage"))&&!lbZoom.moved&&Math.hypot(e.clientX-lbZoom.startX,e.clientY-lbZoom.startY)<12)closeLightbox()});
$("lightboxImg").addEventListener("click",e=>e.stopPropagation());
$("lightboxImg").addEventListener("dragstart",e=>e.preventDefault());
$("lightbox").querySelector(".lightbox-close").addEventListener("click",e=>{e.stopPropagation();closeLightbox()});
document.addEventListener("keydown",e=>{
  if(!$("lightbox").classList.contains("show"))return;
  if(document.querySelector("dialog[open]"))return;   /* the measuring tool lies on top of the viewer */
  if(e.key==="Escape")closeLightbox();
  if(e.key==="ArrowLeft")moveLightbox(-1);
  if(e.key==="ArrowRight")moveLightbox(1);
});
