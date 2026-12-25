/* ───────── Measuring in a photo ─────────
   The width of the pot is known, so a line across the pot tells how many centimetres a point in the photo is.
   A second line is then laid over the leaf or along the plant. The result is approximate, since something closer to
   the camera than the pot looks larger. That is said in the form.

   Leaves can be counted as well: a tap on a leaf numbers it, and a tap on the number takes it away. */
const MEASURES={largestLeaf:{mode:"ruler",label:"Bladet",name:"Största blad"},height:{mode:"ruler",label:"Höjden",name:"Höjd"},leaves:{mode:"count",name:"Antal blad"},white:{mode:"outline",name:"Vitt"}};
const TAP_SLACK=10,TAP_NEAR=20;   /* px */
/* {plantId, photo, img, kind, drag,
    pts: the four ends of the lines, [x, y] from 0 to 1,
    taps: the counted leaves,
    path: the outline of a leaf, and share: how much of it is white, see 48-vitt.js} */
let measure=null;
function modeNow(){return MEASURE_MODES[MEASURES[measure.kind].mode]}
/* What the plant stood in on that day: the pot of the latest repotting before it, otherwise the plant card */
function potOn(p,date){
  const d=p.documents.filter(x=>x.repotted&&num(x.pot)>0&&x.date<=date).sort(byDate).pop();
  return d?num(d.pot):num(p.info&&p.info.kruka)||null;
}
async function openMeasure(){
  const p=plantById(lightboxPlantId),photo=p&&p.photos.find(x=>x.id===lightboxPhotoId);
  if(!photo)return;
  try{
    const img=await loadImage(await photoUrl(photo.id));
    measure={plantId:p.id,photo,img,pts:[[.36,.84],[.64,.84],[.36,.34],[.64,.34]],taps:[],path:[],share:null,kind:"largestLeaf",drag:null};
  }catch(e){toast("Kunde inte öppna bilden");return}
  $("measureImg").src=measure.img.src;
  $("measurePot").value=potOn(p,photo.date)||"";
  $("measureDate").textContent=`${p.name}, ${shortDate(photo.date)}`;
  $("measureDialog").showModal();
  paintMeasure();   /* fills in the texts, which decide how much room there is for the photo */
  sizeMeasure();
}
function sizeMeasure(){
  if(!measure)return;
  const [w,h]=sizeOf(measure.img),st=$("measureStage"),k=Math.min(st.clientWidth/w,st.clientHeight/h);
  if(!(k>0))return;
  $("measureBox").style.width=Math.round(w*k)+"px";$("measureBox").style.height=Math.round(h*k)+"px";
  paintMeasure();
}
/* Centimetres of the second line, or null until the pot has a width */
function measuredCm(){
  const [w,h]=sizeOf(measure.img),[a,b,c,d]=measure.pts,len=(p,q)=>Math.hypot((p[0]-q[0])*w,(p[1]-q[1])*h),pot=num($("measurePot").value),ref=len(a,b);
  return pot>0&&ref>0?pot*len(c,d)/ref:null;
}
function setLines(html){
  const box=$("measureBox");
  $("measureLines").setAttribute("viewBox",`0 0 ${box.clientWidth} ${box.clientHeight}`);
  $("measureLines").innerHTML=html;
}
function paintMeasure(){
  if(!measure)return;
  const m=modeNow(),v=m.value();
  $("measureBox").dataset.mode=MEASURES[measure.kind].mode;
  $("measurePot").closest(".measure-row").hidden=m!==MEASURE_MODES.ruler;
  $("measureNote").textContent=m.note;
  $("measureHint").textContent=m.hint;
  $("measureHint").hidden=m.started();
  $("measureKind").innerHTML=Object.entries(MEASURES).map(([k,x])=>`<button type="button" class="${k===measure.kind?"on":""}" aria-pressed="${k===measure.kind}" data-kind="${k}">${x.name}</button>`).join("");
  $("measureMask").hidden=true;
  m.paint();
  $("measureResult").textContent=v===null?m.empty:m.result(v);
  $("measureSave").disabled=v===null;
}
/* Each way to measure: its texts, the value so far (or null), how it is drawn, and what the finger does. x and y go from 0 to 1. */
const MEASURE_MODES={
  ruler:{
    hint:"Dra i ändarna",empty:"Skriv hur bred krukan är",
    note:"Lägg den vita linjen över krukan och den gröna över det du mäter. Måttet stämmer bäst när båda är lika långt från kameran.",
    started:()=>!!measure.moved,
    value:measuredCm,
    result:v=>`${MEASURES[measure.kind].label} är ungefär ${dec(v)} cm`,
    saved:v=>`${MEASURES[measure.kind].name} ${dec(v)} cm är sparat`,origin:"Mätt i bilden",
    paint:paintRuler,
    /* The closest end follows the finger from where it is, so the finger can be kept beside it */
    down(x,y,r){
      const far=p=>Math.hypot((p[0]-x)*r.width,(p[1]-y)*r.height),i=measure.pts.reduce((b,p,k)=>far(p)<far(measure.pts[b])?k:b,0);
      measure.moved=$("measureHint").hidden=true;
      paintLoupe(i);
      return {i,x,y,from:measure.pts[i]};
    },
    move(d,x,y){movePoint(d.i,d.from[0]+x-d.x,d.from[1]+y-d.y);paintLoupe(d.i)},
    up(){paintLoupe(null)}
  },
  count:{
    hint:"Tryck på bladen",empty:"Inga blad ännu",note:"Tryck på varje blad. Tryck på en siffra för att ta bort den igen.",
    started:()=>measure.taps.length>0,
    value:()=>measure.taps.length||null,
    result:v=>`${v} blad`,
    saved:v=>`Sparat: ${v} blad`,origin:"Räknat i bilden",
    paint(){
      const box=$("measureBox"),W=box.clientWidth,H=box.clientHeight;
      setLines(measure.taps.map(([x,y],i)=>`<g class="tap" transform="translate(${(x*W).toFixed(1)} ${(y*H).toFixed(1)})"><circle r="14"/><text y="5" text-anchor="middle">${i+1}</text></g>`).join(""));
    },
    down:(x,y)=>({x,y}),
    move(){},
    up(d,x,y,r,done){
      if(!done||Math.hypot((x-d.x)*r.width,(y-d.y)*r.height)>TAP_SLACK)return;
      const near=measure.taps.findIndex(q=>Math.hypot((q[0]-x)*r.width,(q[1]-y)*r.height)<TAP_NEAR);
      if(near>=0)measure.taps.splice(near,1);else measure.taps.push([x,y]);
      paintMeasure();
    }
  }
};
function paintRuler(){
  const box=$("measureBox"),W=box.clientWidth,H=box.clientHeight,at=measure.pts.map(([x,y])=>[x*W,y*H]),cm=measuredCm(),pot=num($("measurePot").value);
  const line=(a,b,cls,text)=>{
    /* The text stands beside the middle of the line, on the side that is up, or to the right of an upright line */
    const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2,len=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
    let nx=(b[1]-a[1])/len,ny=-(b[0]-a[0])/len;
    if(Math.abs(ny)>.35?ny>0:nx<0){nx=-nx;ny=-ny}
    return `<line class="under" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/><line class="${cls}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`+
      (text?`<text class="${cls}" x="${x+nx*18}" y="${y+ny*18+(ny<-.35?0:7)}" text-anchor="${nx>.35?"start":nx<-.35?"end":"middle"}">${text}</text>`:"");
  };
  setLines(line(at[0],at[1],"pot",pot>0?`${dec(pot)} cm`:"")+line(at[2],at[3],"leaf",cm?`${dec(cm)} cm`:""));
  [...box.querySelectorAll("button")].forEach((b,i)=>{b.style.left=at[i][0]+"px";b.style.top=at[i][1]+"px"});
}
/* A magnifying glass in the corner away from the finger, so that the finger does not hide the spot */
function paintLoupe(i){
  const cv=$("measureLoupe");
  cv.hidden=i===null;
  if(i===null)return;
  const [x,y]=measure.pts[i],[w,h]=sizeOf(measure.img),R=cv.width,box=$("measureBox"),ctx=cv.getContext("2d"),span=R/2/3*w/Math.max(1,box.clientWidth);   /* three times larger than on the screen */
  cv.classList.toggle("right",x<.5);
  ctx.fillStyle="#06160F";ctx.fillRect(0,0,R,R);
  ctx.drawImage(measure.img,x*w-span/2,y*h-span/2,span,span,0,0,R,R);
  for(const [color,width] of [["rgba(6,22,15,.8)",5],[i<2?"#fff":"#CDEB4B",2]]){
    ctx.strokeStyle=color;ctx.lineWidth=width;
    ctx.beginPath();ctx.moveTo(R/2,R*.3);ctx.lineTo(R/2,R*.7);ctx.moveTo(R*.3,R/2);ctx.lineTo(R*.7,R/2);ctx.stroke();
  }
}
function movePoint(i,x,y){
  const at=v=>Math.max(0,Math.min(1,v));
  measure.pts[i]=[at(x),at(y)];
  paintMeasure();
}
/* The finger, passed on to the way of measuring that has been chosen */
function onPhoto(e){
  const r=$("measureBox").getBoundingClientRect(),at=v=>Math.max(0,Math.min(1,v));
  return [at((e.clientX-r.left)/r.width),at((e.clientY-r.top)/r.height),r];
}
$("measureBox").addEventListener("pointerdown",e=>{
  if(!measure||measure.drag||!e.isPrimary)return;
  measure.drag=modeNow().down(...onPhoto(e));
  try{$("measureBox").setPointerCapture(e.pointerId)}catch(_){}
});
$("measureBox").addEventListener("pointermove",e=>{if(measure&&measure.drag&&e.isPrimary)modeNow().move(measure.drag,...onPhoto(e))});
["pointerup","pointercancel"].forEach(n=>$("measureBox").addEventListener(n,e=>{
  const d=measure&&measure.drag;
  if(!d)return;
  measure.drag=null;
  modeNow().up(d,...onPhoto(e),n==="pointerup");
}));
$("measureBox").addEventListener("keydown",e=>{
  const i=[...$("measureBox").querySelectorAll("button")].indexOf(e.target),step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(i<0||!step||!measure)return;
  e.preventDefault();
  movePoint(i,measure.pts[i][0]+step[0]*.005,measure.pts[i][1]+step[1]*.005);
});
$("measureKind").addEventListener("click",e=>{const b=e.target.closest("button");if(b&&measure){measure.kind=b.dataset.kind;paintMeasure()}});
$("measurePot").addEventListener("input",paintMeasure);
async function saveMeasure(){
  const p=measure&&plantById(measure.plantId),m=measure&&modeNow(),v=m?m.value():null;
  if(v===null||!p)return;
  const d=Object.assign(emptyDoc(measure.photo.date),{[measure.kind]:String(Math.round(v*10)/10),note:m.origin}),text=m.saved(v);
  p.documents.push(d);
  await put(p);
  $("measureDialog").close();
  render();
  toast(text,{label:"Ångra",run:()=>undoOn(p.id,q=>{q.documents=q.documents.filter(x=>x.id!==d.id)},"Måttet är borttaget")});
}
savesForm("measureSave",saveMeasure);
$("measureClose").onclick=()=>$("measureDialog").close();
$("measureDialog").addEventListener("close",()=>{if(!$("measureDialog").open){measure=null;paintLoupe(null);$("measureImg").removeAttribute("src")}});
new ResizeObserver(sizeMeasure).observe($("measureStage"));
