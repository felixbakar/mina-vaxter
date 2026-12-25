function frameState(p){
  const photos=mainPhotos(p);
  let i=photos.findIndex(x=>x.id===ui.sel[p.id]);
  if(i<0)i=photos.length-1;
  return {photos,i};
}

/* Everything that has happened to a plant, latest first.
   from and to limit photos and entries to a period; the few other events are always included.
   k decides the colour and icon the symbol. Photos are shown as themselves. short replaces the title in lists without room for the note. */
function eventsOf(p,from="",to="9999"){
  const ev=[],inside=x=>x.date>=from&&x.date<=to;   /* photos and entries are most of it, so those are left out early */
  (p.photos||[]).filter(inside).forEach(x=>{
    ev.push({date:x.date,k:x.rootPhoto?"root":x.newLeaf?"leaf":x.newLeafPending?"pending":"",icon:"camera",photo:x.id,
      type:x.rootPhoto?"Rotbild":x.newLeaf?"Nytt blad":x.newLeafPending?"Nytt blad på väg":x.closeUp?"Närbild":"Ny bild",note:x.note||""});
  });
  (p.documents||[]).filter(inside).forEach(x=>{
    /* The note is written out only when it is shown. The overview goes through every event of every plant and never needs it. */
    const add=e=>ev.push({date:x.date,k:"",get note(){return [docReadings(x),x.note].filter(Boolean).join(". ")},...e});
    const care=CARE.filter(c=>x[c.key]);
    if(care.length)add({icon:care[0].icon,type:sentence(care.map(c=>c.label))});
    else if(num(x.lost)>0)add({k:"issue",icon:"fall",type:num(x.lost)===1?"Tappade ett blad":`Tappade ${dec(num(x.lost))} blad`});
    else if(READINGS.some(([k])=>x[k]))add({icon:"height",type:"Mätvärden"});
    else if(x.damagePhoto)add({k:"issue",icon:"leaf",type:"Skadat blad"});
    else add({icon:"pencil",type:"Anteckning",short:clip(x.note||"Anteckning",60)});
  });
  if(p.cutting&&p.cutting.startDate){
    const par=parentOf(p);
    ev.push({date:p.cutting.startDate,k:"cut",icon:"cutting",type:"Stickling startad",note:[p.cutting.medium?`I ${p.cutting.medium.toLowerCase()}`:"",par?`från ${par.name}`:""].filter(Boolean).join(", ")});
    if(p.cutting.firstRoots){
      const fd=daysBetween(p.cutting.startDate,p.cutting.firstRoots);
      ev.push({date:p.cutting.firstRoots,k:"cut",icon:"root",type:"Första rötterna",note:`Efter ${plural(fd,"dag","dagar")}, ${SPEED_TXT[rootSpeed(fd,rootWindow(p.cutting.medium))]}`});
    }
    (p.cutting.logs||[]).forEach(l=>ev.push({date:l.date,k:"cut",icon:"root",type:"Rötter",note:plural(l.roots,"rot","rötter")}));
    if(p.cutting.pottedDate)ev.push({date:p.cutting.pottedDate,k:"cut",icon:"pot",type:"Planterad",note:"Flyttad till kruka"});
  }
  ev.push(...issueEvents(p),...moveEvents(p));
  chores.filter(c=>c.plant===p.id&&!choreCare(c)).forEach(c=>c.log.forEach(date=>ev.push({date,k:"",icon:"check",type:c.name,note:""})));
  if(isSold(p))ev.push({date:p.sale.soldDate,k:"",icon:"tag",type:"Såld",note:p.sale.soldPrice!=null?`För ${kr(p.sale.soldPrice)}`:""});
  if(p.left)ev.push({date:p.left.date,k:"",icon:LEFT_REASONS[p.left.reason].icon,type:LEFT_REASONS[p.left.reason].done,note:p.left.note});
  ev.push({date:p.createdAt||today(),k:"",icon:"shoot",type:"Tillagd i appen",note:""});
  ev.sort(latestFirst);
  return ev;
}
function eventsHtml(p){
  const all=eventsOf(p);
  const showAll=!!ui.allEvents[p.id];
  const list=showAll?all:all.slice(0,10);
  const items=list.map(e=>`<li class="ev ${e.k}">${e.photo?`<button class="prow-pic" aria-label="Visa bilden från ${formatDate(e.date)}" onclick="openPhotoById('${p.id}','${e.photo}')"><img src="${imgSrc({id:e.photo})}" data-pid="${e.photo}" alt="" loading="lazy"></button>`:`<i>${ic(e.icon)}</i>`}<div><time>${formatDate(e.date)}</time><b>${escapeHtml(e.type)}</b>${e.note?`<span>${escapeHtml(e.note)}</span>`:""}</div></li>`).join("");
  const more=all.length>10?`<button class="link-btn" onclick="toggleEvents()">${showAll?"Visa färre":"Visa alla "+all.length}</button>`:"";
  return `<ul class="events">${items}</ul>${more}`;
}
const DOCS_SHOWN=8;
function toggleDocs(){
  const p=currentPlant();
  if(!p)return;
  ui.allDocs[p.id]=!ui.allDocs[p.id];
  render();
}
function toggleEvents(){
  const p=currentPlant();
  if(!p)return;
  ui.allEvents[p.id]=!ui.allEvents[p.id];
  render();
}

