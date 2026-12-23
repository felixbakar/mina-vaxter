const DB_NAME = "MinaVaxterDB";
const DB_VERSION = 1;
const STORE = "plants";

let plants = [];
let trash = [];   /* växter i papperskorgen, se 17-papperskorg.js */
let activePlantId = null;
let selectedFile = null;

const $ = id => document.getElementById(id);

function today(){
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset*60000).toISOString().slice(0,10);
}
function formatDate(value){
  if(!value) return "";
  const [y,m,d] = value.split("-");
  return `${Number(d)} ${["januari","februari","mars","april","maj","juni","juli","augusti","september","oktober","november","december"][Number(m)-1]} ${y}`;
}
function uid(){
  return Date.now().toString(36) + Math.random().toString(36).slice(2,8);
}
function openDB(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:"id"});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function getAll(){
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,"readonly");
    const req=tx.objectStore(STORE).getAll();
    req.onsuccess=()=>resolve(req.result || []);
    req.onerror=()=>reject(req.error);
  });
}
/* Läser in allt och skiljer ut papperskorgen, så att resten av appen bara ser levande växter */
async function loadPlants(){
  const all=await getAll();
  plants=all.filter(p=>!p.trashedAt);
  trash=all.filter(p=>p.trashedAt);
}
async function put(plant){
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,"readwrite");
    tx.objectStore(STORE).put(plant);
    tx.oncomplete=resolve;
    tx.onerror=()=>reject(tx.error);
  });
}
async function remove(id){
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,"readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete=resolve;
    tx.onerror=()=>reject(tx.error);
  });
}
function escapeHtml(s){
  return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));
}
function averageLeafInterval(photos){
  const dates=photos.filter(x=>x.newLeaf).map(x=>x.date).sort();
  if(dates.length<2)return 0;
  let total=0;
  for(let i=1;i<dates.length;i++) total+=daysBetween(dates[i-1],dates[i]);
  return Math.round(total/(dates.length-1));
}
function daysBetween(a,b){
  if(!a || !b) return 0;
  const x=new Date(a+"T12:00:00"), y=new Date(b+"T12:00:00");
  return Math.max(0,Math.round((y-x)/86400000));
}
