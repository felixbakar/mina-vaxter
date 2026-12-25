/* ───────── Measuring in a photo ─────────
   The width of the pot is known, so a line across the pot tells how many centimetres a point in the photo is.
   A second line is then laid over the leaf or along the plant. The result is approximate, since something closer to
   the camera than the pot looks larger. That is said in the form. */
const MEASURES={largestLeaf:{label:"Bladet",name:"Största blad"},height:{label:"Höjden",name:"Höjd"}};
let measure=null;   /* {plantId, photo, img, pts: four [x, y] from 0 to 1, kind, drag} */
/* What the plant stood in on that day: the pot of the latest repotting before it, otherwise the plant card */
function potOn(p,date){
  const d=p.documents.filter(x=>x.repotted&&num(x.pot)>0&&x.date<=date).sort((a,b)=>a.date.localeCompare(b.date)).pop();
  return d?num(d.pot):num(p.info&&p.info.kruka)||null;
}
async function openMeasure(){
  const p=plantById(lightboxPlantId),photo=p&&p.photos.find(x=>x.id===lightboxPhotoId);
  if(!photo)return;
  try{
    const img=await loadImage(await photoUrl(photo.id));
    measure={plantId:p.id,photo,img,pts:[[.36,.84],[.64,.84],[.36,.34],[.64,.34]],kind:"largestLeaf",drag:null};
  }catch(e){toast("Kunde inte öppna bilden");return}
  $("measureImg").src=measure.img.src;
  $("measurePot").value=potOn(p,photo.date)||"";
  $("measureDate").textContent=`${p.name}, ${shortDate(photo.date)}`;
  $("measureHint").hidden=false;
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
function paintMeasure(){
  if(!measure)return;
  const box=$("measureBox"),W=box.clientWidth,H=box.clientHeight,at=measure.pts.map(([x,y])=>[x*W,y*H]),cm=measuredCm(),pot=num($("measurePot").value);
  const line=(a,b,cls,text)=>{
    /* The text stands beside the middle of the line, on the side that is up, or to the right of an upright line */
    const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2,len=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
    let nx=(b[1]-a[1])/len,ny=-(b[0]-a[0])/len;
    if(Math.abs(ny)>.35?ny>0:nx<0){nx=-nx;ny=-ny}
    return `<line class="under" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/><line class="${cls}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`+
      (text?`<text class="${cls}" x="${x+nx*18}" y="${y+ny*18+(ny<-.35?0:7)}" text-anchor="${nx>.35?"start":nx<-.35?"end":"middle"}">${text}</text>`:"");
  };
  $("measureLines").setAttribute("viewBox",`0 0 ${W} ${H}`);
  $("measureLines").innerHTML=line(at[0],at[1],"pot",pot>0?`${dec(pot)} cm`:"")+line(at[2],at[3],"leaf",cm?`${dec(cm)} cm`:"");
  [...box.querySelectorAll("button")].forEach((b,i)=>{b.style.left=at[i][0]+"px";b.style.top=at[i][1]+"px"});
  $("measureResult").textContent=cm?`${MEASURES[measure.kind].label} är ungefär ${dec(cm)} cm`:"Skriv hur bred krukan är";
  $("measureSave").disabled=!cm;
  $("measureKind").innerHTML=Object.entries(MEASURES).map(([k,m])=>`<button type="button" class="${k===measure.kind?"on":""}" aria-pressed="${k===measure.kind}" data-kind="${k}">${m.name}</button>`).join("");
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
/* The closest end follows the finger from where it is, so the finger can be kept beside it */
$("measureBox").addEventListener("pointerdown",e=>{
  if(!measure||measure.drag||!e.isPrimary)return;
  const r=$("measureBox").getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  const far=p=>Math.hypot((p[0]-x)*r.width,(p[1]-y)*r.height),i=measure.pts.reduce((b,p,k)=>far(p)<far(measure.pts[b])?k:b,0);
  measure.drag={i,x,y,from:measure.pts[i]};
  $("measureHint").hidden=true;
  try{$("measureBox").setPointerCapture(e.pointerId)}catch(_){}
  paintLoupe(i);
});
$("measureBox").addEventListener("pointermove",e=>{
  const d=measure&&measure.drag;
  if(!d||!e.isPrimary)return;
  const r=$("measureBox").getBoundingClientRect();
  movePoint(d.i,d.from[0]+(e.clientX-r.left)/r.width-d.x,d.from[1]+(e.clientY-r.top)/r.height-d.y);
  paintLoupe(d.i);
});
["pointerup","pointercancel"].forEach(n=>$("measureBox").addEventListener(n,()=>{if(measure&&measure.drag){measure.drag=null;paintLoupe(null)}}));
$("measureBox").addEventListener("keydown",e=>{
  const i=[...$("measureBox").querySelectorAll("button")].indexOf(e.target),step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(i<0||!step||!measure)return;
  e.preventDefault();
  movePoint(i,measure.pts[i][0]+step[0]*.005,measure.pts[i][1]+step[1]*.005);
});
$("measureKind").addEventListener("click",e=>{const b=e.target.closest("button");if(b&&measure){measure.kind=b.dataset.kind;paintMeasure()}});
$("measurePot").addEventListener("input",paintMeasure);
async function saveMeasure(){
  const cm=measure&&measuredCm(),p=measure&&plantById(measure.plantId);
  if(!cm||!p)return;
  const d=Object.assign(emptyDoc(measure.photo.date),{[measure.kind]:String(Math.round(cm*10)/10),note:"Mätt i bilden"}),text=`${MEASURES[measure.kind].name} ${dec(cm)} cm är sparat`;
  p.documents.push(d);
  await put(p);
  $("measureDialog").close();
  render();
  toast(text,{label:"Ångra",run:()=>undoOn(p.id,q=>{q.documents=q.documents.filter(x=>x.id!==d.id)},"Måttet är borttaget")});
}
$("measureSave").onclick=saveMeasure;
$("measureClose").onclick=()=>$("measureDialog").close();
$("measureDialog").addEventListener("close",()=>{if(!$("measureDialog").open){measure=null;paintLoupe(null);$("measureImg").removeAttribute("src")}});
new ResizeObserver(sizeMeasure).observe($("measureStage"));
