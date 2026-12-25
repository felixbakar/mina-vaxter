/* ───────── Fitting a photo to the previous one ─────────
   A timeline is calm when the plant stays in the same place from photo to photo. Here a photo is moved, zoomed and
   turned until it matches the one before, by hand or automatically. The result replaces the photo when it is saved.

   fit.t = {z, r, x, y}: zoom relative to filling the frame, turn in radians, and the offset of the photo's centre
   from the centre of the frame, in frame widths. It does not depend on the size it is drawn in. */
let fit=null;
const FIT_START={z:1,r:0,x:0,y:0},FIT_ZOOM=[.6,4];
/* The photo to compare with: the closest one before the date, otherwise the first one after it */
function photoBefore(date){
  const plant=plantById(activePlantId);
  if(!plant||$("closeUp").checked)return null;   /* a close-up has nothing to do with the one before */
  const list=plant.photos.filter(x=>!!x.rootPhoto===$("rootPhoto").checked&&!x.closeUp&&x.id!==editingPhotoId).sort((a,b)=>a.date.localeCompare(b.date));
  return list.filter(x=>x.date<=date).pop()||list[0]||null;
}
/* Photos and canvases name their size differently */
function sizeOf(img){return [img.naturalWidth||img.width,img.naturalHeight||img.height]}
function drawFit(ctx,w,h,img,t,backdrop=true){
  const [iw,ih]=sizeOf(img),base=Math.max(w/iw,h/ih);
  if(backdrop){
    /* Edges that the photo does not reach get its own colours. Enlarging a tiny copy is a blur that every browser has. */
    const tiny=document.createElement("canvas");
    tiny.width=8;tiny.height=Math.max(2,Math.round(8*h/w));
    const c=tiny.getContext("2d"),k=Math.max(tiny.width/iw,tiny.height/ih);
    c.drawImage(img,(tiny.width-iw*k)/2,(tiny.height-ih*k)/2,iw*k,ih*k);
    ctx.imageSmoothingQuality="high";
    ctx.drawImage(tiny,0,0,w,h);
  }
  ctx.save();
  ctx.translate(w/2+t.x*w,h/2+t.y*w);
  ctx.rotate(t.r);
  ctx.scale(base*t.z,base*t.z);
  ctx.drawImage(img,-iw/2,-ih/2);
  ctx.restore();
}
/* Keeps the photo within reach */
function tamed(t){
  const at=(v,a,b)=>Math.max(a,Math.min(b,v));
  return {z:at(t.z,...FIT_ZOOM),r:at(t.r,-Math.PI/4,Math.PI/4),x:at(t.x,-.6,.6),y:at(t.y,-.8,.8)};
}
function paintFit(){
  if(!fit)return;
  const cv=$("fitCanvas"),ctx=cv.getContext("2d");
  ctx.setTransform(1,0,0,1,0,0);
  drawFit(ctx,cv.width,cv.height,fit.img,fit.t);
  $("fitTurn").value=(fit.t.r*180/Math.PI).toFixed(1);
}
function setFit(t){fit.t=tamed(t);paintFit()}
/* The frame has the shape of the earlier photo and is as large as the screen allows */
function sizeFit(){
  if(!fit)return;
  const st=$("fitStage"),box=$("fitBox"),k=Math.min(st.clientWidth/fit.ratio,st.clientHeight),dpr=Math.min(2,window.devicePixelRatio||1),cv=$("fitCanvas");
  if(!(k>1))return;   /* not laid out yet */
  box.style.width=Math.round(k*fit.ratio)+"px";box.style.height=Math.round(k)+"px";
  cv.width=Math.round(k*fit.ratio*dpr);cv.height=Math.round(k*dpr);
  paintFit();
}
async function openFit(){
  const ref=photoBefore($("photoDate").value||today()),btn=$("fitPhoto");
  if(!ref||btn.disabled)return;
  btn.disabled=true;
  try{
    const src=selectedFile?await resizeImage(selectedFile,PHOTO_SIDE,.94):await imageBlob(editingPhotoId),url=URL.createObjectURL(src);
    let img,other;
    try{[img,other]=await Promise.all([loadImage(url),photoUrl(ref.id).then(loadImage)])}
    finally{setTimeout(()=>URL.revokeObjectURL(url),0)}
    if(!$("photoDialog").open)return;
    fit={img,ref:other,ratio:other.naturalWidth/other.naturalHeight,t:{...FIT_START}};
    showPhoto($("fitGhost"),ref.id);
    $("fitOpacity").value=50;
    $("fitGhost").style.opacity=.5;
    $("fitName").textContent=plantById(activePlantId).name;
    $("fitRef").textContent=`Förra bilden ${shortDate(ref.date)}`;
    $("fitDialog").showModal();
    sizeFit();
  }catch(e){toast("Kunde inte öppna bilden")}
  finally{btn.disabled=false}
}
async function saveFit(){
  if(!fit)return;
  const {img,ratio,t}=fit,base=Math.max(ratio/img.naturalWidth,1/img.naturalHeight)*t.z;   /* frame heights per pixel */
  /* As large as the photo has detail for */
  const h=Math.round(Math.min(1/base,PHOTO_SIDE/Math.max(1,ratio))),cv=document.createElement("canvas");
  cv.width=Math.round(h*ratio);cv.height=h;
  drawFit(cv.getContext("2d"),cv.width,cv.height,img,t);
  const blob=await new Promise(r=>cv.toBlob(r,"image/jpeg",.92));
  if(!blob){toast("Kunde inte skapa bilden");return}
  $("fitDialog").close();
  selectedFile=new File([blob],"inpassad.jpg",{type:"image/jpeg"});
  selectedMany=[];
  setTurnSource(selectedFile);
  showPreview(selectedFile);
  setPhotoHint("Bilden är inpassad. Spara för att behålla den.");
}

