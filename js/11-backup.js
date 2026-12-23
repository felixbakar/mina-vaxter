/* ───────── Backup ─────────
   The file format is the same as in the original app: one plant at a time with images as data URLs.
   The file is written and read in pieces so that hundreds of images do not exhaust the device's memory. */
const BACKUP_KEY="monsteraLastBackup";
function getLastBackup(){
  try{return localStorage.getItem(BACKUP_KEY)}catch(e){return null}
}
function setLastBackup(iso){
  try{localStorage.setItem(BACKUP_KEY,iso||new Date().toISOString())}catch(e){}
}
function updateBackupText(){
  const v=getLastBackup();
  $("lastBackupText").textContent=v
    ? `${formatDate(v.slice(0,10))} kl. ${new Date(v).toLocaleTimeString("sv-SE",{hour:"2-digit",minute:"2-digit"})}`
    : "Ingen backup gjord ännu";
}
function openBackupDialog(){
  resetBackupBtn();
  updateBackupText();
  renderTrash();
  paintStorage();
  $("backupDialog").showModal();
}

/* ── Export ── */
async function plantParts(p){
  const {photos=[],documents=[],...rest}=p;
  const parts=[JSON.stringify(rest).slice(0,-1),',"photos":['];
  const image=async(id,had)=>{
    if(typeof had==="string")return had;
    const b=await imageBlob(id);
    return b?blobToDataUrl(b):null;
  };
  let missing=0,first=true;
  for(const x of photos){
    const data=await image(x.id,x.data);
    if(!data){missing++;continue}
    parts.push(new Blob([(first?"":",")+JSON.stringify(Object.assign({},x,{data}))]));
    first=false;
  }
  parts.push('],"documents":[');
  for(let i=0;i<documents.length;i++){
    const d=Object.assign({},documents[i]);
    if(d.damagePhoto){
      d.damagePhoto=await image(d.id,d.damagePhoto);
      if(!d.damagePhoto){missing++;delete d.damagePhoto}
    }
    parts.push(new Blob([(i?",":"")+JSON.stringify(d)]));
  }
  parts.push("]}");
  return {parts,missing};
}
async function buildBackup(step){
  const all=await getAll(),parts=[`{"app":"MonsteraTimeline","version":1,"exportedAt":"${new Date().toISOString()}","plants":[`];
  let missing=0;
  for(let i=0;i<all.length;i++){
    step(i+1,all.length);
    const r=await plantParts(all[i]);
    if(i)parts.push(",");
    parts.push(...r.parts);
    missing+=r.missing;
  }
  parts.push("]}");
  return {blob:new Blob(parts,{type:"application/json"}),n:all.length,missing};
}
let backupReady=null;
function resetBackupBtn(){
  backupReady=null;
  $("exportBackupBtn").disabled=false;
  $("exportBackupBtn").textContent="Spara backup";
}
async function exportBackup(){
  const btn=$("exportBackupBtn");
  try{
    if(!backupReady){
      if(!plants.length&&!trash.length){toast("Det finns inget att spara ännu");return}
      btn.disabled=true;
      const r=await buildBackup((i,n)=>{btn.textContent=`Förbereder ${i} av ${n}`});
      backupReady={blob:r.blob,name:`monstera-backup-${today()}.json`,missing:r.missing};
      btn.disabled=false;
      btn.textContent=`Spara filen (${dec(Math.max(.1,r.blob.size/1048576))} MB)`;
    }
    const res=await shareOrSave(backupReady.blob,backupReady.name,backupReady.missing?`Backupen sparades, men ${plural(backupReady.missing,"bild","bilder")} saknades`:"Backupen sparades");
    /* "tap": sharing requires a new user gesture because building the file took too long. The button stays active. */
    if(res==="tap"){toast("Backupen är klar. Tryck en gång till för att spara den.");return}
    if(res){setLastBackup();updateBackupText();resetBackupBtn();render()}
  }catch(e){
    resetBackupBtn();
    toast("Kunde inte skapa backup");
  }
}

/* Shares the file through the system share sheet, or downloads it if sharing is not available.
   Resolves to true (saved), false (cancelled) or "tap" (the user has to tap again). */
async function shareOrSave(blob,name,ok){
  const file=new File([blob],name,{type:blob.type});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file],title:name});toast(ok);return true}
    catch(e){
      if(e&&e.name==="AbortError")return false;
      if(e&&e.name==="NotAllowedError"&&navigator.userActivation&&!navigator.userActivation.isActive)return "tap";
    }
  }
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  toast(ok);
  return true;
}

