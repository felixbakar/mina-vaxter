/* ───────── Year in review: shown from 10 December to the end of January ───────── */
function reviewYear(iso=today()){
  const [y,m,d]=iso.split("-").map(Number);
  return m===12&&d>=10?y:m===1?y-1:null;
}
function yearStats(year){
  const inYear=iso=>!!iso&&iso.slice(0,4)===String(year);
  const out={year,leaves:0,photos:0,added:0,rooted:0,watered:0,champion:null,grower:null};
  scope().forEach(p=>{
    const photos=mainPhotos(p).filter(x=>inYear(x.date)),leaves=photos.filter(x=>x.newLeaf).length;
    out.photos+=photos.length;
    out.leaves+=leaves;
    if(inYear(p.createdAt))out.added++;
    const c=cuttingInfo(p);
    if(c&&c.firstRootDay!==null&&inYear(plusDays(c.startDate,c.firstRootDay)))out.rooted++;
    const days=new Set((p.documents||[]).filter(d=>d.watered).map(d=>d.date).concat(p.water?p.water.log:[]).filter(inYear));
    out.watered+=days.size;
    if(leaves&&photos.length>1&&(!out.champion||leaves>out.champion.leaves))out.champion={p,leaves,first:photos[0],last:photos[photos.length-1]};
    const h=metricPoints(p,"height").filter(x=>inYear(x.date)),cm=h.length>1?h[h.length-1].v-h[0].v:0;
    if(cm>0&&(!out.grower||cm>out.grower.cm))out.grower={p,cm};
  });
  return out;
}
/* Only figures worth showing, largest group first. The same list is used on the page and in the image. */
function yearFigures(s){
  return [[s.leaves,s.leaves===1?"nytt blad":"nya blad"],[s.photos,s.photos===1?"bild":"bilder"],[s.added,s.added===1?"ny växt":"nya växter"],
    [s.rooted,s.rooted===1?"rotad stickling":"rotade sticklingar"],[s.watered,s.watered===1?"vattning":"vattningar"]].filter(x=>x[0]>0).slice(0,4);
}
function yearReviewHtml(year=reviewYear()){
  if(!year)return "";
  const s=yearStats(year);
  if(!s.leaves&&s.photos<5)return "";
  const c=s.champion;
  const pics=c?`<div class="yr-pics">${[[c.first,"Först"],[c.last,"Senast"]].map(([x,l])=>`<figure><img data-pid="${x.id}" src="${imgSrc(x)}" alt="${escapeHtml(`${c.p.name}, ${formatDate(x.date)}`)}"><figcaption>${l}, ${dm(x.date)}</figcaption></figure>`).join("")}</div>
    <p>Årets växt är ${plantLink(c.p)} med ${plural(c.leaves,"nytt blad","nya blad")}.</p>`:"";
  return `<section class="yr" id="yearReview"><h2 class="display">Växtåret ${year}</h2>
    <div class="yr-figures">${yearFigures(s).map(f=>`<div><strong class="display">${f[0]}</strong><span>${f[1]}</span></div>`).join("")}</div>
    ${pics}${s.grower?`<p>Mest på höjden: ${plantLink(s.grower.p)}, ${dec(s.grower.cm)} cm.</p>`:""}
    <button class="due-btn" id="yearShare" onclick="shareYear(${year})">Dela som bild</button></section>`;
}

