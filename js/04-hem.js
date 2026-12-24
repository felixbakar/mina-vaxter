/* ───────── Rendering ───────── */
function render(){
  const root=$("app");
  stopPlay();
  view=normView(view);
  const keep=window.scrollY;
  if(view==="home")renderHome(root);
  else if(view==="sale")renderSale(root);
  else if(view==="stats")renderStats(root);
  else renderPlant(root,currentPlant());
  renderDock();
  renderMenu();
  if(lastView===view)window.scrollTo(0,keep);
  lastView=view;
}

/* ───────── Weekly reminder: new photo after 7 days ───────── */
const REMIND_DAYS=7,DUE_SHOWN=3;
/* Two or more reminders of the same kind share one row, which can be opened to handle them one at a time */
const DUE_GROUPS={
  water:{title:"växter behöver vatten",button:"Alla vattnade",run:"careAllDue('water')",row:x=>waterDueRow(x.p,x.i)},
  feed:{title:"växter behöver näring",button:"Alla gödslade",run:"careAllDue('feed')",row:x=>feedDueRow(x.p,x.i)},
  photo:{title:"växter behöver ny bild",button:"Fotorunda",run:"startRound()",row:x=>dueRow(x.p,x.i)}
};
function groupedDue(kind,list){
  const g=DUE_GROUPS[kind],open=!!ui.open["due_"+kind];
  if(list.length<2)return list.map(g.row);
  const more=list.length-3,mix=kind==="feed"&&dose?`. Blanda ${doseText()}`:"";
  return [`<div class="due-row ${kind}"><div><strong>${list.length} ${g.title}</strong><span>${escapeHtml(list.slice(0,3).map(x=>x.p.name).join(", "))}${more>0?` och ${more} till`:""}${mix}</span></div>
    <div class="due-btns"><button class="due-btn" onclick="${g.run}">${g.button}</button><button class="due-btn ghost" onclick="toggleOpen('due_${kind}')">${open?"Dölj":"En i taget"}</button></div></div>`,
    ...(open?list.map(g.row):[])];
}
function toggleDue(){ui.open.due=!ui.open.due;render()}
function reminderInfo(p){
  if(p.remind===false||isSold(p))return null;
  const dates=(p.photos||[]).map(x=>x.date).filter(Boolean).sort();
  const base=dates.length?dates[dates.length-1]:p.createdAt;
  if(!base)return null;
  const days=daysBetween(base,today());
  if(days<REMIND_DAYS)return null;
  return {days,hasPhoto:dates.length>0};
}
function dueRow(p,i){
  const sub=i.hasPhoto
    ? `Senaste bilden är ${plural(i.days,"dag","dagar")} gammal`
    : `Ingen bild ännu. Växten skapades för ${plural(i.days,"dag","dagar")} sedan`;
  return `<div class="due-row"><div><strong>Ny bild för ${escapeHtml(p.name)}</strong><span>${sub}</span></div><button class="due-btn" onclick="openPhotoDialog('${p.id}')">Ta bild</button></div>`;
}
async function toggleRemind(id){
  const p=plants.find(x=>x.id===id);
  if(!p)return;
  p.remind=p.remind===false;
  await put(p);
  render();
  toast(p.remind===false?"Påminnelsen är avstängd för den här växten":"Påminnelsen är på igen");
}

function tileHtml(p){
  const photos=mainPhotos(p),latest=photos[photos.length-1];
  const leafN=photos.filter(x=>x.newLeaf).length;
  const pend=activePending(p);
  const ci=cuttingInfo(p);
  const q=(ui.q||"").trim().toLowerCase(),hit=q&&searchHit(p,q),note=hit&&hit.note?snippet(hit.note,q):"";
  const chips=activeIssues(p).slice(0,2).map(i=>`<span class="chip issue">${escapeHtml(i.type)}</span>`);
  if(isForSale(p))chips.push(`<span class="chip sale">Till salu${p.sale.price!=null?" · "+kr(p.sale.price):""}</span>`);
  if(pend)chips.push('<span class="chip glow">Blad på väg</span>');
  if(leafN)chips.push(`<span class="chip lime">${plural(leafN,"nytt blad","nya blad")}</span>`);
  if(ci)chips.push(`<span class="chip line">${ci.potted?"Planterad":"Stickling, dag "+ci.days}</span>`);
  const sub=latest?`${plural(photos.length,"bild","bilder")} · ${shortDate(latest.date)}`:"Inga bilder ännu";
  const pic=latest
    ? `<img src="${imgSrc(latest)}" data-pid="${latest.id}" alt="Senaste bilden av ${escapeHtml(p.name)}" loading="lazy">`
    : `<div class="fallback">${leafmark()}</div>`;
  return `<a class="tile" href="#/p/${encodeURIComponent(p.id)}" onclick="go('${p.id}');return false">
    <div class="tile-photo">${pic}<div class="tile-chips">${chips.join("")}</div>${waterChipHtml(p,"")}</div>
    <h2 class="tile-name display">${escapeHtml(p.name)}</h2>
    <p class="tile-sub">${note?`”${escapeHtml(note)}”`:sub}</p>
  </a>`;
}

