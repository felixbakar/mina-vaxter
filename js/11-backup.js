/* ───────── Backup ─────────
   The file format is the same as in the original app: one plant at a time with images as data URLs.
   The file is written and read in pieces so that hundreds of images do not exhaust the device's memory. */
const BACKUP_KEY="monsteraLastBackup";
function getLastBackup(){
  try{const v=localStorage.getItem(BACKUP_KEY);return v&&!isNaN(new Date(v))?v:null}catch(e){return null}
}
function setLastBackup(iso){
  try{localStorage.setItem(BACKUP_KEY,iso||new Date().toISOString())}catch(e){}
}
function updateBackupText(){
  const v=getLastBackup();
  $("lastBackupText").textContent=v
    ? `${formatDate(localDay(new Date(v)))} kl. ${new Date(v).toLocaleTimeString("sv-SE",{hour:"2-digit",minute:"2-digit"})}`
    : "Ingen backup gjord ännu";
}
function openBackupDialog(){
  resetBackupBtn();
  updateBackupText();
  paintThemeChoice();
  $("aimToggle").checked=aimWanted();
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
async function buildBackup(step,onlyId=null){
  const all=(await getAll()).filter(p=>!onlyId||p.id===onlyId);
  const parts=[`{"app":"MonsteraTimeline","version":1,${onlyId?'"scope":"plant",':""}"exportedAt":"${new Date().toISOString()}",${onlyId?"":`"extras":${JSON.stringify(sharedData())},`}"plants":[`];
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
  const btn=$("exportBackupBtn"),letGo=keepScreenOn();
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
  }finally{letGo()}
}

/* Exports a single plant. The file has the same format as a backup and is imported the same way. */
let plantReady=null;
async function exportPlant(id){
  const p=plantById(id);
  if(!p)return;
  try{
    if(!plantReady||plantReady.id!==id||plantReady.at!==p.updatedAt){
      toast("Förbereder filen");
      const r=await buildBackup(()=>{},id);
      const base=fileNameOf(p);
      plantReady={id,at:p.updatedAt,blob:r.blob,name:`${base}-${today()}.json`};
    }
    const res=await shareOrSave(plantReady.blob,plantReady.name,"Växten sparades som fil");
    if(res==="tap"){toast("Filen är klar. Tryck en gång till för att spara den.");return}
    plantReady=null;
    closeMenu();
  }catch(e){plantReady=null;toast("Kunde inte spara växten")}
}

/* ── Measurements as CSV ──
   Semicolons, decimal commas and a byte order mark, so that a Swedish Excel opens the file correctly. */
