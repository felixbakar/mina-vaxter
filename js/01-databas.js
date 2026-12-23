/* ───────── Grund: konstanter, datum och små hjälpare ───────── */
const DB_NAME = "MinaVaxterDB";
const DB_VERSION = 2;
const STORE = "plants";     /* en post per växt, utan bilddata */
const FULL = "photos";      /* bild-id → {type, buf}, stora bilden */
const THUMB = "thumbs";     /* bild-id → {type, buf}, liten bild för rutor och listor */
const PHOTO_SIDE = 1800, THUMB_SIDE = 640;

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
function escapeHtml(s){
  return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));
}
function daysBetween(a,b){
  if(!a || !b) return 0;
  const x=new Date(a+"T12:00:00"), y=new Date(b+"T12:00:00");
  return Math.max(0,Math.round((y-x)/86400000));
}
function averageLeafInterval(photos){
  const dates=photos.filter(x=>x.newLeaf).map(x=>x.date).sort();
  if(dates.length<2)return 0;
  let total=0;
  for(let i=1;i<dates.length;i++) total+=daysBetween(dates[i-1],dates[i]);
  return Math.round(total/(dates.length-1));
}

/* ───────── Databasen ─────────
   Bilderna ligger i egna poster. Då kan appen starta utan att läsa in en enda stor bild,
   och ett tryck på Vattnad skriver bara några rader i stället för växtens alla bilder. */
let dbConn=null;
function openDB(){
  if(dbConn)return dbConn;
  const c=new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded=()=>{
      const db=req.result;
      if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:"id"});
      [FULL,THUMB].forEach(s=>{if(!db.objectStoreNames.contains(s))db.createObjectStore(s)});
    };
    req.onsuccess=()=>{
      const db=req.result;
      db.onversionchange=()=>{db.close();dbConn=null};
      db.onclose=()=>{dbConn=null};
      resolve(db);
    };
    req.onerror=()=>reject(req.error);
  });
  dbConn=c;
  c.catch(()=>{if(dbConn===c)dbConn=null});
  return c;
}
/* Kör fn i en transaktion och svarar först när allt är skrivet. iPhone kan stänga databasen
   när appen legat i bakgrunden. Då öppnas den igen och försöket görs om en gång. */
async function withTx(stores,mode,fn){
  for(let again=false;;again=true){
    try{
      const db=await openDB();
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(stores,mode);
        let req;
        tx.oncomplete=()=>resolve(req instanceof IDBRequest?req.result:req);
        tx.onabort=()=>reject(tx.error||new Error("Databasen avbröt"));
        try{req=fn(tx)}catch(e){try{tx.abort()}catch(_){}reject(e)}
      });
    }catch(e){
      const lost=e&&(e.name==="InvalidStateError"||e.name==="UnknownError"||/connection/i.test(e.message||""));
      if(again||!lost)throw e;
      dbConn=null;
    }
  }
}
function getAll(){return withTx(STORE,"readonly",tx=>tx.objectStore(STORE).getAll())}

/* ───────── Bildformat ───────── */
function dataUrlToBlob(d){
  const comma=d.indexOf(","),mime=d.slice(5,d.indexOf(";"))||"image/jpeg";
  const bin=atob(d.slice(comma+1)),arr=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);
  return new Blob([arr],{type:mime});
}
function blobToDataUrl(blob){
  return new Promise((resolve,reject)=>{
    const r=new FileReader();
    r.onload=()=>resolve(r.result);
    r.onerror=()=>reject(r.error);
    r.readAsDataURL(blob);
  });
}
/* Skalar ner en bild och svarar med en JPEG */
function resizeImage(file,maxSide=PHOTO_SIDE,quality=.88){
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file),img=new Image();
    const done=()=>URL.revokeObjectURL(url);
    img.onload=()=>{
      try{
        const scale=Math.min(1,maxSide/Math.max(img.width,img.height));
        const c=document.createElement("canvas");
        c.width=Math.max(1,Math.round(img.width*scale));
        c.height=Math.max(1,Math.round(img.height*scale));
        c.getContext("2d").drawImage(img,0,0,c.width,c.height);
        c.toBlob(b=>{done();c.width=c.height=0;b?resolve(b):reject(new Error("Bilden gick inte att spara"))},"image/jpeg",quality);
      }catch(e){done();reject(e)}
    };
    img.onerror=()=>{done();reject(new Error("Bilden gick inte att läsa"))};
    img.src=url;
  });
}