/* Measurements as stored, with a decimal comma. Text that is not a number is shown as it is. */
const READINGS=[["height","height","cm"],["leaves","leaf","blad"],["shoots","shoot","skott"],["largestLeaf","leafsize","cm blad"],["lost","fall","tappat blad","tappade blad"],["white","white","% vitt"],["ppfd","light","PPFD"],["humidity","humidity","%"],["temperature","temp","°C"],["pot","pot","cm kruka"]];
function docReading(v,unit,many=unit){return `${num(v)===null?v:dec(num(v),2)}\u00a0${num(v)===1?unit:many}`}
function docReadings(d){return READINGS.filter(([k])=>d[k]).map(([k,,...unit])=>docReading(d[k],...unit)).join(", ")}
function docPills(d){
  const out=READINGS.filter(([k])=>d[k]).map(([k,icon,...unit])=>`<span class="pill">${ic(icon)}${escapeHtml(docReading(d[k],...unit))}</span>`);
  CARE.forEach(c=>{if(d[c.key])out.push(`<span class="pill do">${ic(c.icon)}${c.label}</span>`)});
  return out.join("");
}

function leafIntervalList(photos){
  const dates=photos.filter(x=>x.newLeaf).map(x=>x.date).sort();
  const vals=[];
  for(let i=1;i<dates.length;i++)vals.push(daysBetween(dates[i-1],dates[i]));
  return vals;
}

/* Everything below the photo is divided into three tabs, so that no page is several metres long.
   The chosen tab is kept when another plant is opened. */
