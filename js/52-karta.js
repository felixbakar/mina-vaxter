/* ───────── Map of a place ─────────
   A photo of a cabinet, a shelf or a window with a pin for every plant that stands there. Kept in the META store under
   "maps", and in complete backups: {place, group, image, ratio, pins: [{id, x, y}], at}. image is a small photo as a data
   URL, so that it follows the map everywhere. x and y go from 0 to 1. */
const MAP_SIDE=1280,MAP_LENGTH=1500000,MAPS_MAX=20,PIN_STEP=.02;
let maps=[];
function normalizeMaps(list){
  const seen=new Set(),part=v=>typeof v==="number"&&v>=0&&v<=1;
  return objectsOf(list).map(m=>({place:textOf(m.place).slice(0,60),group:m.group==="other"?"other":"monstera",image:textOf(m.image),ratio:num(m.ratio),
    pins:objectsOf(m.pins).filter(q=>goodId(q.id)&&part(q.x)&&part(q.y)).map(({id,x,y})=>({id,x,y})),at:textOf(m.at).slice(0,30)})).filter(m=>{
    const key=m.group+m.place;
    if(!m.place||seen.has(key)||!(m.ratio>.2&&m.ratio<5)||m.image.length>MAP_LENGTH||!/^data:image\/jpeg;base64,[\w+/=]+$/.test(m.image))return false;
    seen.add(key);
    return true;
  }).slice(0,MAPS_MAX);
}
/* The map that was changed last is kept for each place */
share("maps",{get:()=>maps,set:v=>{maps=v},clean:normalizeMaps,merge:(mine,file)=>file.length?normalizeMaps([...mine,...file].sort((a,b)=>a.at<b.at?1:a.at>b.at?-1:0)):mine});
function mapOf(place){return maps.find(m=>m.group===activeGroup&&m.place===place)||null}
function saveMap(place,change){
  const old=mapOf(place)||{place,group:activeGroup,pins:[]},next=Object.assign({},old,change,{at:new Date().toISOString()});
  return saveShared("maps",[...maps.filter(m=>m!==old),next]);
}
/* One object URL per photo, since a data URL in the page would be decoded every time it is drawn */
const mapUrls=new Map();
function mapUrl(m){
  const key=m.group+m.place,have=mapUrls.get(key);
  if(have&&have.image===m.image)return have.url;
  if(have)URL.revokeObjectURL(have.url);
  const url=URL.createObjectURL(dataUrlToBlob(m.image));
  mapUrls.set(key,{image:m.image,url});
  return url;
}
function plantsAt(place){return scope().filter(p=>!isGone(p)&&p.info&&p.info.plats===place).sort(byOwnOrder)}
/* What the pins show, as [label, value, explanation]. Without a value for any plant on the map a view is left out. Light
   always has one, so that the map says where it has not been measured. */
const MAP_VIEWS={
  pic:["Växt"],
  name:["Namn",p=>p.name],
  light:["Ljus",p=>{const q=readingHere(p,"ppfd");return q?dec(q.v):"?"},"Senast uppmätta PPFD där varje växt står nu"],
  water:["Vatten",p=>{const i=waterInfo(p);return !i?"":i.daysLeft>0?plural(i.daysLeft,"dag","dagar"):"Nu"},"Tid till nästa vattning"],
  leaves:["Blad",p=>{const n=leavesNow(p);return n?dec(n.n):""},"Så många blad varje växt har nu"]
};
function setMapView(v){ui.mapView=v;repaintMaps()}
/* The pins of plants that still stand here. A plant that has been moved keeps its pin, in case it comes back. current is
   the plant whose page the map is on. */
