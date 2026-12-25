/* ───────── Overview: key figures, two-week agenda, leaves per month, growth rate and economy ───────── */
const AGENDA_DAYS=14,RANK_ROWS=8;
function toggleOpen(key){ui.open[key]=!ui.open[key];render()}
function agendaItems(){
  const t=dayNum(today()),out=[];
  const add=(p,iso,type,cls)=>{
    const n=Math.max(t,dayNum(iso));
    if(n<=t+AGENDA_DAYS)out.push({n,p,type,cls});
  };
  scope().filter(p=>!isGone(p)).forEach(p=>{
    const snoozed=(s,iso)=>s&&s>today()&&s>iso?s:iso;
    const w=waterInfo(p);
    if(w)add(p,snoozed(p.water.snooze,w.dueDate),"Vattna","water");
    const f=feedInfo(p);
    if(f)add(p,snoozed(p.feed.snooze,f.due),"Ge näring","feed");
    const r=repotInfo(p);
    if(r)add(p,snoozed(p.repot.snooze,r.due),"Planta om","repot");
    const ch=changeInfo(p);
    if(ch)add(p,snoozed(p.cutting.change.snooze,ch.due),"Byt vatten","change");
    const ci=cuttingInfo(p);
    if(ci&&!ci.potted&&ci.firstRootDay===null)add(p,snoozed(ci.snooze,plusDays(ci.startDate,rootWindow(ci.medium)[0])),"Titta efter rötter","root");
    if(p.remind!==false){
      const base=lastPhotoDay(p)||p.createdAt;
      if(base)add(p,plusDays(base,remindDays(p)),"Ta ny bild","photo");
    }
    activeIssues(p).forEach(i=>{const d=issueInfo(i).due;if(d)add(p,snoozed(i.snooze,d),`Behandla mot ${lowerType(i)}`,"issue")});
    const l=leafForecast(p);
    if(l&&l.daysLeft>=0)add(p,l.date,"Nytt blad väntas","leaf");
  });
  activeChores().forEach(({c,p,day})=>add(p,day,c.name,"chore"));
  return out.sort((a,b)=>a.n-b.n||a.type.localeCompare(b.type,"sv"));
}
function dayLabel(n){
  const t=dayNum(today());
  if(n===t)return "Idag";
  if(n===t+1)return "Imorgon";
  if(n===t-1)return "Igår";
  const iso=numIso(n);
  return `${cap(WEEKDAYS[new Date(n*864e5).getUTCDay()])} ${dm(iso)}`;
}
/* One row per plant and day. A task that more than three plants share becomes a single row that can be opened. */
function agendaRows(list,day){
  const types=new Map(),plantsToday=new Map();
  list.forEach(i=>{if(!types.has(i.type))types.set(i.type,[]);types.get(i.type).push(i)});
  const many=[...types.values()].filter(g=>g.length>3);
  list.filter(i=>types.get(i.type).length<4).forEach(i=>{if(!plantsToday.has(i.p))plantsToday.set(i.p,[]);plantsToday.get(i.p).push(i.type)});
  const label=i=>i?"":day;   /* the day is written once, on its first row */
  return [...plantsToday].map(([p,t],i)=>`<li>${plantRow(p,sentence(t),label(i))}</li>`).join("")+
    many.map((g,i)=>`<li class="many"><details><summary><span class="prow-pic stack">${g.slice(0,3).map(i=>plantPic(i.p)).join("")}</span><span class="prow-text"><b>${g.length} växter</b><span>${escapeHtml(g[0].type)}</span></span><strong>${label(plantsToday.size+i)}</strong>${ICONS.chev}</summary><p>${g.map(i=>plantLink(i.p)).join(", ")}</p></details></li>`).join("");
}
/* Joins tasks into one sentence: "Vattna, ge näring" */
function sentence(list){return list.map((t,i)=>i?t.charAt(0).toLowerCase()+t.slice(1):t).join(", ")}
function agendaHtml(){
  const items=agendaItems();
  if(!items.length)return `<p class="muted" style="margin:0">Inget planerat de närmaste två veckorna.</p>`;
  const days=new Map();
  items.forEach(i=>{if(!days.has(i.n))days.set(i.n,[]);days.get(i.n).push(i)});
  return `<div class="agenda">${[...days].map(([n,list])=>`<ul class="ag-day" aria-label="${dayLabel(n)}">${agendaRows(list,dayLabel(n))}</ul>`).join("")}</div>`;
}
function leafMonths(){
  const now=new Date(),out=[];
  for(let k=11;k>=0;k--){
    const d=new Date(now.getFullYear(),now.getMonth()-k,1);
    out.push({key:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`,m:d.getMonth(),n:0});
  }
  scope().forEach(p=>plantPhotos(p).forEach(x=>{
    if(!x.newLeaf)return;
    const o=out.find(q=>q.key===x.date.slice(0,7));
    if(o)o.n++;
  }));
  return out;
}
/* Every new leaf is drawn as a leaf. With many plants the stacks would be too high, so then bars are used instead. */
const LEAF_STACK=6;
function monthBarsHtml(){
  const ms=leafMonths(),max=Math.max(1,...ms.map(x=>x.n));
  if(!ms.some(x=>x.n))return `<p>Markera "Nytt blad" när du lägger till bilder, så växer det blad här.</p>`;
  const col=x=>max<=LEAF_STACK?"<i></i>".repeat(x.n):`${x.n?`<b>${x.n}</b>`:""}<i class="bar" style="height:${Math.round(x.n/max*92)}px"></i>`;
  return `<div class="mbars"${max<=LEAF_STACK?` style="--max:${max}"`:""} role="img" aria-label="Nya blad per månad: ${ms.map(x=>`${MON[x.m]} ${x.n}`).join(", ")}">${ms.map(x=>`<div${max<=LEAF_STACK&&x.n?` style="--n:${x.n}"`:""}>${col(x)}<span>${MON[x.m]}</span></div>`).join("")}</div>`;
}
function rankingHtml(){
  const list=scope().filter(p=>!isGone(p)).map(p=>{
    const v=leafIntervalList(plantPhotos(p)).filter(x=>x>0);
    return v.length?{p,avg:Math.round(v.reduce((a,b)=>a+b,0)/v.length)}:null;
  }).filter(Boolean).sort((a,b)=>a.avg-b.avg);
  if(!list.length)return "";
  return `<section class="sec"><div class="sec-head"><h2 class="display">Snabbast</h2></div>
    <p class="sec-sub">Dagar mellan nya blad, i snitt per växt</p>
    <div class="rank">${(ui.open.rank?list:list.slice(0,RANK_ROWS)).map(x=>plantRow(x.p,"",plural(x.avg,"dag","dagar"))).join("")}</div>
    ${list.length>RANK_ROWS?`<button class="link-btn" onclick="toggleOpen('rank')">${ui.open.rank?"Visa färre":`Visa alla ${list.length}`}</button>`:""}</section>`;
}
/* How quickly cuttings root in different media */
function rootingHtml(){
  const cuttings=scope().filter(p=>cuttingInfo(p)),list=cuttings.map(p=>cuttingInfo(p)),lost=cuttings.filter(p=>p.left&&p.left.reason==="dead").length;
  if(!list.length)return "";
  const by=new Map();
  list.filter(c=>c.firstRootDay!==null).forEach(c=>{const k=c.medium||"Okänt medium";by.set(k,[...(by.get(k)||[]),c.firstRootDay])});
  const rows=[...by].map(([k,v])=>({k,n:v.length,avg:Math.round(v.reduce((a,b)=>a+b,0)/v.length)})).sort((a,b)=>a.avg-b.avg);
  return `<section class="sec"><div class="sec-head"><h2 class="display">Rotning</h2></div>
    ${rootingRows()}
    ${rows.length?'<p class="sec-sub">Dagar till första rötterna, i snitt per medium</p>':""}
    ${rows.length||lost?`<dl class="facts">${rows.map(r=>`<div><dt>${escapeHtml(r.k)}, ${plural(r.n,"stickling","sticklingar")}</dt><dd>${plural(r.avg,"dag","dagar")}</dd></div>`).join("")}${lost?`<div><dt>Klarade sig</dt><dd>${list.length-lost} av ${list.length}</dd></div>`:""}</dl>`:""}</section>`;
}
function economyHtml(){
  const pool=scope();
  const cost=pool.reduce((s,p)=>s+(num(p.info&&p.info.pris)||0),0);
  const sold=pool.filter(isSold).reduce((s,p)=>s+(p.sale.soldPrice||0),0);
  const ask=pool.filter(isForSale).reduce((s,p)=>s+(p.sale.price||0),0);
  if(!cost&&!sold&&!ask)return "";
  const net=sold-cost;
  return `<section class="sec"><div class="sec-head"><h2 class="display">Ekonomi</h2></div>
    <dl class="facts">
      <div><dt>Inköpta växter</dt><dd>${kr(cost)}</dd></div>
      <div><dt>Sålda växter</dt><dd>${kr(sold)}</dd></div>
      ${ask?`<div><dt>Till salu just nu</dt><dd>${kr(ask)}</dd></div>`:""}
      <div><dt>Sålt minus inköpt</dt><dd>${net<0?"−":""}${kr(Math.abs(net))}</dd></div>
    </dl>
    <p class="rg-note small">Inköpspris fyller du i under Växtkort på varje växt.</p></section>`;
}
/* How many plants there have been at each time, from the first to today */
function sizePoints(){
  const change=new Map(),add=(d,n)=>change.set(d,(change.get(d)||0)+n);
  scope().forEach(p=>{
    const from=homeSince(p),to=isSold(p)?p.sale.soldDate:p.left?p.left.date:null;
    if(from>today()||(to&&to<from))return;
    add(from,1);
    if(to&&to<=today())add(to,-1);
  });
  let n=0;
  const pts=[...change].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,d])=>({date,v:n+=d}));
  if(pts.length&&pts[pts.length-1].date<today())pts.push({date:today(),v:n});
  return pts;
}
const SIZE_CHANGES=4;
function sizeHtml(){
  const pts=sizePoints();
  if(pts.length<SIZE_CHANGES)return "";
  const now=scope().filter(p=>!isGone(p)).length,most=Math.max(...pts.map(q=>q.v));
  return `<section class="sec" id="size"><div class="sec-head"><h2 class="display">Antal växter</h2><span class="count">${now} nu</span></div>
    ${growthChart({label:"Antal växter",unit:"st",whole:true},pts,{steps:true})}${most>now?`<p class="rg-note">Som flest hade du ${most}.</p>`:""}</section>`;
}

/* The overview is divided into three parts, so that no page is several metres long */
const PARTS=[["plan","Planering"],["vaxt","Tillväxt"],["alla","Samlingen"]];
function shownPart(){return PARTS.some(x=>x[0]===ui.part)?ui.part:"plan"}
function showPart(id){ui.part=id;render()}
function leafYearHtml(){
  const mine=scope().filter(p=>!isGone(p)),yearAgo=plusDays(today(),-365);
  let leafYear=0,photos=0;
  const gaps=[];
  mine.forEach(p=>{
    const ph=plantPhotos(p);
    photos+=ph.length;
    leafYear+=ph.filter(x=>x.newLeaf&&x.date>yearAgo).length;
    gaps.push(...leafIntervalList(ph).filter(v=>v>0));
  });
  const facts=[[mine.length,mine.length===1?"växt":"växter"],[photos,photos===1?"bild":"bilder"]];
  if(gaps.length)facts.push([Math.round(gaps.reduce((a,b)=>a+b,0)/gaps.length),"dagar mellan blad"]);
  return `<section class="leaf-year"><h2><strong class="display">${leafYear}</strong> ${leafYear===1?"nytt":"nya"} blad på ett år</h2>
    ${monthBarsHtml()}
    <dl class="kpis">${facts.map(k=>`<div><dt>${k[1]}</dt><dd class="display">${k[0]}</dd></div>`).join("")}</dl></section>`;
}
function renderStats(root){
  const part=shownPart(),body={
    plan:()=>`<div class="cols"><section class="sec"><div class="sec-head"><h2 class="display">Kommande</h2><span class="count">två veckor</span></div>${agendaHtml()}</section>${choresHtml()}${calendarHtml()}${placesHtml()}</div>`,
    vaxt:()=>`${leafYearHtml()}<div class="cols">${compareGrowthHtml()}${sameAgeHtml()}${rankingHtml()}${insightsHtml()}${yearReviewHtml()}</div>`,
    alla:()=>`<div class="cols">${sizeHtml()}${rootingHtml()}${wishesHtml()}${economyHtml()}${formerHtml()}</div>`
  }[part]();
  root.innerHTML=`${mastHtml("Översikt")}
  ${tabsHtml("stats")}
  <nav class="parts" role="tablist" aria-label="Delar av översikten">${PARTS.map(([id,label])=>`<button class="display${id===part?" on":""}" role="tab" aria-selected="${id===part}" onclick="showPart('${id}')">${label}</button>`).join("")}</nav>
  <div class="part" role="tabpanel">${body}</div>`;
}
