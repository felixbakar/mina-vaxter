/* ───────── App shell: home screen, offline support, updates and data protection ───────── */
const INSTALL_KEY="vaxterInstallHidden",BACKUP_SNOOZE="vaxterBackupSnooze",BACKUP_EVERY=14;
function lsGet(k){try{return localStorage.getItem(k)}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function isIos(){return /iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1)}
function isInstalled(){return navigator.standalone===true||matchMedia("(display-mode: standalone)").matches}
let installEvent=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvent=e;render()});
function installHtml(){
  if(isInstalled()||lsGet(INSTALL_KEY)||!(isIos()||installEvent))return "";
  const move=plants.length
    ?"Hemskärmsappen har ett eget minne. Spara därför en backup här först och återställ den där."
    :"Gör det innan du återställer din backup, för hemskärmsappen har ett eget minne.";
  const how=installEvent?"":"Tryck på dela-knappen i webbläsaren och välj Lägg till på hemskärmen. ";
  return `<section class="install"><strong>Lägg appen på hemskärmen</strong><span>${how}${move}</span>
    <div>${installEvent?'<button class="due-btn" onclick="installApp()">Installera</button>':""}<button class="due-btn ghost" onclick="hideInstall()">Dölj</button></div></section>`;
}
async function installApp(){
  if(!installEvent)return;
  installEvent.prompt();
  try{await installEvent.userChoice}catch(e){}
  installEvent=null;
  render();
}
function hideInstall(){lsSet(INSTALL_KEY,"1");render()}

/* Backup reminder: all data is stored on the device only */
function backupRowHtml(){
  const n=plants.reduce((s,p)=>s+(p.photos||[]).length,0);
  if(n<3)return "";
  const last=getLastBackup(),days=last?daysBetween(localDay(new Date(last)),today()):null;
  if(days!==null&&days<BACKUP_EVERY)return "";
  const s=lsGet(BACKUP_SNOOZE);
  if(s&&s>today())return "";
  return `<div class="due-row backup"><div><strong>Dags för backup</strong><span>${days===null?`${plural(n,"bild","bilder")} finns bara i den här telefonen`:`Senaste är ${days} dagar gammal`}</span></div><div class="due-btns"><button class="due-btn" onclick="openBackupDialog()">Backup</button><button class="due-btn ghost" onclick="snoozeBackup()">Senare</button></div></div>`;
}
function snoozeBackup(){lsSet(BACKUP_SNOOZE,plusDays(today(),3));render();toast("Vi påminner igen om 3 dagar")}
async function protectStorage(){
  try{if(plants.length&&navigator.storage&&navigator.storage.persist&&!(await navigator.storage.persisted()))await navigator.storage.persist()}catch(e){}
}
async function paintStorage(){
  const el=$("storageText");
  el.textContent=`Version ${self.APP_VERSION}`;
  try{
    const e=await navigator.storage.estimate();
    if(e.usage)el.textContent=`Appen använder ${dec(e.usage/1048576,0)} MB. Version ${self.APP_VERSION}`;
  }catch(e){}
}

/* Show the correct day even if the app is left open overnight. If another tab has changed the data, reload everything. */
let shownDay=today();
async function refreshIfOld(){
  if(document.hidden||document.querySelector("dialog[open]")||$("lightbox").classList.contains("show"))return;
  const rev=readRevision();
  if(rev&&myRevision!==null&&rev!==myRevision){myRevision=rev;await loadPlants();shownDay=today();render();return}
  if(shownDay!==today()){shownDay=today();render()}
}
document.addEventListener("visibilitychange",()=>refreshIfOld().catch(()=>{}));
window.addEventListener("focus",()=>refreshIfOld().catch(()=>{}));
window.addEventListener("storage",e=>{if(e.key===REV_KEY)refreshIfOld().catch(()=>{})});
setInterval(()=>refreshIfOld().catch(()=>{}),60000);

/* Offline support and updates: a new version is downloaded in the background and activated by the user */
let swWaiting=null,swReload=false;
function showUpdate(w){swWaiting=w;$("updateBar").classList.add("show")}
$("updateLater").onclick=()=>$("updateBar").classList.remove("show");
$("updateBtn").onclick=()=>{
  swReload=true;
  $("updateBtn").disabled=true;
  if(swWaiting)swWaiting.postMessage("aktivera");else location.reload();
};
if("serviceWorker" in navigator&&(location.protocol==="https:"||location.hostname==="localhost")){
  navigator.serviceWorker.addEventListener("controllerchange",()=>{if(swReload)location.reload()});
  /* Wait until every script has run. Activating a waiting version reloads the page, which must not happen halfway through a start. */
  const loaded=document.readyState==="complete"?Promise.resolve():new Promise(done=>window.addEventListener("load",done,{once:true}));
  loaded.then(()=>navigator.serviceWorker.register("sw.js",{updateViaCache:"none"})).then(reg=>{
    /* If a new version was already waiting when the app opened, activate it right away, before the user has started */
    if(reg.waiting&&navigator.serviceWorker.controller){
      if(performance.now()<4000&&!document.querySelector("dialog[open]")){swReload=true;reg.waiting.postMessage("aktivera")}
      else showUpdate(reg.waiting);
    }
    reg.addEventListener("updatefound",()=>{
      const w=reg.installing;
      if(w)w.addEventListener("statechange",()=>{if(w.state==="installed"&&navigator.serviceWorker.controller)showUpdate(w)});
    });
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)reg.update().catch(()=>{})});
  }).catch(()=>{});
}
