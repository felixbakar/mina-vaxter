/* ───────── Growth: every leaf, next-leaf forecast and charts ───────── */
const METRICS=[
  {key:"height",label:"Höjd",unit:"cm",grow:true},
  {key:"leaves",label:"Antal blad",unit:"blad",grow:true,whole:true},
  {key:"largestLeaf",label:"Största blad",unit:"cm",grow:true},
  {key:"white",label:"Vitt i bladet",unit:"%"},
  {key:"ppfd",label:"PPFD",unit:"PPFD"},
  {key:"humidity",label:"Luftfuktighet",unit:"%"},
  {key:"temperature",label:"Temperatur",unit:"°C"}
];
/* One value per day, in date order. If a day has several values, the most recently saved one is used. */
function metricPoints(p,key){
  const m=new Map();
  (p.documents||[]).forEach(d=>{const v=num(d[key]);if(v!==null&&d.date)m.set(d.date,v)});
  return [...m].map(([date,v])=>({date,v})).sort(byDate);
}
/* Round numbers for the axis. Things that are counted get no decimals. */
function niceTicks(lo,hi,whole=false){
  if(lo===hi){lo-=1;hi+=1}
  const raw=(hi-lo)/3,mag=Math.pow(10,Math.floor(Math.log10(raw)));
  const step=(whole?[1,2,5,10]:[1,2,2.5,5,10]).map(x=>x*mag).find(x=>x>=raw&&(!whole||x>=1))||raw;
  const a=Math.floor(lo/step)*step,out=[];
  for(let v=a;v<hi+step*0.999&&out.length<7;v+=step)out.push(Math.round(v*1000)/1000);
  return out;
}
function chartWidth(){return Math.max(280,Math.min(600,window.innerWidth-40))}
/* Crosshair shown by readChart, shared by all charts */
function chartMarker(top,bottom){
  return `<g class="gc-mark" style="display:none"><line class="gc-cross" y1="${top}" y2="${bottom}"/><circle class="gc-hit" r="6"/></g>`;
}
/* The part of the chart where the values are good, shaded, when there is a guideline and it is in view */
const GOOD_KEY='<span><i class="gc-band-key"></i>Bra för monstera</span>';
function goodBand(key,left,width,Y,y0,y1){
  const good=goodRange(key),hi=good&&Math.min(good[1],y1),lo=good&&Math.max(good[0],y0);
  return good&&hi>lo?`<rect class="gc-band" x="${left}" width="${width}" y="${Y(hi).toFixed(1)}" height="${(Y(lo)-Y(hi)).toFixed(1)}"/>`:"";
}
const LEAF_PATH="M0 0C-8-4-7-12 0-17C7-12 8-4 0 0Z";   /* 17 px tall, placed between the axis and the dates */
/* steps draws a value that stays the same until it changes, and starts from zero */
function growthChart(mt,pts,{leafDates=[],potDates=[],W=chartWidth(),steps=false}={}){
  const H=218,L=38,R=16,T=26,B=46;
  const x0=dayNum(pts[0].date),x1=dayNum(pts[pts.length-1].date);
  const vs=pts.map(q=>q.v),ends=pts.flatMap(q=>q.lo===undefined?[]:[q.lo,q.hi]),tk=niceTicks(steps?0:Math.min(...vs,...ends),Math.max(...vs,...ends),mt.whole);
  const y0=tk[0],y1=tk[tk.length-1];
  const X=n=>L+(n-x0)/Math.max(1,x1-x0)*(W-L-R),Y=v=>T+(y1-v)/(y1-y0)*(H-T-B);
  const P=pts.map(q=>({x:X(dayNum(q.date)),y:Y(q.v),v:q.v,date:q.date}));
  const grid=tk.map(v=>`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L-8}" y="${Y(v)+4}" text-anchor="end">${dec(v,2)}</text>`).join("");
  const inside=d=>dayNum(d)>=x0&&dayNum(d)<=x1;
  const pots=[...new Set(potDates)].filter(inside).map(d=>`<line class="gc-pot" x1="${X(dayNum(d)).toFixed(1)}" x2="${X(dayNum(d)).toFixed(1)}" y1="${T-10}" y2="${H-B}"/>`).join("");
  const leaves=leafDates.filter(inside)
    .map(d=>`<path class="gc-leaf" transform="translate(${X(dayNum(d)).toFixed(1)} ${H-B+21})" d="${LEAF_PATH}"/>`).join("");
  const last=P[P.length-1];
  const many=P.length>14;
  /* From the lowest to the highest of each day, where a sensor has said what they were */
  const edge=(k,list)=>list.map(q=>`${X(dayNum(q.date)).toFixed(1)},${Y(q[k]===undefined?q.v:q[k]).toFixed(1)}`).join(" ");
  const span=ends.length?`<polygon class="gc-span" points="${edge("hi",pts)} ${edge("lo",pts.slice().reverse())}"/>`:"";
  const band=goodBand(mt.key,L,W-L-R,Y,y0,y1);
  return `<div class="gc"><svg class="gc-read" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${mt.label} från ${escapeHtml(formatDate(pts[0].date))} till ${escapeHtml(formatDate(last.date))}: från ${dec(pts[0].v)} till ${dec(last.v)} ${mt.unit}" data-pts="${escapeHtml(JSON.stringify(P.map(q=>[+q.x.toFixed(1),+q.y.toFixed(1),`${dec(q.v)} ${mt.unit}`,shortDate(q.date)])))}">
    ${band}<g class="gc-grid">${grid}</g>${pots}
    ${span}<polyline class="gc-line" points="${P.map((q,i)=>(steps&&i?q.x.toFixed(1)+","+P[i-1].y.toFixed(1)+" ":"")+q.x.toFixed(1)+","+q.y.toFixed(1)).join(" ")}"/>
    ${many||steps?"":P.map(q=>`<circle class="gc-dot" cx="${q.x}" cy="${q.y}" r="4"/>`).join("")}
    ${leaves}
    <text class="gc-x" x="${L}" y="${H-6}">${escapeHtml(shortDate(pts[0].date))}</text>
    <text class="gc-x" x="${W-R}" y="${H-6}" text-anchor="end">${escapeHtml(shortDate(last.date))}</text>
    ${chartMarker(T,H-B)}
  </svg><div class="gc-tip" hidden></div></div>
  ${leaves||pots||band||span?`<div class="rg-legend">${span?'<span><i class="gc-span-key"></i>Lägst till högst</span>':""}${band?GOOD_KEY:""}${leaves?`<span><svg class="gc-key" viewBox="-7 -18 14 19" aria-hidden="true"><path class="gc-leaf" d="${LEAF_PATH}"/></svg>Nytt blad</span>`:""}${pots?`<span><svg class="gc-key" viewBox="0 0 14 19" aria-hidden="true"><line class="gc-pot" x1="7" x2="7" y1="1" y2="18"/></svg>Omplanterad</span>`:""}</div>`:""}`;
}
function growthSummary(mt,pts){
  const a=pts[0],b=pts[pts.length-1],days=daysBetween(a.date,b.date);
  if(!mt.grow){
    const avg=pts.reduce((s,q)=>s+q.v,0)/pts.length;
    return `<strong class="display">${dec(b.v)} <small>${mt.unit}</small></strong><span>senast ${dm(b.date)}${pts.length>1?`, snitt ${dec(avg)}`:""}</span>`;
  }
  const diff=b.v-a.v;
  let t=`senast ${dm(b.date)}`;
  if(pts.length>1&&days>0){
    t=`${diff>=0?"+":"−"}${dec(Math.abs(diff))} ${mt.unit} på ${plural(days,"dag","dagar")}`;
    if(days>=30)t+=`, ca ${dec(diff/days*30.4)} per månad`;
  }
  return `<strong class="display">${dec(b.v)} <small>${mt.unit}</small></strong><span>${t}</span>`;
}