const PLANT_TABS=[["tillvaxt","Tillväxt"],["skotsel","Skötsel"],["om","Om växten"]];
function plantTab(){return PLANT_TABS.some(t=>t[0]===ui.tab)?ui.tab:"tillvaxt"}
function showTab(id){
  ui.tab=id;
  render();
  /* The bar sticks to the top while scrolling. Start the new tab from its beginning in that case. */
  const bar=$("plantTabs"),top=bar.nextElementSibling.getBoundingClientRect().top+window.scrollY-bar.offsetHeight-16;
  if(window.scrollY>top)window.scrollTo(0,top);
}
/* The large photo with the name, the day and the timeline below it. Without photos, an invitation to add the first. */
function heroHtml(p,photos,sel){
  const name=`<h1 class="display"${longNameStyle(p.name)}>${escapeHtml(p.name)}</h1>`;
  if(!photos.length)return `<div class="hero empty">
      ${name}
      ${groupOf(p)==="other"?sproutmark():leafmark()}
      <p>Här börjar tidslinjen. Lägg till första bilden.</p>
      <button class="primary" onclick="openPhotoDialog('${p.id}')">Lägg till bild</button>
    </div>`;
  const n=photos.length;
  const marks=photos.map((x,i)=>{
    const left=n>1?(i/(n-1)*100):0;
    const cls=x.newLeaf?"leaf":x.newLeafPending?"pending":"";
    return `<span class="mk ${cls}" style="left:${left}%"></span>`;
  }).join("");
  return `
    <div class="hero" id="hero">
      <img id="heroImg" alt="" onclick="openHeroLightbox()">
      <div class="hero-badges" id="heroBadges"></div>
      ${waterChipHtml(p,"big")}
      <div class="hero-foot">
        ${name}
        <div><div class="hero-day display" id="heroDay"></div>
        ${n>1?`${steadyButton(p)}<button class="play" id="playBtn" aria-label="Spela upp tidslinjen" onclick="togglePlay()">${ICONS.play}${ICONS.pause}</button>`:""}</div>
      </div>
    </div>
    ${n>1?`<div class="scrub">
      <div class="scrub-line"><div class="scrub-fill" id="scrubFill"></div></div>
      <div class="scrub-marks">${marks}</div>
      <input type="range" id="scrubRange" min="0" max="${n-1}" step="1" value="${sel}" aria-label="Bläddra bland bilderna" oninput="scrubTo(this.value)">
    </div>`:""}
    <div class="frame-meta">
      <div><strong id="frameDate"></strong><p id="frameNote"></p></div>
      <button class="link-btn" onclick="editSelected()">Redigera</button>
    </div>
    ${n>1?`<div class="thumbs" id="thumbs">${photos.map((x,i)=>`<button class="thumb" data-i="${i}" aria-label="Visa bilden från ${escapeHtml(formatDate(x.date))}" onclick="pickFrame(${i})"><img src="${imgSrc(x)}" data-pid="${x.id}" alt="" loading="lazy">${x.newLeaf?'<i class="lime"></i>':x.newLeafPending?'<i class="glow"></i>':""}</button>`).join("")}</div>`:""}`;
}
/* Two photos on top of each other with a line that is dragged between them */
function compareHtml(p,photos){
  const n=photos.length;
  if(n<2)return "";
  const c=ui.cmp[p.id]||{};
  const keep=!!c.manual;
  const a=(keep&&photos.find(x=>x.id===c.a))||photos[0];
  const b=(keep&&photos.find(x=>x.id===c.b))||photos[n-1];
  ui.cmp[p.id]={a:a.id,b:b.id,manual:keep};
  const opts=sideId=>photos.map(x=>`<option value="${x.id}" ${x.id===sideId?"selected":""}>${escapeHtml(shortDate(x.date))}${x.newLeaf?", nytt blad":""}</option>`).join("");
  return `<details class="fold sec" id="cmpFold" ${ui.open.cmp?"open":""} ontoggle="ui.open.cmp=this.open;placeCompare()">
    <summary><h2 class="display">Jämför</h2>${ICONS.chev}</summary>
    <div class="fold-body">
      <div class="cmp" id="cmpBox">
        <img id="cmpB" alt="Bild B">
        <div class="before"><img id="cmpA" alt="Bild A"></div>
        <div class="cmp-line"></div>
        <div class="cmp-knob">${ICONS.swap}</div>
        <input class="cmp-range" id="cmpRange" type="range" min="0" max="100" value="50" aria-label="Dra för att jämföra bilderna" oninput="cmpMove(this.value)">
        <span class="cmp-tag a" id="cmpTagA"></span>
        <span class="cmp-tag b" id="cmpTagB"></span>
      </div>
      <div class="cmp-pick">
        <div><label for="cmpSelA">Bild A</label><select id="cmpSelA" onchange="setCompare('a',this.value)">${opts(a.id)}</select></div>
        <div><label for="cmpSelB">Bild B</label><select id="cmpSelB" onchange="setCompare('b',this.value)">${opts(b.id)}</select></div>
      </div>
      <div class="cmp-actions"><button class="compare-btn" onclick="automaticCompare()">Första mot senaste</button> <button class="compare-btn" onclick="sharePair(this)">${ic("share")}Dela som bild</button> <button class="compare-btn" onclick="openFilmDialog(view)">${ic("film")}Gör film</button></div>
    </div>
  </details>`;
}
function rootPhotosHtml(p,roots){
  if(!roots.length&&!cuttingInfo(p))return "";   /* the first one is added from the menu */
  return `<details class="fold sec" id="rootFold" ${ui.open.roots?"open":""} ontoggle="ui.open.roots=this.open">
    <summary><h2 class="display">Rotutveckling</h2><span class="sum-right"><span class="count" aria-label="${plural(roots.length,"bild","bilder")}">${roots.length}</span>${ICONS.chev}</span></summary>
    <div class="fold-body">
      ${roots.length?`<div class="root-grid">${roots.map(r=>`<button onclick="openPhotoById('${p.id}','${r.id}')"><img src="${imgSrc(r)}" data-pid="${r.id}" alt="Rotbild ${escapeHtml(formatDate(r.date))}" loading="lazy"><time>${escapeHtml(shortDate(r.date))}</time>${r.note?`<span>${escapeHtml(r.note)}</span>`:""}</button>`).join("")}</div>`:`<p class="muted" style="margin:0 0 6px">Inga rotbilder ännu.</p>`}
      <button class="compare-btn wide" onclick="openPhotoDialog('${p.id}',true)">${ic("root")}Lägg till rotbild</button>
    </div>
  </details>`;
}
function docsHtml(p){
  const docs=p.documents.slice().sort(latestFirst);
  return `<section class="sec" id="docs">
    <div class="sec-head"><h2 class="display">Dokumentation</h2><span class="count">${docs.length}</span></div>
    <button class="compare-btn wide" onclick="openDocumentationDialog('${p.id}')">${ic("pencil")}Dokumentera</button>
    ${docs.length?(ui.allDocs[p.id]?docs:docs.slice(0,DOCS_SHOWN)).map(d=>`<article class="log-item">
      <div class="log-head"><time>${escapeHtml(formatDate(d.date))}</time><span class="log-btns"><button class="link-btn" onclick="openDocumentationDialog('${p.id}','${d.id}')">Ändra</button></span></div>
      <div class="pills">${docPills(d)}</div>
      ${d.damagePhoto?`<button class="dmg-thumb" onclick="openDocPhoto('${p.id}','${d.id}')" aria-label="Visa bilden av det skadade bladet"><img src="${imgSrc(docPhoto(d))}" data-pid="${d.id}" alt="" loading="lazy"><span><strong>Skadat blad</strong><em>Tryck för att förstora</em></span></button>`:""}
      ${d.note?`<p class="log-note">${escapeHtml(d.note)}</p>`:""}
    </article>`).join(""):`<p class="muted" style="margin:14px 0 0">Logga höjd, blad, ljus, luftfuktighet och skötsel så ser du vad som gav tillväxt.</p>`}
    ${docs.length>DOCS_SHOWN?`<button class="link-btn" onclick="toggleDocs()">${ui.allDocs[p.id]?"Visa färre":`Visa alla ${docs.length}`}</button>`:""}
  </section>`;
}
function profileHtml(p,photos,roots){
  const since=p.createdAt?formatDate(p.createdAt):(photos[0]?formatDate(photos[0].date):"idag");
  const n=photos.length,all=plantPhotos(p),leafCount=all.filter(x=>x.newLeaf).length;
  return `<section class="sec" id="profile">
    <div class="sec-head"><h2 class="display">Växtkort</h2></div>
    ${infoHtml(p)}${careCardButton(p)}
    <dl class="facts stats">
      <div><dt>I appen sedan</dt><dd>${escapeHtml(since)}</dd></div>
      <div><dt>Bilder</dt><dd>${all.length}</dd></div>
      <div><dt>Nya blad</dt><dd>${leafCount}</dd></div>
      ${n>1?`<div><dt>Dagar mellan första och senaste bilden</dt><dd>${daysBetween(photos[0].date,photos[n-1].date)}</dd></div>`:""}
      ${roots.length?`<div><dt>Rotbilder</dt><dd>${roots.length}</dd></div>`:""}
    </dl>
    ${familyHtml(p)}
    ${milestonesHtml(p)}
    <div class="sec-head events-head"><h2 class="display">Händelser</h2></div>
    ${eventsHtml(p)}
  </section>`;
}
/* The first line below the photo: how much there is of what */
function countsText(p){
  const leaves=plantPhotos(p).filter(x=>x.newLeaf).length;
  return [p.photos.length?`<button class="lnk" onclick="openGallery('${p.id}')">${p.photos.length===1?"1 bild":`Alla ${p.photos.length} bilder`}</button>`:"",
    leaves?plural(leaves,"nytt blad","nya blad"):"",activePending(p)?"blad på väg":""].filter(Boolean).join(", ");
}
/* Watering has its own card on the page, and the photo is already there */
const PLANT_DUE=["change","root","feed","repot"];
function renderPlant(root,p){
  const photos=mainPhotos(p),roots=rootPhotosOf(p),sel=frameState(p).i,due=allDue([p],PLANT_DUE),counts=countsText(p);
  const sick=activeIssues(p).length,tab=plantTab();
  const body={
    tillvaxt:()=>rootGuideHtml(p)+leavesHtml(p)+growthHtml(p)+closeUpsHtml(p)+compareHtml(p,photos)+rootPhotosHtml(p,roots),
    /* A plant that has left keeps its history, but there is nothing more to do with it */
    skotsel:()=>isGone(p)?docsHtml(p)+healthHtml(p):(sick?healthHtml(p):"")+careHtml(p)+hintsHtml(p)+choresHtml(p)+potHtml(p)+docsHtml(p)+(sick?"":healthHtml(p)),
    om:()=>profileHtml(p,photos,roots)
  }[tab]();
  root.innerHTML=`<div class="plant-side">${heroHtml(p,photos,sel)}
    <div class="plant-facts">
      <div class="lineage">${counts?`<span>${counts}</span>`:""}${lineageHtml(p)}</div>
      ${saleChipHtml(p)}
    </div>
    ${due.length?`<section class="due${due.length===1?" one":""}" aria-label="Påminnelser" tabindex="0">${due.join("")}</section>`:""}
    ${waterCardHtml(p)}</div>
    <div class="plant-main"><nav class="tabs ptabs" id="plantTabs" role="tablist" aria-label="Om ${escapeHtml(p.name)}">${PLANT_TABS.map(([id,label])=>`<button class="tab${id===tab?" on":""}" role="tab" aria-selected="${id===tab}" onclick="showTab('${id}')">${label}${id==="skotsel"&&sick?'<i class="dot" aria-label="har ett problem"></i>':""}</button>`).join("")}</nav>
    <div class="tab-body" role="tabpanel">${body}</div>${shelfHtml(p)}</div>`;

  if(photos.length)showFrame(sel,{smooth:false});
  if(steadyOn&&photos.length>1)steadyPlant(p,false);
  if($("leafRow"))$("leafRow").scrollLeft=1e6;   /* the latest leaf and the next one */
  if($("cmpBox")){
    const c=ui.cmp[p.id];
    paintCompare(photos.find(x=>x.id===c.a),"a");
    paintCompare(photos.find(x=>x.id===c.b),"b");
  }
}

