/* ───────── Ad ─────────
   A heading, a text and photos for selling a plant, put together from what has been logged. Everything can be changed
   before it is copied or shared. A problem the plant has or recently had is part of the text, so that the buyer knows. */
const AD_PHOTOS=12,AD_PROBLEM_DAYS=60;
let ad=null;   /* {id, photos: Set of the chosen ones} */
/* The name in the app is often a label such as "Albo #1", so the variety is used when it is known. Buyers search for the genus. */
function adTitle(p){
  const c=cuttingInfo(p),now=leavesNow(p),name=p.info&&p.info.sort||p.name.replace(/\s*#\s*\d+$/,"");
  return [groupOf(p)==="monstera"&&!/monstera/i.test(name)?`Monstera ${name}`:name,
    c&&!c.potted?c.firstRootDay!==null?"rotad stickling":"stickling":"",now&&now.n?`${dec(now.n)} blad`:""].filter(Boolean).join(", ");
}
function adText(p){
  const latest=k=>{const q=metricPoints(p,k).pop();return q?q.v:null},usual=k=>{const q=latestClimate(p,k);return q?q.v:null},day=iso=>`${dm(iso)} ${iso.slice(0,4)}`;
  const lines=[],now=leavesNow(p),big=latest("largestLeaf"),tall=latest("height"),white=latest("white"),pot=num(p.info&&p.info.kruka),soil=p.info&&p.info.jord,c=cuttingInfo(p);
  const leaves=now&&now.n?`${dec(now.n)} blad${big?`, det största är ${dec(big)} cm`:""}`:big?`Största bladet är ${dec(big)} cm`:"";
  lines.push([leaves,tall?`${dec(tall)} cm hög`:"",white!==null?`Bladet jag mätte senast är ${dec(white)} % vitt`:""]);
  lines.push([pot>0?`Står i en kruka på ${dec(pot)} cm`:"",soil?`Jord: ${soil}`:""]);
  if(c)lines.push([`Stickling, startad ${day(c.startDate)}${p.cutting.medium?` i ${p.cutting.medium.toLowerCase()}`:""}`,c.firstRootDay!==null?`De första rötterna kom efter ${plural(c.firstRootDay,"dag","dagar")}`:"",c.pottedDate?`Planterad ${day(c.pottedDate)}`:""]);
  const every=averageLeafInterval(plantPhotos(p)),water=usualGap(p.water?waterDates(p):p.documents.filter(d=>d.watered).map(d=>d.date));
  lines.push([every?`Ger ett nytt blad ungefär ${everyText(every).toLowerCase()}`:"",water?`Vattnas ungefär ${everyText(water).toLowerCase()}`:""]);
  const air=[usual("temperature"),usual("humidity"),usual("ppfd")],used=[air[0]!==null?`${dec(air[0])} °C`:"",air[1]!==null?`${dec(air[1])} % luftfuktighet`:"",air[2]!==null?`${dec(air[2],0)} PPFD`:""].filter(Boolean);
  if(used.length)lines.push([`Van vid ungefär ${listed(used)}`]);
  (p.issues||[]).forEach(i=>{
    if(!i.solved)lines.push([`Har ${lowerType(i)} just nu${i.treatments.length?" och behandlas":""}`,i.treatments.length?`Senast behandlad ${dm(i.treatments[i.treatments.length-1])}`:""]);
    else if(daysBetween(i.solved,today())<=AD_PROBLEM_DAYS)lines.push([`Hade ${lowerType(i)}, löst ${dm(i.solved)}`]);
  });
  const s=p.sale;
  if(s&&s.note)lines.push([s.note]);
  if(s&&s.price!=null)lines.push([`Pris: ${kr(s.price)}`]);
  return lines.map(l=>l.filter(Boolean).map(t=>cap(t).replace(/[.\s]+$/,"")).join(". ")).filter(Boolean).map(t=>/^Pris/.test(t)?`\n${t}`:`${t}.`).join("\n").trim();
}
/* "a, b och c" */
function listed(l){return l.length<2?l.join(""):`${l.slice(0,-1).join(", ")} och ${l[l.length-1]}`}
function openAd(id){
  const p=plantById(id);
  if(!p)return;
  const photos=p.photos.slice().sort(latestFirst),first=[mainPhotos(p).pop(),photos.find(x=>x.closeUp),photos.find(x=>x.rootPhoto)].filter(Boolean);
  ad={id,photos:new Set(first.map(x=>x.id))};
  sheetFor("adDialog",p);
  $("adTitle").value=adTitle(p);
  $("adText").value=adText(p);
  paintAd();
  $("adDialog").showModal();
}
function paintAd(){
  const p=plantById(ad.id),list=p.photos.slice().sort(latestFirst),chosen=list.filter(x=>ad.photos.has(x.id));
  $("adPhotos").innerHTML=[...chosen,...list.filter(x=>!chosen.includes(x))].slice(0,AD_PHOTOS).sort(latestFirst).map(x=>{
    const on=ad.photos.has(x.id);
    return `<button type="button" data-id="${x.id}" class="${on?"on":""}" aria-pressed="${on}" aria-label="Bild från ${escapeHtml(formatDate(x.date))}"><img src="${imgSrc(x)}" data-pid="${x.id}" alt="" loading="lazy"><time>${dm(x.date)}</time></button>`;
  }).join("");
  $("adPhotosRow").hidden=!list.length;
  $("adCount").textContent=`${$("adTitle").value.length} tecken`;
  $("adShare").textContent=ad.photos.size?`Dela med ${plural(ad.photos.size,"bild","bilder")}`:"Dela texten";
}
async function copyAd(text,done){
  try{await navigator.clipboard.writeText(text);toast(done)}
  catch(e){toast("Kunde inte kopiera. Markera texten och kopiera den själv.")}
}
/* Photos and text go to the app that is chosen. Some apps only take the photos, so the text can be copied as well. */
async function shareAd(){
  const p=plantById(ad.id),text=[$("adTitle").value.trim(),$("adText").value.trim()].filter(Boolean).join("\n\n");
  const files=[];
  /* The whole plant first, since that is the photo most apps show in a list */
  for(const x of p.photos.filter(x=>ad.photos.has(x.id)).sort(latestFirst).sort((a,b)=>!!(a.closeUp||a.rootPhoto)-!!(b.closeUp||b.rootPhoto))){
    const b=await imageBlob(x.id);
    if(b)files.push(new File([b],`${fileNameOf(p)}-${files.length+1}.jpg`,{type:b.type}));
  }
  const data=files.length?{text,files}:{text};
  try{
    if(navigator.share&&(!files.length||navigator.canShare&&navigator.canShare(data))){await navigator.share(data);return}
  }catch(e){if(e&&e.name==="AbortError")return}
  await copyAd(text,"Texten är kopierad");
}
$("adPhotos").onclick=e=>{
  const b=e.target.closest("button");
  if(!b)return;
  if(!ad.photos.delete(b.dataset.id))ad.photos.add(b.dataset.id);
  const at=$("adPhotos").scrollLeft;
  paintAd();
  $("adPhotos").scrollLeft=at;
};
$("adTitle").addEventListener("input",paintAd);
$("adCopyTitle").onclick=()=>copyAd($("adTitle").value.trim(),"Rubriken är kopierad");
$("adCopy").onclick=()=>copyAd($("adText").value.trim(),"Texten är kopierad");
savesForm("adShare",shareAd);
