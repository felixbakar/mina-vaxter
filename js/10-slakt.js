/* ───────── Cuttings and family tree ───────── */
let cuttingPlantId=null,cutDraftLogs=[];
function parentOf(p){return p.parentId?(plantById(p.parentId)||null):null}
function childrenOf(id){return plants.filter(p=>p.parentId===id)}
function descendantsOf(id){
  const out=new Set();
  const walk=pid=>childrenOf(pid).forEach(k=>{if(!out.has(k.id)){out.add(k.id);walk(k.id)}});
  walk(id);
  return out;
}
/* What the cuttings from a plant, and theirs in turn, have been sold for: {n, sum} */
function soldOffspring(p){
  const list=[...descendantsOf(p.id)].map(plantById).filter(q=>q!==p&&isSold(q));
  return {n:list.length,sum:list.reduce((s,q)=>s+(q.sale.soldPrice||0),0)};
}
function cuttingInfo(p){
  const c=p.cutting;
  if(!c||!c.startDate)return null;
  const logs=[...(c.logs||[])].sort(byDate);
  const last=logs[logs.length-1]||null;
  const firstRoot=logs.find(l=>l.roots>0)||null;
  const rootDates=[c.firstRoots,firstRoot&&firstRoot.date].filter(Boolean).sort();
  const rootsDate=rootDates.length?rootDates[0]:null;
  return {
    startDate:c.startDate,
    medium:c.medium||"",
    pottedDate:c.pottedDate||null,
    potted:!!c.pottedDate,
    days:Math.max(0,daysBetween(c.startDate,c.pottedDate||goneOn(p)||today())),   /* the count stops when the plant is potted or leaves */
    rootingDays:c.pottedDate?daysBetween(c.startDate,c.pottedDate):null,
    roots:last?last.roots:null,
    lastLogDate:last?last.date:null,
    firstRootsDate:rootsDate,
    firstRootDay:rootsDate?daysBetween(c.startDate,rootsDate):null,
    snooze:c.rootsSnooze||null
  };
}
function familyHtml(p){
  const par=parentOf(p),kids=childrenOf(p.id),ci=cuttingInfo(p);
  if(!par&&!kids.length&&!ci)return "";
  const rows=[];
  if(par)rows.push(`<div class="fam-row"><span>Moder</span><b>${plantLink(par)}</b></div>`);
  if(ci){
    rows.push(`<div class="fam-row"><span>Startad</span><b>${formatDate(ci.startDate)}</b></div>`);
    if(ci.medium)rows.push(`<div class="fam-row"><span>Medium</span><b>${escapeHtml(ci.medium)}</b></div>`);
    rows.push(`<div class="fam-row"><span>${ci.potted?"Tid till plantering":"Dagar sedan start"}</span><b>${plural(ci.days,"dag","dagar")}</b></div>`);
    if(ci.firstRootDay!==null)rows.push(`<div class="fam-row"><span>Första rötter</span><b>efter ${plural(ci.firstRootDay,"dag","dagar")}</b></div>`);
    if(ci.roots!==null)rows.push(`<div class="fam-row"><span>Senast loggat</span><b>${ci.roots} ${ci.roots===1?"rot":"rötter"} (${formatDate(ci.lastLogDate)})</b></div>`);
    if(ci.potted)rows.push(`<div class="fam-row"><span>Planterad</span><b>${formatDate(ci.pottedDate)}</b></div>`);
  }
  if(kids.length)rows.push(`<div class="fam-row"><span>Sticklingar</span><b>${kids.map(plantLink).join(", ")}</b></div>`);
  const sold=soldOffspring(p);
  if(sold.n)rows.push(`<div class="fam-row"><span>Sålda sticklingar</span><b>${sold.n} för ${kr(sold.sum)}</b></div>`);
  /* For a pot that was bought to be divided and sold */
  const paid=num(p.info&&p.info.pris),left=sold.sum-paid;
  if(sold.n&&paid>0)rows.push(`<div class="fam-row"><span>Efter inköpet på ${kr(paid)}</span><b>${left<0?"−":"+"}${kr(Math.abs(left))}</b></div>`);
  return `<div class="family"><strong>Släkt och stickling</strong>${rows.join("")}</div>`;
}
function syncCutFields(){
  $("cutFields").style.display=$("cutTrack").checked?"block":"none";
}
function renderCutLogs(){
  const list=$("cutLogList");
  if(!cutDraftLogs.length){
    list.innerHTML='<div style="font-size:12px;color:var(--muted)">Inga loggningar ännu.</div>';
    return;
  }
  list.innerHTML=cutDraftLogs.map((l,i)=>`<div class="cut-log"><span>${formatDate(l.date)} · <b>${l.roots} ${l.roots===1?"rot":"rötter"}</b></span><button type="button" title="Ta bort" onclick="removeCutLog(${i})">×</button></div>`).join("");
}
function removeCutLog(i){
  cutDraftLogs.splice(i,1);
  renderCutLogs();
}
function addCutLog(){
  const date=pastDate($("cutLogDate").value);
  const raw=$("cutLogRoots").value;
  if(raw===""){toast("Fyll i antal rötter");return}
  const roots=Math.max(0,Math.min(99,Math.round(Number(raw))));
  if(Number.isNaN(roots)){toast("Fyll i antal rötter");return}
  cutDraftLogs.push({id:uid(),date,roots});
  cutDraftLogs.sort(byDate);
  $("cutLogRoots").value="";
  renderCutLogs();
}
function openCuttingDialog(id,startTracking=false){
  const p=plantById(id);
  if(!p)return;
  cuttingPlantId=id;
  const c=p.cutting||null;
  const banned=descendantsOf(id);
  banned.add(id);
  const options=plants.filter(x=>!banned.has(x.id)&&groupOf(x)===groupOf(p));
  $("cutParent").innerHTML='<option value="">Ingen / okänd</option>'+options.map(x=>`<option value="${x.id}">${escapeHtml(x.name)}</option>`).join("");
  /* Keep the link to a parent that is in the trash, so that it still applies if the parent is restored */
  const gone=trash.find(x=>x.id===p.parentId);
  if(gone)$("cutParent").add(new Option(`${gone.name} (i papperskorgen)`,gone.id));
  $("cutParent").value=gone||options.some(x=>x.id===p.parentId)?p.parentId:"";
  ["cutStart","cutFirst","cutPotted","cutLogDate"].forEach(k=>{$(k).max=today()});
  $("cutTrack").checked=!!c||startTracking;
  $("cutStart").value=c?c.startDate:today();
  $("cutMedium").value=c&&c.medium?c.medium:"Vatten";
  $("cutChange").innerHTML=changeOptions(c?c.change?c.change.every:0:CHANGE_START);
  syncChange();
  $("cutPotted").value=c&&c.pottedDate?c.pottedDate:"";
  $("cutFirst").value=c&&c.firstRoots?c.firstRoots:"";
  cutDraftLogs=(c?c.logs||[]:[]).map(x=>({...x}));
  $("cutLogDate").value=today();
  $("cutLogRoots").value="";
  sheetFor("cuttingDialog",p);
  syncCutFields();
  renderCutLogs();
  $("cuttingDialog").showModal();
}
async function saveCutting(){
  const p=plantById(cuttingPlantId);
  if(!p)return;
  if($("cutTrack").checked){
    const start=$("cutStart").value||today();
    const potted=$("cutPotted").value||"";
    if(potted&&potted<start){toast("Planteringsdatumet kan inte vara före startdatumet");return}
    const first=$("cutFirst").value||"";
    if([start,potted,first].some(x=>x>today())){toast("Datumet kan inte ligga i framtiden");return}
    if(first&&first<start){toast("Rötterna kan inte synas före startdatumet");return}
    const every=Number($("cutChange").value),old=p.cutting&&p.cutting.change,change=every?{every,since:old?old.since:today(),snooze:null}:null;
    p.cutting={startDate:start,medium:$("cutMedium").value,pottedDate:potted||null,firstRoots:first||null,rootsSnooze:(p.cutting&&p.cutting.rootsSnooze)||null,logs:cutDraftLogs,change};
    if(!change)delete p.cutting.change;
  }else if(p.cutting){
    if((p.cutting.logs||[]).length&&!(await ask({title:"Ta bort rotloggen?",text:"Rotloggen för den här sticklingen tas bort.",ok:"Ta bort",danger:true})))return;
    delete p.cutting;
  }
  p.parentId=$("cutParent").value||null;
  await put(p);
  $("cuttingDialog").close();
  render();
  toast("Sparat");
}
function treeNode(p,seen){
  if(seen.has(p.id))return "";
  seen.add(p.id);
  const ci=cuttingInfo(p),kids=childrenOf(p.id);
  const meta=isGone(p)?goneText(p):ci?(ci.potted?`Planterad efter ${plural(ci.rootingDays,"dag","dagar")}`:`Rotar sig, dag ${ci.days}`):"";
  return `<li>${plantRow(p,meta)}${kids.length?`<ul>${kids.map(k=>treeNode(k,seen)).join("")}</ul>`:""}</li>`;
}
function openTree(){
  const seen=new Set();
  const pool=scope();
  const families=pool.filter(p=>!parentOf(p)&&childrenOf(p.id).length);
  const loners=pool.filter(p=>!parentOf(p)&&!childrenOf(p.id).length).length;
  let html="";
  if(families.length){
    html=`<ul>${families.map(f=>treeNode(f,seen)).join("")}</ul>`;
    if(loners)html+=`<div class="tree-note">${loners} ${loners===1?"växt":"växter"} utan släktskap.</div>`;
  }else{
    html='<div class="tree-note" style="margin-top:0">Inga släktskap än. Öppna en växt, tryck på Mer och välj Stickling och släkt för att välja moder.</div>';
  }
  $("treeBody").innerHTML=html;
  $("treeDialog").showModal();
}
$("cutTrack").onchange=syncCutFields;
$("cutLogAdd").onclick=addCutLog;
$("cutCancel").onclick=()=>$("cuttingDialog").close();
$("cutSave").onclick=saveCutting;
$("closeTree").onclick=()=>$("treeDialog").close();

