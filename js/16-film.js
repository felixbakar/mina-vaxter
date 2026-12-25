/* ───────── Timeline film: renders a video from the plant's photos, directly on the device ───────── */
const FILM_W=720,FILM_H=900,FILM_FADE=260,FILM_SHARP=1.5;   /* everything is laid out for 720 × 900, and a sharper film is 1.5 times larger */
let film=null;
function filmMime(){
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)return null;
  return ["video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].find(t=>{try{return MediaRecorder.isTypeSupported(t)}catch(e){return false}})||null;
}
function openFilmDialog(id){
  const p=plantById(id);
  if(!p)return;
  if(mainPhotos(p).length<2){toast("Det behövs minst två bilder för en film");return}
  if(!filmMime()){toast("Den här webbläsaren kan inte spela in film");return}
  film={id,blob:null,run:0};
  sheetFor("filmDialog",p);
  $("filmStatus").textContent=`${mainPhotos(p).length} bilder. Låt appen vara öppen medan filmen skapas.`;
  $("filmMake").style.display="";
  $("filmMake").disabled=false;
  $("filmMake").textContent="Skapa film";
  $("filmSave").style.display="none";
  lockFilm(false);
  $("filmStill").checked=steadyOn;   /* the same as in the timeline */
  const c=$("filmCanvas");
  c.width=FILM_W;c.height=FILM_H;
  $("filmDialog").showModal();
  filmFrame(mainPhotos(p)[0]).then(f=>{if(film&&film.id===id&&!film.busy)filmDraw(c.getContext("2d"),f,null,0,p,mainPhotos(p)[0],0)}).catch(()=>{});
}
/* Scales the photo down to the film size so that many photos do not exhaust memory */
async function filmFrame(photo,t=FIT_START,light=null,size=1){
  const img=await loadImage(await photoUrl(photo.id)),c=document.createElement("canvas");
  c.width=FILM_W*size;c.height=FILM_H*size;
  drawFit(c.getContext("2d"),c.width,c.height,img,t,t!==FIT_START);
  if(light)applyLight(c,light);
  return c;
}
function filmDraw(ctx,a,b,k,p,photo,day){
  ctx.globalAlpha=1;
  ctx.drawImage(a,0,0,FILM_W,FILM_H);
  if(b&&k>0){ctx.globalAlpha=k;ctx.drawImage(b,0,0,FILM_W,FILM_H);ctx.globalAlpha=1}
  const g=ctx.createLinearGradient(0,FILM_H-280,0,FILM_H);
  g.addColorStop(0,"rgba(8,30,21,0)");g.addColorStop(1,"rgba(8,30,21,.82)");
  ctx.fillStyle=g;ctx.fillRect(0,FILM_H-280,FILM_W,280);
  /* The same lines as on the photo in the plant view: the name, then the day */
  ctx.fillStyle="#fff";
  ctx.textBaseline="alphabetic";
  ctx.fillText(shrinkText(ctx,p.name,FILM_W-76,92,44),38,FILM_H-104);
  ctx.fillStyle="#CDEB4B";
  canvasFont(ctx,800,60,true);
  ctx.fillText(day===0?"Start":"Dag "+day,38,FILM_H-38);
  ctx.fillStyle="#fff";
  canvasFont(ctx,600,30);
  const date=shortDate(photo.date);
  ctx.fillText(date,FILM_W-40-ctx.measureText(date).width,FILM_H-42);
}
function lockFilm(on){["filmSpeed","filmStill","filmLight","filmSharp"].forEach(id=>{$(id).disabled=on})}
async function makeFilm(){
  const p=film&&plantById(film.id);
  if(!p||film.busy)return;
  const run=++film.run,me=film,photos=mainPhotos(p),hold=Number($("filmSpeed").value);
  const alive=()=>film===me&&me.run===run;
  me.busy=true;
  $("filmMake").disabled=true;
  lockFilm(true);
  const cv=$("filmCanvas"),ctx=cv.getContext("2d"),letGo=keepScreenOn(),size=$("filmSharp").checked?FILM_SHARP:1;
  let rec=null,stream=null;
  try{
    /* Before the recording starts, since the search would make the film stutter */
    let fits=null;
    if($("filmStill").checked)fits=await makeFits(p,alive,i=>{$("filmMake").textContent=`Passar in ${i} av ${photos.length}`});
    if(!alive())return;
    const places=fits?fitsInBox(fits,FILM_W,FILM_H):new Map();
    if($("filmLight").checked)$("filmMake").textContent="Jämnar ut ljuset";
    const light=$("filmLight").checked?await evenLight(photos,places,FILM_W/FILM_H,alive):null;
    if(!alive())return;
    const frame=i=>filmFrame(photos[i],places.get(photos[i].id),light&&light[i],size);
    cv.width=FILM_W*size;cv.height=FILM_H*size;
    ctx.setTransform(size,0,0,size,0,0);
    let cur=await frame(0),next=null;
    const day=i=>daysBetween(photos[0].date,photos[i].date);
    filmDraw(ctx,cur,null,0,p,photos[0],0);
    stream=cv.captureStream(30);
    const mime=filmMime(),chunks=[];
    rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5000000*size*size});
    rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
    const stopped=new Promise(r=>rec.onstop=r);
    rec.start(500);
    for(let i=0;i<photos.length&&alive();i++){
      const last=i===photos.length-1;
      const loading=last?Promise.resolve(null):frame(i+1).catch(()=>null);
      $("filmMake").textContent=`Bild ${i+1} av ${photos.length}`;
      await filmFor(last?hold+900:hold,()=>filmDraw(ctx,cur,null,0,p,photos[i],day(i)),alive);
      if(last)break;
      next=(await loading)||cur;
      await filmFor(FILM_FADE,k=>filmDraw(ctx,cur,next,k,p,photos[k<.5?i:i+1],day(k<.5?i:i+1)),alive);
      cur=next;
    }
    rec.stop();
    await stopped;
    if(!alive())return;
    me.blob=new Blob(chunks,{type:mime.split(";")[0]});
    if(!me.blob.size)throw new Error("Recording is empty");
    $("filmStatus").textContent=`Filmen är klar, ${dec(me.blob.size/1048576)} MB.`;
    $("filmSave").style.display="";
    $("filmMake").textContent="Gör om";
  }catch(e){
    if(alive()){$("filmStatus").textContent="Filmen kunde inte skapas i den här webbläsaren.";$("filmMake").textContent="Försök igen"}
  }finally{
    letGo();
    if(rec&&rec.state!=="inactive")try{rec.stop()}catch(e){}
    if(stream)stream.getTracks().forEach(t=>t.stop());
    if(alive()){me.busy=false;$("filmMake").disabled=false;lockFilm(false)}
  }
}
function filmFor(ms,draw,alive){
  return new Promise(resolve=>{
    const t0=performance.now();
    const tick=t=>{
      const k=Math.min(1,Math.max(0,(t-t0)/ms));
      if(!alive()){resolve();return}
      draw(k);
      if(k>=1)resolve();else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
async function saveFilm(){
  if(!film||!film.blob)return;
  const p=plantById(film.id),ext=film.blob.type.includes("mp4")?"mp4":"webm";
  const base=fileNameOf(p);
  await shareOrSave(film.blob,`${base}-film-${today()}.${ext}`,"Filmen sparades");
}
$("filmMake").onclick=makeFilm;
$("filmSave").onclick=saveFilm;
$("filmClose").onclick=()=>$("filmDialog").close();
$("filmDialog").addEventListener("close",()=>{if(!$("filmDialog").open)film=null});
