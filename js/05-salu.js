/* ───────── For sale ───────── */
function isForSale(p){return !!(p.sale&&!p.sale.sold)&&!p.left}
function isSold(p){return !!(p.sale&&p.sale.sold)}
function kr(n){return dec(n,3)+" kr"}
function tabsHtml(on){
  const pool=scope();
  const mine=pool.filter(p=>!isGone(p)).length;
  const sale=pool.filter(isForSale).length;
  const tab=(id,label,n)=>`<button class="tab${on===id?" on":""}" role="tab" aria-selected="${on===id}" onclick="if(view!=='${id}')go('${id}')">${label}${n===null?"":`<i>${n}</i>`}</button>`;
  return `<nav class="tabs" role="tablist" aria-label="Växtlistor">${tab("home","Samling",mine)}${tab("sale","Till salu",sale)}${tab("stats","Översikt",null)}</nav>`;
}
/* Small status row in the plant view header: for sale (with price) or sold */
function saleChipHtml(p){
  if(isForSale(p))
    return `<div class="head-sale"><span class="chip sale">Till salu${p.sale.price!=null?" · "+kr(p.sale.price):""}</span><button class="link-btn" onclick="openSaleDialog('${p.id}')">Ändra</button></div>`;
  if(p.left)
    return `<div class="head-sale"><span class="chip sold">${LEFT_REASONS[p.left.reason].done} ${escapeHtml(shortDate(p.left.date))}</span><button class="link-btn" onclick="openLeftDialog('${p.id}')">Ändra</button><button class="link-btn" onclick="bringBack('${p.id}')">Ångra</button></div>${p.left.note?`<p class="left-note">${escapeHtml(p.left.note)}</p>`:""}`;
  if(isSold(p))
    return `<div class="head-sale"><span class="chip sold">Såld ${escapeHtml(shortDate(p.sale.soldDate))}${p.sale.soldPrice!=null?" · "+kr(p.sale.soldPrice):""}</span><button class="link-btn" onclick="unsell('${p.id}')">Ångra</button></div>`;
  return "";
}
/* A card that could be the ad itself: the photo with the name and the price on it, then the note */
function saleCard(p){
  const s=p.sale,photos=plantPhotos(p),latest=mainPhotos(p).pop();
  const pic=latest
    ? `<img src="${imgSrc(latest)}" data-pid="${latest.id}" alt="" loading="lazy">`
    : `<div class="fallback">${groupOf(p)==="other"?sproutmark():leafmark()}</div>`;
  const days=s.since?daysBetween(s.since,today()):0;
  const meta=days<=0?"Utlagd idag":`${plural(days,"dag","dagar")} till salu`;
  return `<article class="sale-card">
    <a class="sale-photo" href="#/p/${encodeURIComponent(p.id)}" onclick="go('${p.id}');return false">${pic}
      <span class="sale-over"><h2 class="display sale-name${p.name.length>18?" long":""}">${escapeHtml(p.name)}</h2><span class="display sale-price${s.price!=null?"":" none"}">${s.price!=null?kr(s.price):"Pris ej satt"}</span></span></a>
    <div class="sale-body">
      ${s.note?`<p class="sale-note">${escapeHtml(s.note)}</p>`:""}
      <p class="sale-meta">${meta}, ${plural(photos.length,"bild","bilder")}</p>
      <div class="sale-actions">
        <button class="sale-btn solid" onclick="markSold('${p.id}')">Såld</button>
        <button class="sale-btn" onclick="openSaleDialog('${p.id}')">Ändra</button>
        <button class="sale-btn" onclick="shareAd('${p.id}')">Dela</button>
      </div>
    </div>
  </article>`;
}
function renderSale(root){
  const pool=scope();
  const list=pool.filter(isForSale).sort((a,b)=>(b.sale.since||"").localeCompare(a.sale.since||""));
  const sold=pool.filter(isSold).sort((a,b)=>(b.sale.soldDate||"").localeCompare(a.sale.soldDate||""));
  const total=list.length&&list.every(p=>p.sale.price!=null)?kr(list.reduce((n,p)=>n+p.sale.price,0)):"";
  const body=list.length
    ? `<div class="sale-list">${list.map(saleCard).join("")}</div>${list.length>1?`<button class="compare-btn wide" onclick="shareForSale(this)">${ic("share")}Dela alla i en bild</button>`:""}`
    : `<section class="sale-empty"><strong>Inget är till salu just nu.</strong>Öppna en växt, tryck på Mer och välj Sätt till salu, eller använd knappen nedan. Då dyker den upp här.</section>`;
  let soldSec="";
  if(sold.length){
    const got=sold.filter(p=>p.sale.soldPrice!=null).reduce((n,p)=>n+p.sale.soldPrice,0);
    const rows=sold.map(p=>`<li class="sold-row">${plantRow(p,goneText(p))}${careFacts(p).length?`<button class="icon-btn" aria-label="Dela skötselkort för ${escapeHtml(p.name)}" onclick="shareCareCard(this,'${p.id}')">${ic("share")}</button>`:""}<button class="link-btn" onclick="unsell('${p.id}')">Ångra</button></li>`).join("");
    soldSec=`<details class="fold sec" ${ui.open.sold?"open":""} ontoggle="ui.open.sold=this.open">
      <summary><h2 class="display">Sålda</h2><span class="sum-right"><span class="count">${sold.length}</span>${ICONS.chev}</span></summary>
      <div class="fold-body">${got?`<p class="sec-sub" style="margin-top:0">Sålt för ${kr(got)}</p>`:""}<ul class="sold-list">${rows}</ul></div>
    </details>`;
  }
  root.innerHTML=`${mastHtml("Till salu",total?`${total} för ${list.length===1?"en växt":`${list.length} växter`}`:"")}
  ${tabsHtml("sale")}
  ${body}
  ${soldSec}`;
}
let saleTarget=null;
function openSaleDialog(id){
  let p=null;
  if(id){p=plantById(id)||null;if(!p)return}
  const wrap=$("salePickWrap");
  if(p){
    wrap.style.display="none";
  }else{
    const cands=scope().filter(x=>!x.sale&&!x.left);
    if(!cands.length){toast("Alla växter är redan till salu eller sålda");return}
    $("salePick").innerHTML=cands.map(x=>`<option value="${x.id}">${escapeHtml(x.name)}</option>`).join("");
    wrap.style.display="";
  }
  saleTarget=p?p.id:null;
  const editing=!!(p&&isForSale(p));
  $("saleTitle").textContent=editing?"Ändra försäljning":"Sätt till salu";
  sheetFor("saleDialog",p);
  $("saleIntro").textContent=p?"Växten visas under fliken Till salu.":"Välj vilken växt du vill sälja.";
  const s=editing?p.sale:null;
  $("salePrice").value=s&&s.price!=null?s.price:"";
  $("saleNote").value=s?(s.note||""):"";
  $("saleSave").textContent=editing?"Spara":"Sätt till salu";
  $("saleRemove").style.display=editing?"":"none";
  $("saleDialog").showModal();
  setTimeout(()=>$("salePrice").focus(),50);
}
async function saveSale(){
  const p=plantById(saleTarget||$("salePick").value);
  if(!p)return;
  const raw=$("salePrice").value.trim();
  let price=raw===""?null:Math.round(Number(raw));
  if(price!==null&&(!isFinite(price)||price<0))price=null;
  const prev=isForSale(p)?p.sale:null;
  p.sale={price,note:$("saleNote").value.trim(),since:prev&&prev.since?prev.since:today(),sold:false};
  await put(p);
  $("saleDialog").close();
  render();
  toast(prev?"Försäljningen uppdaterades":"Tillagd under Till salu");
}
async function removeSale(){
  const p=plantById(saleTarget);
  if(!p)return;
  delete p.sale;
  await put(p);
  $("saleDialog").close();
  render();
  toast("Borttagen från Till salu");
}
async function markSold(id){
  const p=plantById(id);
  if(!p||!isForSale(p))return;
  const raw=await ask({title:`${p.name} såld?`,text:"Vad fick du betalt i kronor? Du kan lämna det tomt.",input:p.sale.price!=null?String(p.sale.price):"",numeric:true,ok:"Markera som såld"});
  if(raw===null)return;
  const n=Math.round(Number(String(raw).replace(/\s/g,"").replace(",",".")));
  const soldPrice=String(raw).trim()===""||!isFinite(n)||n<0?null:n;
  p.sale=Object.assign({},p.sale,{sold:true,soldDate:today(),soldPrice});
  await put(p);
  render();
  toast(`${p.name} markerades som såld`);
}
async function unsell(id){
  const p=plantById(id);
  if(!p||!isSold(p))return;
  p.sale=Object.assign({},p.sale,{sold:false});
  delete p.sale.soldDate;
  delete p.sale.soldPrice;
  await put(p);
  render();
  toast(`${p.name} är till salu igen`);
}
$("saleCancel").onclick=()=>$("saleDialog").close();
$("saleSave").onclick=saveSale;
$("saleRemove").onclick=removeSale;
["salePrice","saleNote"].forEach(x=>$(x).addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();saveSale()}}));