function pinsHtml(m,action,current,view="pic"){
  const value=MAP_VIEWS[view][1],here=new Map(plantsAt(m.place).map(p=>[p.id,p]));
  return m.pins.filter(q=>here.has(q.id)).map(q=>{
    const p=here.get(q.id),due=needsCare(p),text=value&&value(p);
    if(value&&!text)return "";
    const edge=view==="name"?21:value?9:0,left=Math.max(edge,Math.min(100-edge,q.x*100));   /* text is wider than a picture */
    return `<button type="button" class="pin${value?" text":""}${due?" due":""}${p===current?" on":""}" data-id="${p.id}" style="left:${left.toFixed(1)}%;top:${(q.y*100).toFixed(1)}%" aria-label="${escapeHtml(p.name)}${value&&view!=="name"?", "+(text==="?"?"inte mätt här":escapeHtml(text)):""}${due?", har något att göra":""}"${action?` onclick="${action}('${p.id}')"`:""}>${value?`<span>${escapeHtml(text)}</span>`:plantPic(p)}</button>`;
  }).join("");
}
function mapHtml(place){
  return mapPicture(mapOf(place))||`<button class="link-btn" data-place="${escapeHtml(place)}" onclick="openMap(this.dataset.place)">Gör en karta med foto</button>`;
}
/* On the page of a plant, where it stands */
function whereHtml(p){
  const m=p.info&&p.info.plats&&!isGone(p)?mapOf(p.info.plats):null;
  return m&&m.pins.some(q=>q.id===p.id)?mapPicture(m,p):"";
}
function mapPicture(m,current){
  if(!m)return "";
  const name=escapeHtml(m.place),pinned=current?[]:plantsAt(m.place).filter(p=>m.pins.some(q=>q.id===p.id));
  const views=Object.keys(MAP_VIEWS).filter(k=>pinned.length&&(k==="pic"||pinned.some(MAP_VIEWS[k][1]))),view=views.includes(ui.mapView)?ui.mapView:"pic";
  return `<div class="map${current?" where":""}" style="aspect-ratio:${m.ratio.toFixed(3)}"><img src="${mapUrl(m)}" alt="Foto av ${name}" loading="lazy">${pinsHtml(m,"openPlant",current,view)}
    <button type="button" class="map-edit" data-place="${name}" aria-label="Ändra kartan över ${name}" onclick="openMap(this.dataset.place)">${ic("pencil")}</button></div>${views.length?`
    <div class="map-views"><div class="metric-row" role="group" aria-label="Visa på kartan">${views.map(k=>`<button class="preset${k===view?" on":""}" aria-pressed="${k===view}" onclick="setMapView('${k}')">${MAP_VIEWS[k][0]}</button>`).join("")}</div>${MAP_VIEWS[view][2]?`<p>${MAP_VIEWS[view][2]}</p>`:""}${view==="water"?waterHereHtml(m.place):view==="light"?`<button class="due-btn" data-place="${name}" onclick="lightTour(this.dataset.place)">Mät ljuset, växt för växt</button>`:""}</div>`:""}`;
}
function lightTour(place){startTour(plantsAt(place).map(p=>p.id),TOUR_LIGHT)}
/* The plants at a place that need water are logged with one tap */
function waterHereHtml(place){
  const n=plantsAt(place).filter(waterDue).length;
  return n?`<button class="due-btn" data-place="${escapeHtml(place)}" onclick="careAllDue('water',this.dataset.place)">${n===1?"Vattnad":`Alla ${n} vattnade`}</button>`:"";
}
/* Everywhere a map can be shown */
function repaintMaps(){
  repaintPlaces();
  repaintGrid();
  const where=document.querySelector(".map.where"),p=currentPlant();
  if(where&&p)where.outerHTML=whereHtml(p);
}

/* Sorts plants the way they stand, for a round with the camera or the ruler: one place at a time, and on a map one shelf at
   a time from the left. The places come in the order they are first mentioned, and plants without a pin keep theirs. */
const SHELVES=6;
function walkOrder(ids){
  const at=new Map(ids.map(id=>{
    const p=plantById(id),place=p&&p.info&&p.info.plats||"",m=place&&mapOf(place),q=m&&m.pins.find(q=>q.id===id);
    return [id,{place,shelf:q?Math.round(q.y*SHELVES):SHELVES+1,x:q?q.x:0}];
  })),places=[...new Set([...at.values()].map(s=>s.place))];
  return ids.slice().sort((a,b)=>{
    const s=at.get(a),t=at.get(b);
    return places.indexOf(s.place)-places.indexOf(t.place)||s.shelf-t.shelf||s.x-t.x;
  });
}

