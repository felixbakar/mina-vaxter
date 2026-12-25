/* ───────── For whoever looks after the plants ─────────
   What has to be done while the user is away, day by day, as a text to send together with pictures that tell which plant
   is which: the maps of the places, and otherwise a photo of each plant with its name. */
const SITTER_DAYS=7,SITTER_MOST=60;
/* Every time something is due from today to the last day, assuming that it is done in time: {n, p, place, type} */
function sitterTasks(until){
  const t=dayNum(today()),end=dayNum(until),out=[];
  const repeat=(p,iso,snooze,type,gap)=>{
    let n=Math.max(t,dayNum(snooze&&snooze>iso?snooze:iso));
    for(let i=0;n<=end&&i<SITTER_MOST;i++){
      out.push({n,p,place:p&&p.info&&p.info.plats||"",type});
      const days=gap(n);
      if(!(days>0))break;
      n+=Math.max(1,Math.round(days));
    }
  };
  plants.filter(p=>!isGone(p)).forEach(p=>{
    const w=waterInfo(p),f=feedInfo(p),c=changeInfo(p);
    if(w)repeat(p,w.dueDate,p.water.snooze,"Vattna",n=>waterGap(p.water,n));
    if(f)repeat(p,f.due,p.feed.snooze,"Ge näring",()=>p.feed.every);
    if(c)repeat(p,c.due,p.cutting.change.snooze,"Byt vatten",()=>p.cutting.change.every);
    activeIssues(p).forEach(i=>{const d=issueInfo(i).due;if(d)repeat(p,d,i.snooze,`Behandla mot ${lowerType(i)}`,()=>i.every)});
  });
  chores.filter(c=>c.next&&(!c.plant||plants.some(p=>p.id===c.plant&&!isGone(p)))).forEach(c=>repeat(c.plant?plantById(c.plant):null,c.next,null,c.name,()=>c.every||0));
  return out.sort((a,b)=>a.n-b.n);
}
/* "Vattna i Växtskåpet: Albo #1 och Deliciosa" */
function sitterLines(tasks){
  const by=new Map();
  tasks.forEach(x=>{const key=x.type+"\n"+x.place;if(!by.has(key))by.set(key,[]);by.get(key).push(x)});
  return [...by.values()].map(l=>{
    const {type,place,p}=l[0];
    return p?`${type}${place?` (${place})`:""}: ${listed(l.map(x=>x.p.name))}`:type;
  });
}
function sitterText(from,to){
  const start=dayNum(from),tasks=sitterTasks(to),before=tasks.filter(x=>x.n<start),days=new Map(),out=[`Växterna ${dm(from)} till ${dm(to)}`];
  tasks.filter(x=>x.n>=start).forEach(x=>{if(!days.has(x.n))days.set(x.n,[]);days.get(x.n).push(x)});
  days.forEach((l,n)=>{
    const iso=numIso(n);
    out.push("",`${cap(WEEKDAYS[new Date(n*864e5).getUTCDay()])} ${dm(iso)}`,...sitterLines(l));
  });
  if(!days.size)out.push("","Inget behöver göras de här dagarna.");
  return {text:out.join("\n"),before:[...new Set(sitterLines(before))],plants:[...new Set(tasks.filter(x=>x.n>=start&&x.p).map(x=>x.p))]};
}
/* ── The pictures ── */
/* The map of a place with the names of these plants on it */
async function mapImage(m,list){
  const W=1080,H=Math.round(W/m.ratio),cv=document.createElement("canvas"),ctx=cv.getContext("2d");
  cv.width=W;cv.height=H;
  if(document.fonts&&document.fonts.ready)await document.fonts.ready;
  drawCover(ctx,await loadImage(mapUrl(m)),0,0,W,H);
  canvasFont(ctx,700,34);
  m.pins.forEach(q=>{
    const p=list.find(p=>p.id===q.id);
    if(!p)return;
    const text=fitText(ctx,p.name,W*.42),w=ctx.measureText(text).width+44,h=62,x=Math.max(8,Math.min(W-w-8,q.x*W-w/2)),y=Math.max(8,Math.min(H-h-8,q.y*H-h/2));
    ctx.fillStyle="#FFFFFF";leafBox(ctx,x,y,w,h,22,8);ctx.fill();
    ctx.fillStyle="#12261C";ctx.fillText(text,x+22,y+43);
  });
  return toJpeg(cv);
}
async function sitterFiles(list){
  const files=[],left=new Set(list),add=(blob,name)=>files.push(new File([blob],name+".jpg",{type:"image/jpeg"}));
  for(const m of maps){
    const here=[...left].filter(p=>groupOf(p)===m.group&&p.info&&p.info.plats===m.place&&m.pins.some(q=>q.id===p.id));
    if(!here.length)continue;
    add(await mapImage(m,here),fileNameOf({name:m.place}));
    here.forEach(p=>left.delete(p));
  }
  const rest=[...left].slice(0,WALL_MAX);
  if(rest.length)add(await wallImage("Växter att sköta",plural(rest.length,"växt","växter"),rest,p=>p.info&&p.info.plats||""),"vaxter");
  return files;
}

/* ── The sheet ── */
let sitter=null;   /* what sitterText gave for the chosen days, and the pictures once they have been drawn */
function openSitter(){
  $("sitterFrom").min=$("sitterTo").min=today();
  $("sitterFrom").value=plusDays(today(),1);
  $("sitterTo").value=plusDays(today(),SITTER_DAYS);
  paintSitter();
  $("sitterDialog").showModal();
}
function paintSitter(){
  const from=$("sitterFrom").value>=today()?$("sitterFrom").value:today(),last=plusDays(from,SITTER_MOST),to=$("sitterTo").value;
  sitter=sitterText(from,to<from?from:to>last?last:to);
  $("sitterText").value=sitter.text;
  $("sitterBefore").hidden=!sitter.before.length;
  $("sitterBefore").innerHTML=sitter.before.length?`<b>Gör det här innan du åker</b>${sitter.before.map(l=>`<span>${escapeHtml(l)}</span>`).join("")}`:"";
}
async function shareSitter(){
  const text=$("sitterText").value.trim(),files=sitter.files=sitter.files||await sitterFiles(sitter.plants),data=files.length?{text,files}:{text};
  try{
    if(navigator.share&&(!files.length||navigator.canShare&&navigator.canShare(data))){await navigator.share(data);return}
  }catch(e){
    if(e&&e.name==="AbortError")return;
    if(e&&e.name==="NotAllowedError"){toast("Bilderna är klara. Tryck en gång till för att dela.");return}
  }
  await copyAd(text,"Texten är kopierad");
}
["sitterFrom","sitterTo"].forEach(id=>$(id).addEventListener("change",paintSitter));
$("sitterCopy").onclick=()=>copyAd($("sitterText").value.trim(),"Texten är kopierad");
savesForm("sitterShare",shareSitter);