/* ───────── Timeline: scrubbing and playback ───────── */
function showFrame(i,opt={}){
  const p=currentPlant();
  if(!p)return;
  const photos=mainPhotos(p);
  if(!photos.length)return;
  i=Math.max(0,Math.min(photos.length-1,i));
  const ph=photos[i];
  ui.sel[p.id]=ph.id;
  const img=$("heroImg");
  showPhoto(img,ph.id);
  placeHero(p,ph.id);
  img.alt=`${p.name}, ${formatDate(ph.date)}`;
  /* Preload the neighbouring images so that scrubbing has no delay */
  [i+1,i-1,i+2].forEach(k=>{if(photos[k])photoUrl(photos[k].id).catch(()=>{})});
  const badges=[];
  if(ph.newLeaf)badges.push('<span class="chip lime">Nytt blad</span>');
  if(ph.newLeafPending)badges.push('<span class="chip glow">Blad på väg</span>');
  $("heroBadges").innerHTML=badges.join("");
  const d=daysBetween(photos[0].date,ph.date);
  $("heroDay").textContent=d===0?"Start":"Dag "+d;
  $("frameDate").textContent=formatDate(ph.date);
  $("frameNote").textContent=ph.note||(i===photos.length-1?agoText(ph.date):"");
  const r=$("scrubRange");
  if(r){
    r.value=i;
    $("scrubFill").style.width=(photos.length>1?i/(photos.length-1)*100:0)+"%";
  }
  const box=$("thumbs");
  if(box){
    box.querySelectorAll(".thumb").forEach((t,k)=>{
      t.classList.toggle("on",k===i);
      if(k===i)t.setAttribute("aria-current","true");else t.removeAttribute("aria-current");
    });
    const t=box.querySelector(`.thumb[data-i="${i}"]`);
    if(t)box.scrollTo({left:t.offsetLeft-box.clientWidth/2+t.clientWidth/2,behavior:opt.smooth?"smooth":"auto"});
  }
}
function scrubTo(v){stopPlay();showFrame(Number(v),{smooth:false})}
function pickFrame(i){stopPlay();showFrame(i,{smooth:true})}
function stopPlay(){
  if(ui.playTimer){clearInterval(ui.playTimer);ui.playTimer=null}
  const b=$("playBtn");
  if(b){b.classList.remove("on");b.setAttribute("aria-label","Spela upp tidslinjen")}
}
function togglePlay(){
  if(ui.playTimer){stopPlay();return}
  const p=currentPlant();
  if(!p)return;
  const photos=mainPhotos(p);
  if(photos.length<2)return;
  let i=frameState(p).i;
  if(i>=photos.length-1){i=0;showFrame(0,{smooth:true})}
  const b=$("playBtn");
  b.classList.add("on");
  b.setAttribute("aria-label","Pausa");
  ui.playTimer=setInterval(()=>{
    i++;
    if(i>=photos.length){stopPlay();return}
    showFrame(i,{smooth:true});
  },700);
}
document.addEventListener("visibilitychange",()=>{if(document.hidden)stopPlay()});
function editSelected(){
  const p=currentPlant();
  if(!p)return;
  const {photos,i}=frameState(p);
  if(photos[i]){stopPlay();editPhoto(p.id,photos[i].id)}
}
/* Swiping sideways on the large photo moves along the timeline */
let heroTouch=null;
$("app").addEventListener("pointerdown",e=>{heroTouch=e.target.id==="heroImg"?{x:e.clientX,y:e.clientY,swiped:false}:null});
$("app").addEventListener("pointerup",e=>{
  const t=heroTouch,p=currentPlant();
  if(!t||!p)return;
  const dx=e.clientX-t.x,dy=e.clientY-t.y;
  if(Math.abs(dx)<40||Math.abs(dx)<Math.abs(dy))return;
  t.swiped=true;
  const {photos,i}=frameState(p),to=i+(dx<0?1:-1);
  if(!photos[to])return;
  pickFrame(to);
  if(!calmMotion())$("heroImg").animate([{transform:`translateX(${dx<0?28:-28}px) scale(1.06)`,opacity:.5}],{duration:240,easing:"cubic-bezier(.2,.8,.2,1)"});
});
function openHeroLightbox(){
  const p=currentPlant(),swiped=heroTouch&&heroTouch.swiped;
  heroTouch=null;
  if(!p||swiped)return;
  const {photos,i}=frameState(p);
  const ph=photos[i];
  if(ph)openPhotoById(p.id,ph.id);
}
function openPhotoById(plantId,photoId){
  const p=plantById(plantId);
  const ph=(p&&p.photos||[]).find(x=>x.id===photoId);
  if(!ph)return;
  stopPlay();
  openLightbox(ph.id,formatDate(ph.date),plantId,photoId,!!ph.rootPhoto);
}
function lightboxEdit(){
  const pid=lightboxPlantId,ph=lightboxPhotoId;
  closeLightbox();
  if(pid&&ph)editPhoto(pid,ph);
}

