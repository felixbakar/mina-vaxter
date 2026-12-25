/* ───────── Places: latest readings per location, recent events and growth comparison ───────── */
const PLACE_KEYS=["ppfd","humidity","temperature"];
function placesOf(pool){
  const map=new Map();
  pool.forEach(p=>{
    const name=p.info&&p.info.plats;
    if(!name)return;
    if(!map.has(name))map.set(name,[]);
    map.get(name).push(p);
  });
  return [...map].map(([name,list])=>({name,list})).sort((a,b)=>a.name.localeCompare(b.name,"sv"));
}
/* A reading remembers where it was taken, so that it stays with the location when the plant is moved */
function stampPlace(p,doc){
  const name=p.info&&p.info.plats;
  if(name&&PLACE_KEYS.some(k=>num(doc[k])!==null))doc.place=name;
}
/* One value per day: the average of everything measured at the location that day. Entries without
   a stored location were made before locations were recorded, and count where the plant is now. */
function placePoints(name,key){
  const days=new Map();
  scope().forEach(p=>{
    const here=p.info&&p.info.plats;
    p.documents.forEach(d=>{
      const v=d[key]&&(d.place||here)===name?num(d[key]):null;
      if(v===null)return;
      if(days.has(d.date))days.get(d.date).push(v);else days.set(d.date,[v]);
    });
  });
  return [...days].map(([date,v])=>({date,v:v.reduce((a,b)=>a+b,0)/v.length})).sort((a,b)=>a.date.localeCompare(b.date));
}
/* The most recent value of each reading */
function placeReadings(name){
  return PLACE_KEYS.map(key=>{
    const last=placePoints(name,key).pop();
    return last?{key,v:last.v,date:last.date}:null;
  }).filter(Boolean);
}
/* Chart of the readings at one location, opened with "Kurva" */
function placeCharts(name){return PLACE_KEYS.map(key=>({m:METRICS.find(m=>m.key===key),pts:placePoints(name,key)})).filter(x=>x.pts.length>1)}
function placeChartHtml(name,avail){
  const cur=avail.find(x=>x.m.key===ui.placeMetric)||avail[0],vs=cur.pts.map(q=>q.v);
  const tabs=avail.length>1?`<div class="metric-row" role="group" aria-label="Välj mätvärde">${avail.map(x=>`<button class="preset${x===cur?" on":""}" aria-pressed="${x===cur}" onclick="ui.placeMetric='${x.m.key}';repaintPlaces()">${x.m.label}</button>`).join("")}</div>`:"";
  return `<div class="place-chart">${tabs}${growthChart(cur.m,cur.pts,{W:chartWidth()-40})}
    <p>Lägst ${dec(Math.min(...vs))}, högst ${dec(Math.max(...vs))} och i snitt ${dec(vs.reduce((a,b)=>a+b,0)/vs.length)} ${cur.m.unit}.</p></div>`;
}
function togglePlaceChart(name){ui.place=ui.place===name?null:name;repaintPlaces()}
function repaintPlaces(){
  const el=$("places");
  if(el)el.outerHTML=placesHtml();
}
function readingText(r){
  return r.key==="ppfd"?`${dec(r.v)} PPFD`:r.key==="humidity"?`${dec(r.v)} % luftfuktighet`:`${dec(r.v)} °C`;
}
/* One shared date if all readings are from the same day, otherwise a date per reading */
function readingsText(rs){
  if(!rs.length)return "Inga mätvärden ännu";
  const same=rs.every(r=>r.date===rs[0].date);
  return rs.map(r=>readingText(r)+(same?"":` (${dm(r.date)})`)).join(", ")+(same?` (${dm(rs[0].date)})`:"");
}
function placesHtml(){
  const mine=scope().filter(p=>!isGone(p)),places=placesOf(mine);
  if(mine.length<2)return "";
  const head='<section class="sec" id="places"><div class="sec-head"><h2 class="display">Platser</h2></div>';
  if(!places.length)return `${head}<p class="muted" style="margin:0 0 14px">Ge växterna en plats, till exempel Växtskåpet. Då kan du mäta ljus, fukt och temperatur en gång och logga det på alla som står där.</p>
    <button class="compare-btn" onclick="openBulkDialog()">Ange plats för flera</button></section>`;
  const without=mine.length-places.reduce((s,x)=>s+x.list.length,0);
  return `${head}<div class="places">${places.map(x=>{
    const charts=placeCharts(x.name),open=charts.length&&ui.place===x.name;
    return `<article class="place"><div class="place-head"><div><h3>${escapeHtml(x.name)}</h3><p>${plural(x.list.length,"växt","växter")}</p>
      <p>${readingsText(placeReadings(x.name))}</p></div><span class="prow-pic stack n${Math.min(3,x.list.length)}">${x.list.slice(0,3).map(plantPic).join("")}</span></div>
      <div class="due-btns"><button class="due-btn" data-place="${escapeHtml(x.name)}" onclick="openBulkDialog(this.dataset.place)">Logga</button><button class="due-btn ghost" data-place="${escapeHtml(x.name)}" onclick="showPlace(this.dataset.place)">Visa</button>${charts.length?`<button class="due-btn ghost" data-place="${escapeHtml(x.name)}" aria-expanded="${!!open}" onclick="togglePlaceChart(this.dataset.place)">${open?"Dölj":"Kurva"}</button>`:""}</div>${open?placeChartHtml(x.name,charts):""}</article>`;
  }).join("")}</div>${without?`<p class="rg-note small">${plural(without,"växt","växter")} saknar plats.</p>`:""}</section>`;
}
function showPlace(name){
  ui.q="";
  ui.filter="plats:"+name;
  go("home");
}

