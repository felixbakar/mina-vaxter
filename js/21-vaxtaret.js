/* ───────── Year in review: shown from 10 December to the end of January ───────── */
function reviewYear(iso=today()){
  const [y,m,d]=iso.split("-").map(Number);
  return m===12&&d>=10?y:m===1?y-1:null;
}
function yearStats(year){return periodStats(String(year))}
/* What happened in a period, given as the start of its dates: "2026" or "2026-11" */
function periodStats(period){
  const inYear=iso=>!!iso&&iso.startsWith(period);
  const out={leaves:0,photos:0,added:0,rooted:0,watered:0,champion:null,grower:null};
  scope().forEach(p=>{
    const photos=plantPhotos(p).filter(x=>inYear(x.date)),whole=mainPhotos(p).filter(x=>inYear(x.date)),leaves=photos.filter(x=>x.newLeaf).length;
    out.photos+=photos.length;
    out.leaves+=leaves;
    if(inYear(p.createdAt))out.added++;
    const c=cuttingInfo(p);
    if(c&&c.firstRootDay!==null&&inYear(plusDays(c.startDate,c.firstRootDay)))out.rooted++;
    const days=new Set((p.documents||[]).filter(d=>d.watered).map(d=>d.date).concat(p.water?p.water.log:[]).filter(inYear));
    out.watered+=days.size;
    if(leaves&&whole.length>1&&(!out.champion||leaves>out.champion.leaves))out.champion={p,leaves,first:whole[0],last:whole[whole.length-1]};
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

/* ── The month that was, shown in the collection during the first days of the next one ── */
const RECAP_DAYS=7;
function recapMonth(iso=today()){return +iso.slice(8)<=RECAP_DAYS?monthOf(iso,-1):null}
function monthRecapHtml(month=recapMonth()){
  if(!month)return "";
  const s=periodStats(month),c=s.champion;
  if(!s.leaves&&s.photos<3)return "";
  return `<section class="yr recap" id="monthRecap"><h2 class="display">${cap(MONTHS_LONG[+month.slice(5)-1])}</h2>
    <div class="yr-figures">${yearFigures(s).map(f=>`<div><strong class="display">${f[0]}</strong><span>${f[1]}</span></div>`).join("")}</div>
    ${c?`<p>Flest nya blad fick ${plantLink(c.p)}${c.leaves>1?`, ${c.leaves} st`:""}.</p>`:""}${s.grower?`<p>Mest på höjden: ${plantLink(s.grower.p)}, ${dec(s.grower.cm)} cm.</p>`:""}
    <button class="due-btn" onclick="shareMonth(this,'${month}')">Dela som bild</button></section>`;
}

/* ── Shareable image, 1080 × 1350 ── */
async function yearImage(year){
  const s=yearStats(year),W=1080,H=1350,cv=document.createElement("canvas"),ctx=cv.getContext("2d");
  const font=(w,px,narrow)=>canvasFont(ctx,w,px,narrow);
  cv.width=W;cv.height=H;
  if(document.fonts&&document.fonts.ready)await document.fonts.ready;
  ctx.fillStyle="#0F3D2C";ctx.fillRect(0,0,W,H);
  canvasLeaf(ctx,W-230,54,1.55);
  ctx.textBaseline="alphabetic";ctx.fillStyle="#FFFFFF";
  font(800,128,true);ctx.fillText("Växtåret",60,160);
  ctx.fillStyle="#CDEB4B";ctx.fillText(String(year),60,272);
  let y=330;
  if(s.champion){
    const c=s.champion,w=(W-128-32)/2,h=560;
    const pair=[c.first,c.last];
    for(let i=0;i<2;i++){
      const x=64+i*(w+32),img=await loadImage(await photoUrl(pair[i].id));
      ctx.save();leafBox(ctx,x,y,w,h);ctx.clip();
      drawCover(ctx,img,x,y,w,h);
      const g=ctx.createLinearGradient(0,y+h-130,0,y+h);g.addColorStop(0,"rgba(8,30,21,0)");g.addColorStop(1,"rgba(8,30,21,.8)");
      ctx.fillStyle=g;ctx.fillRect(x,y+h-130,w,130);
      ctx.fillStyle="#FFFFFF";font(700,34);ctx.fillText(formatDate(pair[i].date),x+30,y+h-34);
      ctx.restore();
    }
    y+=h+70;
    ctx.fillStyle="#FFFFFF";font(700,42);
    const count=`: ${plural(c.leaves,"nytt blad","nya blad")}`;   /* a long name is shortened, never the number */
    ctx.fillText(fitText(ctx,c.p.name,W-128-ctx.measureText(count).width)+count,64,y);
    y+=40;
  }
  const f=yearFigures(s),cols=2,cw=(W-128)/cols,rows=Math.ceil(f.length/cols),rowH=Math.min(190,(H-64-y)/Math.max(1,rows));
  f.forEach((q,i)=>{
    const x=64+(i%cols)*cw,b=y+Math.floor(i/cols)*rowH+100;
    ctx.fillStyle="#CDEB4B";font(800,104,true);ctx.fillText(String(q[0]),x,b);
    ctx.fillStyle="#D5E5D6";font(600,34);ctx.fillText(q[1],x,b+44);
  });
  return toJpeg(cv);
}
function shareYear(year){return shareImage($("yearShare"),`vaxtaret-${year}.jpg`,()=>yearImage(year))}