/* The other plants at the end of the page, those standing in the same place first */
const SHELF_MAX=12;
function shelfHtml(p){
  const place=q=>(q.info&&q.info.plats||"").trim().toLowerCase(),here=place(p);
  const list=scope().filter(q=>q!==p&&!isGone(q)).sort((a,b)=>(here?(place(b)===here)-(place(a)===here):0)||a.name.localeCompare(b.name,"sv")).slice(0,SHELF_MAX);
  if(!list.length)return "";
  return `<section class="sec"><div class="sec-head"><h2 class="display">Fler växter</h2></div>
    <div class="shelf">${list.map(q=>`<button onclick="openPlant('${q.id}')"><span class="prow-pic">${plantPic(q)}</span><b>${escapeHtml(q.name)}</b></button>`).join("")}</div></section>`;
}

/* ───────── Compare ───────── */
function cmpMove(v){
  const b=$("cmpBox");
  if(b)b.style.setProperty("--x",v+"%");
}
function paintCompare(photo,side){
  if(!photo)return;
  const S=side.toUpperCase();
  const img=$("cmp"+S);
  showPhoto(img,photo.id);
  $("cmpTag"+S).textContent=shortDate(photo.date);
  $("cmpTag"+S).classList.toggle("leaf",!!photo.newLeaf);
  const s=$("cmpSel"+S);
  if(s&&s.value!==photo.id)s.value=photo.id;
  placeCompare();
}
function setCompare(side,photoId){
  const p=currentPlant();
  if(!p)return;
  const photo=(p.photos||[]).find(x=>x.id===photoId);
  if(!photo)return;
  ui.cmp[p.id]=Object.assign({},ui.cmp[p.id],{[side]:photoId,manual:true});
  paintCompare(photo,side);
}
function automaticCompare(){
  const p=currentPlant();
  if(!p)return;
  const photos=mainPhotos(p);
  if(photos.length<2){toast("Det behövs minst två bilder för att jämföra");return}
  const first=photos[0],last=photos[photos.length-1];
  ui.cmp[p.id]={a:first.id,b:last.id,manual:false};
  paintCompare(first,"a");
  paintCompare(last,"b");
  cmpMove(50);
  $("cmpRange").value=50;
}