/* ── Import ── */
/* Reads the file in chunks and yields one plant at a time. Accepts an object with a "plants" array, or a bare array. */
async function* readPlants(file,step=4194304){
  const dec=new TextDecoder();
  let text="",i=0,pos=0,depth=0,inside=false,level=0,start=-1,word="";
  while(true){
    while(i<text.length){
      const c=text.charCodeAt(i);
      if(c===34){
        let e=text.indexOf('"',i+1);
        while(e>0){let b=e-1;while(text.charCodeAt(b)===92)b--;if((e-b)%2===1)break;e=text.indexOf('"',e+1)}
        if(e<0)break;
        if(!inside&&depth===1&&e-i<40)word=text.slice(i+1,e);
        i=e+1;
        continue;
      }
      if(c===123||c===91){
        if(!inside&&c===91&&(depth===0||(depth===1&&word==="plants"))){inside=true;level=depth+1}
        else if(inside&&depth===level&&start<0)start=i;
        depth++;
      }else if(c===125||c===93){
        depth--;
        if(inside&&depth===level&&start>=0){
          const item=JSON.parse(text.slice(start,i+1));
          text=text.slice(i+1);i=0;start=-1;
          yield item;
          continue;
        }
        if(inside&&depth<level)return;
      }
      i++;
    }
    if(start<0&&i>0){text=text.slice(i);i=0}
    if(pos>=file.size)throw new Error("Unexpected end of backup file");
    text+=dec.decode(await file.slice(pos,pos+step).arrayBuffer(),{stream:true});
    pos+=step;
  }
}
async function importBackup(file){
  if(!file)return;
  const box=$("importText"),before=box.textContent;
  try{
    /* The first pass validates the entire file, so that nothing is written from a corrupt backup */
    let n=0,photos=0;
    const ids=new Map();
    try{
      for await(const x of readPlants(file)){
        if(!x||typeof x.id!=="string"||typeof x.name!=="string")throw new Error("Entry is not a plant");
        ids.set(x.id,ID_OK.test(x.id)?x.id:uid());
        n++;photos+=(x.photos||[]).length;
        box.textContent=`Läser växt ${n}`;
      }
    }catch(e){n=0}
    if(!n){toast("Filen ser inte ut som en hel Monstera-backup");return}
    if(!(await ask({title:"Återställa backup?",text:`${plural(n,"växt","växter")} med ${plural(photos,"bild","bilder")}. Växter med samma id skrivs över, övriga behålls.`,ok:"Återställ"})))return;
    /* The same image ID in two different plants would mix up their images */
    const owner=new Map();
    [...plants,...trash].forEach(p=>{if(!ids.has(p.id))imageIds(p).forEach(k=>owner.set(k,p.id))});
    let k=0;
    for await(const x of readPlants(file)){
      box.textContent=`Återställer ${++k} av ${n}`;
      x.id=ids.get(x.id);
      if(x.parentId)x.parentId=ids.get(x.parentId)||x.parentId;
      const p=normalizePlant(x);
      [...p.photos,...p.documents].forEach(q=>{
        if(owner.has(q.id)&&owner.get(q.id)!==p.id)q.id=uid();
        owner.set(q.id,p.id);
      });
      await put(p);
    }
    await sweepImages();
    await loadPlants();
    /* The file is itself a backup, so use its date as the date of the latest backup */
    const made=(/"exportedAt":"([^"]{10,30})"/.exec(await file.slice(0,2000).text())||[])[1],prev=getLastBackup();
    if(made&&!isNaN(new Date(made))&&(!prev||prev<made))setLastBackup(made);
    protectStorage();
    $("backupDialog").close();
    render();
    toast(`${plural(n,"växt","växter")} återställdes`);
  }catch(e){
    if(!e||!e.shown)toast("Kunde inte läsa backupfilen");
  }finally{
    box.textContent=before;
    $("importFile").value="";
  }
}
$("closeBackup").onclick=()=>$("backupDialog").close();
$("exportBackupBtn").onclick=exportBackup;
$("importFile").onchange=e=>importBackup(e.target.files[0]);
$("backupDialog").addEventListener("click",e=>{if(e.target===$("backupDialog"))$("backupDialog").close()});
$("backupDialog").addEventListener("close",resetBackupBtn);
