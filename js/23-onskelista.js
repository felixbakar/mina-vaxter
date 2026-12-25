/* ───────── Shared data outside the plants: fertilizer mix, soil mix, reminders, costs, sensor readings and wish list ─────────
   Stored in the META store and included in complete backups under "extras". */
let dose=null,wishes=[];
function normalizeDose(d){
  if(!isObject(d))return null;
  const ml=num(d.ml),liter=num(d.liter),part=num(d.part);
  return ml>0&&ml<=100&&liter>0&&liter<=100?{ml,liter,part:[1,.5,.25].includes(part)?part:1}:null;
}
function safeLink(v){
  try{const u=new URL(textOf(v).trim());return u.protocol==="https:"||u.protocol==="http:"?u.href:""}catch(e){return ""}
}
function normalizeWishes(list){
  return objectsOf(list).slice(0,300).map(w=>{
    const price=num(w.price);
    return {id:goodId(w.id)?w.id:uid(),name:textOf(w.name).trim().slice(0,60)||"Namnlös",price:price>=0?price:null,
      link:safeLink(w.link),note:textOf(w.note).slice(0,300),group:w.group==="other"?"other":"monstera",added:goodDate(w.added)?w.added:today()};
  });
}
async function loadExtras(){
  dose=normalizeDose(await metaGet("dose"));
  wishes=normalizeWishes(await metaGet("wishes"));
  mix=normalizeMix(await metaGet("mix"));
  chores=normalizeChores(await metaGet("chores"));
  costs=normalizeCosts(await metaGet("costs"));
  climate=normalizeClimate(await metaGet("climate"));
}
/* Wishes, reminders and costs from the file are added to those in the app, and an existing fertilizer or soil mix is kept */
async function mergeExtras(x){
  if(!isObject(x))return;
  const add=normalizeWishes(x.wishes).filter(w=>!wishes.some(q=>q.id===w.id));
  if(add.length)await saveWishes([...wishes,...add]);
  const more=normalizeChores(x.chores).filter(c=>!chores.some(q=>q.id===c.id));
  if(more.length)await saveChores([...chores,...more]);
  const paid=normalizeCosts(x.costs).filter(c=>!costs.some(q=>q.id===c.id));
  if(paid.length)await saveCosts([...costs,...paid]);
  const days=normalizeClimate(x.climate);
  if(days.length)await saveClimate(withClimate(days,climate));   /* what is in the app already wins */
  const d=normalizeDose(x.dose);
  if(d&&!dose){dose=d;await metaPut("dose",d)}
  const m=normalizeMix(x.mix);
  if(m&&!mix){mix=m;await metaPut("mix",m)}
}

/* ── Fertilizer mix ── */
function doseText(d=dose){
  if(!d)return "";
  return `${dec(d.ml*d.liter*d.part,2)} ml i ${dec(d.liter,2)} liter vatten`;
}
function readDose(){
  return normalizeDose({ml:$("doseMl").value,liter:$("doseLiter").value,part:($("dosePart").querySelector(".on")||{dataset:{}}).dataset.part});
}
function paintDose(part){
  $("dosePart").innerHTML=[[1,"Hel dos"],[.5,"Halv dos"],[.25,"En fjärdedel"]].map(([v,l])=>`<button type="button" class="preset${v===part?" on":""}" aria-pressed="${v===part}" data-part="${v}">${l}</button>`).join("");
  const d=readDose();
  $("doseResult").textContent=d?`Blanda ${doseText(d)}.`:"Fyll i dosen från flaskan och hur mycket vatten du blandar.";
}
function openDose(){
  $("doseMl").value=dose?dose.ml:"";
  $("doseLiter").value=dose?dose.liter:"";
  paintDose(dose?dose.part:1);
}
async function saveDose(){
  const d=readDose();
  if(JSON.stringify(d)===JSON.stringify(dose))return;
  dose=d;
  await metaPut("dose",d);
}
["doseMl","doseLiter"].forEach(id=>$(id).addEventListener("input",()=>paintDose(Number($("dosePart").querySelector(".on").dataset.part))));
$("dosePart").addEventListener("click",e=>{const b=e.target.closest(".preset");if(b)paintDose(Number(b.dataset.part))});
/* The mix is shared by all plants, so it is saved however the dialog is closed */
$("feedDialog").addEventListener("close",()=>saveDose().then(render));