/* ───────── Spara, läsa och ta bort ───────── */
/* Bilder som ännu inte ligger i egna poster: nya bilder (Blob) och gamla växter eller
   backupfiler, där bilden ligger som text inne i växten */
function looseImages(p){
  const out=[];
  (p.photos||[]).forEach(x=>{if(x.data)out.push({id:x.id,src:x.data})});
  (p.documents||[]).forEach(d=>{if(d.damagePhoto&&d.damagePhoto!==true)out.push({id:d.id,src:d.damagePhoto})});
  return out;
}
function imageIds(p){
  return [...(p.photos||[]).map(x=>x.id),...(p.documents||[]).filter(d=>d.damagePhoto).map(d=>d.id)];
}
/* Växten som den ska ligga i databasen. En bild som inte hunnit sparas får vänta till nästa gång,
   och en trasig bildtext (bad) lämnas orörd i växten i stället för att stoppa sparningen. */
function plantRecord(p,saved,bad){
  const rec=Object.assign({},p);
  if(p.photos)rec.photos=p.photos.filter(x=>!x.data||saved.has(x.id)||bad.has(x.id)).map(x=>{const {data,...rest}=x;return bad.has(x.id)?x:rest});
  if(p.documents)rec.documents=p.documents.map(d=>d.damagePhoto?Object.assign({},d,{damagePhoto:d.damagePhoto===true||saved.has(d.id)}):d);
  return rec;
}
async function savePlant(p){
  const items=[],bad=new Set();
  for(const im of looseImages(p)){
    let blob=im.src;
    if(typeof blob==="string"){
      try{blob=dataUrlToBlob(blob)}catch(e){bad.add(im.id);continue}
    }
    const small=await resizeImage(blob,THUMB_SIDE,.8).catch(()=>null);
    items.push({id:im.id,src:im.src,full:{type:blob.type,buf:await blob.arrayBuffer()},thumb:small&&{type:small.type,buf:await small.arrayBuffer()}});
  }
  const saved=new Set(items.map(x=>x.id));
  await withTx(items.length?[STORE,FULL,THUMB]:[STORE],"readwrite",tx=>{
    items.forEach(x=>{
      tx.objectStore(FULL).put(x.full,x.id);
      if(x.thumb)tx.objectStore(THUMB).put(x.thumb,x.id);else tx.objectStore(THUMB).delete(x.id);
    });
    tx.objectStore(STORE).put(plantRecord(p,saved,bad));
  });
  for(const x of items){
    const ph=(p.photos||[]).find(q=>q.id===x.id);
    if(ph&&ph.data===x.src)delete ph.data;
    const d=(p.documents||[]).find(q=>q.id===x.id);
    if(d&&d.damagePhoto===x.src)d.damagePhoto=true;
    forgetUrls(x.id);
  }
}
/* Sparningar görs en i taget, i den ordning de kom. Misslyckas en sparning visas ett tydligt
   besked, och skärmen ritas om från det som verkligen är sparat. */
let saveChain=Promise.resolve();
function put(plant){
  const job=saveChain.then(()=>savePlant(plant));
  saveChain=job.catch(()=>{});
  return job.then(()=>{bumpRevision()},async e=>{
    console.warn("Kunde inte spara",e);
    toast(e&&e.name==="QuotaExceededError"?"Telefonen har slut på utrymme. Ändringen sparades inte.":"Kunde inte spara. Försök igen.");
    try{await loadPlants();render()}catch(_){}
    throw Object.assign(new Error("Kunde inte spara"),{shown:true});
  });
}
window.addEventListener("unhandledrejection",e=>{if(e.reason&&e.reason.shown)e.preventDefault()});

