/* ───────── Live camera view: drawn on a canvas in the same box as the ghost image ─────────
   Safari on iPhone sometimes rendered <video> at the wrong size. The canvas computes the fit itself,
   exactly like the ghost image (cover), so the two layers cannot drift apart. */
let camRaf=0,camLoopOn=false,camLastDraw=0;
function camFit(){
  const v=$("camVideo");
  if(!v.videoWidth||!v.videoHeight)return;
  const st=$("camStage"),box=$("camBox"),cv=$("camLive");
  const r=v.videoWidth/v.videoHeight;
  const w=Math.floor(Math.min(st.clientWidth,st.clientHeight*r));
  const h=Math.floor(w/r);
  if(w<2||h<2)return;
  box.style.width=w+"px";
  box.style.height=h+"px";
  const k=Math.min(window.devicePixelRatio||1,2);
  const pw=Math.round(w*k),ph=Math.round(h*k);
  if(cv.width!==pw||cv.height!==ph){cv.width=pw;cv.height=ph}
  camDraw();
}
function camDraw(){
  const v=$("camVideo"),cv=$("camLive");
  if(!v.videoWidth||!v.videoHeight||v.readyState<2||!cv.width||!cv.height)return;
  const ctx=cv.getContext("2d");
  const s=Math.max(cv.width/v.videoWidth,cv.height/v.videoHeight);
  const dw=v.videoWidth*s,dh=v.videoHeight*s;
  ctx.drawImage(v,(cv.width-dw)/2,(cv.height-dh)/2,dw,dh);
  $("camBox").classList.add("live");
}
function camLoopStart(){
  camLoopStop();
  camLoopOn=true;
  const tick=t=>{
    if(!camLoopOn)return;
    if(t-camLastDraw>=30){camLastDraw=t;camDraw()}
    camRaf=requestAnimationFrame(tick);
  };
  camRaf=requestAnimationFrame(tick);
}
function camLoopStop(){
  camLoopOn=false;
  if(camRaf)cancelAnimationFrame(camRaf);
  camRaf=0;
}
function stopCamera(){
  camLoopStop();
  if(camStream){camStream.getTracks().forEach(t=>t.stop());camStream=null}
  $("camVideo").srcObject=null;
}

