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
function leafBox(ctx,x,y,w,h,big=70,small=14){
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
/* Fills the box with the photo, without stretching it */
function drawCover(ctx,img,x,y,w,h){
  const k=Math.max(w/img.width,h/img.height),sw=w/k,sh=h/k;
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,x,y,w,h);
}
/* place comes from steadyPlaces. Without one the photo fills its box. */
async function drawPhoto(ctx,photo,place,x,y,w,h){
  const img=await loadImage(await photoUrl(photo.id));
  ctx.save();
  ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  ctx.translate(x,y);
  drawFit(ctx,w,h,img,place||FIT_START,!!place);
  ctx.restore();
}
/* Draws a picture and shares it. A finished picture is kept until something changes, because the phone may ask for a
   second tap: drawing takes so long that the first one no longer counts. what tells pictures with the same name apart. */
let drawnImage=null;
async function shareImage(btn,name,make,what=name){
  if(!btn||btn.disabled)return;
  const key=activeGroup+what+readRevision()+steadyOn;
  btn.disabled=true;
  try{
    if(!drawnImage||drawnImage.key!==key)drawnImage={key,blob:await make()};
    if(await shareOrSave(drawnImage.blob,name,"Bilden sparades")==="tap")toast("Bilden är klar. Tryck en gång till för att dela den.");
  }catch(e){drawnImage=null;toast("Kunde inte skapa bilden")}
  finally{btn.disabled=false}
}
function toJpeg(cv){return new Promise((resolve,reject)=>cv.toBlob(b=>b?resolve(b):reject(new Error("Image could not be encoded")),"image/jpeg",.9))}
/* The name of a plant with only characters that are safe in a file name */
function fileNameOf(p){return (p?p.name:"").replace(/[^\p{L}\p{N} _-]/gu,"").trim()||"vaxt"}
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
  const places=await steadyPlaces(p,w,photoH,[first.id,last.id]);
  for(const [i,x] of [first,last].entries()){
    const left=i*(w+gap);
    await drawPhoto(ctx,x,places.get(x.id),left,0,w,photoH);
    const g=ctx.createLinearGradient(0,photoH-260,0,photoH);
    g.addColorStop(0,"rgba(8,30,21,0)");g.addColorStop(1,"rgba(8,30,21,.8)");
    ctx.fillStyle=g;ctx.fillRect(left,photoH-260,w,260);
    const day=daysBetween(start,x.date);
    ctx.fillStyle="#CDEB4B";canvasFont(ctx,800,84,true);ctx.fillText(day?`Dag ${day}`:"Start",left+40,photoH-84);
    ctx.fillStyle="#FFFFFF";canvasFont(ctx,600,32);ctx.fillText(formatDate(x.date),left+42,photoH-36);
  }
  const leaves=plantPhotos(p).filter(x=>x.newLeaf&&x.date>first.date&&x.date<=last.date).length,days=plural(daysBetween(first.date,last.date),"dag","dagar");
  ctx.fillStyle="#FFFFFF";
  ctx.fillText(shrinkText(ctx,p.name,W-270,124,60),42,photoH+156);
  ctx.fillStyle="#D5E5D6";canvasFont(ctx,600,38);
  ctx.fillText(leaves?`${plural(leaves,"nytt blad","nya blad")} på ${days}`:`${days} mellan bilderna`,44,photoH+226);
  canvasLeaf(ctx,W-196,photoH+82,1.4);
  return toJpeg(cv);
}
/* Shares the two photos chosen under "Jämför" */
function sharePair(btn){
  const p=currentPlant(),c=p&&ui.cmp[p.id];
  if(!c)return;
  const pair=[c.a,c.b].map(id=>p.photos.find(x=>x.id===id)).filter(Boolean).sort(byDate);
  if(pair.length<2||pair[0]===pair[1]){toast("Välj två olika bilder");return}
  return shareImage(btn,`${fileNameOf(p)}-fore-och-efter.jpg`,()=>pairImage(p,...pair),pair.map(x=>x.id).join());
}

