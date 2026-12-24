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

/* ───────── Camera with ghost overlay ───────── */
let camStream=null,camFacing="environment",camTarget="photo";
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
  $("camGhost").style.opacity=val/100;
  $("camOpacityVal").textContent=val+"%";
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
  camLoopStart();
}
function cameraFailed(e){
  const d=$("cameraDialog");
  if(d.open)d.close();
  toast(e&&e.name==="NotAllowedError"
    ? "Kameran är blockerad. Tillåt kamera för sidan och försök igen."
    : "Kunde inte starta kameran. Använd Välj bild i stället.");
}
/* Shows the latest photo of the active plant as a transparent overlay */
function showGhost(){
  const ref=camTarget==="doc"?null:ghostReference();
  const g=$("camGhost");
  if(ref){
    showPhoto(g,ref.id);
    g.style.display="block";
    $("camSliderRow").style.display="flex";
    $("camRefText").textContent="Spöke: "+formatDate(ref.date)+(ref.rootPhoto?" · rotbild":"");
  }else{
    clearPhoto(g);
    g.style.display="none";
    $("camSliderRow").style.display="none";
    $("camRefText").textContent=camTarget==="doc"?"Ta en närbild av det skadade bladet":"Ingen tidigare bild att visa som spöke";
  }
  applyGhostOpacity();
}
/* target: "photo" (photo dialog), "doc" (damaged leaf) or "round" (photo round) */
async function openCamera(target){
  camTarget=["doc","round"].includes(target)?target:"photo";
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)){
    round=null;
    toast("Kameran går inte att använda här. Använd Välj bild i stället.");
    return;
  }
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
$("camOpacity").oninput=applyGhostOpacity;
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

