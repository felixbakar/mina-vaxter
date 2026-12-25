/* ───────── Things that are there twice ─────────
   Finds entries with the same content and photos from the same day that look the same, also on two different plants.
   Nothing is removed until the user says which one. */
const relatives=(a,b)=>a.parentId===b.id||b.parentId===a.id||!!a.parentId&&a.parentId===b.parentId;
let twins=null;   /* [{photos: [{p, x}, {p, x}]} or {icon, title, text, remove}] while the list is open */
/* Every entry but the first that says the same thing on the same day. An entry with a photo of its own is left alone. */
function twinDocs(p){
  const seen=new Set();
  return p.documents.filter(d=>{
    if(d.damagePhoto)return false;
    const key=JSON.stringify(Object.entries(d).filter(([k,v])=>!["id","quick","place"].includes(k)&&v!==""&&v!==false&&v!=null).sort());
    return seen.has(key)||!seen.add(key);
  });
}
/* The later ones in a list of things that belong to no plant */
function twinsIn(list,key){
  const seen=new Set();
  return list.filter(x=>{const k=JSON.stringify(key(x));return seen.has(k)||!seen.add(k)});
}
/* A cutting starts with a photo of its mother, so relatives may share one */
async function twinPhotos(alive,each){
  const days=new Map(),out=[];
  plants.forEach(p=>p.photos.forEach(x=>{if(!days.has(x.date))days.set(x.date,[]);days.get(x.date).push({p,x})}));
  const several=[...days.values()].filter(l=>l.length>1);
  for(const [i,list] of several.entries()){
    each(i+1,several.length);
    const seen=[];
    for(const e of list){
      if(!alive())return out;
      const colours=await photoUrl(e.x.id,"thumb").then(coloursOf).catch(()=>null);
      if(!colours)continue;
      const twin=seen.find(s=>(s.p===e.p||!relatives(s.p,e.p))&&sameColours(s.colours,colours));
      if(twin)out.push({photos:[twin,e]});
      seen.push({...e,colours});
    }
  }
  return out;
}
function twinThings(){
  const out=[];
  plants.forEach(p=>{
    twinDocs(p).forEach(d=>out.push({icon:"doc",title:p.name,text:`${formatDate(d.date)}: ${[sentence(CARE.filter(c=>d[c.key]).map(c=>c.label)),docReadings(d),d.note].filter(Boolean).join(". ")||"Tom loggning"}`,remove:()=>deleteDocumentation(p.id,d.id)}));
  });
  plants.filter(p=>!p.photos.length&&!p.documents.length&&plants.some(q=>q!==p&&q.name===p.name&&q.createdAt===p.createdAt&&groupOf(q)===groupOf(p)&&(q.photos.length||q.documents.length||q.id<p.id)))
    .forEach(p=>out.push({icon:"leaf",title:p.name,text:"Finns två gånger, och den här är tom",remove:async()=>{await deletePlant(p.id);return !plants.includes(p)}}));
  const loose=(icon,get,save,key,text)=>twinsIn(get(),key).forEach(x=>out.push({icon,title:x.name,text,remove:async()=>{
    await save(get().filter(y=>y!==x));
    toast(`${x.name} togs bort`,{label:"Ångra",run:async()=>{await save([...get(),x]);render();toast(`${x.name} är tillbaka`)}});
  }}));
  loose("tag",()=>wishes,saveWishes,w=>[w.name,w.price,w.link,w.note,w.group],"Önskan finns två gånger");
  loose("bell",()=>chores,saveChores,c=>[c.name,c.plant,c.every,c.next],"Påminnelsen finns två gånger");
  loose("tag",()=>costs,saveCosts,c=>[c.name,c.amount,c.date],"Utgiften finns två gånger");
  return out;
}
async function openTwins(){
  const mine=twins=[],alive=()=>twins===mine;
  $("twinList").innerHTML="";
  $("twinText").textContent="Letar.";
  $("twinDialog").showModal();
  const photos=await twinPhotos(alive,(i,n)=>{$("twinText").textContent=`Jämför bilder, dag ${i} av ${n}`});
  if(!alive())return;
  twins=[...photos,...twinThings()];
  paintTwins();
}
function paintTwins(){
  const n=twins.length;
  $("twinText").textContent=n?`${plural(n,"sak","saker")} ser ut att finnas två gånger. Ta bort den som är fel, eller låt den vara om den ska vara där.`:"Inget finns två gånger.";
  $("twinList").innerHTML=twins.map((t,i)=>t.photos
    ?`<li class="twin-photos"><time>${escapeHtml(formatDate(t.photos[0].x.date))}</time>${t.photos.map(({p,x},k)=>`<div><img src="${imgSrc(x)}" data-pid="${x.id}" alt="" loading="lazy"><b>${escapeHtml(p.name)}</b><button type="button" class="due-btn ghost" data-i="${i}" data-k="${k}" aria-label="Ta bort bilden på ${escapeHtml(p.name)}, ${k?"den andra":"den första"}">Ta bort</button></div>`).join("")}</li>`
    :`<li class="twin-thing"><i>${ic(t.icon)}</i><div><b>${escapeHtml(t.title)}</b><span>${escapeHtml(clip(t.text,140))}</span></div><button type="button" class="due-btn ghost" data-i="${i}" aria-label="Ta bort: ${escapeHtml(t.title)}">Ta bort</button></li>`).join("");
}
$("twinList").onclick=async e=>{
  const b=e.target.closest("button");
  if(!b)return;
  const t=twins[+b.dataset.i];
  if(!t||t.gone)return;
  t.gone=true;
  const gone=t.photos&&t.photos[+b.dataset.k];
  if(gone)await deletePhotos(gone.p.id,[gone.x.id]);
  else{
    if(await t.remove()===false){t.gone=false;return}   /* the user said no */
    render();
  }
  if(!twins)return;
  twins=twins.filter(q=>q!==t&&!(gone&&q.photos&&q.photos.some(e=>e.x===gone.x)));
  paintTwins();
};
$("openTwins").onclick=()=>{$("backupDialog").close();openTwins()};
$("twinClose").onclick=()=>$("twinDialog").close();
$("twinDialog").addEventListener("close",e=>{if(e.target===$("twinDialog")&&!$("twinDialog").open){twins=null;$("twinList").innerHTML=""}});
