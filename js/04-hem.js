/* ───────── Rendering ───────── */
/* A chosen filter or measurement is never hidden outside its row, for example when a place is opened from the overview */
function revealChosen(){
  document.querySelectorAll(".filters,.metric-row").forEach(row=>{
    const on=row.querySelector(".preset.on");
    if(!on)return;
    const r=row.getBoundingClientRect(),o=on.getBoundingClientRect();
    if(o.left<r.left||o.right>r.right-24)row.scrollLeft+=o.left-r.left-(r.width-o.width)/2;
  });
}
function render(){
  const root=$("app");
  stopPlay();
  view=normView(view);
  const keep=window.scrollY,rows=[".due",".filters",".metric-row",".leaf-row"];
  const sideways=lastView===view?rows.map(s=>{const el=document.querySelector(s);return el?el.scrollLeft:null}):[];
  if(view==="home")renderHome(root);
  else if(view==="sale")renderSale(root);
  else if(view==="stats")renderStats(root);
  else renderPlant(root,currentPlant());
  renderDock();
  renderMenu();
  if(lastView===view)window.scrollTo(0,keep);
  rows.forEach((s,i)=>{const el=document.querySelector(s);if(el&&sideways[i]!=null)el.scrollLeft=sideways[i]});
  revealChosen();
  lastView=view;
}

/* ───────── Reminders ───────── */
const REMIND_DAYS=7;
function remindDays(p){return p.remindEvery||REMIND_DAYS}
const DUE_ICONS={water:"water",change:"water",feed:"feed",repot:"pot",photo:"camera",root:"root",issue:"bug",chore:"bell",backup:"save"};
/* One reminder. done and later are [label, code]. In the plant view the photo is left out, since it is already on the page. */
function dueCard(kind,{list=[],title,sub,done,later}){
  const pics=currentPlant()?"":list.slice(0,3).map(plantPic).join("");
  return `<article class="due-row ${kind}"><div class="due-top"><div class="due-pic${pics?" n"+Math.min(3,list.length):""}">${pics}<i>${ic(DUE_ICONS[kind])}</i></div><div class="due-text"><strong>${title}</strong><span>${sub}</span></div></div>
    <div class="due-btns"><button class="due-btn" onclick="${done[1]}">${done[0]}</button>${later?`<button class="due-btn ghost" onclick="${later[1]}">${later[0]}</button>`:""}</div></article>`;
}
/* Every kind of reminder about a plant, in the order they are shown. due gives null when there is nothing to do.
   Kinds with a title share one card when there are two or more, which can be opened to handle them one at a time. */