/* The whole timeline in one picture: up to twelve photos, evenly spread over the days, with the first and the latest */
const SERIES_MAX=12;
function seriesPhotos(p){
  const all=mainPhotos(p),n=Math.min(SERIES_MAX,all.length);
  if(n<3)return all;
  const count=n>=12?12:n>=9?9:n>=6?6:n>=4?4:3,first=dayNum(all[0].date),span=dayNum(all[all.length-1].date)-first,out=[];
  /* The photo closest to each point in time, and never the same one twice. The last ones are kept for the points that remain. */
  for(let i=0,from=0;i<count;i++){
    const at=first+span*i/(count-1),to=all.length-(count-i);
    let best=from;
    for(let k=from;k<=to;k++)if(Math.abs(dayNum(all[k].date)-at)<Math.abs(dayNum(all[best].date)-at))best=k;
    if(i===count-1)best=all.length-1;
    out.push(all[best]);
    from=best+1;
  }
  return out;
}
async function seriesImage(p){
  const list=seriesPhotos(p),cols=list.length===4?2:3,rows=list.length/cols,gap=8,W=1080,w=(W-gap*(cols-1))/cols,h=w*(rows<2?1.5:1.15),foot=250;
  const photosH=rows*h+(rows-1)*gap,H=Math.round(photosH+foot),cv=document.createElement("canvas"),ctx=cv.getContext("2d");
  cv.width=W;cv.height=H;
  if(document.fonts&&document.fonts.ready)await document.fonts.ready;
  ctx.fillStyle="#0F3D2C";ctx.fillRect(0,0,W,H);
  const places=await steadyPlaces(p,w,h,list.map(x=>x.id));
  for(const [i,x] of list.entries()){
    const left=i%cols*(w+gap),top=Math.floor(i/cols)*(h+gap),day=daysBetween(list[0].date,x.date);
    await drawPhoto(ctx,x,places.get(x.id),left,top,w,h);
    const g=ctx.createLinearGradient(0,top+h-130,0,top+h);
    g.addColorStop(0,"rgba(8,30,21,0)");g.addColorStop(1,"rgba(8,30,21,.78)");
    ctx.fillStyle=g;ctx.fillRect(left,top+h-130,w,130);
    ctx.fillStyle="#CDEB4B";canvasFont(ctx,800,cols===2?64:50,true);ctx.fillText(day?`Dag ${day}`:"Start",left+22,top+h-24);
  }
  const last=list[list.length-1],leaves=plantPhotos(p).filter(x=>x.newLeaf&&x.date>list[0].date).length,days=plural(daysBetween(list[0].date,last.date),"dag","dagar");
  ctx.fillStyle="#FFFFFF";ctx.fillText(shrinkText(ctx,p.name,W-270,118,60),42,photosH+142);
  ctx.fillStyle="#D5E5D6";canvasFont(ctx,600,38);ctx.fillText(leaves?`${plural(leaves,"nytt blad","nya blad")} på ${days}`:days,44,photosH+206);
  canvasLeaf(ctx,W-190,photosH+62,1.35);
  return toJpeg(cv);
}
function shareSeries(btn,id){
  const p=plantById(id);
  if(p)return shareImage(btn,`${fileNameOf(p)}-tidslinje.jpg`,()=>seriesImage(p),"tidslinje"+id);
}

/* Many plants in one picture, each with its latest photo and its name. tag(p) gives a short line in lime, such as a price. */
const WALL_MAX=60;
async function wallImage(title,sub,list,tag=()=>""){
  const n=list.length,cols=n===3?3:n<=4?2:n<=12?3:n<=24?4:5,W=1080,edge=44,gap=cols>3?18:24,w=(W-edge*2-gap*(cols-1))/cols,photoH=w*1.2;
  const px=Math.round(Math.max(22,w*.092)),tags=list.map(tag),cellH=photoH+px*(tags.some(Boolean)?3.4:1.9)+gap*.6,head=250;
  const cv=document.createElement("canvas"),ctx=cv.getContext("2d");
  cv.width=W;cv.height=Math.round(head+Math.ceil(n/cols)*cellH+30);
  if(document.fonts&&document.fonts.ready)await document.fonts.ready;
  ctx.fillStyle="#0F3D2C";ctx.fillRect(0,0,W,cv.height);
  ctx.fillStyle="#FFFFFF";ctx.fillText(shrinkText(ctx,title,W-edge*2-190,128,70),edge,148);
  ctx.fillStyle="#D5E5D6";canvasFont(ctx,600,38);ctx.fillText(sub,edge+2,206);
  canvasLeaf(ctx,W-edge-140,56,1.4);
  for(const [i,p] of list.entries()){
    const x=edge+i%cols*(w+gap),y=head+Math.floor(i/cols)*cellH,photo=mainPhotos(p).pop();
    const img=photo?await photoUrl(photo.id,cols>2?"thumb":"full").then(loadImage).catch(()=>null):null;
    ctx.save();
    leafBox(ctx,x,y,w,photoH,w*.2,w*.04);ctx.clip();
    if(img)drawCover(ctx,img,x,y,w,photoH);
    else{
      ctx.fillStyle="#1B5A41";ctx.fillRect(x,y,w,photoH);
      canvasLeaf(ctx,x+w*.25,y+photoH/2-w*.25,w*.005);
    }
    ctx.restore();
    ctx.fillStyle="#FFFFFF";canvasFont(ctx,700,px);ctx.fillText(fitText(ctx,p.name,w-4),x+2,y+photoH+px*1.4);
    if(tags[i]){ctx.fillStyle="#CDEB4B";canvasFont(ctx,800,px*1.15,true);ctx.fillText(tags[i],x+2,y+photoH+px*2.65)}
  }
  return toJpeg(cv);
}
/* The plants in the collection, in the user's own order. Beyond WALL_MAX they would be too small to see. */
function wallPlants(){return scope().filter(p=>!isGone(p)&&mainPhotos(p).length).sort(byOwnOrder).slice(0,WALL_MAX)}
function shareCollection(btn){
  const list=wallPlants();
  return shareImage(btn,`samlingen-${today()}.jpg`,()=>wallImage(activeGroup==="other"?"Mina växter":"Mina monsteror",plural(list.length,"växt","växter"),list));
}
function shareForSale(btn){
  const list=scope().filter(isForSale).sort(byOwnOrder).slice(0,WALL_MAX);
  return shareImage(btn,`till-salu-${today()}.jpg`,()=>wallImage("Till salu",plural(list.length,"växt","växter"),list,p=>p.sale.price!=null?kr(p.sale.price):""));
}
