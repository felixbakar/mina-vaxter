/* ───────── Care card ─────────
   A picture for whoever takes over a plant: what it is used to, from what has been logged. Notes, prices, places and
   where it was bought are private and are never on it. */
const CARD_GAPS=6;
/* The usual number of days between the latest dates: the median, so that one long break does not count.
   Null when there are too few to say anything. */
function usualGap(dates){
  const d=[...new Set(dates)].sort().slice(-CARD_GAPS-1).map(dayNum),gaps=d.slice(1).map((n,i)=>n-d[i]).sort((a,b)=>a-b);
  return gaps.length<3?null:gaps[gaps.length>>1];
}
function everyText(n){return n===1?"Varje dag":n===2?"Varannan dag":`Var ${n}:${ordinalEnd(n)} dag`}
/* The rows of the card, [label, text] */
function careFacts(p){
  const out=[],add=(label,text)=>{if(text)out.push([label,text])};
  const care=k=>p.documents.filter(d=>d[k]).map(d=>d.date),latest=k=>{const q=metricPoints(p,k).pop();return q?q.v:null};
  const now=leavesNow(p),tall=latest("height");
  add("Storlek",[now&&now.n?`${dec(now.n)} blad`:"",tall?`${dec(tall)} cm hög`:""].filter(Boolean).join(", "));
  const water=usualGap(p.water?waterDates(p):care("watered")),feed=p.feed&&p.feed.every||usualGap(care("fertilized")),l=dliInfo(p);
  add("Vatten",water&&everyText(water));
  add("Näring",feed&&everyText(feed));
  add("Ljus",[l.ppfd!==null?`${dec(l.ppfd,0)} PPFD`:"",l.h!==null?`${dec(l.h)} timmar per dygn`:""].filter(Boolean).join(", "));
  const [h,t]=["humidity","temperature"].map(k=>{const q=latestClimate(p,k);return q?q.v:null});
  add("Luft",[h!==null?`${dec(h)} % fukt`:"",t!==null?`${dec(t)} °C`:""].filter(Boolean).join(", "));
  add("Jord",p.info&&p.info.jord);
  const pot=num(p.info&&p.info.kruka),last=lastRepotted(p);
  add("Kruka",[pot>0?`${dec(pot)} cm`:"",last?`planterad ${dm(last)} ${last.slice(0,4)}`:""].filter(Boolean).join(", "));
  const c=cuttingInfo(p);
  if(c)add("Stickling",`${dm(c.startDate)} ${c.startDate.slice(0,4)}${c.firstRootDay!==null?`, rötter efter ${plural(c.firstRootDay,"dag","dagar")}`:""}`);
  const leaf=averageLeafInterval(plantPhotos(p));
  add("Nytt blad",leaf&&everyText(leaf));
  return out.map(([k,v])=>[k,cap(v)]);
}
const CARD_WARNING=["Bladen irriterar munnen om någon tuggar på dem.","Håll växten borta från djur och små barn."];
async function careCardImage(p){
  const facts=careFacts(p),photo=mainPhotos(p).pop(),sort=p.info&&p.info.sort,toxic=groupOf(p)==="monstera";
  const W=1080,photoH=photo?800:0,head=photoH+(sort?258:200),row=88,rowsH=facts.length*row,H=head+rowsH+(toxic?170:60);
  const cv=document.createElement("canvas"),ctx=cv.getContext("2d");
  cv.width=W;cv.height=H;
  if(document.fonts&&document.fonts.ready)await document.fonts.ready;
  ctx.fillStyle="#0F3D2C";ctx.fillRect(0,0,W,H);
  if(photo)drawCover(ctx,await loadImage(await photoUrl(photo.id)),0,0,W,photoH);
  ctx.fillStyle="#FFFFFF";
  ctx.fillText(shrinkText(ctx,p.name,W-290,124,60),52,photoH+148);
  if(sort){ctx.fillStyle="#D5E5D6";canvasFont(ctx,600,38);ctx.fillText(fitText(ctx,sort,W-290),54,photoH+212)}
  canvasLeaf(ctx,W-200,photoH+58,1.4);
  facts.forEach(([label,text],i)=>{
    const y=head+i*row;
    ctx.fillStyle="rgba(255,255,255,.18)";ctx.fillRect(52,y,W-104,2);
    ctx.fillStyle="#CDEB4B";canvasFont(ctx,800,42,true);ctx.fillText(label,54,y+59);
    ctx.fillStyle="#FFFFFF";canvasFont(ctx,600,36);ctx.fillText(fitText(ctx,text,W-54-290),290,y+57);
  });
  if(toxic){
    ctx.fillStyle="#D5E5D6";canvasFont(ctx,500,32);
    CARD_WARNING.forEach((t,i)=>ctx.fillText(t,54,head+rowsH+66+i*44));
  }
  return toJpeg(cv);
}
function shareCareCard(btn,id){
  const p=plantById(id);
  if(p)return shareImage(btn,`${fileNameOf(p)}-skotsel.jpg`,()=>careCardImage(p),"skotsel"+id);
}
function careCardButton(p){
  return careFacts(p).length?`<button class="compare-btn wide" onclick="shareCareCard(this,'${p.id}')">${ic("share")}Dela skötselkort</button>`:"";
}