const DUE_KINDS={
  water:{due:p=>waterDue(p),row:(p,i)=>waterDueRow(p,i),title:"växter behöver vatten",button:"Alla vattnade",run:"careAllDue('water')"},
  change:{due:p=>changeDue(p),row:(p,i)=>changeDueRow(p,i),title:"sticklingar behöver nytt vatten",button:"Alla bytta",run:"allChanged()"},
  root:{due:p=>rootDue(p),row:(p,i)=>rootDueRow(p,i)},
  feed:{due:p=>feedDue(p),row:(p,i)=>feedDueRow(p,i),title:"växter behöver näring",button:"Alla gödslade",run:"careAllDue('feed')"},
  repot:{due:p=>repotDue(p),row:(p,i)=>repotDueRow(p,i)},
  photo:{due:p=>reminderInfo(p),row:(p,i)=>dueRow(p,i),title:"växter behöver ny bild",button:"Fotorunda",run:"startRound()"}
};
function dueCards(kind,mine){
  const k=DUE_KINDS[kind],late=i=>i.daysLeft===undefined?-i.days:i.daysLeft;
  const list=mine.map(p=>({p,i:k.due(p)})).filter(x=>x.i).sort((a,b)=>late(a.i)-late(b.i)),rows=()=>list.map(x=>k.row(x.p,x.i));
  if(list.length<2||!k.title)return rows();
  const open=!!ui.open["due_"+kind],more=list.length-3,mix=kind==="feed"&&dose?`. Blanda ${doseText()}`:"";
  return [dueCard(kind,{list:list.map(x=>x.p),title:`${list.length} ${k.title}`,sub:escapeHtml(list.slice(0,3).map(x=>x.p.name).join(", "))+(more>0?` och ${more} till`:"")+mix,
    done:[k.button,k.run],later:[open?"Dölj":"En i taget",`toggleOpen('due_${kind}')`]}),...(open?rows():[])];
}
/* Everything to do for these plants. Problems come first and the user's own reminders last. */
function allDue(mine,kinds=Object.keys(DUE_KINDS)){
  return [...mine.flatMap(p=>issuesDue(p).map(i=>issueDueRow(p,i))),...kinds.flatMap(k=>dueCards(k,mine)),...choresDue(currentPlant()&&view).map(choreDueRow)];
}
/* The section at the top of the collection. With nothing to do it says what comes next instead. */
function todoHtml(cards,many){
  let body;
  if(cards.length)body=`<div class="due${cards.length===1?" one":""}" role="group" aria-label="Påminnelser" tabindex="0">${cards.join("")}</div>`;
  else{
    const next=agendaItems().find(i=>i.cls!=="leaf");
    body=`<p class="todo-none">${ic("check")}<span>Inget att göra idag.${next?` Näst på tur är ${next.p.id?escapeHtml(next.p.name)+", ":""}${escapeHtml(next.type.charAt(0).toLowerCase()+next.type.slice(1))} ${dayLabel(next.n).toLowerCase()}.`:""}</span></p>`;
  }
  return `<section class="todo"><div class="sec-head"><h2 class="display">Att göra${cards.length?` <small>${cards.length}</small>`:""}</h2>${many?`<button class="link-btn" onclick="openBulkDialog()">Logga flera</button>`:""}</div>${body}</section>`;
}
function reminderInfo(p){
  if(p.remind===false||isGone(p))return null;
  const last=lastPhotoDay(p),base=last||p.createdAt;
  if(!base)return null;
  const days=daysBetween(base,today());
  if(days<remindDays(p))return null;
  return {days,hasPhoto:!!last};
}
function dueRow(p,i){
  const sub=i.hasPhoto
    ? `Senaste bilden är ${plural(i.days,"dag","dagar")} gammal`
    : `Ingen bild ännu. Växten skapades för ${plural(i.days,"dag","dagar")} sedan`;
  return dueCard("photo",{list:[p],title:`Ny bild för ${escapeHtml(p.name)}`,sub,done:["Ta bild",`openPhotoDialog('${p.id}')`]});
}