/* ── Making and changing a map ── */
let mapping=null;   /* {place, next: the plant that is placed by the next tap on the photo} */
function openMap(place){
  mapping={place,next:null};
  paintMap();
  $("mapDialog").showModal();
}
function paintMap(){
  const m=mapOf(mapping.place),left=m?plantsAt(mapping.place).filter(p=>!m.pins.some(q=>q.id===p.id)):[];
  const next=left.find(p=>p.id===mapping.next)||left[0]||null;
  mapping.next=next&&next.id;
  $("mapTitle").textContent=mapping.place;
  $("mapStage").hidden=!m;
  if(m){
    $("mapStage").style.aspectRatio=m.ratio;
    $("mapImg").src=mapUrl(m);
    $("mapPins").innerHTML=pinsHtml(m);
  }
  $("mapText").textContent=!m?"Fota skåpet, hyllan eller fönstret. Sedan trycker du på fotot där varje växt står."
    :next?`Var står ${next.name}? Tryck på fotot.`:"Alla växter är utplacerade. Dra i en för att flytta den, eller tryck på den för att placera om.";
  $("mapLeft").hidden=!left.length;
  $("mapLeft").innerHTML=left.map(p=>`<button type="button" data-id="${p.id}" aria-pressed="${p===next}"><span class="prow-pic">${plantPic(p)}</span><b>${escapeHtml(p.name)}</b></button>`).join("");
  $("mapPickText").textContent=m?"Byt foto":"Ta eller välj ett foto";
  $("mapDelete").hidden=!m;
  /* A place that has been given a new name can take over the map of the old one, where no plants are left */
  const old=m?null:maps.find(x=>x.group===activeGroup&&!plantsAt(x.place).length);
  $("mapOld").hidden=!old;
  if(old)$("mapOld").textContent=`Använd kartan över ${old.place}`;
  $("mapOld").onclick=async()=>{
    await saveShared("maps",[...maps.filter(x=>x!==old),{...old,place:mapping.place,at:new Date().toISOString()}]);
    paintMap();
  };
}
/* Drawn before it has been saved, so that the next tap is about the next plant even when the phone is busy */
function setPins(pins){
  const job=saveMap(mapping.place,{pins});
  paintMap();
  return job;
}
function placePin(id,x,y){
  const at=v=>Math.max(0,Math.min(1,v)),pins=mapOf(mapping.place).pins.filter(q=>q.id!==id);
  return setPins([...pins,{id,x:at(x),y:at(y)}]);
}
/* A tap on the photo places the next plant. A pin follows the finger, and one that is only tapped is taken up again. */
let dragged=null;
$("mapStage").addEventListener("pointerdown",e=>{
  const pin=e.target.closest(".pin");
  dragged=null;
  if(!pin||!e.isPrimary)return;
  e.preventDefault();
  dragged={pin,x:e.clientX,y:e.clientY,moved:false};
  try{pin.setPointerCapture(e.pointerId)}catch(_){}
});
$("mapStage").addEventListener("pointermove",e=>{
  if(!dragged)return;
  if(!dragged.moved&&Math.hypot(e.clientX-dragged.x,e.clientY-dragged.y)<8)return;
  dragged.moved=true;
  const [x,y]=spotOnMap(e);
  dragged.pin.style.left=x*100+"%";dragged.pin.style.top=y*100+"%";
});
/* Saved when the finger is lifted, since a phone sends no click after a drag. A computer does, and that one is skipped. */
$("mapStage").addEventListener("pointerup",e=>{if(dragged&&dragged.moved)placePin(dragged.pin.dataset.id,...spotOnMap(e))});
$("mapStage").addEventListener("pointercancel",()=>{if(dragged){dragged=null;paintMap()}});
$("mapStage").addEventListener("click",e=>{
  const was=dragged,pin=was?was.pin:e.target.closest(".pin");
  dragged=null;
  if(was&&was.moved)return;
  if(pin){
    mapping.next=pin.dataset.id;
    setPins(mapOf(mapping.place).pins.filter(q=>q.id!==pin.dataset.id));
  }else if(mapping.next)placePin(mapping.next,...spotOnMap(e));
});
function spotOnMap(e){
  const r=$("mapStage").getBoundingClientRect(),at=v=>Math.max(0,Math.min(1,v));
  return [at((e.clientX-r.left)/r.width),at((e.clientY-r.top)/r.height)];
}
/* With a keyboard: Enter on the chosen plant puts it in the middle, and the arrow keys move a pin */
$("mapLeft").addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(!b)return;
  if(!e.detail&&b.dataset.id===mapping.next){placePin(mapping.next,.5,.5);return}
  mapping.next=b.dataset.id;
  paintMap();
});
$("mapStage").addEventListener("keydown",e=>{
  const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],pin=e.target.closest(".pin");
  if(!step||!pin)return;
  e.preventDefault();
  const id=pin.dataset.id,q=mapOf(mapping.place).pins.find(q=>q.id===id);
  placePin(id,q.x+step[0]*PIN_STEP,q.y+step[1]*PIN_STEP).then(()=>{const again=$("mapPins").querySelector(`[data-id="${id}"]`);if(again)again.focus()});
});
$("mapFile").onchange=async()=>{
  const file=$("mapFile").files[0],place=mapping&&mapping.place;
  $("mapFile").value="";
  if(!file||!place)return;
  try{
    const blob=await resizeImage(file,MAP_SIDE,.8),image=await blobToDataUrl(blob),img=await loadImage(image);
    if(image.length>MAP_LENGTH)throw new Error("Photo is too large");
    await saveMap(place,{image,ratio:img.naturalWidth/img.naturalHeight});
  }catch(e){if(!e||!e.shown)toast("Kunde inte läsa bilden");return}
  if(mapping)paintMap();
};
$("mapDelete").onclick=async()=>{
  const m=mapOf(mapping.place);
  await saveShared("maps",maps.filter(x=>x!==m));
  $("mapDialog").close();
  toast("Kartan togs bort",{label:"Ångra",run:async()=>{await saveShared("maps",[...maps,m]);render();toast("Kartan är tillbaka")}});
};
$("mapDone").onclick=()=>$("mapDialog").close();
$("mapDialog").addEventListener("close",e=>{
  if(e.target!==$("mapDialog")||$("mapDialog").open)return;
  mapping=null;
  $("mapImg").removeAttribute("src");$("mapPins").innerHTML="";
  repaintMaps();
});
