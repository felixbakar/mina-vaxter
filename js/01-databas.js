/* ───────── Foundation: constants, dates and small helpers ───────── */
const DB_NAME = "MinaVaxterDB";
const DB_VERSION = 3;
const STORE = "plants";     /* one record per plant, without image data */
const FULL = "photos";      /* image ID → {type, buf}, full-size image */
const THUMB = "thumbs";     /* image ID → {type, buf}, thumbnail for tiles and lists */
const META = "meta";         /* key → value, shared data that does not belong to a plant */
const PHOTO_SIDE = 1800, THUMB_SIDE = 640;

let plants = [];
let trash = [];   /* plants in the trash, see 17-papperskorg.js */
let activePlantId = null;
let selectedFile = null;

const $ = id => document.getElementById(id);

/* The calendar day in the local time zone. toISOString alone gives yesterday's date shortly after midnight. */
function localDay(d){
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
function today(){return localDay(new Date())}
function formatDate(value){
  if(!value) return "";
  const [y,m,d] = value.split("-");
  return `${Number(d)} ${MONTHS_LONG[Number(m)-1]} ${y}`;
}
const MONTHS_LONG=["januari","februari","mars","april","maj","juni","juli","augusti","september","oktober","november","december"];
function uid(){
  return Date.now().toString(36) + Math.random().toString(36).slice(2,8);
}
function escapeHtml(s){
  return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));
}
/* Order by date. ISO dates can be compared as they are, which is many times faster than comparing by language. */
function byDate(a,b){return a.date<b.date?-1:a.date>b.date?1:0}
function latestFirst(a,b){return byDate(b,a)}
/* Days since 1970. The same few hundred dates are asked for thousands of times, so the answers are kept. */
const DAY_NUMS=new Map();
function dayNum(iso){
  let n=DAY_NUMS.get(iso);
  if(n===undefined){
    const [y,m,d]=iso.split("-").map(Number);
    n=Math.floor(Date.UTC(y,m-1,d)/864e5);
    DAY_NUMS.set(iso,n);
  }
  return n;
}
function numIso(n){return new Date(n*864e5).toISOString().slice(0,10)}
function daysBetween(a,b){return a&&b?Math.max(0,dayNum(b)-dayNum(a)):0}
function averageLeafInterval(photos){
  const dates=photos.filter(x=>x.newLeaf).map(x=>x.date).sort();
  if(dates.length<2)return 0;
  let total=0;
  for(let i=1;i<dates.length;i++) total+=daysBetween(dates[i-1],dates[i]);
  return Math.round(total/(dates.length-1));
}

/* ───────── Database ─────────
   Images are stored in separate records. The app can therefore start without loading a single
   full-size image, and logging a watering writes a few lines instead of all images of the plant. */
let dbConn=null;
function openDB(){
  if(dbConn)return dbConn;
  const c=new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded=()=>{
      const db=req.result;
      if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:"id"});
      [FULL,THUMB,META].forEach(s=>{if(!db.objectStoreNames.contains(s))db.createObjectStore(s)});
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
/* Runs fn in a transaction and resolves only once everything has been written. iOS may close the
   database while the app is in the background; in that case it is reopened and the call is retried once. */
async function withTx(stores,mode,fn){
  for(let again=false;;again=true){
    try{
      const db=await openDB();
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(stores,mode);
        let req;
        tx.oncomplete=()=>resolve(req instanceof IDBRequest?req.result:req);
        tx.onabort=()=>reject(tx.error||new Error("Database transaction aborted"));
        try{req=fn(tx)}catch(e){try{tx.abort()}catch(_){}reject(e)}
      });
    }catch(e){
      const lost=e&&(e.name==="InvalidStateError"||e.name==="UnknownError"||/connection/i.test(e.message||""));
      if(again||!lost)throw e;
      dbConn=null;
    }
  }
}
async function getAll(){return (await withTx(STORE,"readonly",tx=>tx.objectStore(STORE).getAll())).map(normalizePlant)}

