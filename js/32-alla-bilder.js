/* ───────── All photos, of a plant and of the collection ─────────
   Grouped by year, latest first. "Välj" marks several photos, to move or delete them together. */
let galleryPlant=null,gallerySel=null,galleryClose=true;   /* gallerySel is a Set while photos are being chosen, otherwise null */
function openGallery(id){
  const p=plantById(id);
  if(!p||!p.photos.length)return;
  galleryPlant=id;
  gallerySel=null;
  sheetFor("galleryDialog",p);
  paintGallery();
  $("galleryDialog").showModal();
}
function galleryTile(x){
  const kind=x.rootPhoto?"Rotbild":x.newLeaf?"Nytt blad":x.newLeafPending?"Blad på väg":x.closeUp?"Närbild":"Bild",on=gallerySel&&gallerySel.has(x.id);
  return `<button type="button" data-id="${x.id}" class="${on?"on":""}"${gallerySel?` aria-pressed="${on}"`:""} aria-label="${kind}, ${escapeHtml(formatDate(x.date))}"><img src="${imgSrc(x)}" data-pid="${x.id}" alt="" loading="lazy">${x.rootPhoto?`<i class="root">${ic("root")}</i>`:x.newLeaf?`<i class="leaf"></i>`:x.closeUp?`<i class="close">${ic("macro")}</i>`:""}<time>${dm(x.date)}</time></button>`;
}
function paintGallery(){
  const p=plantById(galleryPlant);
  if(!p)return;
  const years=new Map(),n=gallerySel?gallerySel.size:0;
  p.photos.slice().sort(latestFirst).forEach(x=>{const k=x.date.slice(0,4);if(!years.has(k))years.set(k,[]);years.get(k).push(x)});
  $("galleryBody").innerHTML=[...years].map(([k,list])=>`<section><h3 class="display">${k} <small>${list.length}</small></h3><div class="gal">${list.map(galleryTile).join("")}</div></section>`).join("");
  $("galleryPick").textContent=gallerySel?"Avbryt val":"Välj";
  $("galleryClose").hidden=!!gallerySel;
  $("galleryMove").hidden=$("galleryDelete").hidden=!gallerySel;
  $("galleryMove").disabled=$("galleryDelete").disabled=!n;
  const chosen=n?p.photos.filter(x=>gallerySel.has(x.id)&&!x.rootPhoto):[];
  galleryClose=chosen.some(x=>!x.closeUp);
  $("galleryMark").hidden=!gallerySel;
  $("galleryMark").disabled=!chosen.length;
  $("galleryMark").textContent=chosen.length&&!galleryClose?"Till tidslinjen":"Gör till närbild";
  $("galleryDelete").textContent=n?`Ta bort ${n}`:"Ta bort";
  const others=plants.filter(x=>x!==p&&!isGone(x));
  $("galleryMove").innerHTML=`<option value="">${n?`Flytta ${n} till`:"Flytta till"}</option>`+Object.keys(GROUPS).map(g=>{
    const list=others.filter(x=>groupOf(x)===g);
    return list.length?`<optgroup label="${GROUPS[g].name}">${list.map(x=>`<option value="${x.id}">${escapeHtml(x.name)}</option>`).join("")}</optgroup>`:"";
  }).join("");
}
$("galleryBody").addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(!b)return;
  const id=b.dataset.id;
  if(!gallerySel){$("galleryDialog").close();openPhotoById(galleryPlant,id);return}
  if(gallerySel.has(id))gallerySel.delete(id);else gallerySel.add(id);
  const at=$("galleryDialog").scrollTop;
  paintGallery();
  $("galleryDialog").scrollTop=at;
  const again=[...$("galleryBody").querySelectorAll("button")].find(x=>x.dataset.id===id);
  if(again)again.focus({preventScroll:true});
});
$("galleryPick").onclick=()=>{gallerySel=gallerySel?null:new Set();paintGallery()};
$("galleryMove").onchange=async()=>{
  const to=$("galleryMove").value,ids=[...gallerySel||[]];
  if(!to||!ids.length)return;
  $("galleryDialog").close();
  await movePhotos(ids,galleryPlant,to);
};
$("galleryMark").onclick=async()=>{
  const ids=[...gallerySel||[]],id=galleryPlant;
  $("galleryDialog").close();
  await setCloseUp(id,ids,galleryClose);
};
$("galleryDelete").onclick=async()=>{
  const ids=[...gallerySel||[]],id=galleryPlant;
  if(!ids.length)return;
  $("galleryDialog").close();
  await deletePhotos(id,ids);
};
$("galleryClose").onclick=()=>$("galleryDialog").close();

