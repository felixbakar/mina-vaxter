/* ───────── Overview: key figures, two-week agenda, leaves per month, growth rate and economy ───────── */
const AGENDA_DAYS=14,RANK_ROWS=8;
function toggleOpen(key){ui.open[key]=!ui.open[key];render()}
function agendaItems(){
  const t=dayNum(today()),out=[];
  const add=(p,iso,type,cls)=>{
    const n=Math.max(t,dayNum(iso));
    if(n<=t+AGENDA_DAYS)out.push({n,p,type,cls});
  };
  scope().filter(p=>!isSold(p)).forEach(p=>{
    const snoozed=(s,iso)=>s&&s>today()&&s>iso?s:iso;
    const w=waterInfo(p);
    if(w)add(p,snoozed(p.water.snooze,w.dueDate),"Vattna","water");
    const f=feedInfo(p);
    if(f)add(p,snoozed(p.feed.snooze,f.due),"Ge näring","feed");
    const ci=cuttingInfo(p);
    if(ci&&!ci.potted&&ci.firstRootDay===null)add(p,snoozed(ci.snooze,plusDays(ci.startDate,rootWindow(ci.medium)[0])),"Titta efter rötter","root");
    if(p.remind!==false){
      const ds=(p.photos||[]).map(x=>x.date).filter(Boolean).sort();
      const base=ds.length?ds[ds.length-1]:p.createdAt;
      if(base)add(p,plusDays(base,REMIND_DAYS),"Ta ny bild","photo");
    }
    activeIssues(p).forEach(i=>{const d=issueInfo(i).due;if(d)add(p,snoozed(i.snooze,d),`Behandla mot ${lowerType(i)}`,"issue")});
    const l=leafForecast(p);
    if(l&&l.daysLeft>=0)add(p,l.date,"Nytt blad väntas","leaf");
  });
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
/* More than three plants with the same task on the same day become one row that can be opened */
function agendaRows(list){
  const types=new Map();
  list.forEach(i=>{if(!types.has(i.type))types.set(i.type,[]);types.get(i.type).push(i)});
  return [...types.values()].map(g=>g.length<4
    ?g.map(i=>`<li class="${i.cls}"><i></i><span>${escapeHtml(i.type)}</span>${plantLink(i.p)}</li>`).join("")
    :`<li class="${g[0].cls} many"><details><summary><i></i><span>${escapeHtml(g[0].type)}</span><b>${g.length} växter</b></summary><p>${g.map(i=>plantLink(i.p)).join(", ")}</p></details></li>`).join("");
}
function agendaHtml(){
  const items=agendaItems();
  if(!items.length)return `<p class="muted" style="margin:0">Inget planerat de närmaste två veckorna.</p>`;
  const days=new Map();
  items.forEach(i=>{if(!days.has(i.n))days.set(i.n,[]);days.get(i.n).push(i)});
  return `<div class="agenda">${[...days].map(([n,list])=>`<div class="ag-day"><h3>${dayLabel(n)}</h3><ul>${agendaRows(list)}</ul></div>`).join("")}</div>`;
}
function leafMonths(){
  const now=new Date(),out=[];
  for(let k=11;k>=0;k--){
    const d=new Date(now.getFullYear(),now.getMonth()-k,1);
    out.push({key:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`,m:d.getMonth(),n:0});
  }
  scope().forEach(p=>mainPhotos(p).forEach(x=>{
    if(!x.newLeaf)return;
    const o=out.find(q=>q.key===x.date.slice(0,7));
    if(o)o.n++;
  }));
  return out;
}
function monthBarsHtml(){
  const ms=leafMonths(),max=Math.max(1,...ms.map(x=>x.n)),sum=ms.reduce((a,b)=>a+b.n,0);
  if(!sum)return `<p class="muted" style="margin:0">Kryssa i "Ett nytt blad syns på bilden" när du lägger till bilder, så syns bladen här.</p>`;
  return `<div class="mbars" role="img" aria-label="${ms.map(x=>`${MON[x.m]}: ${x.n}`).join(", ")}">${ms.map(x=>`<div><b>${x.n||""}</b><i style="height:${x.n?Math.max(6,Math.round(x.n/max*92)):2}px"${x.n?"":' class="zero"'}></i><span>${MON[x.m]}</span></div>`).join("")}</div>`;
}
function rankingHtml(){
  const list=scope().filter(p=>!isSold(p)).map(p=>{
    const v=leafIntervalList(mainPhotos(p)).filter(x=>x>0);
    return v.length?{p,avg:Math.round(v.reduce((a,b)=>a+b,0)/v.length)}:null;
  }).filter(Boolean).sort((a,b)=>a.avg-b.avg);
  if(!list.length)return "";
  return `<section class="sec"><div class="sec-head"><h2 class="display">Snabbast</h2></div>
    <p class="sec-sub">Dagar mellan nya blad, i snitt per växt</p>
    ${(ui.open.rank?list:list.slice(0,RANK_ROWS)).map(x=>`<div class="fam-row">${plantLink(x.p)}<b>${plural(x.avg,"dag","dagar")}</b></div>`).join("")}
    ${list.length>RANK_ROWS?`<button class="link-btn" onclick="toggleOpen('rank')">${ui.open.rank?"Visa färre":`Visa alla ${list.length}`}</button>`:""}</section>`;
}
/* How quickly cuttings root in different media */
function rootingHtml(){
  const list=scope().map(p=>cuttingInfo(p)).filter(Boolean);
  if(!list.length)return "";
  const by=new Map();
  list.filter(c=>c.firstRootDay!==null).forEach(c=>{const k=c.medium||"Okänt medium";by.set(k,[...(by.get(k)||[]),c.firstRootDay])});
  const rows=[...by].map(([k,v])=>({k,n:v.length,avg:Math.round(v.reduce((a,b)=>a+b,0)/v.length)})).sort((a,b)=>a.avg-b.avg);
  const waiting=list.filter(c=>c.firstRootDay===null&&!c.potted).length;
  return `<section class="sec"><div class="sec-head"><h2 class="display">Rotning</h2></div>
    ${rows.length?'<p class="sec-sub">Dagar till första rötterna, i snitt per medium</p>':""}
    <dl class="facts">${rows.map(r=>`<div><dt>${escapeHtml(r.k)}, ${plural(r.n,"stickling","sticklingar")}</dt><dd>${plural(r.avg,"dag","dagar")}</dd></div>`).join("")}
      <div><dt>Väntar på rötter</dt><dd>${waiting}</dd></div></dl></section>`;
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
/* One shortcut per section, built from the headings that were actually rendered */
function paintShortcuts(root){
  const heads=[...root.querySelectorAll(".sec h2")];
  if(heads.length<4)return;
  const nav=document.createElement("nav");
  nav.className="filters shortcuts";
  nav.setAttribute("aria-label","Avsnitt");
  heads.forEach(h=>{
    const b=document.createElement("button");
    b.type="button";b.className="preset";b.textContent=h.textContent;
    /* Look the heading up again, because a section may have been redrawn since */
    b.onclick=()=>[...root.querySelectorAll(".sec h2")].find(x=>x.textContent===b.textContent).scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
    nav.append(b);
  });
  root.querySelector(".kpis").after(nav);
}
function renderStats(root){
  const pool=scope(),mine=pool.filter(p=>!isSold(p));
  const yearAgo=plusDays(today(),-365);
  let leafYear=0,photos=0;
  const gaps=[];
  mine.forEach(p=>{
    const ph=mainPhotos(p);
    photos+=ph.length;
    leafYear+=ph.filter(x=>x.newLeaf&&x.date>yearAgo).length;
    gaps.push(...leafIntervalList(ph).filter(v=>v>0));
  });
  const kpi=[[mine.length,mine.length===1?"växt":"växter"],[leafYear,`${leafYear===1?"nytt":"nya"} blad på ett år`],
    [photos,photos===1?"bild":"bilder"],[gaps.length?Math.round(gaps.reduce((a,b)=>a+b,0)/gaps.length):"–","dagar mellan blad"]];
  root.innerHTML=`<header class="mast">
    ${topRowHtml()}
    <h1 class="display one">Översikt</h1>
    <p>${GROUPS[activeGroup].name}</p>
  </header>
  ${tabsHtml("stats")}
  <div class="kpis">${kpi.map(k=>`<div><strong class="display">${k[0]}</strong><span>${k[1]}</span></div>`).join("")}</div>
  ${yearReviewHtml()}
  <section class="sec"><div class="sec-head"><h2 class="display">Kommande</h2><span class="count">två veckor</span></div>${agendaHtml()}</section>
  ${placesHtml()}
  <section class="sec"><div class="sec-head"><h2 class="display">Nya blad</h2><span class="count">per månad</span></div>${monthBarsHtml()}</section>
  ${compareGrowthHtml()}
  ${rankingHtml()}
  ${rootingHtml()}
  ${wishesHtml()}
  ${economyHtml()}
  ${recentHtml()}`;
  paintShortcuts(root);
}
