/* ───────── State and helpers ───────── */
const ui={sel:{},cmp:{},open:{cmp:false,roots:false,sold:false},allEvents:{},allDocs:{},cmpSlots:{},cmpMetric:{},playTimer:null};
let view="home";
let lastView=null;
/* Two fully separate collections: "monstera" (Monsteror) and "other" (Andra växter). Every plant belongs
   to one of them (plant.group; a missing value means monstera). Everything shown, counted and selected
   in the app applies to the active collection only. Backups contain both. */
const GROUPS={monstera:{name:"Monsteror"},other:{name:"Andra växter"}};
const GROUP_KEY="monsteraActiveGroup";
let activeGroup="monstera";
function groupOf(p){return p&&p.group==="other"?"other":"monstera"}
function scope(){return plants.filter(p=>groupOf(p)===activeGroup)}
function otherGroup(){return activeGroup==="other"?"monstera":"other"}
function savedGroup(){
  try{return localStorage.getItem(GROUP_KEY)==="other"?"other":"monstera"}catch(e){return "monstera"}
}
function saveGroup(){
  try{localStorage.setItem(GROUP_KEY,activeGroup)}catch(e){}
}
const MON=["jan","feb","mar","apr","maj","jun","jul","aug","sep","okt","nov","dec"];

function shortDate(v){
  if(!v)return "";
  const [y,m,d]=v.split("-");
  return `${Number(d)} ${MON[Number(m)-1]} ${y}`;
}
const ICONS={
  grid:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>',
  plus:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  camera:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  more:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.7" fill="currentColor" stroke="none"/></svg>',
  tree:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="19" r="2.2"/><path d="M12 7.2v4.3M12 11.5H6v5.3M12 11.5h6v5.3"/></svg>',
  save:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14"/></svg>',
  chev:'<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  play:'<svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/></svg>',
  pause:'<svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.5" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4.5" height="14" rx="1.2" fill="currentColor" stroke="none"/></svg>',
  swap:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg>',
  back:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  pot:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12V8.5"/><path d="M12 10C12 6.8 9.8 5 6.5 5 6.5 8.2 8.7 10 12 10Z"/><path d="M12 8.5c0-2.8 1.9-4.5 5-4.5 0 2.8-1.9 4.5-5 4.5Z"/><path d="M6 13h12l-1.4 7H7.4z"/></svg>'
};
/* An icon from the set in index.html */
function ic(name){return `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`}
function leafmark(){
  return '<svg class="leafmark" viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="M50 95C18 80 5 50 17 26 27 8 45 8 50 21 55 8 73 8 83 26 95 50 82 80 50 95Z"/><g stroke="var(--slit)" stroke-width="4.5" stroke-linecap="round" fill="none"><path d="M50 92V32"/><path d="M15 40l22 8M13 57l24 3M22 75l18-7"/><path d="M85 40L63 48M87 57L63 60M78 75L60 68"/></g></svg>';
}
/* Mark for the "other" collection: a small sprout in the same style as the monstera leaf */
function sproutmark(){
  return '<svg class="leafmark" viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="M47 60C22 60 8 45 8 20c26 0 39 14 39 40Z"/><path fill="currentColor" d="M53 46C53 24 66 10 93 10c0 25-14 36-40 36Z"/><g stroke="var(--slit)" stroke-width="4.5" stroke-linecap="round" fill="none"><path d="M42 54 20 31"/><path d="M58 40 80 21"/></g><path d="M50 96V44" stroke="currentColor" stroke-width="7" stroke-linecap="round" fill="none"/></svg>';
}
/* Everything above the soil, close-ups included. New leaves and dates are counted from these. */
function plantPhotos(p){
  return (p.photos||[]).filter(x=>!x.rootPhoto).sort(byDate);
}
/* The timeline: the photos of the whole plant. A plant that only has close-ups shows those. */
function mainPhotos(p){
  const all=plantPhotos(p),whole=all.filter(x=>!x.closeUp);
  return whole.length?whole:all;
}
/* The day a photo of the whole plant was last taken, or null */
function lastPhotoDay(p){return (p.photos||[]).filter(x=>!x.closeUp).map(x=>x.date).filter(Boolean).sort().pop()||null}
function rootPhotosOf(p){
  return (p.photos||[]).filter(x=>x.rootPhoto).sort(byDate);
}
function plural(n,one,many){return `${n} ${n===1?one:many}`}