/* Recent events across the collection. The same event on several plants the same day becomes one row. */
const RECENT_ROWS=6;
function recentHtml(){
  const t=today(),rows=new Map();
  scope().forEach(p=>eventsOf(p).forEach(e=>{
    if(e.date>t)return;
    const text=e.short||e.type,key=e.date+"|"+text;
    if(!rows.has(key))rows.set(key,{n:dayNum(e.date),date:e.date,text,k:e.k,list:[]});
    const r=rows.get(key);
    if(!r.list.includes(p))r.list.push(p);
  }));
  const list=[...rows.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,RECENT_ROWS);
  if(!list.length)return "";
  const days=new Map();
  list.forEach(r=>{if(!days.has(r.n))days.set(r.n,[]);days.get(r.n).push(r)});
  return `<section class="sec"><div class="sec-head"><h2 class="display">Senaste</h2></div>
    <div class="agenda">${[...days].map(([n,rs])=>`<ul class="ag-day" aria-label="${dayLabel(n)}">${rs.map((r,i)=>`<li>${r.list.length===1?plantRow(r.list[0],r.text,i?"":dayLabel(n))
      :`<div class="prow"><span class="prow-pic stack">${r.list.slice(0,3).map(plantPic).join("")}</span><span class="prow-text"><b>${r.list.length} växter</b><span>${escapeHtml(r.text)}</span></span>${i?"":`<strong>${dayLabel(n)}</strong>`}</div>`}</li>`).join("")}</ul>`).join("")}</div></section>`;
}