/* Tar bort en växt och alla dess bilder för gott */
function remove(id){
  const job=saveChain.then(()=>erasePlant(id));
  saveChain=job.catch(()=>{});
  return job;
}
async function erasePlant(id){
  const p=plants.find(x=>x.id===id)||trash.find(x=>x.id===id);
  const ids=p?imageIds(p):[];
  await withTx([STORE,FULL,THUMB],"readwrite",tx=>{
    tx.objectStore(STORE).delete(id);
    ids.forEach(k=>{tx.objectStore(FULL).delete(k);tx.objectStore(THUMB).delete(k)});
  });
  ids.forEach(forgetUrls);
  bumpRevision();
}
async function dropImage(id){
  await withTx([FULL,THUMB],"readwrite",tx=>{tx.objectStore(FULL).delete(id);tx.objectStore(THUMB).delete(id)});
  forgetUrls(id);
}
/* Tar bort bildposter som ingen växt använder längre, till exempel efter ett avbrott */
function sweepImages(){
  return withTx([STORE,FULL,THUMB],"readwrite",tx=>{
    tx.objectStore(STORE).getAll().onsuccess=e=>{
      const used=new Set(e.target.result.flatMap(imageIds));
      [FULL,THUMB].forEach(s=>{
        const st=tx.objectStore(s);
        st.getAllKeys().onsuccess=k=>k.target.result.forEach(id=>{if(!used.has(id))st.delete(id)});
      });
    };
  });
}

/* Läser in alla växter, en i taget. Växter från äldre versioner får sina bilder flyttade till
   egna poster. Papperskorgen skiljs ut, så att resten av appen bara ser levande växter. */
async function loadPlants(moving){
  const ids=await withTx(STORE,"readonly",tx=>tx.objectStore(STORE).getAllKeys());
  const all=[];
  for(const id of ids){
    const p=normalizePlant(await withTx(STORE,"readonly",tx=>tx.objectStore(STORE).get(id)));
    if(looseImages(p).length){
      if(moving)moving(all.length+1,ids.length);
      await savePlant(p);
    }
    all.push(p);
  }
  plants=all.filter(p=>!p.trashedAt);
  trash=all.filter(p=>p.trashedAt);
}

/* ───────── Kontroll av data ─────────
   En enda trasig uppgift, till exempel ett datum som saknas, ska aldrig kunna stoppa appen. */
const ID_OK=/^[\w-]{1,80}$/;
function goodDate(v){return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(new Date(v+"T12:00:00"))}
function listOf(v){return Array.isArray(v)?v.filter(x=>x&&typeof x==="object"):[]}
function normalizePlant(p){
  p.name=String(p.name||"").trim()||"Namnlös";
  p.photos=listOf(p.photos);
  p.documents=listOf(p.documents);
  if(!goodDate(p.createdAt))p.createdAt=p.photos.map(x=>x.date).filter(goodDate).sort()[0]||today();
  [...p.photos,...p.documents].forEach(x=>{
    if(!ID_OK.test(x.id))x.id=uid();
    if(!goodDate(x.date))x.date=p.createdAt;
  });
  if(p.trashedAt&&!goodDate(p.trashedAt))p.trashedAt=today();
  if(p.parentId&&!ID_OK.test(p.parentId))p.parentId=null;
  const c=p.cutting;
  if(c){
    if(!goodDate(c.startDate))delete p.cutting;
    else{
      c.medium=String(c.medium||"");
      ["pottedDate","firstRoots","rootsSnooze"].forEach(k=>{if(c[k]!=null&&!goodDate(c[k]))c[k]=null});
      c.logs=listOf(c.logs).filter(l=>goodDate(l.date)&&isFinite(l.roots));
    }
  }
  if(p.water){
    if(!(p.water.every>0))delete p.water;
    else{
      p.water.log=(Array.isArray(p.water.log)?p.water.log:[]).filter(goodDate);
      if(!goodDate(p.water.since))p.water.since=p.createdAt;
    }
  }
  if(p.feed&&!(p.feed.every>0))delete p.feed;
  if(p.sale&&typeof p.sale!=="object")delete p.sale;
  if(p.sale){
    ["price","soldPrice"].forEach(k=>{if(p.sale[k]!=null)p.sale[k]=isFinite(p.sale[k])?Number(p.sale[k]):null});
    ["since","soldDate"].forEach(k=>{if(p.sale[k]&&!goodDate(p.sale[k]))p.sale[k]=k==="since"?p.createdAt:today()});
  }
  if(p.info&&typeof p.info!=="object")delete p.info;
  if(p.info&&p.info.kopt&&!goodDate(p.info.kopt))delete p.info.kopt;
  return p;
}

