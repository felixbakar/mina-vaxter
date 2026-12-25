/* ───────── Hold a plant to log ─────────
   Holding a finger on a tile, or on a pin in the map of a place, opens the most common actions. */
const HOLD_MS=450,HOLD_SLACK=10,HOLD_KEY="mina-vaxter-hallit",HOLDABLE=".tile,.pin";
let hold=null,holdDone=false;
function openQuickDialog(id){
  const p=plantById(id);
  if(!p)return;
  const run=code=>`$('quickDialog').close();${code}`,q=quickDoc(p)||{};
  sheetFor("quickDialog",p);
  $("quickBody").innerHTML=`<div class="ql">${CARE.map(c=>`<button class="ql-btn${q[c.key]?" on":""}" aria-pressed="${!!q[c.key]}" onclick="${run(`quickLog('${p.id}','${c.key}')`)}">${ic(c.icon)}${c.label}</button>`).join("")}</div>
    <div class="quick-more"><button class="compare-btn" onclick="${run(`openPhotoDialog('${p.id}')`)}">${ic("camera")}Ta bild</button><button class="compare-btn" onclick="${run(`openDocumentationDialog('${p.id}')`)}">${ic("pencil")}Dokumentera</button></div>`;
  $("quickDialog").showModal();
}
function holdHintHtml(){
  return lsGet(HOLD_KEY)?"":`<p class="hold-hint">Håll fingret på en växt för att logga vattning och skötsel direkt.</p>`;
}
function dropHold(){if(hold){clearTimeout(hold.timer);hold=null}}
$("app").addEventListener("pointerdown",e=>{
  dropHold();
  holdDone=false;
  const tile=e.isPrimary&&e.button===0&&!e.target.closest("[role=button]")&&e.target.closest(HOLDABLE);
  if(!tile)return;
  hold={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
    hold=null;
    holdDone=true;
    lsSet(HOLD_KEY,"1");
    openQuickDialog(tile.dataset.id);
  },HOLD_MS)};
});
$("app").addEventListener("pointermove",e=>{if(hold&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>HOLD_SLACK)dropHold()});
["pointerup","pointercancel"].forEach(n=>document.addEventListener(n,dropHold));
window.addEventListener("scroll",dropHold,{passive:true});
/* Letting go after a hold must neither open the plant nor close the sheet that has just opened */
window.addEventListener("click",e=>{
  if(!holdDone)return;
  holdDone=false;
  e.preventDefault();
  e.stopPropagation();
},true);
document.addEventListener("pointerdown",()=>{holdDone=false},true);
$("app").addEventListener("contextmenu",e=>{if((hold||holdDone)&&e.target.closest(HOLDABLE))e.preventDefault()});
$("app").addEventListener("dragstart",e=>{if(e.target.closest(HOLDABLE))e.preventDefault()});
$("quickClose").onclick=()=>$("quickDialog").close();