/* Next leaf: date of the latest leaf plus the average of the three most recent intervals */
function leafForecast(p){
  const photos=plantPhotos(p);
  const vals=leafIntervalList(photos).filter(v=>v>0).slice(-3);
  if(!vals.length||isGone(p))return null;
  const last=photos.filter(x=>x.newLeaf).map(x=>x.date).sort().pop();
  const avg=Math.round(vals.reduce((a,b)=>a+b,0)/vals.length);
  const date=plusDays(last,avg);
  return {n:vals.length,avg,last,date,from:plusDays(last,Math.min(...vals)),to:plusDays(last,Math.max(...vals)),
    daysLeft:dayNum(date)-dayNum(today())};
}
/* Days from the first photo marked "Blad på väg" to the one marked "Nytt blad", for every leaf that has both */
function unfurlTimes(p){
  const out=[];
  let start=null;
  plantPhotos(p).forEach(x=>{
    if(x.newLeaf){if(start&&start<x.date)out.push(daysBetween(start,x.date));start=null}
    else if(x.newLeafPending&&!start)start=x.date;
  });
  return {times:out,start};
}
/* How long the leaf that is on its way has been visible, and what is usual for the plant, or else for the collection */
function unfurlText(p){
  const {times,start}=unfurlTimes(p);
  if(!start)return "";
  const days=daysBetween(start,today()),all=times.length?times:scope().flatMap(q=>unfurlTimes(q).times),avg=all.length?Math.round(all.reduce((a,b)=>a+b,0)/all.length):0;
  return `Bladet på väg syntes ${days?`för ${plural(days,"dag","dagar")} sedan`:"idag"}.${avg?` ${times.length?"Växtens":"Dina"} blad brukar vecklas ut på ${plural(avg,"dag","dagar")}.`:""}`;
}
/* How many leaves there are now: the latest count, plus the new ones and minus the lost ones since then */
function leavesNow(p){
  const q=metricPoints(p,"leaves").pop();
  if(!q)return null;
  const fresh=plantPhotos(p).filter(x=>x.newLeaf&&x.date>q.date).length;
  const lost=p.documents.reduce((n,d)=>n+(d.date>q.date?Math.max(0,num(d.lost)||0):0),0);
  return {n:Math.max(0,q.v+fresh-lost),counted:q,fresh,lost};
}
function leavesNowText(p){
  const c=leavesNow(p);
  if(!c||isGone(p))return "";
  const since=[c.fresh?plural(c.fresh,"nytt","nya"):"",c.lost?plural(c.lost,"tappat","tappade"):""].filter(Boolean).join(" och ");
  return `<p class="leaf-now"><b>${dec(c.n)} blad nu.</b> ${since?`${dec(c.counted.v)} räknades ${dm(c.counted.date)}, sedan dess ${since}.`:`Räknade ${dm(c.counted.date)}.`}</p>`;
}
/* What was measured on the day a leaf was photographed is taken to be about that leaf */
function leafSizeText(p,date){
  const on=key=>{const q=metricPoints(p,key).find(q=>q.date===date);return q?q.v:null},cm=on("largestLeaf"),white=on("white");
  return [cm?`${dec(cm)} cm`:"",white!==null?`${dec(white)} % vitt`:""].filter(Boolean).join(", ");
}
/* Every new leaf in order, each with its photo and the time since the one before. The next one is last in the row. */
function leavesHtml(p){
  const list=plantPhotos(p).filter(x=>x.newLeaf);
  if(!list.length)return "";
  const f=leafForecast(p),pend=!!f&&activePending(p),avg=averageLeafInterval(plantPhotos(p)),left=f?f.daysLeft:0;
  const cards=list.map((x,i)=>{
    const gap=i?daysBetween(list[i-1].date,x.date):null,size=leafSizeText(p,x.date);
    return `<li><button onclick="openPhotoById('${p.id}','${x.id}')" aria-label="Visa blad ${i+1}, ${escapeHtml(formatDate(x.date))}"><img src="${imgSrc(x)}" data-pid="${x.id}" alt="" loading="lazy"><b class="display">${i+1}</b></button><time>${shortDate(x.date)}</time>${gap===null?"":`<span>efter ${plural(gap,"dag","dagar")}</span>`}${size?`<span class="leaf-size">${size}</span>`:""}</li>`;
  });
  const when=left>1?`om ca ${left} dagar`:left>=-1?"att vänta nu":`${-left} dagar sent`;
  if(f)cards.push(`<li class="next"><div>${leafmark()}<b class="display">${list.length+1}</b></div><time>${cap(when)}</time><span>${pend?"På väg":`Runt ${dm(f.date)}`}</span></li>`);
  const span=f&&f.from!==f.to&&dayNum(f.to)>=dayNum(today())?`Troligen mellan ${dm(f.from)} och ${dm(f.to)}. `:"";
  return `<section class="sec" id="leaves"><div class="sec-head"><h2 class="display">Blad för blad</h2>${avg?`<span class="count">${plural(avg,"dag","dagar")} i snitt</span>`:""}</div>
    <ol class="leaf-row" id="leafRow">${cards.join("")}</ol>
    ${leavesNowText(p)}
    ${f?`<p class="next-leaf">${span}Räknat på ${f.n===1?"ditt senaste intervall":`dina ${f.n} senaste intervall`}.${pend?" "+unfurlText(p):""}</p>`
      :isGone(p)?"":`<p class="next-leaf">Markera nästa nya blad också, så räknar appen ut när det brukar komma ett till.${activePending(p)?" "+unfurlText(p):""}</p>`}</section>`;
}
function growthHtml(p){
  const avail=METRICS.map(m=>({m,pts:metricPoints(p,m.key)})).filter(x=>x.pts.length);
  const li=lightHtml(p),leaf=plantPhotos(p).some(x=>x.newLeaf);
  if(!avail.length&&!li)return `<section class="sec" id="growth"><p class="tab-empty">Mät höjd, blad och ljus under Skötsel, så ritas kurvorna upp här.${leaf?"":" Markera nya blad på bilderna så räknar appen ut när nästa kommer."}</p></section>`;
  let body="";
  if(avail.length){
    const cur=avail.find(x=>x.m.key===ui.metric)||avail[0];
    const tabs=avail.length>1?`<div class="metric-row" role="group" aria-label="Välj mätvärde">${avail.map(x=>`<button class="preset${x===cur?" on":""}" aria-pressed="${x===cur}" onclick="setMetric('${x.m.key}')">${x.m.label}</button>`).join("")}</div>`:"";
    body=`${tabs}<div class="gc-sum">${growthSummary(cur.m,cur.pts)}</div>
      ${cur.pts.length>1?growthChart(cur.m,cur.pts,{leafDates:plantPhotos(p).filter(x=>x.newLeaf).map(x=>x.date),potDates:p.documents.filter(d=>d.repotted).map(d=>d.date)}):`<p class="rg-note">Logga ${cur.m.label.toLowerCase()} en gång till så ritas kurvan upp.</p>`}`;
    const goal=cur.m.key==="height"&&heightGoal(p);
    if(goal)body+=`<p class="rg-note">I samma takt blir den ${goal.big} ${goal.unit} ${aroundText(goal.date)}.</p>`;
  }
  return `<section class="sec" id="growth">${body?`<div class="sec-head"><h2 class="display">Mätvärden</h2></div>${body}`:""}${li}</section>`;
}
function setMetric(k){ui.metric=k;repaintGrowth()}
function repaintGrowth(){
  const p=currentPlant(),el=$("growth");
  if(p&&el)el.outerHTML=growthHtml(p);
}
/* Tap or drag in the chart to read a value */
function readChart(e){
  const svg=e.target.closest&&e.target.closest("svg.gc-read");
  if(!svg)return;
  const pts=JSON.parse(svg.dataset.pts),r=svg.getBoundingClientRect(),k=svg.viewBox.baseVal.width/r.width;
  const x=(e.clientX-r.left)*k,y=(e.clientY-r.top)*k;
  /* Closest in time first; the height only decides between lines at the same point in time */
  const far=q=>Math.abs(q[0]-x)+Math.abs(q[1]-y)*.15;
  const q=pts.reduce((a,b)=>far(b)<far(a)?b:a);
  const g=svg.querySelector(".gc-mark"),box=svg.parentElement.querySelector(".gc-tip");
  g.style.display="";
  g.querySelector("line").setAttribute("x1",q[0]);g.querySelector("line").setAttribute("x2",q[0]);
  g.querySelector("circle").setAttribute("cx",q[0]);g.querySelector("circle").setAttribute("cy",q[1]);
  box.hidden=false;
  box.innerHTML=`<b>${escapeHtml(q[2])}</b> ${escapeHtml(q[3])}`;
  box.style.left=Math.max(0,Math.min(r.width-box.offsetWidth,q[0]/k-box.offsetWidth/2))+"px";
}
document.addEventListener("pointerdown",readChart);
document.addEventListener("pointermove",readChart);
let growthW=window.innerWidth;
window.addEventListener("resize",()=>{if(window.innerWidth!==growthW){growthW=window.innerWidth;repaintGrowth();Object.keys(COMPARE).forEach(repaintCompare);repaintPlaces()}});

/* An upcoming leaf only counts until the next new leaf has been recorded */
function activePending(p){
  const photos=plantPhotos(p);
  const lastLeaf=photos.filter(x=>x.newLeaf).map(x=>x.date).pop()||"";
  return photos.some(x=>x.newLeafPending&&!x.newLeaf&&x.date>=lastLeaf);
}
