/* ───────── Tidslinjefilm: gör en video av växtens bilder, direkt i telefonen ───────── */
const FILM_W=720,FILM_H=900,FILM_FADE=260;
let film=null;
function filmMime(){
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)return null;
  return ["video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].find(t=>{try{return MediaRecorder.isTypeSupported(t)}catch(e){return false}})||null;
}
function openFilmDialog(id){
  const p=plants.find(x=>x.id===id);
  if(!p)return;
  if(mainPhotos(p).length<2){toast("Det behövs minst två bilder för en film");return}
  if(!filmMime()){toast("Den här webbläsaren kan inte spela in film");return}
  film={id,blob:null,run:0};
  $("filmTitle").textContent=`${p.name}, film`;
  $("filmStatus").textContent=`${mainPhotos(p).length} bilder. Låt appen vara öppen medan filmen skapas.`;
  $("filmMake").style.display="";
  $("filmMake").disabled=false;
  $("filmMake").textContent="Skapa film";
  $("filmSave").style.display="none";
  $("filmSpeed").disabled=false;
  const c=$("filmCanvas");
  c.width=FILM_W;c.height=FILM_H;
  $("filmDialog").showModal();
  filmFrame(mainPhotos(p)[0]).then(f=>{if(film&&film.id===id&&!film.busy)filmDraw(c.getContext("2d"),f,null,0,p,mainPhotos(p)[0],0)}).catch(()=>{});
}
/* Skalar ner bilden till filmens storlek, så att många bilder inte fyller minnet */
function filmFrame(photo){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>{
      const c=document.createElement("canvas");
      c.width=FILM_W;c.height=FILM_H;
      const s=Math.max(FILM_W/img.width,FILM_H/img.height),w=img.width*s,h=img.height*s;
      c.getContext("2d").drawImage(img,(FILM_W-w)/2,(FILM_H-h)/2,w,h);
      resolve(c);
    };
    img.onerror=()=>reject(new Error("bild"));
    img.src=imgSrc(photo);
  });
}
function filmDraw(ctx,a,b,k,p,photo,day){
  ctx.globalAlpha=1;
  ctx.drawImage(a,0,0);
  if(b&&k>0){ctx.globalAlpha=k;ctx.drawImage(b,0,0);ctx.globalAlpha=1}
  const g=ctx.createLinearGradient(0,FILM_H-280,0,FILM_H);
  g.addColorStop(0,"rgba(8,30,21,0)");g.addColorStop(1,"rgba(8,30,21,.82)");
  ctx.fillStyle=g;ctx.fillRect(0,FILM_H-280,FILM_W,280);
  ctx.fillStyle="#fff";
  ctx.textBaseline="alphabetic";
  ctx.font=`800 92px ${getComputedStyle(document.body).fontFamily}`;
  ctx.fillText(day===0?"Start":"Dag "+day,40,FILM_H-86);
  ctx.font=`600 32px ${getComputedStyle(document.body).fontFamily}`;
  ctx.fillText(`${p.name}  ·  ${shortDate(photo.date)}`,42,FILM_H-36,FILM_W-84);
}
async function makeFilm(){
  const p=film&&plants.find(x=>x.id===film.id);
  if(!p||film.busy)return;
  const run=++film.run,me=film,photos=mainPhotos(p),hold=Number($("filmSpeed").value);
  const alive=()=>film===me&&me.run===run;
  me.busy=true;
  $("filmMake").disabled=true;$("filmSpeed").disabled=true;
  const ctx=$("filmCanvas").getContext("2d");
  let rec=null,stream=null;
  try{
    let cur=await filmFrame(photos[0]),next=null;
    const day=i=>daysBetween(photos[0].date,photos[i].date);
    filmDraw(ctx,cur,null,0,p,photos[0],0);
    stream=$("filmCanvas").captureStream(30);
    const mime=filmMime(),chunks=[];
    rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5000000});
    rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
    const stopped=new Promise(r=>rec.onstop=r);
    rec.start(500);
    for(let i=0;i<photos.length&&alive();i++){
      const last=i===photos.length-1;
      const loading=last?Promise.resolve(null):filmFrame(photos[i+1]).catch(()=>null);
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
    if(!me.blob.size)throw new Error("tom film");
    $("filmStatus").textContent=`Filmen är klar, ${dec(me.blob.size/1048576)} MB.`;
    $("filmSave").style.display="";
    $("filmMake").textContent="Gör om";
  }catch(e){
    if(alive()){$("filmStatus").textContent="Filmen kunde inte skapas i den här webbläsaren.";$("filmMake").textContent="Försök igen"}
  }finally{
    if(rec&&rec.state!=="inactive")try{rec.stop()}catch(e){}
    if(stream)stream.getTracks().forEach(t=>t.stop());
    if(alive()){me.busy=false;$("filmMake").disabled=false;$("filmSpeed").disabled=false}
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
  const p=plants.find(x=>x.id===film.id),ext=film.blob.type.includes("mp4")?"mp4":"webm";
  const base=(p?p.name:"vaxt").replace(/[^\p{L}\p{N} _-]/gu,"").trim()||"vaxt";
  await shareOrSave(film.blob,`${base}-film-${today()}.${ext}`,"Filmen sparades");
}
/* Delar filen via telefonens delaruta, eller laddar ner den om det inte går */
async function shareOrSave(blob,name,ok){
  const file=new File([blob],name,{type:blob.type});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file],title:name});toast(ok);return true}
    catch(e){if(e&&e.name==="AbortError")return false}
  }
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
  toast(ok);
  return true;
}
$("filmMake").onclick=makeFilm;
$("filmSave").onclick=saveFilm;
$("filmClose").onclick=()=>$("filmDialog").close();
$("filmDialog").addEventListener("close",()=>{film=null});