/* ───────── Camera with the previous photo as a ghost ───────── */
const GHOST_KEY="mina-vaxter-spoke";
let camStream=null,camFacing="environment",camTarget="photo",camGhostOn=true,camZooms=[],camZoom=1;
function ghostReference(){
  const plant=plants.find(p=>p.id===activePlantId);
  if(!plant)return null;
  const isRoot=$("rootPhoto").checked;
  return (plant.photos||[])
    .filter(x=>!!x.rootPhoto===isRoot && x.id!==editingPhotoId)
    .sort((a,b)=>b.date.localeCompare(a.date))[0]||null;
}
function applyGhostOpacity(){
  const val=Number($("camOpacity").value);
  $("camGhost").style.opacity=camGhostOn?val/100:0;
  $("camOpacityVal").textContent=val+" %";
}
function ghostStrength(){
  const v=Number(lsGet(GHOST_KEY));
  return v>=5&&v<=85?v:40;
}
/* Turns the ghost on and off, to see the picture as it will be */
function setGhost(on){
  camGhostOn=on;
  $("camGhostBtn").setAttribute("aria-pressed",on);
  $("camSliderRow").classList.toggle("off",!on);
  $("camGrid").hidden=on&&$("camGhost").style.display!=="none";
  applyGhostOpacity();
}
/* The lamp and the zoom exist only in some phones and browsers, so they are shown when the camera says that it has them */
function cameraTrack(){return camStream?camStream.getVideoTracks()[0]:null}
function paintCameraTools(){
  const t=cameraTrack(),caps=t&&t.getCapabilities?t.getCapabilities():{};
  $("camTorch").hidden=!caps.torch;
  $("camTorch").setAttribute("aria-pressed","false");
  camZooms=caps.zoom?[1,2,3].filter(z=>z>=caps.zoom.min&&z<=caps.zoom.max):[];
  camZoom=1;
  $("camZoom").hidden=camZooms.length<2;
  $("camZoom").textContent="1×";
  $("camZoom").setAttribute("aria-label","Zoom 1 gånger");
}
async function cameraSetting(values){
  try{await cameraTrack().applyConstraints({advanced:[values]});return true}
  catch(e){toast("Kameran klarar inte det");return false}
}
async function startCamera(){
  stopCamera();
  const v=$("camVideo");
  camStream=await navigator.mediaDevices.getUserMedia({
    audio:false,
    video:{facingMode:{ideal:camFacing},width:{ideal:1920},height:{ideal:1440}}
  });
  v.srcObject=camStream;
  try{await v.play()}catch(e){}
  paintCameraTools();
  camLoopStart();
}
function cameraFailed(e){
  const d=$("cameraDialog");
  if(d.open)d.close();
  toast(e&&e.name==="NotAllowedError"
    ? "Kameran är blockerad. Tillåt kamera för sidan och försök igen."
    : "Kunde inte starta kameran. Använd Välj bild i stället.");
}
/* Shows the latest photo of the active plant as a transparent overlay, and as itself on the button */
function showGhost(){
  const plant=plants.find(p=>p.id===activePlantId),ref=camTarget==="doc"?null:ghostReference(),g=$("camGhost");
  if(ref){showPhoto(g,ref.id);showPhoto($("camGhostThumb"),ref.id)}
  else{clearPhoto(g);clearPhoto($("camGhostThumb"))}
  g.style.display=ref?"block":"none";
  $("camSliderRow").hidden=!ref;
  $("camGhostBtn").style.visibility=ref?"":"hidden";
  $("camName").textContent=plant?plant.name:"";
  $("camRefText").textContent=camTarget==="doc"?"Ta en närbild av det skadade bladet":ref?`${ref.rootPhoto?"Rotbild":"Förra bilden"} ${shortDate(ref.date)}`:"Första bilden";
  setGhost(camGhostOn);
}
/* target: "photo" (photo dialog), "doc" (damaged leaf) or "round" (photo round) */
async function openCamera(target){
  camTarget=["doc","round"].includes(target)?target:"photo";
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)){
    round=null;
    toast("Kameran går inte att använda här. Använd Välj bild i stället.");
    return;
  }
  $("camOpacity").value=ghostStrength();
  camGhostOn=true;
  showGhost();
  paintRound();
  $("camBox").style.width="0px";$("camBox").style.height="0px";
  $("camBox").classList.remove("live");
  $("cameraDialog").showModal();
  try{await startCamera()}catch(e){cameraFailed(e)}
}
function takeShot(){
  const v=$("camVideo");
  if(!v.videoWidth){toast("Kameran är inte redo än");return}
  const c=document.createElement("canvas");
  c.width=v.videoWidth;c.height=v.videoHeight;
  c.getContext("2d").drawImage(v,0,0,c.width,c.height);
  if(!calmMotion())$("camFlash").animate([{opacity:.85},{opacity:0}],{duration:260,easing:"ease-out"});
  c.toBlob(blob=>{
    if(!blob){toast("Kunde inte ta bilden");return}
    if(camTarget==="round"){if(round)roundShot(blob);return}
    const file=new File([blob],"kamera-"+Date.now()+".jpg",{type:"image/jpeg"});
    $("cameraDialog").close();
    if(camTarget==="doc"){
      docFile=file;
      $("docFileInput").value="";
      showDocPreview(file);
      toast("Bilden är tagen. Spara dokumentationen för att behålla den.");
      return;
    }
    selectedFile=file;
    selectedMany=[];
    $("photoFile").value="";
    if(!editingPhotoId){$("photoDate").value=today();$("savePhoto").textContent="Lägg till bild"}
    setTurnSource(file);
    showPreview(file);
    setPhotoHint("Bilden är tagen idag.");
    toast("Bilden är tagen. Tryck på spara för att lägga till den.");
  },"image/jpeg",.92);
}
$("openCameraBtn").onclick=()=>openCamera("photo");
$("camOpacity").oninput=()=>{if(!camGhostOn)setGhost(true);else applyGhostOpacity()};
$("camOpacity").onchange=()=>lsSet(GHOST_KEY,$("camOpacity").value);
$("camGhostBtn").onclick=()=>setGhost(!camGhostOn);
$("camTorch").onclick=async()=>{
  const on=$("camTorch").getAttribute("aria-pressed")!=="true";
  if(await cameraSetting({torch:on}))$("camTorch").setAttribute("aria-pressed",on);
};
$("camZoom").onclick=async()=>{
  const next=camZooms[(camZooms.indexOf(camZoom)+1)%camZooms.length];
  if(!(await cameraSetting({zoom:next})))return;
  camZoom=next;
  $("camZoom").textContent=next+"×";
  $("camZoom").setAttribute("aria-label",`Zoom ${next} gånger`);
};
$("camShutter").onclick=takeShot;
$("camClose").onclick=()=>$("cameraDialog").close();
$("camFlip").onclick=async()=>{
  camFacing=camFacing==="environment"?"user":"environment";
  try{await startCamera()}catch(e){cameraFailed(e)}
};
$("cameraDialog").addEventListener("close",stopCamera);
["loadedmetadata","loadeddata","playing","resize"].forEach(n=>$("camVideo").addEventListener(n,camFit));
const camRefit=()=>{if($("cameraDialog").open){camFit();setTimeout(camFit,250)}};
window.addEventListener("resize",camRefit);
window.addEventListener("orientationchange",camRefit);
if(window.visualViewport)window.visualViewport.addEventListener("resize",camRefit);
window.addEventListener("pagehide",stopCamera);