/* At most two labels, the most important first, so that the plant itself stays visible */
function tileChips(p){
  const ci=cuttingInfo(p),mark=todaysMilestone(p),out=activeIssues(p).slice(0,1).map(i=>`<span class="chip issue">${escapeHtml(i.type)}</span>`);
  if(mark)out.push(`<span class="chip lime">${mark}</span>`);
  if(isForSale(p))out.push(`<span class="chip sale">${p.sale.price!=null?kr(p.sale.price):"Till salu"}</span>`);
  if(activePending(p))out.push('<span class="chip glow">Blad på väg</span>');
  if(ci&&!ci.potted)out.push(`<span class="chip line">${ci.firstRootDay===null?"Rotar sig":"Har rötter"}, dag ${ci.days}</span>`);
  return out.slice(0,2).join("");
}
function tileHtml(p){
  const photos=plantPhotos(p),latest=mainPhotos(p).pop(),leafN=photos.filter(x=>x.newLeaf).length;
  const q=(ui.q||"").trim().toLowerCase(),hit=q&&searchHit(p,q),note=hit&&hit.note?snippet(hit.note,q):"";
  const sub=latest?`${leafN?plural(leafN,"nytt blad","nya blad"):plural(photos.length,"bild","bilder")}, ${dm(latest.date)}`:"Inga bilder ännu";
  const pic=latest
    ? `<img src="${imgSrc(latest)}" data-pid="${latest.id}" alt="Senaste bilden av ${escapeHtml(p.name)}" loading="lazy">`
    : `<div class="fallback">${groupMark()}</div>`;
  return `<a class="tile" data-id="${p.id}" href="#/p/${encodeURIComponent(p.id)}" onclick="openTile('${p.id}');return false">
    <div class="tile-photo${latest?"":" empty"}">${pic}<div class="tile-chips">${tileChips(p)}</div>${waterChipHtml(p,"")}</div>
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
    root.innerHTML=`<section class="welcome first">
      ${groupSwitchHtml()}
      ${groupMark()}
      <h1 class="display">${groupTitle()}</h1>
      <p>${intro}</p>
      <button class="primary" onclick="openPlantDialog()">Lägg till första växten</button>
      <button class="link-btn" onclick="openBackupDialog()">Återställ från backup</button>
      ${installHtml()}
    </section>`;
    return;
  }
  const mine=pool.filter(p=>!isGone(p));
  const cards=allDue(mine);
  const backup=backupRowHtml();
  if(backup)cards.splice(Math.min(1,cards.length),0,backup);   /* second, so that it is visible without swiping past everything else */
  const body=mine.length
    ? `${todoHtml(cards,mine.length>1)}${toolsHtml(mine)}<div id="gridWrap">${gridHtml(mine)}</div>${holdHintHtml()}${monthRecapHtml()}${thenNowHtml(mine)}`
    : `${cards.length?todoHtml(cards,false):""}<section class="sale-empty"><strong>Samlingen är tom just nu.</strong>Sålda växter ligger kvar under Till salu och andra tidigare växter under Översikt. Du kan lägga till en ny växt med knappen nedan.</section>`;
  root.innerHTML=`${mastHtml(groupTitle())}${tabsHtml("home")}${installHtml()}${body}`;
}

/* The first photo beside the latest, for a new plant every day */
const THEN_NOW_DAYS=14;
function thenNowHtml(mine){
  const list=mine.map(p=>({p,ph:mainPhotos(p)})).filter(x=>x.ph.length>1&&daysBetween(x.ph[0].date,x.ph[x.ph.length-1].date)>=THEN_NOW_DAYS);
  if(!list.length)return "";
  const {p,ph}=list[dayNum(today())%list.length],last=ph[ph.length-1],leaves=plantPhotos(p).filter(x=>x.newLeaf&&x.date>ph[0].date).length;
  const pic=(x,label)=>`<span><img src="${imgSrc(x)}" data-pid="${x.id}" alt="" loading="lazy"><em class="display">${label}</em></span>`;
  return `<section class="sec then-now"><div class="sec-head"><h2 class="display">Då och nu</h2></div>
    <button onclick="openThenNow('${p.id}')"><span class="tn-pair">${pic(ph[0],cap(dm(ph[0].date)))}${pic(last,`Dag ${daysBetween(ph[0].date,last.date)}`)}</span>
      <b class="display">${escapeHtml(p.name)}</b><span>${leaves?`${plural(leaves,"nytt blad","nya blad")} sedan ${dm(ph[0].date)}`:`${plural(ph.length,"bild","bilder")} sedan ${dm(ph[0].date)}`}</span></button></section>`;
}
/* Opens the plant with the comparison of its photos unfolded */
function openThenNow(id){
  ui.tab="tillvaxt";
  ui.open.cmp=true;
  go(id);
  automaticCompare();
  $("cmpFold").scrollIntoView({block:"start"});
}

/* ───────── Search, sort and filter the collection ───────── */
const SORT_KEY="vaxterSort";
const SORTS=[["egen","Min ordning"],["bild","Senaste bild"],["namn","Namn A till Ö"],["blad","Flest nya blad"],["snabb","Snabbast växande"],["ny","Nyast först"],["plats","Där de står"]];
function savedSort(){
  try{const v=localStorage.getItem(SORT_KEY);return SORTS.some(s=>s[0]===v)?v:"egen"}catch(e){return "egen"}
}
function needsCare(p){return !!issuesDue(p).length||Object.values(DUE_KINDS).some(k=>k.due(p))||!!choresDue(p.id).length}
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
    ...[...p.documents,...p.photos].sort(latestFirst).map(x=>x.note)];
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
  const lastPhoto=p=>plantPhotos(p).map(x=>x.date).pop()||"";
  const leafN=p=>plantPhotos(p).filter(x=>x.newLeaf).length;
  const by={
    namn:(a,b)=>a.name.localeCompare(b.name,"sv",{numeric:true}),
    bild:(a,b)=>lastPhoto(b).localeCompare(lastPhoto(a)),
    blad:(a,b)=>leafN(b)-leafN(a),
    snabb:(a,b)=>(averageLeafInterval(plantPhotos(a))||1e9)-(averageLeafInterval(plantPhotos(b))||1e9),
    ny:(a,b)=>(b.createdAt||"").localeCompare(a.createdAt||"")
  }[savedSort()];
  /* Place by place in alphabetical order, along the shelves where there is a map, and those without a place last */
  if(savedSort()==="plats"){
    const at=p=>p.info&&p.info.plats||"",near=list.slice().sort((a,b)=>!at(a)-!at(b)||at(a).localeCompare(at(b),"sv")||byOwnOrder(a,b));
    return walkOrder(near.map(p=>p.id)).map(plantById);
  }
  return list.slice().sort(by||byOwnOrder);
}
/* One row: filters, search and sorting. The search field takes over the row while it is in use. */
function toolsHtml(mine){
  if(mine.length<3){ui.q="";ui.filter="";ui.search=false;return ""}
  const opts=filterOptions(mine);
  if(!opts.some(o=>o[0]===(ui.filter||"")))ui.filter="";
  const cur=savedSort();
  return `<div class="tools${ui.search?" searching":""}" id="tools">
    <label class="search">${ic("search")}<input type="search" id="plantSearch" placeholder="Sök växt eller anteckning" aria-label="Sök bland växterna" autocomplete="off" value="${escapeHtml(ui.q||"")}" oninput="setSearch(this.value)"></label>
    ${opts.length>1?`<div class="filters" role="group" aria-label="Filter">${opts.map(o=>`<button class="preset${o[0]===(ui.filter||"")?" on":""}" aria-pressed="${o[0]===(ui.filter||"")}" data-f="${escapeHtml(o[0])}" onclick="setFilter(this.dataset.f)">${escapeHtml(o[1])}</button>`).join("")}</div>`:`<h2 class="display">Växter</h2>`}
    <button class="tool" id="searchBtn" aria-label="${ui.search?"Stäng sökningen":"Sök"}" aria-expanded="${!!ui.search}" onclick="toggleSearch()">${ui.search?ic("close"):ic("search")}</button>
    <select class="tool sort${cur==="egen"?"":" on"}" aria-label="Sortera" title="Sortera" onchange="chooseSort(this)">${SORTS.map(s=>`<option value="${s[0]}"${s[0]===cur?" selected":""}>${s[1]}</option>`).join("")}<option value="andra">Ändra min ordning</option></select>
  </div>`;
}
function toggleSearch(){
  ui.search=!ui.search;
  if(!ui.search)ui.q="";
  $("tools").outerHTML=toolsHtml(scope().filter(p=>!isGone(p)));
  if(ui.search)$("plantSearch").focus();   /* directly in the tap, otherwise the iPhone keyboard stays closed */
  else repaintGrid();
}
function gridHtml(mine){
  const list=visiblePlants(mine),place=!ui.q&&(ui.filter||"").startsWith("plats:")?ui.filter.slice(6):"";
  return list.length?`${place?mapPicture(mapOf(place)):""}<div class="grid">${list.map(tileHtml).join("")}</div>`
    :`<section class="sale-empty"><strong>Ingen växt passar.</strong>Ändra sökningen eller välj Alla.</section>`;
}
/* Redraws only the grid so that the search field keeps its focus and caret position */
function repaintGrid(){
  const w=$("gridWrap");
  if(w)w.innerHTML=gridHtml(scope().filter(p=>!isGone(p)));
}
function setSearch(v){ui.q=v;repaintGrid()}
function setSort(v){try{localStorage.setItem(SORT_KEY,v)}catch(e){}repaintGrid()}
function chooseSort(el){
  if(el.value==="andra"){el.value=savedSort();openOrderDialog();return}
  setSort(el.value);
  el.classList.toggle("on",el.value!=="egen");
}
function setFilter(f){
  ui.filter=f;
  document.querySelectorAll(".filters .preset").forEach(b=>{const on=b.dataset.f===f;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on)});
  repaintGrid();
}