/* ── Wish list ── */
async function saveWishes(list){
  wishes=list;
  await metaPut("wishes",list);
}
function wishesHtml(){
  const list=wishes.filter(w=>w.group===activeGroup),sum=list.reduce((s,w)=>s+(w.price||0),0);
  return `<section class="sec" id="wishes"><div class="sec-head"><h2 class="display">Önskelista</h2>${sum?`<span class="count">${kr(sum)}</span>`:""}</div>
    ${list.length?`<div class="places">${list.map(w=>`<article class="place wish"><div class="place-head"><div><h3>${escapeHtml(w.name)}</h3>${w.note?`<p>${escapeHtml(w.note)}</p>`:""}</div>${w.price!==null?`<strong class="display">${kr(w.price)}</strong>`:""}</div>
      <div class="due-btns"><button class="due-btn" onclick="buyWish('${w.id}')">Köpt</button><button class="due-btn ghost" onclick="openWishDialog('${w.id}')">Ändra</button>${w.link?`<a class="due-btn ghost" href="${escapeHtml(w.link)}" target="_blank" rel="noopener noreferrer">Öppna länk</a>`:""}</div></article>`).join("")}</div>`:""}${list.length?"":'<p class="muted" style="margin:0 0 14px">Samla växter du vill ha. När du köper en blir den en egen växt med pris och datum.</p>'}
    <button class="compare-btn info-btn" onclick="openWishDialog()">Lägg till önskan</button></section>`;
}
let wishTarget=null;
function openWishDialog(id=null){
  const w=id?wishes.find(x=>x.id===id):null;
  wishTarget=w?id:null;
  $("wishTitle").textContent=w?"Ändra önskan":"Ny önskan";
  ["name","price","link","note"].forEach(k=>{$("wish_"+k).value=w&&w[k]!==null?w[k]:""});
  $("wishDelete").style.display=w?"":"none";
  $("wishDialog").showModal();
}
async function saveWish(){
  const v={};
  ["name","price","link","note"].forEach(k=>{v[k]=$("wish_"+k).value.trim()});
  if(!v.name){toast("Skriv vad du önskar dig");return}
  if(v.price&&!(num(v.price)>=0)){toast("Priset kan inte vara negativt");return}
  if(v.link&&!/^https?:\/\//i.test(v.link))v.link="https://"+v.link;
  if(v.link&&!safeLink(v.link)){toast("Länken går inte att använda");return}
  const old=wishes.find(w=>w.id===wishTarget);
  const next=normalizeWishes([Object.assign({},old||{id:uid(),group:activeGroup,added:today()},v)])[0];
  await saveWishes(old?wishes.map(w=>w===old?next:w):[...wishes,next]);
  $("wishDialog").close();
  render();
  toast(old?"Önskan ändrades":"Önskan lades till");
}
async function deleteWish(){
  const w=wishes.find(x=>x.id===wishTarget);
  if(!w)return;
  await saveWishes(wishes.filter(x=>x!==w));
  $("wishDialog").close();
  render();
  toast("Önskan togs bort",{label:"Ångra",run:async()=>{await saveWishes([...wishes,w]);render();toast("Önskan är tillbaka")}});
}
/* Turns a wish into a plant with purchase date and price */
async function buyWish(id){
  const w=wishes.find(x=>x.id===id);
  if(!w)return;
  const p={id:uid(),name:w.name,createdAt:today(),photos:[],documents:[],group:w.group,info:{kopt:today()}};
  if(w.price!==null)p.info.pris=String(w.price);
  if(w.note)p.info.not=w.note;
  await put(p);
  plants.push(p);
  await saveWishes(wishes.filter(x=>x!==w));
  go(p.id);
  toast(`${w.name} är nu en av dina växter`,{label:"Ångra",run:async()=>{
    await remove(p.id);
    plants=plants.filter(x=>x.id!==p.id);
    await saveWishes([...wishes,w]);
    ui.part="alla";go("stats");
    toast("Önskan är tillbaka");
  }});
}
$("wishSave").onclick=saveWish;
$("wishDelete").onclick=deleteWish;
$("wishCancel").onclick=()=>$("wishDialog").close();