function renderHome(root){
  const pool=scope();
  if(!pool.length){
    const intro=activeGroup==="other"
      ? "Här samlar du dina andra växter, helt skilda från monsterorna. Allt fungerar likadant: tidslinje, påminnelser, sticklingar och Till salu."
      : "Fota din växt med jämna mellanrum och se den växa, blad för blad.";
    root.innerHTML=`<section class="welcome">
      ${topRowHtml()}
      <h1 class="display">${groupTitle()}</h1>
      <p>${intro}</p>
      <button class="primary" onclick="openPlantDialog()">Lägg till första växten</button>
      <button class="link-btn" onclick="openBackupDialog()">Återställ från backup</button>
      ${installHtml()}
    </section>`;
    return;
  }
  const mine=pool.filter(p=>!isSold(p));
  const total=mine.reduce((n,p)=>n+mainPhotos(p).length,0);
  const due=mine.map(p=>({p,i:reminderInfo(p)})).filter(x=>x.i).sort((a,b)=>b.i.days-a.i.days);
  const rdue=mine.map(p=>({p,i:rootDue(p)})).filter(x=>x.i).sort((a,b)=>b.i.days-a.i.days);
  const wdue=mine.map(p=>({p,i:waterDue(p)})).filter(x=>x.i).sort((a,b)=>a.i.daysLeft-b.i.daysLeft);
  const fdue=mine.map(p=>({p,i:feedDue(p)})).filter(x=>x.i).sort((a,b)=>a.i.daysLeft-b.i.daysLeft);
  const idue=mine.flatMap(p=>issuesDue(p).map(i=>({p,i})));
  const dueRows=[...idue.map(x=>issueDueRow(x.p,x.i)),...groupedDue("water",wdue),...rdue.map(x=>rootDueRow(x.p,x.i)),...groupedDue("feed",fdue),...groupedDue("photo",due)];
  const backupRow=backupRowHtml();
  if(backupRow)dueRows.push(backupRow);
  /* Collapse long reminder lists so that the collection is not pushed far down. A single extra row is shown instead of hidden. */
  const opened=Object.keys(DUE_GROUPS).some(k=>ui.open["due_"+k]);
  const few=ui.open.due||opened||dueRows.length<=DUE_SHOWN+1?dueRows:dueRows.slice(0,DUE_SHOWN);
  const moreDue=dueRows.length>DUE_SHOWN+1&&!opened?`<button class="link-btn due-more" onclick="toggleDue()">${ui.open.due?"Visa färre":`Visa alla ${dueRows.length} påminnelser`}</button>`:"";
  const dueHtml=dueRows.length?`<section class="due" aria-label="Påminnelser">${few.join("")}${moreDue}</section>`:"";
  const body=mine.length
    ? `${toolsHtml(mine)}<div id="gridWrap">${gridHtml(mine)}</div>`
    : `<section class="sale-empty"><strong>Alla dina växter är sålda.</strong>De ligger kvar under Till salu, och du kan lägga till en ny växt med knappen nedan.</section>`;
  root.innerHTML=`<header class="mast">
    ${topRowHtml()}
    <h1 class="display">${groupTitle()}</h1>
    <p>${plural(mine.length,"växt","växter")} · ${plural(total,"bild","bilder")}</p>
  </header>
  ${tabsHtml("home")}
  ${installHtml()}
  ${dueHtml}
  ${body}`;
}

/* ───────── Search, sort and filter the collection ───────── */
const SORT_KEY="vaxterSort";
const SORTS=[["egen","Min ordning"],["bild","Senaste bild"],["namn","Namn A till Ö"],["blad","Flest nya blad"],["snabb","Snabbast växande"],["ny","Nyast först"]];
function savedSort(){
  try{const v=localStorage.getItem(SORT_KEY);return SORTS.some(s=>s[0]===v)?v:"egen"}catch(e){return "egen"}
}
function needsCare(p){return !!(issuesDue(p).length||waterDue(p)||rootDue(p)||feedDue(p)||reminderInfo(p))}
/* Filters are derived from the data: locations from the plant cards, and states that at least one plant is in */
function filterOptions(mine){
  const out=[["","Alla"]];
  if(mine.some(needsCare))out.push(["care","Behöver något"]);
  if(mine.some(p=>activeIssues(p).length))out.push(["issue","Har problem"]);
  if(mine.some(p=>{const c=cuttingInfo(p);return c&&!c.potted}))out.push(["cut","Rotar sig"]);
  if(mine.some(isForSale))out.push(["sale","Till salu"]);
  [...new Set(mine.map(p=>p.info&&p.info.plats).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"sv")).forEach(x=>out.push(["plats:"+x,x]));
  return out;
}
/* The text that matches the search. The name, variety and location need no explanation, but for a
   match in a note the note is returned so that the tile can show it. */