/* ── Fingers, mouse and keys ── */
const fitFingers=new Map();
function fitGrip(){
  const [a,b]=[...fitFingers.values()];
  return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(b.x-a.x,b.y-a.y),a:Math.atan2(b.y-a.y,b.x-a.x)}:{x:a.x,y:a.y,d:0,a:0};
}
/* Moves the photo so that the spot under the fingers stays under them */
function moveFit(from,to){
  const r=$("fitBox").getBoundingClientRect(),w=r.width,cx=r.left+w/2,cy=r.top+r.height/2;
  const q=from.d&&to.d?to.d/from.d:1,z=Math.max(FIT_ZOOM[0],Math.min(FIT_ZOOM[1],fit.t.z*q)),k=z/fit.t.z;
  let a=from.d&&to.d?to.a-from.a:0;
  a=Math.atan2(Math.sin(a),Math.cos(a));
  const dx=fit.t.x*w+cx-from.x,dy=fit.t.y*w+cy-from.y;
  setFit({z,r:fit.t.r+a,x:(to.x-cx+k*(dx*Math.cos(a)-dy*Math.sin(a)))/w,y:(to.y-cy+k*(dx*Math.sin(a)+dy*Math.cos(a)))/w});
}
$("fitCanvas").addEventListener("pointerdown",e=>{
  if(fitFingers.size>1)return;
  try{$("fitCanvas").setPointerCapture(e.pointerId)}catch(_){}
  fitFingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
});
$("fitCanvas").addEventListener("pointermove",e=>{
  if(!fit||!fitFingers.has(e.pointerId))return;
  const from=fitGrip();
  fitFingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  moveFit(from,fitGrip());
});
["pointerup","pointercancel"].forEach(n=>$("fitCanvas").addEventListener(n,e=>fitFingers.delete(e.pointerId)));
$("fitCanvas").addEventListener("wheel",e=>{
  e.preventDefault();
  const at={x:e.clientX,y:e.clientY,d:1,a:0};
  if(fit)moveFit(at,{...at,d:Math.exp(-e.deltaY/600)});
},{passive:false});
$("fitCanvas").addEventListener("keydown",e=>{
  const step={ArrowLeft:{x:-.005},ArrowRight:{x:.005},ArrowUp:{y:-.005},ArrowDown:{y:.005},"+":{z:.01},"-":{z:-.01}}[e.key];
  if(!step||!fit)return;
  e.preventDefault();
  setFit({...fit.t,x:fit.t.x+(step.x||0),y:fit.t.y+(step.y||0),z:fit.t.z*(1+(step.z||0))});
});
$("fitTurn").addEventListener("input",()=>{if(fit)setFit({...fit.t,r:$("fitTurn").value*Math.PI/180})});
$("fitOpacity").addEventListener("input",()=>{$("fitGhost").style.opacity=$("fitOpacity").value/100});
$("fitReset").onclick=()=>{if(fit)setFit({...FIT_START})};
$("fitAuto").onclick=async()=>{
  const btn=$("fitAuto"),now=fit,label=btn.textContent;
  if(!now||btn.disabled)return;
  btn.disabled=true;
  btn.textContent="Letar";
  await new Promise(r=>setTimeout(r,40));   /* lets the button be drawn before the search, which takes about a second */
  let found=null;
  try{found=matchPhotos(now.ref,now.img)}
  finally{btn.disabled=false;btn.textContent=label}
  if(fit!==now)return;
  if(!found){toast("Hittade ingen säker passning. Dra bilden på plats själv.");return}
  setFit(found);
  toast("Inpassad. Finjustera om det behövs.");
};
$("fitPhoto").onclick=openFit;
$("fitClose").onclick=()=>$("fitDialog").close();
$("fitSave").onclick=saveFit;
$("fitDialog").addEventListener("close",()=>{if(!$("fitDialog").open){fit=null;fitFingers.clear();clearPhoto($("fitGhost"))}});
window.addEventListener("resize",sizeFit);

