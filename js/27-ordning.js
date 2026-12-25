/* ───────── The user's own order ─────────
   plant.order is the position in the collection. It is set the first time the order is changed. A plant without
   it comes last, in the order the plants were created, so a new plant never ends up among those already placed. */
const orderOf=p=>Number.isFinite(p.order)?p.order:Infinity;
function byOwnOrder(a,b){return orderOf(a)===orderOf(b)?0:orderOf(a)-orderOf(b)}
const GRIP=(name,i,n)=>`Flytta ${name}, plats ${i+1} av ${n}`;
function openOrderDialog(){
  const list=scope().filter(p=>!isGone(p)).sort(byOwnOrder);
  $("orderList").innerHTML=list.map(p=>`<li data-id="${p.id}"><span class="prow-pic">${plantPic(p)}</span><b>${escapeHtml(p.name)}</b><button type="button" class="order-grip">${ic("grip")}</button></li>`).join("");
  labelGrips();
  $("orderDialog").showModal();
}
function orderRows(){return [...$("orderList").children]}
function labelGrips(){
  const rows=orderRows();
  rows.forEach((li,i)=>li.querySelector("button").setAttribute("aria-label",GRIP(li.querySelector("b").textContent,i,rows.length)));
}
/* The neighbour is moved past the row. The row itself stays in the document, so it keeps its focus and the finger. */
function stepRow(li,dir){
  const next=dir>0?li.nextElementSibling:li.previousElementSibling;
  if(!next)return 0;
  if(dir>0)li.before(next);else li.after(next);
  $("orderDialog").dataset.changed="1";
  return dir*next.offsetHeight;
}
let rowDrag=null;
function moveRow(){
  const d=rowDrag;
  if(!d)return;
  const y=()=>d.y-d.from+d.scroller.scrollTop-d.scrolled;
  for(let dir;(dir=y()>0?1:-1);){
    const next=dir>0?d.li.nextElementSibling:d.li.previousElementSibling;
    if(!next||Math.abs(y())<next.offsetHeight*.6)break;
    d.from+=stepRow(d.li,dir);
  }
  d.li.style.transform=`translateY(${y()}px)`;
}
/* Holding a row near the edge scrolls the list */
function scrollWhileDragging(){
  const d=rowDrag;
  if(!d)return;
  const r=d.scroller.getBoundingClientRect(),up=r.top+90-d.y,down=d.y-(r.bottom-150),by=up>0?-Math.min(14,up/5):down>0?Math.min(14,down/5):0;
  if(by){d.scroller.scrollTop+=by;moveRow()}
  requestAnimationFrame(scrollWhileDragging);
}
function dropRow(){
  if(!rowDrag)return;
  const li=rowDrag.li,at=li.style.transform;
  rowDrag=null;
  li.classList.remove("held");
  li.style.transform="";
  if(!calmMotion())li.animate([{transform:at},{transform:"none"}],{duration:160,easing:"ease-out"});
  labelGrips();
}
$("orderList").addEventListener("pointerdown",e=>{
  const grip=e.target.closest(".order-grip");
  if(!grip||rowDrag||!e.isPrimary)return;
  const li=grip.closest("li"),scroller=$("orderDialog");
  try{grip.setPointerCapture(e.pointerId)}catch(_){}
  li.classList.add("held");
  rowDrag={li,scroller,from:e.clientY,y:e.clientY,scrolled:scroller.scrollTop};
  requestAnimationFrame(scrollWhileDragging);
});
$("orderList").addEventListener("pointermove",e=>{if(rowDrag&&e.isPrimary){rowDrag.y=e.clientY;moveRow()}});
["pointerup","pointercancel","lostpointercapture"].forEach(n=>$("orderList").addEventListener(n,dropRow));
$("orderList").addEventListener("keydown",e=>{
  const dir={ArrowUp:-1,ArrowDown:1}[e.key],grip=e.target.closest(".order-grip");
  if(!dir||!grip)return;
  e.preventDefault();
  stepRow(grip.closest("li"),dir);
  labelGrips();
  grip.scrollIntoView({block:"nearest"});
});
async function saveOrder(){
  const before=new Map(),place=new Map([...orderRows()].map((li,i)=>[li.dataset.id,i]));
  await changeTogether([...place.keys()].map(plantById),p=>{
    if(p.order===place.get(p.id))return false;
    before.set(p.id,p.order);
    p.order=place.get(p.id);
  });
  setSort("egen");
  $("orderDialog").close();
  render();
  if(before.size)toast("Ordningen är sparad",{label:"Ångra",run:async()=>{
    await changeTogether([...before.keys()].map(plantById),p=>{
      const order=before.get(p.id);
      if(order===undefined)delete p.order;else p.order=order;
    });
    render();
    toast("Den förra ordningen är tillbaka");
  }});
}
$("orderSave").onclick=saveOrder;
$("orderCancel").onclick=()=>$("orderDialog").close();