/* Keeps the screen on during something long, since the phone pauses the app when it turns off. Gives a function that lets go. */
function keepScreenOn(){
  let lock=navigator.wakeLock?navigator.wakeLock.request("screen").catch(()=>null):null;
  return ()=>{if(lock)lock.then(l=>l&&l.release()).catch(()=>{});lock=null};
}

/* ───────── Image formats ───────── */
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
/* Scales an image down, optionally turns it clockwise in steps of 90 degrees, and resolves with a JPEG blob */
function resizeImage(file,maxSide=PHOTO_SIDE,quality=.88,turns=0){
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file),img=new Image();
    const done=()=>URL.revokeObjectURL(url);
    img.onload=()=>{
      try{
        const scale=Math.min(1,maxSide/Math.max(img.width,img.height));
        const c=document.createElement("canvas"),ctx=c.getContext("2d");
        const w=Math.max(1,Math.round(img.width*scale)),h=Math.max(1,Math.round(img.height*scale));
        c.width=turns%2?h:w;
        c.height=turns%2?w:h;
        ctx.imageSmoothingQuality="high";   /* Safari takes the quickest way otherwise, which shows on fine details */
        ctx.translate(c.width/2,c.height/2);
        ctx.rotate(turns*Math.PI/2);
        ctx.drawImage(img,-w/2,-h/2,w,h);
        c.toBlob(b=>{done();c.width=c.height=0;b?resolve(b):reject(new Error("Image could not be encoded"))},"image/jpeg",quality);
      }catch(e){done();reject(e)}
    };
    img.onerror=()=>{done();reject(new Error("Image could not be decoded"))};
    img.src=url;
  });
}

/* Safari can fail to read a new image when the phone is short of memory. Trying again is better than losing the photo. */
async function bytesOf(blob){
  for(let i=1;;i++){
    try{return await blob.arrayBuffer()}
    catch(e){if(i===3)throw e;await new Promise(r=>setTimeout(r,i*150))}
  }
}

/* ───────── Saving, reading and deleting ───────── */
/* Images that do not have their own records yet: new images (Blob), and plants from older versions
   or backup files, where the image is embedded in the plant as a data URL */
function looseImages(p){
  const out=[];
  (p.photos||[]).forEach(x=>{if(x.data)out.push({id:x.id,src:x.data})});
  (p.documents||[]).forEach(d=>{if(d.damagePhoto&&d.damagePhoto!==true)out.push({id:d.id,src:d.damagePhoto})});
  return out;
}
function imageIds(p){
  return [...(p.photos||[]).map(x=>x.id),...(p.documents||[]).filter(d=>d.damagePhoto).map(d=>d.id)];
}
/* Builds the plant record as it should be stored. An image that has not been saved yet is left for the
   next save, and a corrupt data URL (bad) stays untouched in the plant instead of blocking the save. */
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
    items.push({id:im.id,src:im.src,full:{type:blob.type,buf:await bytesOf(blob)},thumb:small&&{type:small.type,buf:await bytesOf(small)}});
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
/* Saves run one at a time, in the order they were requested. If a save fails, the user is told and the
   screen is redrawn from what is actually stored. */
let saveChain=Promise.resolve();
/* updatedAt decides which version wins when a backup is merged. Imports keep the time from the file. */
function put(plant,keepTime=false){
  if(!keepTime)plant.updatedAt=new Date().toISOString();
  return queueSave(()=>savePlant(plant));
}
function metaGet(key){return withTx(META,"readonly",tx=>tx.objectStore(META).get(key))}
function metaPut(key,value){
  return queueSave(()=>withTx(META,"readwrite",tx=>{value===null?tx.objectStore(META).delete(key):tx.objectStore(META).put(value,key)}));
}
/* ── Data outside the plants ──
   Lists and settings that belong to no plant. Each has its own key in the META store and is part of complete backups.
   A module registers what it owns with share(), so that nothing else has to know about it:
   get and set for the variable, clean to turn anything that is read into a valid value, and merge(mine, file) for what
   it should be after a backup has been restored. */