/* ── Every photo in the collection, by month ── */
const RECENT_SHOWN=6,PHOTO_PAGE=90;
let photosShown=PHOTO_PAGE;
function allPhotos(){return scope().flatMap(p=>p.photos.map(x=>({p,x,date:x.date}))).sort(latestFirst)}
function photoTile({p,x}){
  return `<button type="button" data-plant="${p.id}" data-id="${x.id}" aria-label="${escapeHtml(p.name)}, ${escapeHtml(formatDate(x.date))}"><img src="${imgSrc(x)}" data-pid="${x.id}" alt="" loading="lazy">${x.newLeaf?`<i class="leaf"></i>`:""}<time>${escapeHtml(p.name)}</time></button>`;
}
function latestPhotosHtml(){
  const list=allPhotos(),shown=list.length>=RECENT_SHOWN,sort=plants.filter(p=>!isGone(p)).length>1;
  if(!shown&&!sort)return "";
  return `<section class="sec" id="latestPhotos"><div class="sec-head"><h2 class="display">${shown?"Senaste bilder":"Bilder"}</h2>${shown?`<button class="link-btn" onclick="openAllPhotos()">Alla ${list.length}</button>`:""}</div>
    ${shown?`<div class="gal every">${list.slice(0,RECENT_SHOWN).map(photoTile).join("")}</div>`:`<p class="muted" style="margin:0">Har du fotat flera växter med telefonens kamera? Välj alla bilder på en gång och tryck på rätt växt för varje bild.</p>`}
    ${sort?`<button class="compare-btn wide" onclick="pickSortFiles()">${ic("gallery")}Sortera in bilder</button>`:""}
    ${wallPlants().length>1?`<button class="compare-btn wide" onclick="shareCollection(this)">${ic("share")}Samlingen som bild</button>`:""}</section>`;
}
function paintAllPhotos(){
  const list=allPhotos(),months=new Map();
  list.slice(0,photosShown).forEach(e=>{const k=e.date.slice(0,7);if(!months.has(k))months.set(k,[]);months.get(k).push(e)});
  $("photosBody").innerHTML=[...months].map(([k,l])=>`<section><h3 class="display">${cap(MONTHS_LONG[+k.slice(5)-1])} <small>${k.slice(0,4)}</small></h3><div class="gal every">${l.map(photoTile).join("")}</div></section>`).join("")+
    (list.length>photosShown?`<button type="button" class="compare-btn wide" id="photosMore">Visa fler</button>`:"");
}
function openAllPhotos(){
  photosShown=PHOTO_PAGE;
  paintAllPhotos();
  $("photosDialog").showModal();
}
document.addEventListener("click",e=>{
  if(e.target.id==="photosMore"){photosShown+=PHOTO_PAGE;const d=$("photosDialog"),at=d.scrollTop;paintAllPhotos();d.scrollTop=at;return}
  const b=e.target.closest(".every button");
  if(!b)return;
  if($("photosDialog").open)$("photosDialog").close();
  openPhotoById(b.dataset.plant,b.dataset.id);
});
$("photosClose").onclick=()=>$("photosDialog").close();