/* ───────── Share as an ad: photo and text for a marketplace or a message ───────── */
function adText(p){
  const latest=k=>{const a=metricPoints(p,k);return a.length?a[a.length-1].v:null};
  const facts=[],now=leavesNow(p),leaves=now&&now.n,height=latest("height"),pot=num(p.info&&p.info.kruka);
  if(leaves)facts.push(`${dec(leaves)} blad`);
  if(height)facts.push(`${dec(height)} cm hög`);
  if(pot)facts.push(`${dec(pot)} cm kruka`);
  const ci=cuttingInfo(p);
  if(ci&&!ci.potted&&ci.firstRootDay!==null)facts.push("rotad stickling");
  const sort=p.info&&p.info.sort;
  return [sort&&!p.name.toLowerCase().includes(sort.toLowerCase())?`${p.name}, ${sort}`:p.name,facts.length?cap(facts.join(", ")):"",
    p.sale&&p.sale.note||"",p.sale&&p.sale.price!=null?`Pris: ${kr(p.sale.price)}`:""].filter(Boolean).join("\n");
}
async function shareAd(id){
  const p=plantById(id);
  if(!p)return;
  const text=adText(p),photo=mainPhotos(p).pop();
  try{
    const b=photo?await imageBlob(photo.id):null;
    const data=b?{text,files:[new File([b],`${fileNameOf(p)}.jpg`,{type:b.type})]}:{text};
    if(navigator.share&&(!data.files||navigator.canShare&&navigator.canShare(data))){await navigator.share(data);return}
  }catch(e){if(e&&e.name==="AbortError")return}
  try{await navigator.clipboard.writeText(text);toast("Annonstexten är kopierad")}
  catch(e){toast("Kunde inte dela annonsen")}
}