const SHARED=new Map();
function share(key,part){SHARED.set(key,part)}
async function saveShared(key,value){
  SHARED.get(key).set(value);
  await metaPut(key,value);
}
async function loadShared(){
  await Promise.all([...SHARED].map(async([key,s])=>s.set(s.clean(await metaGet(key)))));
}
async function mergeShared(file){
  if(!isObject(file))return;
  for(const [key,s] of SHARED){
    const mine=s.get(),next=s.merge(mine,s.clean(file[key]));
    if(next!==mine)await saveShared(key,next);
  }
}
function sharedData(){return Object.fromEntries([...SHARED].map(([key,s])=>[key,s.get()]))}
/* The two usual ways to merge: add what is missing to a list, and keep a setting that has been made */
function addMissing(mine,file){
  const have=new Set(mine.map(x=>x.id)),add=file.filter(x=>!have.has(x.id));
  return add.length?[...mine,...add]:mine;
}
function keepMine(mine,file){return mine||file}
/* Writes several plants in one transaction, so that a change is never half done. A plant that still holds an image is
   saved on its own first. What is left after that is an image that cannot be read, and it stays as it is. */
function putTogether(list){
  const now=new Date().toISOString();
  list.forEach(p=>{p.updatedAt=now});
  return queueSave(async()=>{
    for(const p of list)if(looseImages(p).length)await savePlant(p);
    await withTx(STORE,"readwrite",tx=>{list.forEach(p=>tx.objectStore(STORE).put(plantRecord(p,new Set(),new Set(looseImages(p).map(x=>x.id)))))});
  });
}
/* Changes several plants and writes them together. change gives false for a plant that is to be left as it is.
   Gives the plants that were changed. */
async function changeTogether(list,change){
  const changed=list.filter(p=>p&&change(p)!==false);
  if(changed.length)await putTogether(changed);
  return changed;
}
function queueSave(run){
  const job=saveChain.then(run);
  saveChain=job.catch(()=>{});
  return job.then(()=>{bumpRevision()},async e=>{
    console.warn("Saving failed",e);
    toast(e&&e.name==="QuotaExceededError"?"Telefonen har slut på utrymme. Ändringen sparades inte.":"Kunde inte spara. Försök igen.");
    try{await loadPlants();render()}catch(_){}
    throw Object.assign(new Error("Save failed"),{shown:true,full:!!e&&e.name==="QuotaExceededError"});
  });
}
/* When a long job stops half way, what has been saved so far stays. This replaces the message that says nothing was saved. */
function savedPartly(text,e){toast(`${text} ${e.full?"Telefonen har slut på utrymme.":"Sedan gick det inte att spara mer."}`)}
window.addEventListener("unhandledrejection",e=>{if(e.reason&&e.reason.shown)e.preventDefault()});