function csvCell(v){
  let t=String(v===null||v===undefined?"":v);
  if(/^[=+@\t]/.test(t)||/^-(?!\d)/.test(t))t="'"+t;   /* never let a note run as a formula */
  return /[";\n\r]/.test(t)?`"${t.replace(/"/g,'""')}"`:t;
}
function measurementsCsv(){
  const number=v=>num(v)===null?"":String(num(v)).replace(".",",");
  const rows=[["Växt","Samling","Plats","Datum",...METRICS.map(m=>m.unit===m.label||m.key==="leaves"?m.label:`${m.label} (${m.unit})`),...CARE.map(c=>c.label),"Tappade blad","Ny kruka (cm)","Anteckning"]];
  plants.slice().sort((a,b)=>a.name.localeCompare(b.name,"sv",{numeric:true})).forEach(p=>{
    p.documents.slice().sort(byDate).forEach(d=>{
      rows.push([p.name,GROUPS[groupOf(p)].name,d.place||placeOn(p,d.date),d.date,...METRICS.map(m=>number(d[m.key])),...CARE.map(c=>d[c.key]?"Ja":""),number(d.lost),number(d.pot),d.note]);
    });
  });
  return {text:"\ufeff"+rows.map(r=>r.map(csvCell).join(";")).join("\r\n"),n:rows.length-1};
}
async function exportCsv(){
  const r=measurementsCsv();
  if(!r.n){toast("Det finns ingen dokumentation att exportera ännu");return}
  if(await shareOrSave(new Blob([r.text],{type:"text/csv"}),`vaxter-matvarden-${today()}.csv`,`${plural(r.n,"rad","rader")} exporterades`)==="tap")toast("Tryck en gång till för att spara filen");
}
$("exportCsv").onclick=()=>exportCsv().catch(()=>toast("Kunde inte exportera"));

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
/* The extras object is written before the plants, so it is found at the start of the file */
const EXTRAS_BYTES=[1048576,8*1048576,32*1048576];   /* sensor readings for ten years are half a megabyte, and so is a map with a photo */
async function readExtras(file){
  for(const size of EXTRAS_BYTES){
    const found=extrasIn(await file.slice(0,size).text());
    if(found!==undefined)return found;
    if(size>=file.size)break;
  }
  return null;
}
/* undefined when the object goes on after the end of the text */
function extrasIn(text){
  const key=/^.{0,300}?"extras":\s*(?=\{)/s.exec(text);
  if(!key)return null;
  let depth=0,quoted=false;
  for(let i=key[0].length;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c==="\\")i++;else if(c==='"')quoted=false}
    else if(c==='"')quoted=true;
    else if(c==="{")depth++;
    else if(c==="}"&&--depth===0){
      try{return JSON.parse(text.slice(key[0].length,i+1))}catch(e){return null}
    }
  }
}

/* ── Merge ── */
function unionById(main,extra){
  const seen=new Set(main.map(x=>x.id));
  return [...main,...extra.filter(x=>!seen.has(x.id))];
}
function dataUrlBytes(d){
  const b64=d.length-d.indexOf(",")-1;
  return Math.floor(b64*3/4)-(d.endsWith("==")?2:d.endsWith("=")?1:0);
}
/* Combines the stored plant with the version in the file without losing photos or entries from either.
   Fields that can only have one value, such as the name, come from the most recently changed version. */
async function mergePlant(local,file,fileTime){
  const fileIsNewer=(file.updatedAt||fileTime||"")>=(local.updatedAt||"");
  const main=fileIsNewer?file:local,other=fileIsNewer?local:file;
  const stored=new Set(imageIds(local)),images=new Map();
  file.photos.forEach(x=>{if(x.data){images.set(x.id,x.data);delete x.data}});
  file.documents.forEach(d=>{if(typeof d.damagePhoto==="string"){images.set(d.id,d.damagePhoto);d.damagePhoto=true}});
  const out=Object.assign({},main,{
    photos:unionById(main.photos,other.photos).map(x=>Object.assign({},x)),
    documents:unionById(main.documents,other.documents).map(x=>Object.assign({},x))
  });
  if(out.water&&other.water)out.water=Object.assign({},out.water,{log:[...new Set([...out.water.log,...other.water.log])].sort()});
  if(out.cutting&&other.cutting)out.cutting=Object.assign({},out.cutting,{logs:unionById(out.cutting.logs,other.cutting.logs)});
  if(local.issues||file.issues){
    /* The newer version decides, except that no treatment is lost */
    out.issues=unionById(main.issues||[],other.issues||[]).map(i=>{
      const twin=(other.issues||[]).find(x=>x.id===i.id);
      return Object.assign({},i,{treatments:[...new Set([...i.treatments,...(twin?twin.treatments:[])])].sort()});
    });
  }
  if(!out.moves&&other.moves)out.moves=other.moves;   /* a file from before moves were remembered has none */
  if(!(local.trashedAt&&file.trashedAt))delete out.trashedAt;
  const time=[local.updatedAt,file.updatedAt].filter(Boolean).sort().pop();
  if(time)out.updatedAt=time;
  /* Identical images are not written again. An image that is missing on the device is recovered from the file. */
  const useFile=async id=>{
    if(!images.has(id))return false;
    if(!stored.has(id))return true;
    const have=await imageBlob(id);
    return !have||(fileIsNewer&&have.size!==dataUrlBytes(images.get(id)));
  };
  for(const x of out.photos)if(await useFile(x.id))x.data=images.get(x.id);
  for(const d of out.documents)if(d.damagePhoto&&await useFile(d.id))d.damagePhoto=images.get(d.id);
  return out;
}
/* Lets the user choose plants from the file: list is [{id, name, photos}]. Gives a Set of IDs, or null. */
function choosePlants(list){
  const chosen=()=>[...$("restoreList").querySelectorAll("input:checked")].map(i=>i.value),d=$("restoreDialog");
  const have=new Map([...plants.map(p=>[p.id,"finns i appen"]),...trash.map(p=>[p.id,"ligger i papperskorgen"])]);
  $("restoreList").innerHTML=list.map(x=>`<label class="check-row"><input type="checkbox" value="${escapeHtml(x.id)}"><span><b>${escapeHtml(x.name)}</b><small>${plural(x.photos,"bild","bilder")}, ${have.get(x.id)||"finns inte i appen"}</small></span></label>`).join("");
  const paint=()=>{const n=chosen().length;$("restoreOk").disabled=!n;$("restoreOk").textContent=n?`Återställ ${plural(n,"växt","växter")}`:"Återställ"};
  $("restoreList").onchange=paint;
  paint();
  return new Promise(resolve=>{
    let answer=null;
    $("restoreOk").onclick=()=>{answer=new Set(chosen());d.close()};
    $("restoreCancel").onclick=()=>d.close();
    d.addEventListener("close",()=>resolve(answer),{once:true});
    d.showModal();
  });
}
async function importBackup(file){
  if(!file)return;
  const box=$("importText"),before=box.textContent,letGo=keepScreenOn();
  let k=0,total=0;   /* the plant being restored, and how many there are */
  try{
    /* The first pass validates the entire file, so that nothing is written from a corrupt backup */
    let n=0,photos=0;
    const ids=new Map(),found=[];
    try{
      for await(const x of readPlants(file)){
        if(!x||typeof x.id!=="string"||typeof x.name!=="string")throw new Error("Entry is not a plant");
        ids.set(x.id,goodId(x.id)?x.id:uid());
        n++;photos+=(x.photos||[]).length;
        found.push({id:x.id,name:x.name,photos:(x.photos||[]).length});
        box.textContent=`Läser växt ${n}`;
      }
    }catch(e){n=0}
    if(!n){toast("Filen ser inte ut som en hel Monstera-backup");return}
    const answer=await ask({title:"Återställa backup?",text:`${plural(n,"växt","växter")} med ${plural(photos,"bild","bilder")}. Inget du har i appen tas bort. Finns en växt redan slås den ihop med den i filen.`,ok:"Återställ",more:n>1?"Välj vilka växter":""});
    if(!answer)return;
    const only=answer==="more"?await choosePlants(found):null;
    if(answer==="more"&&!only)return;
    if(only)n=only.size;
    const head=await file.slice(0,2000).text(),made=(/"exportedAt":\s*"([^"]{10,30})"/.exec(head)||[])[1];
    /* The same image ID in two different plants would mix up their images */
    const owner=new Map(),have=new Map([...plants,...trash].map(p=>[p.id,p]));
    have.forEach(p=>imageIds(p).forEach(k=>owner.set(k,p.id)));
    let added=0;
    total=n;
    for await(const x of readPlants(file)){
      if(only&&!only.has(x.id))continue;
      box.textContent=`Återställer ${++k} av ${n}`;
      x.id=ids.get(x.id);
      if(x.parentId)x.parentId=ids.get(x.parentId)||x.parentId;
      const p=normalizePlant(x);
      [...p.photos,...p.documents].forEach(q=>{
        if(owner.has(q.id)&&owner.get(q.id)!==p.id)q.id=uid();
        owner.set(q.id,p.id);
      });
      const local=have.get(p.id),before=local?local.photos.length:0;
      const merged=local?await mergePlant(local,p,made):p;
      added+=merged.photos.length-before;
      await put(merged,true);
    }
    await sweepImages();
    await loadPlants();
    await forgetAllFits();   /* a photo in the file may have been turned or cropped since */
    if(!only)await mergeShared(await readExtras(file));
    /* A complete file is itself a backup, so use its date as the date of the latest backup */
    const prev=getLastBackup();
    if(!only&&made&&!isNaN(new Date(made))&&!/"scope":\s*"plant"/.test(head)&&(!prev||prev<made))setLastBackup(made);
    protectStorage();
    $("backupDialog").close();
    render();
    toast(`${plural(n,"växt","växter")} återställdes, ${plural(added,"ny bild","nya bilder")}`);
  }catch(e){
    if(!e||!e.shown)toast("Kunde inte läsa backupfilen");
    else if(k>1)savedPartly(`${k-1} av ${total} växter återställdes. Du kan återställa samma fil igen, inget blir dubbelt.`,e);
  }finally{
    letGo();
    box.textContent=before;
    $("importFile").value="";
  }
}
$("closeBackup").onclick=()=>$("backupDialog").close();
$("exportBackupBtn").onclick=exportBackup;
$("importFile").onchange=e=>importBackup(e.target.files[0]);
$("backupDialog").addEventListener("close",resetBackupBtn);