/* ───────── Navigation ───────── */
/* Views: "home" (collection), "sale" (for sale), "stats" (overview) or a plant ID.
   Routes: #/ and #/sale for monsteras, #/andra and #/andra/sale for other plants,
   #/oversikt and #/andra/oversikt for the overview, #/p/ID for a plant (the collection follows the plant). */
function isList(v){return v==="home"||v==="sale"||v==="stats"}
function normView(t){
  if(t==="sale"||t==="stats")return scope().length?t:"home";
  return (t!=="home"&&plants.some(p=>p.id===t))?t:"home";
}
function plantById(id){return plants.find(p=>p.id===id)}
function currentPlant(){
  return isList(view)?null:(plantById(view)||null);
}
function parseHash(){
  const h=location.hash||"";
  if(h==="#/sale")return {view:"sale",group:"monstera"};
  if(h==="#/andra")return {view:"home",group:"other"};
  if(h==="#/andra/sale")return {view:"sale",group:"other"};
  if(h==="#/oversikt")return {view:"stats",group:"monstera"};
  if(h==="#/andra/oversikt")return {view:"stats",group:"other"};
  const m=h.match(/^#\/p\/(.+)$/);
  if(m){
    let id;
    try{id=decodeURIComponent(m[1])}catch(e){return {view:"home",group:activeGroup}}
    const p=plantById(id);
    return {view:id,group:p?groupOf(p):activeGroup};
  }
  if(h==="#/")return {view:"home",group:"monstera"};
  return {view:"home",group:savedGroup()};
}
function hashFor(target){
  if(target==="home")return activeGroup==="other"?"#/andra":"#/";
  if(target==="sale")return activeGroup==="other"?"#/andra/sale":"#/sale";
  if(target==="stats")return activeGroup==="other"?"#/andra/oversikt":"#/oversikt";
  return "#/p/"+encodeURIComponent(target);
}
let listScroll={};
/* The photo grows from the tile into the plant view, and back again, where the browser supports it */
function morph(from,change,find){
  if(!from||!document.startViewTransition||matchMedia("(prefers-reduced-motion: reduce)").matches){change();return}
  from.style.viewTransitionName="plant";
  const t=document.startViewTransition(()=>{
    from.style.viewTransitionName="";
    change();
    const to=find();
    if(to)to.style.viewTransitionName="plant";
  });
  const done=()=>{const to=find();if(to)to.style.viewTransitionName=""};
  t.ready.catch(()=>{});
  t.finished.then(done,done);
}
function tilePhoto(id){
  const t=[...document.querySelectorAll(".tile")].find(x=>x.dataset.id===id);
  return t?t.querySelector(".tile-photo"):null;
}
function openTile(id){morph(tilePhoto(id),()=>go(id),()=>$("hero"))}
function backToList(){
  const id=view;
  morph($("hero"),()=>go("home"),()=>tilePhoto(id));
}
function applyView(target){
  /* Remember the position in a list, so that coming back from a plant does not start from the top */
  const fromPlant=!isList(view);
  if(!fromPlant)listScroll={key:activeGroup+view,y:window.scrollY};
  const pl=isList(target)?null:plantById(target);
  if(pl)switchGroup(groupOf(pl));
  view=normView(target);
  closeMenu();
  stopPlay();
  lastView=null;
  render();
  window.scrollTo(0,fromPlant&&listScroll.key===activeGroup+view?listScroll.y:0);
}
/* Called when the URL changes, for example through the browser's back button */
function syncView(){
  const h=parseHash(),moved=h.group!==activeGroup;
  switchGroup(h.group);   /* first, since which views there are depends on the collection */
  const want=normView(h.view);
  if(want!==view||moved)applyView(want);
}
/* Switches view immediately. The URL is updated as well so that the back button works. */
function go(target){
  applyView(target);
  const h=hashFor(target);
  try{if(location.hash!==h)location.hash=h}catch(e){}
}
/* Switches collection and opens its home view */
function switchGroup(g){
  if(g===activeGroup)return;
  activeGroup=g;
  saveGroup();
  ui.q="";ui.filter="";ui.search=false;ui.month="";ui.day="";   /* a search in one collection says nothing about the other */
}
function setGroup(g){
  switchGroup(g);
  go("home");
}
function groupMark(){
  return activeGroup==="other"?sproutmark():leafmark();
}
function groupTitle(){
  return activeGroup==="other"?"Andra<br>växter":"Monstera<br>Timeline";
}
/* Button in the top right corner: shows the other collection and switches to it */
function groupSwitchHtml(){
  const to=otherGroup();
  const icon=to==="other"?ICONS.pot:leafmark();
  return `<button class="gswitch" onclick="setGroup('${to}')" aria-label="Byt till ${GROUPS[to].name}" title="${GROUPS[to].name}">${icon}</button>`;
}
/* Page header: the mark of the collection, the title and the switch to the other collection on one line */
function mastHtml(title,sub=""){
  return `<header class="mast">${groupMark()}<div><h1 class="display">${title}</h1>${sub?`<p>${sub}</p>`:""}</div>${groupSwitchHtml()}</header>`;
}
/* The latest photo of a plant as a small picture, or the mark of the collection if there is none */
function plantPic(p){
  const x=mainPhotos(p).pop();
  return x?`<img src="${imgSrc(x)}" data-pid="${x.id}" alt="" loading="lazy">`:`<span class="no-pic">${groupOf(p)==="other"?sproutmark():leafmark()}</span>`;
}
/* A row that opens a plant: picture, name, what it is about and an optional value or day to the right */
function plantRow(p,text,right=""){
  return `<button class="prow" onclick="${p.id?`openPlant('${p.id}')`:"openChores()"}"><span class="prow-pic">${plantPic(p)}</span><span class="prow-text"><b>${escapeHtml(p.name)}</b>${text?`<span>${escapeHtml(text)}</span>`:""}</span>${right?`<strong>${right}</strong>`:""}</button>`;
}
/* Shows which plant a form is about, under its heading */
function sheetFor(dialogId,p){
  const d=$(dialogId);
  let who=d.querySelector(".sheet-who");
  if(!who){
    who=document.createElement("div");
    who.className="sheet-who";
    who.id=dialogId+"Who";
    d.querySelector("h2").after(who);
    d.setAttribute("aria-describedby",who.id);
  }
  who.hidden=!p;
  who.innerHTML=p?`<span class="prow-pic">${plantPic(p)}</span><b>${escapeHtml(p.name)}</b>`:"";
}
function plantDialogTexts(){
  $("plantDialogHint").textContent=`Ge växten ett namn så får den en egen tidslinje. Den läggs under ${GROUPS[activeGroup].name}.`;
  $("plantName").placeholder=activeGroup==="other"?"T.ex. Fiolfikus":"T.ex. Albo #1";
}
/* Moves a plant and its relatives between the collections */
function familyOf(id){
  const seen=new Map(),queue=[id];
  while(queue.length){
    const cid=queue.shift();
    const cur=plantById(cid);
    if(!cur||seen.has(cur.id))continue;
    seen.set(cur.id,cur);
    const par=parentOf(cur);
    if(par)queue.push(par.id);
    childrenOf(cur.id).forEach(k=>queue.push(k.id));
  }
  return [...seen.values()];
}
async function movePlant(id){
  const p=plantById(id);
  if(!p)return;
  const to=groupOf(p)==="other"?"monstera":"other";
  const fam=familyOf(id);
  const rest=fam.filter(x=>x.id!==id).map(x=>x.name);
  const text=rest.length
    ? `${rest.join(", ")} är släkt med ${p.name} och flyttas också, så att släktträdet hålls ihop.`
    : `${p.name} försvinner från ${GROUPS[groupOf(p)].name} och finns sedan under ${GROUPS[to].name}.`;
  const yes=await ask({title:`Flytta till ${GROUPS[to].name}?`,text,ok:"Flytta"});
  if(!yes)return;
  await changeTogether(fam,x=>{x.group=to});
  switchGroup(to);
  render();
  toast(`Flyttad till ${GROUPS[to].name}`);
}
function openPlant(id){
  const t=$("treeDialog");
  if(t.open)t.close();
  go(id);
}

/* ───────── In-app dialogs (replace prompt and confirm) ───────── */
function ask(o){
  return new Promise(resolve=>{
    const d=$("askDialog"),inp=$("askInput"),ok=$("askOk"),cancel=$("askCancel");
    const hasInput=o.input!==undefined&&o.input!==null;
    $("askTitle").textContent=o.title||"";
    $("askText").textContent=o.text||"";
    $("askText").style.display=o.text?"block":"none";
    inp.style.display=hasInput?"block":"none";
    inp.value=hasInput?o.input:"";
    inp.inputMode=o.numeric?"numeric":"text";
    ok.textContent=o.ok||"OK";
    ok.classList.toggle("danger",!!o.danger);
    cancel.textContent=o.cancel||"Avbryt";
    $("askMore").hidden=!o.more;   /* a third answer, given as "more" */
    if(o.more)$("askMore").textContent=o.more;
    $("askMore").onclick=()=>finish("more");
    let settled=false;
    const finish=v=>{
      if(settled)return;
      settled=true;
      ok.onclick=null;cancel.onclick=null;inp.onkeydown=null;d.onclose=null;
      if(d.open)d.close();
      resolve(v);
    };
    ok.onclick=()=>finish(hasInput?inp.value:true);
    cancel.onclick=()=>finish(hasInput?null:false);
    inp.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();finish(inp.value)}};
    d.onclose=()=>{if(!d.open)finish(hasInput?null:false)};   /* the event from the previous question can arrive after this one has opened */
    /* Without a field the heading gets the focus, otherwise the first button is marked as if it had been chosen */
    if(hasInput)$("askTitle").removeAttribute("tabindex");else $("askTitle").tabIndex=-1;
    d.showModal();
    if(hasInput)setTimeout(()=>{inp.focus();inp.select()},50);
  });
}
/* A second tap right after the first would count for the plant or photo that has just appeared */
const TAP_REST=600,TAP_DOUBLE=350,TAP_SPOT=30;   /* ms, ms and px */
function restAfterTap(el){
  el.inert=true;
  setTimeout(()=>{el.inert=false},TAP_REST);
}
/* The same goes for two other places: when a reminder has been answered the next one moves up under the finger, and when
   a sheet has closed there is something else where its button was. sheet is the open sheet that was tapped. */