/* Permanently deletes a plant and all of its images */
function remove(id){
  const job=saveChain.then(()=>erasePlant(id));
  saveChain=job.catch(()=>{});
  return job;
}
async function erasePlant(id){
  const p=plantById(id)||trash.find(x=>x.id===id);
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
/* Deletes image records that no plant references any more, for example after an interrupted operation */
function sweepImages(){
  return withTx([STORE,FULL,THUMB],"readwrite",tx=>{
    tx.objectStore(STORE).getAll().onsuccess=e=>{
      const used=new Set(e.target.result.map(normalizePlant).flatMap(imageIds));
      [FULL,THUMB].forEach(s=>{
        const st=tx.objectStore(s);
        st.getAllKeys().onsuccess=k=>k.target.result.forEach(id=>{if(!used.has(id))st.delete(id)});
      });
    };
  });
}

/* Loads all plants, one at a time. Plants from older versions have their images moved to separate
   records. The trash is split out so that the rest of the app only sees active plants. */
async function loadPlants(moving){
  let all,old;
  await withTx(STORE,"readonly",tx=>{
    all=[];old=[];
    /* One at a time, since plants from the original app hold all of their images */
    const req=tx.objectStore(STORE).openCursor();
    req.onsuccess=()=>{
      const c=req.result;
      if(!c)return;
      const p=normalizePlant(c.value);
      if(looseImages(p).length){old.push(all.length);all.push(c.primaryKey)}else all.push(p);
      c.continue();
    };
  });
  for(const [n,i] of old.entries()){
    const raw=await withTx(STORE,"readonly",tx=>tx.objectStore(STORE).get(all[i]));
    if(moving)moving(n+1,old.length);
    all[i]=raw?normalizePlant(raw):null;   /* null if it was deleted by another tab in the meantime */
    if(raw)await savePlant(all[i]);
  }
  if(old.length)all=all.filter(Boolean);
  plants=all.filter(p=>!p.trashedAt);
  trash=all.filter(p=>p.trashedAt);
  await loadShared();
}

/* ───────── Data validation ─────────
   Every record read from the database or from a backup file passes through normalizePlant, which
   coerces each field to its expected type. The rest of the app can therefore rely on the schema,
   and a single corrupt value can never prevent the app from starting. */
const DOC_NUMBERS=["height","leaves","shoots","largestLeaf","lost","white","ppfd","humidity","temperature","pot"];
const DOC_FLAGS=["watered","fertilized","repotted","pruned","cleaned","turned","quick"];
const INFO_NUMBERS=["kruka","lampa","pris"];
function goodId(v){return typeof v==="string"&&/^[\w-]{1,80}$/.test(v)}
const knownDates=new Set();   /* the same days come back in every plant */
function goodDate(v){
  if(knownDates.has(v))return true;
  if(typeof v!=="string"||!/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(v))return false;
  const d=new Date(v+"T00:00:00Z"),ok=!isNaN(d)&&d.toISOString().slice(0,10)===v;
  if(ok)knownDates.add(v);
  return ok;
}
function textOf(v){return typeof v==="string"?v:typeof v==="number"&&isFinite(v)?String(v):""}
function numberTextOf(v){return num(v)===null?"":textOf(v)}
function isObject(v){return !!v&&typeof v==="object"&&!Array.isArray(v)}
function objectsOf(v){return Array.isArray(v)?v.filter(isObject):[]}
function dateOrNull(v){return goodDate(v)?v:null}
/* Applies fn to the fields that exist, so that records are not padded with empty fields */
function coerce(o,keys,fn){keys.forEach(k=>{if(k in o)o[k]=fn(o[k])})}

function normalizeEntry(x,fallbackDate){
  if(typeof x.id==="number"&&x.data)x.id=String(x.id);
  if(!goodId(x.id))x.id=uid();
  if(!goodDate(x.date))x.date=fallbackDate;
  coerce(x,["note"],textOf);
  return x;
}
function normalizeCutting(c){
  if(!isObject(c)||!goodDate(c.startDate))return null;
  coerce(c,["medium"],textOf);
  coerce(c,["pottedDate","firstRoots","rootsSnooze"],dateOrNull);
  const change=normalizeInterval(c.change,c.startDate);
  if(change)c.change=change;else delete c.change;
  c.logs=objectsOf(c.logs).filter(l=>goodDate(l.date)&&num(l.roots)!==null&&num(l.roots)>=0);
  c.logs.forEach(l=>{l.roots=Math.round(num(l.roots));if(!goodId(l.id))l.id=uid()});
  return c;
}
/* Shared by the reminders for watering, feeding and repotting */
function normalizeInterval(r,since){
  const every=isObject(r)?Math.round(num(r.every)):0;
  if(!(every>=1&&every<=365))return null;
  r.every=every;
  coerce(r,["snooze"],dateOrNull);
  if(!goodDate(r.since))r.since=since;
  return r;
}
function normalizeSale(s,since){
  if(!isObject(s))return null;
  s.sold=!!s.sold;
  coerce(s,["price","soldPrice"],num);
  coerce(s,["note"],textOf);
  if(!goodDate(s.since))s.since=since;
  if(s.sold&&!goodDate(s.soldDate))s.soldDate=s.since;
  return s;
}
function normalizeInfo(v){
  if(!isObject(v))return null;
  for(const k of Object.keys(v)){
    v[k]=k==="kopt"?dateOrNull(v[k]):INFO_NUMBERS.includes(k)?numberTextOf(v[k]):textOf(v[k]).trim();
    if(!v[k])delete v[k];
  }
  return Object.keys(v).length?v:null;
}
function normalizeIssue(i,since){
  i.type=textOf(i.type).trim().slice(0,60)||"Annat problem";
  if(!goodId(i.id))i.id=uid();
  if(!goodDate(i.since))i.since=since;
  i.every=Math.round(num(i.every));
  if(!(i.every>=0&&i.every<=60))i.every=0;
  i.treatments=[...new Set((Array.isArray(i.treatments)?i.treatments:[]).filter(goodDate))].sort();
  coerce(i,["solved","snooze"],dateOrNull);
  coerce(i,["note"],textOf);
  return i;
}
function normalizePlant(p){
  p.name=textOf(p.name).trim()||"Namnlös";
  p.photos=objectsOf(p.photos);
  p.documents=objectsOf(p.documents);
  if(!goodDate(p.createdAt))p.createdAt=p.photos.map(x=>x.date).filter(goodDate).sort()[0]||today();
  p.photos.forEach(x=>{
    normalizeEntry(x,p.createdAt);
    coerce(x,["newLeaf","newLeafPending","rootPhoto","closeUp"],v=>!!v);
    if("issue" in x&&!goodId(x.issue))delete x.issue;
    if("data" in x&&typeof x.data!=="string"&&!(x.data instanceof Blob))delete x.data;
  });
  p.documents.forEach(d=>{
    normalizeEntry(d,p.createdAt);
    coerce(d,DOC_NUMBERS,numberTextOf);
    coerce(d,DOC_FLAGS,v=>!!v);
    coerce(d,["place"],textOf);
    if(d.damagePhoto!==true&&typeof d.damagePhoto!=="string"&&!(d.damagePhoto instanceof Blob))delete d.damagePhoto;
  });
  if(p.trashedAt&&!goodDate(p.trashedAt))p.trashedAt=today();
  if(p.parentId&&(!goodId(p.parentId)||p.parentId===p.id))p.parentId=null;
  if("issues" in p){
    p.issues=objectsOf(p.issues).map(i=>normalizeIssue(i,p.createdAt));
    if(!p.issues.length)delete p.issues;
  }
  if("order" in p&&!Number.isFinite(p.order))delete p.order;
  if("remind" in p&&typeof p.remind!=="boolean")delete p.remind;
  if("remindEvery" in p&&!(Number.isInteger(p.remindEvery)&&p.remindEvery>0&&p.remindEvery<=365))delete p.remindEvery;
  if("updatedAt" in p&&(typeof p.updatedAt!=="string"||isNaN(new Date(p.updatedAt))))delete p.updatedAt;
  const parts={
    cutting:normalizeCutting(p.cutting),
    water:normalizeInterval(p.water,p.createdAt),
    feed:normalizeInterval(p.feed,p.createdAt),
    repot:normalizeInterval(p.repot,p.createdAt),
    sale:normalizeSale(p.sale,p.createdAt),
    left:normalizeLeft(p.left,p.createdAt),
    hints:normalizeHints(p.hints),
    info:normalizeInfo(p.info),
    moves:normalizeMoves(p.moves)
  };
  if(parts.water)parts.water.log=(Array.isArray(p.water.log)?p.water.log:[]).filter(goodDate);
  for(const k in parts)if(parts[k])p[k]=parts[k];else delete p[k];
  return p;
}

/* ───────── On-screen images ─────────
   imgSrc returns a URL immediately if the image is already loaded. Otherwise it returns a blank
   placeholder that is filled in once the image arrives. Only recently used images are kept in memory. */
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
    if(!blob)throw new Error("Image record not found");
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
/* Full-size image: shows the thumbnail immediately and swaps in the original once it has loaded */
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

/* Revision counter that reveals whether another tab has changed the data, see 18-app.js */
const REV_KEY="vaxterRevision";
let myRevision=null;
function readRevision(){try{return localStorage.getItem(REV_KEY)}catch(e){return null}}
function bumpRevision(){
  myRevision=uid();
  try{localStorage.setItem(REV_KEY,myRevision)}catch(e){}
}
