/* ───────── Rooting guide: when do the roots appear? ───────── */
/* Typical number of days until the first roots are visible. These are rules of thumb, not measurements. */
const ROOT_WINDOWS={"Vatten":[14,28],"Sphagnum":[14,28],"Perlit":[14,28],"Perlite":[14,28],"LECA":[14,28],"Jord":[21,42],"Annat":[14,35]};
const SPEED_LABEL={snabb:"Snabb",normal:"Normal",segare:"Segare"};
const SPEED_TXT={snabb:"snabbt",normal:"normalt tempo",segare:"lite segare än vanligt"};
const SNOOZE_DAYS=5;
function rootWindow(medium){return ROOT_WINDOWS[medium]||ROOT_WINDOWS.Annat}
function rootWeeks(w){return `${w[0]/7}–${w[1]/7} veckor`}
function rootSpeed(days,w){return days<w[0]?"snabb":days<=w[1]?"normal":"segare"}
function cap(s){return s.charAt(0).toUpperCase()+s.slice(1)}
function plusDays(iso,n){
  const d=new Date(iso+"T12:00:00");
  d.setDate(d.getDate()+n);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
/* Average for the user's other cuttings that have rooted */
function rootStats(exceptId){
  const v=[];
  scope().forEach(q=>{
    if(q.id===exceptId)return;
    const c=cuttingInfo(q);
    if(c&&c.firstRootDay!==null)v.push(c.firstRootDay);
  });
  return v.length?{n:v.length,avg:Math.round(v.reduce((a,b)=>a+b,0)/v.length)}:null;
}
/* Reminder: a cutting has reached the start of its rooting window and no roots have been recorded */
function rootDue(p){
  if(isSold(p))return null;
  const ci=cuttingInfo(p);
  if(!ci||ci.potted||ci.firstRootDay!==null)return null;
  const w=rootWindow(ci.medium);
  if(ci.days<w[0])return null;
  if(ci.snooze&&ci.snooze>today())return null;
  return {days:ci.days,w,medium:ci.medium};
}
function rootDueRow(p,i){
  const med=i.medium?` i ${escapeHtml(i.medium.toLowerCase())}`:"";
  return `<div class="due-row"><div><strong>Titta efter rötter på ${escapeHtml(p.name)}</strong><span>Dag ${i.days}${med}. Rötter brukar komma efter ${rootWeeks(i.w)}</span></div><div class="due-btns"><button class="due-btn" onclick="markRoots('${p.id}')">Rötter finns</button><button class="due-btn ghost" onclick="snoozeRoots('${p.id}')">Inte än</button></div></div>`;
}
async function markRoots(id){
  const p=plants.find(x=>x.id===id);
  if(!p||!p.cutting)return;
  p.cutting.firstRoots=today();
  p.cutting.rootsSnooze=null;
  await put(p);
  render();
  const ci=cuttingInfo(p);
  toast(`Första rötterna efter ${plural(ci.firstRootDay,"dag","dagar")}. ${cap(SPEED_TXT[rootSpeed(ci.firstRootDay,rootWindow(ci.medium))])}.`);
}
async function undoRoots(id){
  const p=plants.find(x=>x.id===id);
  if(!p||!p.cutting)return;
  p.cutting.firstRoots=null;
  await put(p);
  render();
  toast("Första rötterna borttaget");
}
async function snoozeRoots(id){
  const p=plants.find(x=>x.id===id);
  if(!p||!p.cutting)return;
  p.cutting.rootsSnooze=plusDays(today(),SNOOZE_DAYS);
  await put(p);
  render();
  toast(`Vi frågar igen om ${SNOOZE_DAYS} dagar`);
}
function rootGuideHtml(p){
  const ci=cuttingInfo(p);
  if(!ci)return "";
  const w=rootWindow(ci.medium),lo=w[0],hi=w[1];
  const st=rootStats(p.id);
  const rd=ci.firstRootDay,pd=ci.rootingDays;
  const T=Math.max(Math.ceil(hi*1.5/7)*7,Math.ceil((Math.max(ci.days,rd||0,pd||0,st?st.avg:0)+7)/7)*7);
  const pos=d=>Math.max(3,Math.min(97,d/T*100));
  const zone=(cls,label,a,b)=>`<div class="rg-zone ${cls}" style="width:${(b-a)/T*100}%"><span>${label}</span></div>`;
  const zoneBar=(cls,a,b)=>`<div class="rg-zone ${cls}" style="width:${(b-a)/T*100}%"></div>`;
  const waiting=rd===null&&!ci.potted;
  const marks=[];
  if(st)marks.push(`<i class="rg-avg" style="left:${pos(st.avg)}%"></i>`);
  if(waiting)marks.push(`<i class="rg-mk today" style="left:${pos(ci.days)}%"></i>`);
  if(rd!==null)marks.push(`<i class="rg-mk roots" style="left:${pos(rd)}%"></i>`);
  if(ci.potted)marks.push(`<i class="rg-mk potted" style="left:${pos(pd)}%"></i>`);
  const leg=[];
  if(waiting)leg.push(`<span class="today"><i></i>Idag, dag ${ci.days}</span>`);
  if(rd!==null)leg.push(`<span class="roots"><i></i>Rötter, dag ${rd}</span>`);
  if(ci.potted)leg.push(`<span class="potted"><i></i>Planterad, dag ${pd}</span>`);
  if(st)leg.push(`<span class="avg"><i></i>Ditt snitt, dag ${st.avg}</span>`);
  let ticks="";
  for(let d=0;d<=T;d+=14)ticks+=`<span style="left:${d/T*100}%">${d}</span>`;
  const inMed=ci.medium?` i ${escapeHtml(ci.medium.toLowerCase())}`:"";
  const explicit=!!(p.cutting&&p.cutting.firstRoots);
  const editLink=`<button class="link-btn" onclick="openCuttingDialog('${p.id}')">Ändra datum</button>`;
  let body="";
  if(rd!==null){
    const sp=rootSpeed(rd,w);
    let line=`Första rötterna efter ${plural(rd,"dag","dagar")}. Vanligt är ${lo}–${hi} dagar${inMed}.`;
    if(st){
      const diff=rd-st.avg;
      const rel=Math.abs(diff)<=2?"Ungefär som ditt snitt.":`${plural(Math.abs(diff),"dag","dagar")} ${diff<0?"snabbare":"segare"} än ditt snitt.`;
      line+=` Dina andra sticklingar: ${st.avg} dagar i snitt (${st.n} st). ${rel}`;
    }
    const tip=(!ci.potted&&ci.medium!=="Jord")?`<p class="rg-note">Plantera när rötterna är ungefär 5–10 cm långa.</p>`:"";
    body=`<div class="rg-verdict"><strong class="display">${SPEED_LABEL[sp]}</strong></div>
      <p class="rg-note">${line}</p>${tip}
      ${ci.potted?`<p class="rg-note">Planterad efter ${plural(pd,"dag","dagar")}.</p>`:""}
      <div class="rg-actions">${editLink}${explicit?`<button class="link-btn danger" onclick="undoRoots('${p.id}')">Ångra</button>`:""}</div>`;
  }else if(ci.potted){
    body=`<p class="rg-note">Planterad efter ${plural(pd,"dag","dagar")}. Ingen första rotdag är noterad.</p>
      <div class="rg-actions">${editLink}</div>`;
  }else{
    const hint=ci.days<lo?`Titta efter rötter från dag ${lo}.`
      :ci.days<=hi?`Nu är det dags att titta efter rötter.`
      :`Det har gått ${ci.days} dagar, längre än vanligt. Kolla att noden ligger i mediet och att det är ljust och varmt.`;
    body=`<p class="rg-note">${hint}</p>
      <button class="rg-main" onclick="markRoots('${p.id}')">Rötterna har kommit</button>
      <div class="rg-actions">${editLink}</div>`;
  }
  const aria=`Tidslinje i dagar sedan start. Snabbt före dag ${lo}, normalt dag ${lo} till ${hi}, segare efter dag ${hi}. `+(rd!==null?`Första rötterna dag ${rd}.`:`Idag är det dag ${ci.days}.`);
  return `<section class="sec" id="rootGuide">
    <div class="sec-head"><h2 class="display">Rotning</h2><span class="count">${ci.potted?"Planterad":"Dag "+ci.days}</span></div>
    <p class="sec-sub">Rötter brukar synas efter ${rootWeeks(w)}${inMed}. Det är riktvärden.</p>
    <div class="rg" role="img" aria-label="${aria}">
      <div class="rg-labels">${zone("fast","Snabb",0,lo)}${zone("norm","Normal",lo,hi)}${zone("slow","Segare",hi,T)}</div>
      <div class="rg-bar">
        <div class="rg-track">${zoneBar("fast",0,lo)}${zoneBar("norm",lo,hi)}${zoneBar("slow",hi,T)}</div>
        <div class="rg-marks">${marks.join("")}</div>
      </div>
    </div>
    <div class="rg-scale" aria-hidden="true">${ticks}</div>
    <div class="rg-legend">${leg.join("")}</div>
    ${body}
  </section>`;
}

/* ───────── Family and cuttings: links and text ───────── */
function plantLink(pl){
  return `<button class="lnk" onclick="openPlant('${pl.id}')">${escapeHtml(pl.name)}</button>`;
}
function lineageHtml(p){
  const par=parentOf(p),kids=childrenOf(p.id),ci=cuttingInfo(p);
  const lines=[];
  if(ci){
    let t="Stickling"+(par?" av "+plantLink(par):"");
    if(ci.potted)t+=`, planterad efter ${ci.rootingDays} dagar`;
    else{
      t+=`, dag ${ci.days}`+(ci.medium?` i ${escapeHtml(ci.medium.toLowerCase())}`:"");
      if(ci.roots!==null)t+=`, ${plural(ci.roots,"rot","rötter")}`;
    }
    lines.push(t);
  }else if(par){
    lines.push("Från "+plantLink(par));
  }
  if(kids.length)lines.push(`${plural(kids.length,"stickling","sticklingar")}: ${kids.map(plantLink).join(", ")}`);
  return lines.map(l=>`<span>${l}</span>`).join("");
}

