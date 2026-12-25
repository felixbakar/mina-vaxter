/* ───────── Aiming with the camera ─────────
   While the camera is open, the live picture is compared with the previous photo about once a second. A short text says
   how to move to get the same picture again, and the frame turns green when it is right. If the two cannot be
   compared, for example because the plant stands somewhere else, nothing is said. Off until it is turned on in the settings. */
const AIM_KEY="mina-vaxter-sikte";
function aimWanted(){return lsGet(AIM_KEY)==="1"}
$("aimToggle").addEventListener("change",()=>lsSet(AIM_KEY,$("aimToggle").checked?"1":""));
const AIM_EVERY=700;
const AIM_STEPS=[
  {w:44,zoom:1.08,zooms:4,turn:4,turns:2,reach:9,keep:3},
  {w:66,zoom:1.03,zooms:1,turn:1.5,turns:1,reach:2,keep:1}
];
let aim=null;
/* t is how the live picture would have to be changed. The camera is moved the opposite way.
   Each deviation is divided by what is close enough, and the largest is mentioned. */
function aimText(t){
  const all=[
    [Math.abs(Math.log(t.z))/.06,t.z>1?"Gå närmare":"Backa lite"],
    [Math.abs(t.x)/.04,t.x>0?"Rikta åt vänster":"Rikta åt höger"],
    [Math.abs(t.y)/.04,t.y>0?"Rikta uppåt":"Rikta nedåt"],
    [Math.abs(t.r)/.05,t.r>0?"Luta åt vänster":"Luta åt höger"]
  ].sort((a,b)=>b[0]-a[0]);
  return all[0][0]>1?all[0][1]:"";
}
function showAim(text,right=false){
  $("camHint").textContent=text;
  $("camHint").hidden=!text;
  $("camHint").classList.toggle("on",right);
  $("camBox").classList.toggle("right",right);
}
function stopAim(){
  if(aim)clearTimeout(aim.timer);
  aim=null;
  showAim("");
}
/* What the camera sees right now, small. Null until the camera has started. */
function liveFrame(){
  const v=$("camVideo");
  if(!v.videoWidth)return null;
  const cv=document.createElement("canvas");
  cv.width=Math.round(132*Math.min(1,v.videoWidth/v.videoHeight));
  cv.height=Math.round(cv.width*v.videoHeight/v.videoWidth);
  cv.getContext("2d").drawImage(v,0,0,cv.width,cv.height);
  return cv;
}
/* ref is the previous photo, or null when there is nothing to aim at */
async function startAim(ref){
  stopAim();
  if(!ref||!aimWanted())return;
  const me=aim={timer:0};
  let img;
  try{img=await loadImage(await photoUrl(ref.id,"thumb"))}catch(e){return}
  const look=()=>{
    if(aim!==me)return;
    const cv=camGhostOn&&!document.hidden?liveFrame():null;
    if(cv){
      const t=matchPhotos(img,cv,cv.width/cv.height,AIM_STEPS),text=t?aimText(t):"";
      showAim(t?text||"Rätt läge":"",!!t&&!text);
    }else showAim("");
    me.timer=setTimeout(look,AIM_EVERY);
  };
  me.timer=setTimeout(look,AIM_EVERY);
}