/* ── Automatic fitting ──
   Edges are compared instead of colours, so that different light matters less. The search starts in a very small
   picture, where every zoom, turn and offset can be tried, and is then refined in two larger ones. */
/* Lowest agreement that is trusted, where 1 is the same picture. In tests with a drawn room, the right place gave
   0.52 to 0.71, and photos of different plants at most 0.31. */
const MATCH_MIN=.36;
/* The brightness of a picture, as numbers */
function brightness(cv){
  const {width:w,height:h}=cv,d=cv.getContext("2d").getImageData(0,0,w,h).data,lum=new Float32Array(w*h);
  for(let i=0;i<lum.length;i++)lum[i]=d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11;
  return {w,h,lum};
}
/* The same picture as drawFit draws, but only its brightness and much faster than through a canvas. -1 is outside the photo. */
function placed({w:iw,h:ih,lum},w,h,t){
  const out=new Float32Array(w*h),k=1/(Math.max(w/iw,h/ih)*t.z),c=Math.cos(t.r)*k,s=Math.sin(t.r)*k;
  for(let v=0,o=0;v<h;v++)for(let u=0;u<w;u++,o++){
    const X=u+.5-w/2-t.x*w,Y=v+.5-h/2-t.y*w,x=X*c+Y*s+iw/2-.5,y=Y*c-X*s+ih/2-.5,i=Math.floor(x),j=Math.floor(y);
    if(i<0||j<0||i>=iw-1||j>=ih-1){out[o]=-1;continue}
    const a=x-i,b=y-j,q=j*iw+i;
    out[o]=(lum[q]*(1-a)+lum[q+1]*a)*(1-b)+(lum[q+iw]*(1-a)+lum[q+iw+1]*a)*b;
  }
  return out;
}
/* The direction of the edge in every point, as two numbers of at most length 1. Even areas and points outside the
   photo are 0. at lists the points that are not and edge their directions, and sum is the total strength up to each
   point, so that the strength of any rectangle is four lookups. */