/* ── Growth comparison: up to four plants, aligned by days since their first measurement ── */
const CMP_COLORS=[1,2,3,4].map(i=>`var(--cmp${i})`);   /* defined per theme and validated for colour vision deficiency */
const CMP_ROWS=8;
const CMP_METRICS=["height","leaves","largestLeaf"];
function compareCandidates(key){
  return scope().filter(p=>!isGone(p)).map(p=>({p,pts:metricPoints(p,key)})).filter(x=>x.pts.length>1);
}
/* A plant keeps its colour for as long as it is selected */
function compareSlots(key,list){
  const id=activeGroup+key;
  if(!ui.growthSlots[id]){
    const slots=[null,null,null,null];
    list.slice().sort((a,b)=>b.pts.length-a.pts.length).slice(0,4).forEach((x,i)=>{slots[i]=x.p.id});
    ui.growthSlots[id]=slots;
  }
  ui.growthSlots[id]=ui.growthSlots[id].map(v=>list.some(x=>x.p.id===v)?v:null);
  return ui.growthSlots[id];
}
function compareGrowthHtml(){
  const avail=CMP_METRICS.map(k=>({m:METRICS.find(m=>m.key===k),list:compareCandidates(k)})).filter(x=>x.list.length>1);
  if(!avail.length)return "";
  const cur=avail.find(x=>x.m.key===ui.cmpMetric)||avail[0],slots=compareSlots(cur.m.key,cur.list);
  const shown=slots.map((id,i)=>{const x=cur.list.find(q=>q.p.id===id);return x&&{...x,color:CMP_COLORS[i]}}).filter(Boolean);
  const tabs=avail.length>1?`<div class="metric-row" role="group" aria-label="Välj mätvärde">${avail.map(x=>`<button class="preset${x===cur?" on":""}" aria-pressed="${x===cur}" onclick="setCompareMetric('${x.m.key}')">${x.m.label}</button>`).join("")}</div>`:"";
  /* Selected plants first. The rest are hidden behind a button when there are many. */
  const order=cur.list.slice().sort((a,b)=>slots.includes(b.p.id)-slots.includes(a.p.id));
  const visible=ui.open.cmpAll?order:order.slice(0,CMP_ROWS);
  const legend=visible.map(x=>{
    const i=slots.indexOf(x.p.id),last=x.pts[x.pts.length-1];
    return `<button class="cmp-key${i<0?"":" on"}" aria-pressed="${i>=0}" onclick="toggleCompare('${cur.m.key}','${x.p.id}')"><i style="${i<0?"":`background:${CMP_COLORS[i]}`}"></i><span>${escapeHtml(x.p.name)}</span><b>${dec(last.v)} ${cur.m.unit}</b></button>`;
  }).join("")+(order.length>CMP_ROWS?`<button class="link-btn" onclick="ui.open.cmpAll=!ui.open.cmpAll;repaintCompare()">${ui.open.cmpAll?"Visa färre":`Visa alla ${order.length}`}</button>`:"");
  return `<section class="sec" id="compareGrowth"><div class="sec-head"><h2 class="display">Jämför tillväxt</h2></div>
    <p class="sec-sub">Dagar sedan varje växts första mätning</p>
    ${tabs}${shown.length?compareChart(cur.m,shown):'<p class="rg-note">Välj en växt nedan.</p>'}
    <div class="cmp-keys">${legend}</div></section>`;
}
function compareChart(m,list){
  const W=chartWidth(),H=220,L=38,R=14,T=26,B=34;
  const vals=list.flatMap(x=>x.pts.map(q=>q.v)),tk=niceTicks(Math.min(...vals),Math.max(...vals)),y0=tk[0],y1=tk[tk.length-1];
  const maxDay=Math.max(1,...list.map(x=>dayNum(x.pts[x.pts.length-1].date)-dayNum(x.pts[0].date)));
  const X=d=>L+d/maxDay*(W-L-R),Y=v=>T+(y1-v)/(y1-y0)*(H-T-B);
  const read=[];
  const lines=list.map(x=>{
    const first=dayNum(x.pts[0].date),P=x.pts.map(q=>({x:X(dayNum(q.date)-first),y:Y(q.v),v:q.v,d:dayNum(q.date)-first}));
    P.forEach(q=>read.push([+q.x.toFixed(1),+q.y.toFixed(1),`${dec(q.v)} ${m.unit}`,`${x.p.name}, dag ${q.d}`]));
    return `<polyline class="gc-line" style="stroke:${x.color}" points="${P.map(q=>q.x.toFixed(1)+","+q.y.toFixed(1)).join(" ")}"/>${P.length>14?"":P.map(q=>`<circle class="gc-dot" style="fill:${x.color}" cx="${q.x}" cy="${q.y}" r="4"/>`).join("")}`;
  }).join("");
  const label=list.map(x=>`${x.p.name} från ${dec(x.pts[0].v)} till ${dec(x.pts[x.pts.length-1].v)}`).join(", ");
  return `<div class="gc"><svg class="gc-read" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(`${m.label} i ${m.unit}: ${label}`)}" data-pts="${escapeHtml(JSON.stringify(read))}">
    <g class="gc-grid">${tk.map(v=>`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L-8}" y="${Y(v)+4}" text-anchor="end">${dec(v,2)}</text>`).join("")}</g>
    ${lines}
    <text class="gc-x" x="${L}" y="${H-6}">dag 0</text><text class="gc-x" x="${W-R}" y="${H-6}" text-anchor="end">dag ${maxDay}</text>
    ${chartMarker(T,H-B)}
  </svg><div class="gc-tip" hidden></div></div>`;
}
function repaintCompare(){
  const el=$("compareGrowth");
  if(el)el.outerHTML=compareGrowthHtml();
}
function setCompareMetric(k){ui.cmpMetric=k;repaintCompare()}
function toggleCompare(key,id){
  const s=ui.growthSlots[activeGroup+key],i=s.indexOf(id);
  if(i>=0)s[i]=null;
  else{
    const free=s.indexOf(null);
    if(free<0){toast("Högst fyra växter åt gången");return}
    s[free]=id;
  }
  repaintCompare();
}
