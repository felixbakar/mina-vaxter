/* ───────── Pictures to share ─────────
   Drawn on a canvas with the shapes, colours and typeface of the app. */
/* narrow gives the condensed heading style. An engine that does not know the keyword keeps the first line. */
function canvasFont(ctx,weight,px,narrow=false){
  const family=getComputedStyle(document.body).fontFamily;
  ctx.font=`${weight} ${px}px ${family}`;
  if(narrow)ctx.font=`${weight} condensed ${px}px ${family}`;
}
/* The leaf of the app, on the dark green background */
const CANVAS_LEAF="M50 95C18 80 5 50 17 26 27 8 45 8 50 21 55 8 73 8 83 26 95 50 82 80 50 95Z";
const CANVAS_VEINS="M50 92V32M15 40l22 8M13 57l24 3M22 75l18-7M85 40L63 48M87 57L63 60M78 75L60 68";
function canvasLeaf(ctx,x,y,size){
  ctx.save();ctx.translate(x,y);ctx.scale(size,size);
  ctx.fillStyle="#CDEB4B";ctx.fill(new Path2D(CANVAS_LEAF));
  ctx.strokeStyle="#0F3D2C";ctx.lineWidth=4.5;ctx.lineCap="round";ctx.stroke(new Path2D(CANVAS_VEINS));
  ctx.restore();
}
/* Clips to the leaf-shaped corners of the app */
function leafBox(ctx,x,y,w,h){
  const big=70,small=14;
  ctx.beginPath();
  ctx.moveTo(x+big,y);
  ctx.arcTo(x+w,y,x+w,y+h,small);ctx.arcTo(x+w,y+h,x,y+h,big);
  ctx.arcTo(x,y+h,x,y,small);ctx.arcTo(x,y,x+w,y,big);
  ctx.closePath();
}
function loadImage(url){
  return new Promise((resolve,reject)=>{
    const i=new Image();
    i.onload=()=>resolve(i);
    i.onerror=()=>reject(new Error("Image could not be loaded"));
    i.src=url;
  });
}
/* Uses the largest size between from and to that fits, and shortens the text only if the smallest does not */
function shrinkText(ctx,text,max,from,to){
  let px=from;
  for(;px>to;px-=4){canvasFont(ctx,800,px,true);if(ctx.measureText(text).width<=max)break}
  canvasFont(ctx,800,px,true);
  return fitText(ctx,text,max);
}
function fitText(ctx,text,max){
  if(ctx.measureText(text).width<=max)return text;
  let t=text;
  while(t.length>1&&ctx.measureText(t+"…").width>max)t=t.slice(0,-1);
  return t.trimEnd()+"…";
}

/* Two photos of a plant beside each other, the earlier one to the left, over a panel with the name */
async function pairImage(p,first,last){
  const W=1080,H=1080,photoH=780,gap=10,w=(W-gap)/2,cv=document.createElement("canvas"),ctx=cv.getContext("2d"),start=mainPhotos(p)[0].date;
  cv.width=W;cv.height=H;
  if(document.fonts&&document.fonts.ready)await document.fonts.ready;
  ctx.fillStyle="#0F3D2C";ctx.fillRect(0,0,W,H);
  for(const [i,x] of [first,last].entries()){
    const img=await loadImage(await photoUrl(x.id)),k=Math.max(w/img.width,photoH/img.height),left=i*(w+gap);
    ctx.save();ctx.beginPath();ctx.rect(left,0,w,photoH);ctx.clip();
    ctx.drawImage(img,left+(w-img.width*k)/2,(photoH-img.height*k)/2,img.width*k,img.height*k);
    const g=ctx.createLinearGradient(0,photoH-260,0,photoH);
    g.addColorStop(0,"rgba(8,30,21,0)");g.addColorStop(1,"rgba(8,30,21,.8)");
    ctx.fillStyle=g;ctx.fillRect(left,photoH-260,w,260);
    const day=daysBetween(start,x.date);
    ctx.fillStyle="#CDEB4B";canvasFont(ctx,800,84,true);ctx.fillText(day?`Dag ${day}`:"Start",left+40,photoH-84);
    ctx.fillStyle="#FFFFFF";canvasFont(ctx,600,32);ctx.fillText(formatDate(x.date),left+42,photoH-36);
    ctx.restore();
  }
  const leaves=mainPhotos(p).filter(x=>x.newLeaf&&x.date>first.date&&x.date<=last.date).length,days=plural(daysBetween(first.date,last.date),"dag","dagar");
  ctx.fillStyle="#FFFFFF";
  ctx.fillText(shrinkText(ctx,p.name,W-270,124,60),42,photoH+156);
  ctx.fillStyle="#D5E5D6";canvasFont(ctx,600,38);
  ctx.fillText(leaves?`${plural(leaves,"nytt blad","nya blad")} på ${days}`:`${days} mellan bilderna`,44,photoH+226);
  canvasLeaf(ctx,W-196,photoH+82,1.4);
  return new Promise((resolve,reject)=>cv.toBlob(b=>b?resolve(b):reject(new Error("Image could not be encoded")),"image/jpeg",.9));
}
/* Shares the two photos chosen under "Jämför" */
let pairReady=null;
async function sharePair(btn){
  const p=currentPlant(),c=p&&ui.cmp[p.id];
  if(!c||btn.disabled)return;
  const pair=[c.a,c.b].map(id=>p.photos.find(x=>x.id===id)).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
  if(pair.length<2||pair[0]===pair[1]){toast("Välj två olika bilder");return}
  const key=pair.map(x=>x.id).join()+readRevision(),name=p.name.replace(/[^\p{L}\p{N} _-]/gu,"").trim()||"vaxt";
  btn.disabled=true;
  try{
    if(!pairReady||pairReady.key!==key)pairReady={key,blob:await pairImage(p,...pair)};
    if(await shareOrSave(pairReady.blob,`${name}-fore-och-efter.jpg`,"Bilden sparades")==="tap")toast("Bilden är klar. Tryck en gång till för att dela den.");
  }catch(e){pairReady=null;toast("Kunde inte skapa bilden")}
  finally{btn.disabled=false}
}
