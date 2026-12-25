/* ───────── Sheets ─────────
   Every dialog except the camera, the fitting and the measuring is a sheet. It closes with its button, with Escape, with a tap outside it,
   and by pulling the handle at the top down. Closing always goes through close(), so the close events still run. */
const SHEET_PULL=110;   /* px the handle must be pulled before the sheet closes */
/* Forms that can be opened again with everything still filled in. The photo form clears the chosen photo, so it asks first instead. */
const RESUMABLE=["plantDialog","documentationDialog","infoDialog","issueDialog","wishDialog","cuttingDialog","splitDialog","waterDialog","saleDialog","bulkDialog","repotDialog","leftDialog","choreDialog","costDialog","remindDialog","sensorDialog","adDialog","sitterDialog"];
const NOT_SAVED="Du stängde utan att spara";
let resumable=null;
/* Closing by accident is easy, so a form with changes can be brought back for as long as the message is shown */
function offerResume(d){
  if(!d.dataset.changed||!RESUMABLE.includes(d.id))return;
  resumable=d;
  toast(NOT_SAVED,{label:"Fortsätt",run:()=>{if(resumable===d&&!document.querySelector("dialog[open]")){d.showModal();d.dataset.changed="1"}}});
}
/* What to ask before a sheet closes by accident, or null when nothing would be lost. A photo taken with the camera in the
   app exists nowhere else until it has been saved, and photos that are being sorted would have to be found again. */
function closeQuestion(d){
  if(d.id==="photoDialog"&&(selectedFile||selectedMany.length))return {title:selectedMany.length>1?"Kasta bilderna?":"Kasta bilden?",text:"Du har inte sparat än.",ok:"Kasta",cancel:"Fortsätt",danger:true};
  const left=d.id==="sortDialog"&&sorting&&sorting.i?sorting.files.length-sorting.i:0;
  return left?{title:"Sluta sortera?",text:`${plural(left,"bild","bilder")} är kvar. De du har sorterat är sparade.`,ok:"Sluta",cancel:"Fortsätt"}:null;
}
async function dismissSheet(d){
  if(!d.open)return;
  const question=closeQuestion(d);
  if(question&&!(await ask(question)))return;
  if(!d.open)return;
  d.close();
  offerResume(d);
}
document.querySelectorAll("dialog:not(#cameraDialog,#fitDialog,#measureDialog)").forEach(d=>{
  d.addEventListener("click",e=>{if(e.target===d)dismissSheet(d)});
  d.addEventListener("cancel",e=>{
    if(e.target!==d)return;
    if(closeQuestion(d)){e.preventDefault();dismissSheet(d)}else offerResume(d);
  });
  d.addEventListener("input",()=>{d.dataset.changed="1"});
  d.addEventListener("close",e=>{
    if(e.target!==d||d.open)return;
    delete d.dataset.changed;
    if(d.contains($("toast"))){
      const on=$("toast").classList.contains("show");
      hostToast(document.body);
      if(!on)hideToast();
    }
    if(resumable!==d&&$("toast").textContent.startsWith(NOT_SAVED))hideToast();   /* another form has taken over */
  });
  const grab=document.createElement("div");
  grab.className="grab";
  grab.setAttribute("aria-hidden","true");
  d.querySelector(".modal").prepend(grab);
  let from=null;
  const pulled=e=>Math.max(0,e.clientY-from.y);
  grab.addEventListener("pointerdown",e=>{
    if(!e.isPrimary)return;
    from={y:e.clientY,t:e.timeStamp};
    try{grab.setPointerCapture(e.pointerId)}catch(_){}
  });
  grab.addEventListener("pointermove",e=>{if(from)d.style.transform=`translateY(${pulled(e)}px)`});
  grab.addEventListener("pointerup",e=>{
    if(!from)return;
    const y=pulled(e),fast=y>30&&y/Math.max(1,e.timeStamp-from.t)>.6;
    from=null;
    settleSheet(d,y,y>SHEET_PULL||fast);
  });
  grab.addEventListener("pointercancel",()=>{from=null;settleSheet(d,0,false)});
});
/* Lets the sheet glide out or back from where the finger left it */
function settleSheet(d,y,close){
  const asks=close&&!!closeQuestion(d);
  if(asks)close=false;
  let move=null;
  const end=()=>{
    d.style.transform="";
    if(close||asks)dismissSheet(d);
    if(move)move.cancel();
  };
  if(calmMotion()||!y){end();return}
  move=d.animate([{transform:`translateY(${y}px)`},{transform:close?"translateY(100%)":"none"}],{duration:close?180:220,easing:"cubic-bezier(.2,.8,.2,1)",fill:"forwards"});
  move.finished.then(end,end);
}

/* ── The keyboard ──
   Safari lays the keyboard over the page without telling the layout, so the buttons at the bottom of a sheet end up
   behind it. The part of the screen that is still visible says how far the sheet has to be lifted. */
const KEYBOARD_MIN=120;   /* px, anything lower is a browser bar */
function keyboardHeight(){
  const v=window.visualViewport,field=document.activeElement;
  if(!v||v.scale>1.05||!field||!field.closest("dialog[open]")||!/^(INPUT|TEXTAREA)$/.test(field.tagName))return 0;
  const h=Math.round(window.innerHeight-v.height-v.offsetTop);
  return h>KEYBOARD_MIN?h:0;
}
let keyboard=0;
function liftSheets(){
  const h=keyboardHeight();
  if(h===keyboard)return;
  const opened=!keyboard;
  keyboard=h;
  document.documentElement.style.setProperty("--keyboard",h+"px");
  if(h&&opened)document.activeElement.scrollIntoView({block:"center"});
}
if(window.visualViewport)["resize","scroll"].forEach(n=>visualViewport.addEventListener(n,liftSheets));
document.addEventListener("focusout",()=>setTimeout(liftSheets,60));