/* ───────── Bilder på skärmen ─────────
   imgSrc ger en adress direkt om bilden redan är inläst. Annars en tom ruta, som fylls så fort
   bilden har hämtats. Bara de senast använda bilderna hålls kvar i minnet. */
const BLANK="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const KEEP={full:12,thumb:300};
const urls={full:new Map(),thumb:new Map()},urlJobs=new Map();
function forgetUrls(id){
  for(const m of [urls.full,urls.thumb]){
    if(m.has(id)){URL.revokeObjectURL(m.get(id));m.delete(id)}
  }
  urlJobs.delete("full"+id);urlJobs.delete("thumb"+id);
}
function rememberUrl(size,id,url){
  const m=urls[size];
  m.delete(id);m.set(id,url);
  if(m.size<=KEEP[size])return;
  const shown=new Set([...document.images].map(i=>i.src));
  for(const [k,u] of m){
    if(m.size<=KEEP[size])break;
    if(k===id||shown.has(u))continue;
    URL.revokeObjectURL(u);m.delete(k);
  }
}
async function imageBlob(id,size="full"){
  const r=await withTx(size==="full"?FULL:THUMB,"readonly",tx=>tx.objectStore(size==="full"?FULL:THUMB).get(id));
  return r?new Blob([r.buf],{type:r.type}):null;
}
function photoUrl(id,size="full"){
  const have=urls[size].get(id);
  if(have){rememberUrl(size,id,have);return Promise.resolve(have)}
  const key=size+id;
  if(urlJobs.has(key))return urlJobs.get(key);
  const job=(async()=>{
    const blob=(await imageBlob(id,size))||(size==="thumb"?await imageBlob(id,"full"):null);
    if(!blob)throw new Error("Bilden saknas");
    if(urlJobs.get(key)!==job)return photoUrl(id,size);
    const url=URL.createObjectURL(blob);
    rememberUrl(size,id,url);
    return url;
  })();
  urlJobs.set(key,job);
  const clear=()=>{if(urlJobs.get(key)===job)urlJobs.delete(key)};
  job.then(clear,clear);
  return job;
}
function imgSrc(photo){
  const have=urls.thumb.get(photo.id);
  if(have)return have;
  photoUrl(photo.id,"thumb").then(u=>{
    document.querySelectorAll(`img[data-pid="${CSS.escape(photo.id)}"]:not([data-full])`).forEach(i=>{if(i.src!==u)i.src=u});
  }).catch(()=>{});
  return BLANK;
}
/* Stor bild: miniatyren syns direkt och byts mot originalet när det är inläst */
function showPhoto(img,id){
  img.dataset.pid=id;
  img.dataset.full="1";
  const full=urls.full.get(id),small=urls.thumb.get(id);
  if(full){img.src=full;return Promise.resolve(true)}
  if(small)img.src=small;else if(!img.getAttribute("src"))img.src=BLANK;
  return photoUrl(id).then(u=>{if(img.dataset.pid===id)img.src=u;return true}).catch(()=>false);
}
function clearPhoto(img){
  delete img.dataset.pid;
  img.removeAttribute("src");
}

/* Räknare som visar om en annan flik har ändrat något, se 18-app.js */
const REV_KEY="vaxterRevision";
let myRevision=null;
function readRevision(){try{return localStorage.getItem(REV_KEY)}catch(e){return null}}
function bumpRevision(){
  myRevision=uid();
  try{localStorage.setItem(REV_KEY,myRevision)}catch(e){}
}
