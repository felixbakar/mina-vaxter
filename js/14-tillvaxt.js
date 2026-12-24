/* ───────── Growth: chart, rate and next-leaf forecast ───────── */
const METRICS=[
  {key:"height",label:"Höjd",unit:"cm",grow:true},
  {key:"leaves",label:"Antal blad",unit:"blad",grow:true},
  {key:"largestLeaf",label:"Största blad",unit:"cm",grow:true},
  {key:"ppfd",label:"PPFD",unit:"PPFD"},
  {key:"humidity",label:"Luftfuktighet",unit:"%"},
  {key:"temperature",label:"Temperatur",unit:"°C"}
];
/* One value per day, in date order. If a day has several values, the most recently saved one is used. */
function metricPoints(p,key){
  const m=new Map();
  (p.documents||[]).forEach(d=>{const v=num(d[key]);if(v!==null&&d.date)m.set(d.date,v)});
  return [...m].map(([date,v])=>({date,v})).sort((a,b)=>a.date.localeCompare(b.date));
}
function niceTicks(lo,hi){
  if(lo===hi){lo-=1;hi+=1}
  const raw=(hi-lo)/3,mag=Math.pow(10,Math.floor(Math.log10(raw)));
  const step=[1,2,2.5,5,10].map(x=>x*mag).find(x=>x>=raw)||raw;
  const a=Math.floor(lo/step)*step,out=[];
  for(let v=a;v<hi+step*0.999&&out.length<7;v+=step)out.push(Math.round(v*1000)/1000);
  return out;
}
function chartWidth(){return Math.max(280,Math.min(600,window.innerWidth-40))}
/* Crosshair shown by readChart, shared by all charts */
function chartMarker(top,bottom){
  return `<g class="gc-mark" style="display:none"><line class="gc-cross" y1="${top}" y2="${bottom}"/><circle class="gc-hit" r="6"/></g>`;
}
const LEAF_PATH="M0 0C-8-4-7-12 0-17C7-12 8-4 0 0Z";   /* 17 px tall, placed between the axis and the dates */
function growthChart(mt,pts,{leafDates=[],W=chartWidth()}={}){
  const H=218,L=38,R=16,T=26,B=46;
  const x0=dayNum(pts[0].date),x1=dayNum(pts[pts.length-1].date);
  const vs=pts.map(q=>q.v),tk=niceTicks(Math.min(...vs),Math.max(...vs));
  const y0=tk[0],y1=tk[tk.length-1];
  const X=n=>L+(n-x0)/Math.max(1,x1-x0)*(W-L-R),Y=v=>T+(y1-v)/(y1-y0)*(H-T-B);
  const P=pts.map(q=>({x:X(dayNum(q.date)),y:Y(q.v),v:q.v,date:q.date}));
  const grid=tk.map(v=>`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L-8}" y="${Y(v)+4}" text-anchor="end">${dec(v,2)}</text>`).join("");
  const leaves=leafDates.filter(d=>dayNum(d)>=x0&&dayNum(d)<=x1)
    .map(d=>`<path class="gc-leaf" transform="translate(${X(dayNum(d)).toFixed(1)} ${H-B+21})" d="${LEAF_PATH}"/>`).join("");
  const last=P[P.length-1];
  const many=P.length>14;
  return `<div class="gc"><svg class="gc-read" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${mt.label} från ${escapeHtml(formatDate(pts[0].date))} till ${escapeHtml(formatDate(last.date))}: från ${dec(pts[0].v)} till ${dec(last.v)} ${mt.unit}" data-pts="${escapeHtml(JSON.stringify(P.map(q=>[+q.x.toFixed(1),+q.y.toFixed(1),`${dec(q.v)} ${mt.unit}`,shortDate(q.date)])))}">
    <g class="gc-grid">${grid}</g>
    <polyline class="gc-line" points="${P.map(q=>q.x.toFixed(1)+","+q.y.toFixed(1)).join(" ")}"/>
    ${many?"":P.map(q=>`<circle class="gc-dot" cx="${q.x}" cy="${q.y}" r="4"/>`).join("")}
    ${leaves}
    <text class="gc-x" x="${L}" y="${H-6}">${escapeHtml(shortDate(pts[0].date))}</text>
    <text class="gc-x" x="${W-R}" y="${H-6}" text-anchor="end">${escapeHtml(shortDate(last.date))}</text>
    ${chartMarker(T,H-B)}
  </svg><div class="gc-tip" hidden></div></div>
  ${leaves?`<div class="rg-legend"><span><svg class="gc-key" viewBox="-7 -18 14 19" aria-hidden="true"><path class="gc-leaf" d="${LEAF_PATH}"/></svg>Nytt blad</span></div>`:""}`;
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
  const photos=mainPhotos(p);
  const vals=leafIntervalList(photos).filter(v=>v>0).slice(-3);
  if(!vals.length||isSold(p))return null;
  const last=photos.filter(x=>x.newLeaf).map(x=>x.date).sort().pop();
  const avg=Math.round(vals.reduce((a,b)=>a+b,0)/vals.length);
  const date=plusDays(last,avg);
  return {n:vals.length,avg,last,date,from:plusDays(last,Math.min(...vals)),to:plusDays(last,Math.max(...vals)),
    daysLeft:dayNum(date)-dayNum(today())};
}
function forecastHtml(p){
  const f=leafForecast(p);
  if(!f)return "";
  const pend=activePending(p);
  const over=-f.daysLeft;
  const head=f.daysLeft>1?`Nästa blad om ca ${f.daysLeft} dagar`:f.daysLeft>=-1?"Nästa blad är att vänta nu":`Nästa blad är ${over} dagar senare än vanligt`;
  const span=f.from!==f.to&&dayNum(f.to)>=dayNum(today())?`Troligen mellan ${dm(f.from)} och ${dm(f.to)}. `:"";
  return `<div class="next-leaf">${leafmark()}<div><strong>${head}</strong><span>${span}Räknat på ${f.n===1?"ditt senaste intervall":`dina ${f.n} senaste intervall`}, ${f.avg} dagar i snitt.${pend?" Ett blad är redan på väg.":""}</span></div></div>`;
}
function growthHtml(p){
  const avail=METRICS.map(m=>({m,pts:metricPoints(p,m.key)})).filter(x=>x.pts.length);
  const fc=forecastHtml(p),li=lightHtml(p),bars=leafBarsHtml(mainPhotos(p));
  if(!avail.length&&!fc&&!li)return `<section class="sec" id="growth"><p class="tab-empty">Mät höjd, blad och ljus under Skötsel, så ritas kurvorna upp här. Markera nya blad på bilderna så räknar appen ut när nästa kommer.</p></section>`;
  let body="";
  if(avail.length){
    const cur=avail.find(x=>x.m.key===ui.metric)||avail[0];
    const tabs=avail.length>1?`<div class="metric-row" role="group" aria-label="Välj mätvärde">${avail.map(x=>`<button class="preset${x===cur?" on":""}" aria-pressed="${x===cur}" onclick="setMetric('${x.m.key}')">${x.m.label}</button>`).join("")}</div>`:"";
    body=`${tabs}<div class="gc-sum">${growthSummary(cur.m,cur.pts)}</div>
      ${cur.pts.length>1?growthChart(cur.m,cur.pts,{leafDates:mainPhotos(p).filter(x=>x.newLeaf).map(x=>x.date)}):`<p class="rg-note">Logga ${cur.m.label.toLowerCase()} en gång till så ritas kurvan upp.</p>`}`;
  }
  return `<section class="sec" id="growth">${fc}${body?`<div class="sec-head"><h2 class="display">Mätvärden</h2></div>${body}`:""}${bars}${li}</section>`;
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
window.addEventListener("resize",()=>{if(window.innerWidth!==growthW){growthW=window.innerWidth;repaintGrowth();repaintCompare();repaintPlaces()}});

/* An upcoming leaf only counts until the next new leaf has been recorded */
function activePending(p){
  const photos=mainPhotos(p);
  const lastLeaf=photos.filter(x=>x.newLeaf).map(x=>x.date).pop()||"";
  return photos.some(x=>x.newLeafPending&&!x.newLeaf&&x.date>=lastLeaf);
}