/* ── Shareable image, 1080 × 1350 ── */
const YEAR_LEAF="M50 95C18 80 5 50 17 26 27 8 45 8 50 21 55 8 73 8 83 26 95 50 82 80 50 95Z";
const YEAR_VEINS="M50 92V32M15 40l22 8M13 57l24 3M22 75l18-7M85 40L63 48M87 57L63 60M78 75L60 68";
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
function fitText(ctx,text,max){
  if(ctx.measureText(text).width<=max)return text;
  let t=text;
  while(t.length>1&&ctx.measureText(t+"…").width>max)t=t.slice(0,-1);
  return t.trimEnd()+"…";
}
async function yearImage(year){
  const s=yearStats(year),W=1080,H=1350,cv=document.createElement("canvas"),ctx=cv.getContext("2d");
  const family=getComputedStyle(document.body).fontFamily,font=(w,px)=>{ctx.font=`${w} ${px}px ${family}`};
  cv.width=W;cv.height=H;
  if(document.fonts&&document.fonts.ready)await document.fonts.ready;
  ctx.fillStyle="#0F3D2C";ctx.fillRect(0,0,W,H);
  ctx.save();ctx.translate(W-230,54);ctx.scale(1.55,1.55);
  ctx.fillStyle="#CDEB4B";ctx.fill(new Path2D(YEAR_LEAF));
  ctx.strokeStyle="#0F3D2C";ctx.lineWidth=4.5;ctx.lineCap="round";ctx.stroke(new Path2D(YEAR_VEINS));ctx.restore();
  ctx.textBaseline="alphabetic";ctx.fillStyle="#FFFFFF";
  font(800,104);ctx.fillText("Växtåret",64,158);
  ctx.fillStyle="#CDEB4B";ctx.fillText(String(year),64,264);
  let y=330;
  if(s.champion){
    const c=s.champion,w=(W-128-32)/2,h=560;
    const pair=[c.first,c.last];
    for(let i=0;i<2;i++){
      const x=64+i*(w+32),img=await loadImage(await photoUrl(pair[i].id)),k=Math.max(w/img.width,h/img.height);
      ctx.save();leafBox(ctx,x,y,w,h);ctx.clip();
      ctx.drawImage(img,x+(w-img.width*k)/2,y+(h-img.height*k)/2,img.width*k,img.height*k);
      const g=ctx.createLinearGradient(0,y+h-130,0,y+h);g.addColorStop(0,"rgba(8,30,21,0)");g.addColorStop(1,"rgba(8,30,21,.8)");
      ctx.fillStyle=g;ctx.fillRect(x,y+h-130,w,130);
      ctx.fillStyle="#FFFFFF";font(700,34);ctx.fillText(formatDate(pair[i].date),x+30,y+h-34);
      ctx.restore();
    }
    y+=h+70;
    ctx.fillStyle="#FFFFFF";font(700,42);
    ctx.fillText(fitText(ctx,`${c.p.name}: ${plural(c.leaves,"nytt blad","nya blad")}`,W-128),64,y);
    y+=40;
  }
  const f=yearFigures(s),cols=2,cw=(W-128)/cols,rows=Math.ceil(f.length/cols),rowH=Math.min(190,(H-64-y)/Math.max(1,rows));
  f.forEach((q,i)=>{
    const x=64+(i%cols)*cw,b=y+Math.floor(i/cols)*rowH+100;
    ctx.fillStyle="#CDEB4B";font(800,100);ctx.fillText(String(q[0]),x,b);
    ctx.fillStyle="#D5E5D6";font(600,34);ctx.fillText(q[1],x,b+44);
  });
  return new Promise((resolve,reject)=>cv.toBlob(b=>b?resolve(b):reject(new Error("Image could not be encoded")),"image/jpeg",.9));
}
let yearReady=null;
async function shareYear(year){
  const btn=$("yearShare");
  if(!btn||btn.disabled)return;
  btn.disabled=true;
  try{
    if(!yearReady||yearReady.key!==activeGroup+year+readRevision())yearReady={key:activeGroup+year+readRevision(),blob:await yearImage(year)};
    if(await shareOrSave(yearReady.blob,`vaxtaret-${year}.jpg`,"Bilden sparades")==="tap")toast("Bilden är klar. Tryck en gång till för att dela den.");
  }catch(e){yearReady=null;toast("Kunde inte skapa bilden")}
  finally{btn.disabled=false}
}