let lastTap=null;
document.addEventListener("click",e=>{
  if(!e.detail)return;   /* from the keyboard */
  const t=lastTap,wait=t&&(t.sheet?t.sheet.open?0:TAP_DOUBLE:TAP_REST);
  if(t&&e.timeStamp-t.at<wait&&Math.hypot(e.clientX-t.x,e.clientY-t.y)<TAP_SPOT){
    e.stopPropagation();e.preventDefault();
    return;
  }
  const sheet=e.target.closest(".modal-actions button")&&e.target.closest("dialog"),answer=e.target.closest('.due-row .due-btn:not([onclick^="toggleOpen"])');
  lastTap=sheet||answer?{at:e.timeStamp,x:e.clientX,y:e.clientY,sheet}:null;
},true);
/* Connects a form to its save button, and to Enter in the given fields. It is saved once, however many times the button
   is tapped while the phone is busy with something else, such as the photos of a round. */
function savesForm(buttonId,save,enterIn=[]){
  const btn=$(buttonId);
  const run=async()=>{
    if(btn.ariaBusy==="true")return;
    btn.ariaBusy="true";
    try{await save()}finally{btn.ariaBusy=null}
  };
  btn.onclick=run;
  enterIn.forEach(id=>$(id).addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();run()}}));
}
let toastTimer=null;
/* action is optional: {label, run}. Such a message stays longer, so that there is time to undo. */
/* mark is an SVG that is drawn beside the text, used when a new leaf has been added */
function toast(msg,action=null,mark=""){
  const t=$("toast");
  t.textContent=msg;
  t.classList.toggle("leaf",!!mark);
  if(mark)t.insertAdjacentHTML("afterbegin",mark);
  t.classList.toggle("action",!!action);
  if(action){
    const b=document.createElement("button");
    b.type="button";
    b.textContent=action.label;
    b.onclick=()=>{hideToast();Promise.resolve(action.run()).catch(e=>{if(!e||!e.shown)toast("Kunde inte ångra")})};
    t.append(b);
  }
  hostToast(action&&[...document.querySelectorAll("dialog[open]")].pop()||document.body);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(hideToast,action?8000:mark?4000:2400);
}
/* Nothing outside an open sheet can be tapped, so a message with a button is placed in the sheet. It moves back to the
   page if the sheet closes while it is still shown, see 25-ark.js. */
function hostToast(home){
  const t=$("toast");
  if(t.parentElement!==home)home.append(t);
  try{if(t.showPopover&&!t.matches(":popover-open"))t.showPopover()}catch(e){}
}
function hideToast(){
  const t=$("toast");
  clearTimeout(toastTimer);
  t.classList.remove("show","action","leaf");
  try{if(t.hidePopover&&t.matches(":popover-open"))t.hidePopover()}catch(e){}
}
/* Runs change on the current version of the plant, which may have been reloaded since the action */
async function undoOn(plantId,change,msg){
  const p=plantById(plantId);
  if(!p)return;
  change(p);
  await put(p);
  render();
  toast(msg);
}

