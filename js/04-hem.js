/* ───────── Rendering ───────── */
function render(){
  const root=$("app");
  stopPlay();
  view=normView(view);
  const keep=window.scrollY;
  if(view==="home")renderHome(root);
  else if(view==="sale")renderSale(root);
  else renderPlant(root,currentPlant());
  renderDock();
  renderMenu();
  if(lastView===view)window.scrollTo(0,keep);
  lastView=view;
}

/* ───────── Veckopåminnelse: ny bild efter 7 dagar ───────── */
const REMIND_DAYS=7;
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
  const pend=photos.filter(x=>x.newLeafPending).length;
  const ci=cuttingInfo(p);
  const chips=[];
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
    <p class="tile-sub">${sub}</p>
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
    </section>`;
    return;
  }
  const mine=pool.filter(p=>!isSold(p));
  const total=mine.reduce((n,p)=>n+mainPhotos(p).length,0);
  const due=mine.map(p=>({p,i:reminderInfo(p)})).filter(x=>x.i).sort((a,b)=>b.i.days-a.i.days);
  const rdue=mine.map(p=>({p,i:rootDue(p)})).filter(x=>x.i).sort((a,b)=>b.i.days-a.i.days);
  const wdue=mine.map(p=>({p,i:waterDue(p)})).filter(x=>x.i).sort((a,b)=>a.i.daysLeft-b.i.daysLeft);
  const dueRows=wdue.map(x=>waterDueRow(x.p,x.i)).concat(rdue.map(x=>rootDueRow(x.p,x.i))).concat(due.map(x=>dueRow(x.p,x.i)));
  const dueHtml=dueRows.length?`<section class="due" aria-label="Påminnelser">${dueRows.join("")}</section>`:"";
  const body=mine.length
    ? `<div class="grid">${mine.map(tileHtml).join("")}</div>`
    : `<section class="sale-empty"><strong>Alla dina växter är sålda.</strong>De ligger kvar under Till salu, och du kan lägga till en ny växt med knappen nedan.</section>`;
  root.innerHTML=`<header class="mast">
    ${topRowHtml()}
    <h1 class="display">${groupTitle()}</h1>
    <p>${plural(mine.length,"växt","växter")} · ${plural(total,"bild","bilder")}</p>
  </header>
  ${tabsHtml("home")}
  ${dueHtml}
  ${body}`;
}