/* ───────── New cuttings from a plant ─────────
   Creates one or more cuttings at once, linked to the parent plant */
let splitFrom=null;
function splitNames(p,n){
  const base=`${p.name} stickling`,taken=new Set([...plants,...trash].map(x=>x.name)),out=[];
  for(let i=1;out.length<n&&i<500;i++)if(!taken.has(`${base} ${i}`))out.push(`${base} ${i}`);
  return out;
}
function openSplitDialog(id){
  const p=plantById(id);
  if(!p)return;
  splitFrom=id;
  sheetFor("splitDialog",p);
  $("splitCount").value=1;
  $("splitDate").value=today();
  $("splitDate").max=today();
  $("splitMedium").value="Vatten";
  $("splitChange").checked=true;
  syncSplitChange();
  $("splitPhoto").checked=mainPhotos(p).length>0;
  $("splitPhotoRow").style.display=mainPhotos(p).length?"":"none";
  paintSplit();
  $("splitDialog").showModal();
}
function splitCount(){return Math.max(1,Math.min(12,Math.round(Number($("splitCount").value))||1))}
function paintSplit(){
  const p=plantById(splitFrom),n=splitCount();
  if(!p)return;
  const names=splitNames(p,n);
  $("splitNames").textContent=n===1?`Får namnet ${names[0]}.`:`Får namnen ${names[0]} till ${names[n-1].split(" ").pop()}.`;
  $("splitSave").textContent=n===1?"Skapa stickling":`Skapa ${n} sticklingar`;
}
async function saveSplit(){
  const p=plantById(splitFrom),btn=$("splitSave");
  if(!p||btn.disabled)return;
  btn.disabled=true;
  try{
    const start=pastDate($("splitDate").value),medium=$("splitMedium").value,names=splitNames(p,splitCount());
    const last=$("splitPhoto").checked?mainPhotos(p).pop():null,img=last?await imageBlob(last.id):null;
    let first=null;
    for(const name of names){
      const k={id:uid(),name,createdAt:start,photos:[],documents:[],group:groupOf(p),parentId:p.id,
        cutting:{startDate:start,medium,pottedDate:null,firstRoots:null,rootsSnooze:null,logs:[]}};
      if(medium==="Vatten"&&$("splitChange").checked)k.cutting.change={every:CHANGE_START,since:today(),snooze:null};
      if(p.info&&p.info.sort)k.info={sort:p.info.sort};
      if(img)k.photos.push({id:uid(),date:start,data:img,newLeaf:false,newLeafPending:false,rootPhoto:false,note:`Från ${p.name}`});
      plants.push(k);
      await put(k);
      first=first||k;
    }
    $("splitDialog").close();
    if(names.length===1)go(first.id);else go("home");
    toast(names.length===1?"Sticklingen skapades":`${names.length} sticklingar skapades`);
  }finally{btn.disabled=false}
}
$("splitCount").addEventListener("input",paintSplit);
$("splitSave").onclick=saveSplit;
$("splitCancel").onclick=()=>$("splitDialog").close();