function searchHit(p,q){
  if(!q)return {note:""};
  const has=x=>!!x&&String(x).toLowerCase().includes(q);
  if([p.name,p.info&&p.info.sort,p.info&&p.info.plats].some(has))return {note:""};
  const notes=[p.info&&p.info.not,...(p.issues||[]).flatMap(i=>[i.type,i.note]),
    ...[...p.documents,...p.photos].sort((a,b)=>b.date.localeCompare(a.date)).map(x=>x.note)];
  const note=notes.find(has);
  return note?{note:String(note)}:null;
}
function snippet(note,q){
  const at=Math.max(0,note.toLowerCase().indexOf(q)-18),cut=note.slice(at,at+70);
  return (at?"…":"")+cut+(at+70<note.length?"…":"");
}
function visiblePlants(mine){
  const q=(ui.q||"").trim().toLowerCase(),f=ui.filter||"";
  let list=mine.filter(p=>{
    if(!searchHit(p,q))return false;
    if(f==="care")return needsCare(p);
    if(f==="cut"){const c=cuttingInfo(p);return !!(c&&!c.potted)}
    if(f==="sale")return isForSale(p);
    if(f==="issue")return activeIssues(p).length>0;
    if(f.startsWith("plats:"))return !!(p.info&&p.info.plats===f.slice(6));
    return true;
  });
  const lastPhoto=p=>mainPhotos(p).map(x=>x.date).pop()||"";
  const leafN=p=>mainPhotos(p).filter(x=>x.newLeaf).length;
  const by={
    namn:(a,b)=>a.name.localeCompare(b.name,"sv",{numeric:true}),
    bild:(a,b)=>lastPhoto(b).localeCompare(lastPhoto(a)),
    blad:(a,b)=>leafN(b)-leafN(a),
    snabb:(a,b)=>(averageLeafInterval(mainPhotos(a))||1e9)-(averageLeafInterval(mainPhotos(b))||1e9),
    ny:(a,b)=>(b.createdAt||"").localeCompare(a.createdAt||"")
  }[savedSort()];
  return by?list.slice().sort(by):list;
}
function toolsHtml(mine){
  if(mine.length<3){ui.q="";ui.filter="";return ""}
  const opts=filterOptions(mine);
  if(!opts.some(o=>o[0]===(ui.filter||"")))ui.filter="";
  const cur=savedSort();
  return `<div class="tools">
    <input type="search" id="plantSearch" placeholder="Sök växt, plats eller anteckning" aria-label="Sök bland växterna" autocomplete="off" value="${escapeHtml(ui.q||"")}" oninput="setSearch(this.value)">
    <div class="tools-row"><select aria-label="Sortera" onchange="setSort(this.value)">${SORTS.map(s=>`<option value="${s[0]}"${s[0]===cur?" selected":""}>${s[1]}</option>`).join("")}</select>
    <button class="compare-btn" onclick="openBulkDialog()">Logga flera</button></div>
    ${opts.length>1?`<div class="filters" role="group" aria-label="Filter">${opts.map(o=>`<button class="preset${o[0]===(ui.filter||"")?" on":""}" aria-pressed="${o[0]===(ui.filter||"")}" data-f="${escapeHtml(o[0])}" onclick="setFilter(this.dataset.f)">${escapeHtml(o[1])}</button>`).join("")}</div>`:""}
  </div>`;
}
function gridHtml(mine){
  const list=visiblePlants(mine);
  return list.length?`<div class="grid">${list.map(tileHtml).join("")}</div>`
    :`<section class="sale-empty"><strong>Ingen växt passar.</strong>Ändra sökningen eller välj Alla.</section>`;
}
/* Redraws only the grid so that the search field keeps its focus and caret position */
function repaintGrid(){
  const w=$("gridWrap");
  if(w)w.innerHTML=gridHtml(scope().filter(p=>!isSold(p)));
}
function setSearch(v){ui.q=v;repaintGrid()}
function setSort(v){try{localStorage.setItem(SORT_KEY,v)}catch(e){}repaintGrid()}
function setFilter(f){
  ui.filter=f;
  document.querySelectorAll(".filters .preset").forEach(b=>{const on=b.dataset.f===f;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on)});
  repaintGrid();
}
