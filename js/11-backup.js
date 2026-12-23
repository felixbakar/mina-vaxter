/* ───────── Backup ───────── */
const BACKUP_KEY="monsteraLastBackup";
function getLastBackup(){
  try{return localStorage.getItem(BACKUP_KEY)}catch(e){return null}
}
function setLastBackup(){
  try{localStorage.setItem(BACKUP_KEY,new Date().toISOString())}catch(e){}
}
function updateBackupText(){
  const v=getLastBackup();
  $("lastBackupText").textContent=v
    ? `${formatDate(v.slice(0,10))} kl. ${new Date(v).toLocaleTimeString("sv-SE",{hour:"2-digit",minute:"2-digit"})}`
    : "Ingen backup gjord ännu";
}
function openBackupDialog(){
  updateBackupText();
  renderTrash();
  paintStorage();
  $("backupDialog").showModal();
}
async function exportBackup(){
  try{
    const all=await getAll();
    if(!all.length){toast("Det finns inget att spara ännu");return}
    const name=`monstera-backup-${today()}.json`;
    /* Byggs växt för växt. En enda jättesträng med alla bilder kan ta slut på minnet i telefonen. */
    const parts=[`{"app":"MonsteraTimeline","version":1,"exportedAt":"${new Date().toISOString()}","plants":[`];
    all.forEach((p,i)=>parts.push(new Blob([(i?",":"")+JSON.stringify(p)])));
    parts.push("]}");
    const blob=new Blob(parts,{type:"application/json"});
    const file=new File([blob],name,{type:"application/json"});
    let dl=null;
    try{dl=(window.claude&&window.claude.use)?await window.claude.use("downloads"):null}catch(e){dl=null}
    if(dl){
      try{
        await dl.save({filename:name,data:blob});
        setLastBackup();updateBackupText();
        toast("Backupen sparades");
        return;
      }catch(e){
        if(e&&e.code==="declined")return;
        if(e&&e.code==="rate_limited"){toast("Vänta en stund och försök igen");return}
      }
    }
    if(navigator.canShare && navigator.canShare({files:[file]})){
      try{
        await navigator.share({files:[file],title:name});
        setLastBackup();updateBackupText();
        toast("Backupen sparades");
        return;
      }catch(e){
        if(e&&e.name==="AbortError")return;
      }
    }
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;a.download=name;
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
    setLastBackup();updateBackupText();
    toast("Backupen laddades ner");
  }catch(e){
    toast("Kunde inte skapa backup");
  }
}
async function importBackup(file){
  if(!file)return;
  try{
    const data=JSON.parse(await file.text());
    const list=Array.isArray(data)?data:data.plants;
    if(!Array.isArray(list)||!list.length||!list.every(x=>x&&typeof x.id==="string"&&typeof x.name==="string")){
      toast("Filen ser inte ut som en Monstera-backup");
      return;
    }
    const photoCount=list.reduce((n,x)=>n+(x.photos||[]).length,0);
    if(!(await ask({title:"Återställa backup?",text:`${list.length} växter med ${photoCount} bilder. Växter med samma id skrivs över, övriga behålls.`,ok:"Återställ"})))return;
    for(const plant of list) await put(plant);
    await loadPlants();
    /* Filen är själv en backup: räkna dess datum som senaste backup */
    const prev=getLastBackup();
    if(data.exportedAt&&!isNaN(new Date(data.exportedAt))&&(!prev||prev<data.exportedAt))lsSet(BACKUP_KEY,data.exportedAt);
    protectStorage();
    render();
    $("backupDialog").close();
    toast(`${list.length} växter återställdes`);
  }catch(e){
    toast("Kunde inte läsa backupfilen");
  }finally{
    $("importFile").value="";
  }
}
$("closeBackup").onclick=()=>$("backupDialog").close();
$("exportBackupBtn").onclick=exportBackup;
$("importFile").onchange=e=>importBackup(e.target.files[0]);
$("backupDialog").addEventListener("click",e=>{if(e.target===$("backupDialog"))$("backupDialog").close()});

