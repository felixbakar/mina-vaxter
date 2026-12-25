/* ───────── Economy ─────────
   What the plants have cost and brought in, for all time or one year. Purchase prices come from the plant cards and
   income from the sales. Soil, pots, lamps and the like are kept in the META store under "costs", and in complete
   backups: {id, name, amount, date, group}. */
let costs=[];
const COSTS_MAX=2000,COSTS_SHOWN=4,MOTHERS_SHOWN=3;
const COST_NAMES=["Jord","Krukor","Näring","Lampa","Stöd","Frakt"];
function normalizeCosts(list){
  return objectsOf(list).slice(0,COSTS_MAX).map(c=>{
    const amount=num(c.amount);
    return {id:goodId(c.id)?c.id:uid(),name:textOf(c.name).trim().slice(0,60)||"Utgift",amount:amount>=0&&amount<1e7?amount:0,
      date:goodDate(c.date)?c.date:today(),group:c.group==="other"?"other":"monstera"};
  });
}
function saveCosts(list){return saveShared("costs",list)}
share("costs",{get:()=>costs,set:v=>{costs=v},clean:normalizeCosts,merge:addMissing});
/* Every amount with its date, so that a year can be picked out: {kind, date, amount} */
function moneyMoves(){
  const out=[];
  scope().forEach(p=>{
    const paid=num(p.info&&p.info.pris);
    if(paid>0)out.push({kind:"plants",date:homeSince(p),amount:paid});
    if(isSold(p)&&p.sale.soldPrice>0)out.push({kind:"sold",date:p.sale.soldDate,amount:p.sale.soldPrice});
  });
  costs.filter(c=>c.group===activeGroup).forEach(c=>out.push({kind:"other",date:c.date,amount:c.amount}));
  return out;
}
/* The plants whose cuttings have sold for the most */
function bestMothersHtml(pool){
  const mothers=new Set(pool.map(p=>p.parentId).filter(Boolean));
  const list=pool.filter(p=>mothers.has(p.id)).map(p=>({p,...soldOffspring(p)})).filter(x=>x.sum>0).sort((a,b)=>b.sum-a.sum).slice(0,MOTHERS_SHOWN);
  return list.length?`<h3 class="sub-h display">Moderväxter</h3><div class="rank">${list.map(x=>plantRow(x.p,plural(x.n,"såld stickling","sålda sticklingar"),kr(x.sum))).join("")}</div>`:"";
}
function economyHtml(){
  const moves=moneyMoves(),years=[...new Set(moves.map(m=>m.date.slice(0,4)))].sort().reverse(),pool=scope();
  const year=years.length>1&&years.includes(ui.moneyYear)?ui.moneyYear:"",of=kind=>moves.filter(m=>m.kind===kind&&m.date.startsWith(year)).reduce((s,m)=>s+m.amount,0);
  const plantCost=of("plants"),other=of("other"),sold=of("sold"),net=sold-plantCost-other,ask=year?0:pool.filter(isForSale).reduce((s,p)=>s+(p.sale.price||0),0);
  const mine=costs.filter(c=>c.group===activeGroup&&c.date.startsWith(year)).sort(latestFirst),open=!!ui.open.costs;
  const row=(label,n)=>`<div><dt>${label}</dt><dd>${n<0?"−":""}${kr(Math.abs(n))}</dd></div>`;
  return `<section class="sec" id="economy"><div class="sec-head"><h2 class="display">Ekonomi</h2></div>
    ${years.length>1?`<div class="metric-row" role="group" aria-label="Välj år">${["",...years].map(y=>`<button class="preset${y===year?" on":""}" aria-pressed="${y===year}" onclick="ui.moneyYear='${y}';repaintEconomy()">${y||"Totalt"}</button>`).join("")}</div>`:""}
    ${moves.length||ask?`<dl class="facts">${row("Inköpta växter",plantCost)}${other?row("Jord, krukor och annat",other):""}${row("Sålda växter",sold)}${ask?row("Till salu just nu",ask):""}${row(other?"Sålt minus utgifter":"Sålt minus inköpt",net)}</dl>`
      :'<p class="muted" style="margin:0">Här räknas det du köper och säljer. Inköpspris fyller du i på växtkortet.</p>'}
    ${mine.length?`<h3 class="sub-h display">Utgifter</h3><ul class="cost-list">${(open?mine:mine.slice(0,COSTS_SHOWN)).map(c=>`<li><button onclick="openCostDialog('${c.id}')"><span><b>${escapeHtml(c.name)}</b><time>${shortDate(c.date)}</time></span><strong>${kr(c.amount)}</strong></button></li>`).join("")}</ul>
      ${mine.length>COSTS_SHOWN?`<button class="link-btn" onclick="ui.open.costs=!ui.open.costs;repaintEconomy()">${open?"Visa färre":`Visa alla ${mine.length}`}</button>`:""}`:""}
    <button class="compare-btn wide" onclick="openCostDialog()">Lägg till utgift</button>
    ${year?"":bestMothersHtml(pool)}</section>`;
}
function repaintEconomy(){
  const el=$("economy");
  if(el)el.outerHTML=economyHtml();
}

/* ── The form ── */
let costTarget=null;
function paintCostNames(){
  const name=$("costName").value.trim();
  $("costNames").innerHTML=COST_NAMES.map(x=>`<button type="button" class="preset${x===name?" on":""}" aria-pressed="${x===name}">${x}</button>`).join("");
}
function openCostDialog(id=null){
  const c=id?costs.find(x=>x.id===id):null;
  costTarget=c?id:null;
  $("costTitle").textContent=c?"Ändra utgift":"Ny utgift";
  $("costName").value=c?c.name:"";
  $("costAmount").value=c?c.amount:"";
  $("costDate").max=today();
  $("costDate").value=c?c.date:today();
  $("costDelete").hidden=!c;
  paintCostNames();
  $("costDialog").showModal();
}
async function saveCost(){
  const name=$("costName").value.trim(),amount=num($("costAmount").value),old=costs.find(c=>c.id===costTarget);
  if(!name){toast("Skriv vad du har köpt");return}
  if(!(amount>0)||amount>=1e7){toast("Skriv vad det kostade");return}
  if(!old&&costs.length>=COSTS_MAX){toast("Det finns inte plats för fler utgifter");return}
  const c=normalizeCosts([Object.assign({id:uid(),group:activeGroup},old,{name,amount,date:pastDate($("costDate").value)})])[0];
  await saveCosts(old?costs.map(x=>x===old?c:x):[...costs,c]);
  $("costDialog").close();
  render();
  toast(old?"Utgiften ändrades":"Utgiften lades till");
}
async function deleteCost(){
  const c=costs.find(x=>x.id===costTarget);
  if(!c)return;
  await saveCosts(costs.filter(x=>x!==c));
  $("costDialog").close();
  render();
  toast("Utgiften togs bort",{label:"Ångra",run:async()=>{await saveCosts([...costs,c]);render();toast("Utgiften är tillbaka")}});
}
$("costNames").addEventListener("click",e=>{const b=e.target.closest(".preset");if(b){$("costName").value=b.textContent;paintCostNames()}});
$("costName").addEventListener("input",paintCostNames);
$("costSave").onclick=saveCost;
$("costDelete").onclick=deleteCost;
$("costCancel").onclick=()=>$("costDialog").close();