function edgesOf(img,w,h,t){
  const lum=placed(img,w,h,t),dir=new Float32Array(w*h*2),at=[],edge=[],sum=new Float64Array((w+1)*(h+1));
  for(let y=0;y<h;y++){
    let row=0;
    for(let x=0;x<w;x++){
      const i=y*w+x;
      if(x&&y&&x<w-1&&y<h-1&&lum[i-1]>=0&&lum[i+1]>=0&&lum[i-w]>=0&&lum[i+w]>=0){
        const a=lum[i+1]-lum[i-1],c=lum[i+w]-lum[i-w],size=Math.sqrt(a*a+c*c);
        if(size>6){
          const k=1/(size+12),p=a*k,q=c*k;   /* 12 of 255 lets clear edges count more than faint ones */
          dir[i*2]=p;dir[i*2+1]=q;
          row+=p*p+q*q;
          at.push(x,y);edge.push(p,q);
        }
      }
      sum[(y+1)*(w+1)+x+1]=sum[y*(w+1)+x+1]+row;
    }
  }
  return {dir,at:Int32Array.from(at),edge:Float32Array.from(edge),sum};
}
function strength(e,w,x0,y0,x1,y1){
  const n=w+1;
  return e.sum[y1*n+x1]-e.sum[y0*n+x1]-e.sum[y1*n+x0]+e.sum[y0*n+x0];
}
const MATCH_POINTS=1200;   /* a sample of this many edges is enough to compare two pictures */
/* How well b moved by (dx, dy) agrees with a where they overlap, from -1 to 1 */
function agreement(a,b,w,h,dx,dy){
  const {at,edge}=a,dir=b.dir,n=at.length,every=Math.max(1,Math.round(n/2/MATCH_POINTS))*2;
  let dot=0;
  for(let k=0;k<n;k+=every){
    const x=at[k]-dx,y=at[k+1]-dy;
    if(x>=0&&y>=0&&x<w&&y<h){
      const j=(y*w+x)*2;
      dot+=edge[k]*dir[j]+edge[k+1]*dir[j+1];
    }
  }
  const x0=Math.max(0,dx),y0=Math.max(0,dy),x1=Math.min(w,w+dx),y1=Math.min(h,h+dy);
  const all=strength(a,w,x0,y0,x1,y1)*strength(b,w,x0-dx,y0-dy,x1-dx,y1-dy);
  return all>0?dot*every/2/Math.sqrt(all):0;
}
/* A copy small enough to be drawn many times. Halving step by step keeps thin edges, which one large step would skip. */
function smaller(img,side){
  let [w,h]=sizeOf(img),src=img;
  const k=Math.max(1,Math.max(w,h)/side),end=[Math.round(w/k),Math.round(h/k)];
  do{
    [w,h]=[Math.max(end[0],Math.round(w/2)),Math.max(end[1],Math.round(h/2))];
    const cv=document.createElement("canvas"),c=cv.getContext("2d");
    cv.width=w;cv.height=h;
    c.drawImage(src,0,0,w,h);
    src=cv;
  }while(w>end[0]||h>end[1]);
  return src;
}
/* The steps are: width of the picture, zooms, turns, offset in points, and how many of the best to go on with.
   The best from a very small picture is not always right, so several are followed until the picture is larger. */
const MATCH_STEPS=[
  {w:44,zoom:1.07,zooms:6,turn:3,turns:3,reach:10,keep:8},
  {w:88,zoom:1.03,zooms:1,turn:1.5,turns:1,reach:2,keep:4},
  {w:88,zoom:1.015,zooms:1,turn:.75,turns:1,reach:1,keep:2},
  {w:176,zoom:1.008,zooms:2,turn:.4,turns:2,reach:2,keep:1}
];
/* refPhoto and photo are pictures of any kind. ratio is the shape of the frame, that of refPhoto if left out. */
function matchPhotos(refPhoto,photo,ratio=sizeOf(refPhoto)[0]/sizeOf(refPhoto)[1],plan=MATCH_STEPS){
  const steps=(n,f)=>Array.from({length:2*n+1},(_,i)=>f(i-n));
  let list=[{score:0,t:{...FIT_START}}];
  for(const m of plan){
    const w=m.w,h=Math.round(w/ratio),ref=brightness(smaller(refPhoto,w*1.5)),img=brightness(smaller(photo,w*1.5)),a=edgesOf(ref,w,h,FIT_START),found=[];
    for(const {t:from} of list)for(const z of steps(m.zooms,i=>m.zoom**i))for(const r of steps(m.turns,i=>i*m.turn*Math.PI/180)){
      const t={z:from.z*z,r:from.r+r,x:from.x,y:from.y},b=edgesOf(img,w,h,t);
      let top={score:-1,t};
      for(let dy=-m.reach;dy<=m.reach;dy++)for(let dx=-m.reach;dx<=m.reach;dx++){
        const score=agreement(a,b,w,h,dx,dy);
        if(score>top.score)top={score,t:{...t,x:t.x+dx/w,y:t.y+dy/w}};
      }
      found.push(top);
    }
    list=found.sort((a,b)=>b.score-a.score).slice(0,m.keep);
  }
  return list[0].score>=MATCH_MIN?list[0].t:null;
}
