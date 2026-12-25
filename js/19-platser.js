/* ───────── Places: latest readings per location, and curves of several plants or places in the same chart ───────── */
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
/* Everything measured at every location, in one pass: "key location" -> day -> {v: [values], lo, hi}. Entries without a
   stored location were made before locations were recorded, and count where the plant stood that day. lo and hi come from a sensor. */
function placeLog(){
  const log=new Map(),dayOf=(key,at,date)=>{
    const id=key+" "+at;
    if(!log.has(id))log.set(id,new Map());
    const days=log.get(id);
    if(!days.has(date))days.set(date,{v:[]});
    return days.get(date);
  };
  scope().forEach(p=>{
    p.documents.forEach(d=>{
      const at=d.place||placeOn(p,d.date);
      if(at)PLACE_KEYS.forEach(key=>{
        const v=d[key]?num(d[key]):null;
        if(v!==null)dayOf(key,at,d.date).v.push(v);
      });
    });
  });
  climate.filter(c=>c.group===activeGroup).forEach(c=>PLACE_KEYS.forEach(key=>{
    if(!c[key])return;
    const day=dayOf(key,c.place,c.date),[mean,lo,hi]=c[key];
    day.v=[mean];day.lo=lo;day.hi=hi;   /* a whole day of readings says more than a single one */
  }));
  return log;
}
/* One value per day: the average of everything measured at the location that day */
function placePoints(name,key,log=placeLog()){
  return [...log.get(key+" "+name)||[]].map(([date,d])=>({date,v:d.v.reduce((a,b)=>a+b,0)/d.v.length,...(d.lo===undefined?{}:{lo:d.lo,hi:d.hi})})).sort(byDate);
}
/* The most recent value of each reading */
function placeReadings(name,log){
  return PLACE_KEYS.map(key=>{
    const last=placePoints(name,key,log).pop();
    return last?{key,v:last.v,date:last.date}:null;
  }).filter(Boolean);
}
/* Chart of the readings at one location, opened with "Kurva" */
function placeCharts(name,log){return PLACE_KEYS.map(key=>({m:METRICS.find(m=>m.key===key),pts:placePoints(name,key,log)})).filter(x=>x.pts.length>1)}
function placeChartHtml(name,avail){
  const cur=avail.find(x=>x.m.key===ui.placeMetric)||avail[0],vs=cur.pts.map(q=>q.v);
  const tabs=avail.length>1?`<div class="metric-row" role="group" aria-label="Välj mätvärde">${avail.map(x=>`<button class="preset${x===cur?" on":""}" aria-pressed="${x===cur}" onclick="ui.placeMetric='${x.m.key}';repaintPlaces()">${x.m.label}</button>`).join("")}</div>`:"";
  return `<div class="place-chart">${tabs}${growthChart(cur.m,cur.pts,{W:chartWidth()-40})}
    <p>Lägst ${dec(Math.min(...cur.pts.map(q=>q.lo===undefined?q.v:q.lo)))}, högst ${dec(Math.max(...cur.pts.map(q=>q.hi===undefined?q.v:q.hi)))} och i snitt ${dec(vs.reduce((a,b)=>a+b,0)/vs.length)} ${cur.m.unit}.</p></div>`;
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
  const same=rs.every(r=>r.date===rs[0].date),day=r=>` (${dm(r.date).replace(" ","\u00a0")})`;
  return rs.map(r=>readingText(r)+(same?"":day(r))).join(", ")+(same?day(rs[0]):"");
}
function placesHtml(){
  const mine=scope().filter(p=>!isGone(p)),places=placesOf(mine);
  if(mine.length<2)return "";
  const head='<section class="sec" id="places"><div class="sec-head"><h2 class="display">Platser</h2></div>';
  if(!places.length)return `${head}<p class="muted" style="margin:0 0 14px">Ge växterna en plats, till exempel Växtskåpet. Då kan du mäta ljus, fukt och temperatur en gång för alla som står där, och göra en karta med foto.</p>
    <button class="compare-btn" onclick="openBulkDialog()">Ange plats för flera</button></section>`;
  const log=placeLog(),without=mine.length-places.reduce((s,x)=>s+x.list.length,0);
  return `${head}<div class="places">${places.map(x=>{
    const charts=placeCharts(x.name,log),readings=placeReadings(x.name,log),open=charts.length&&ui.place===x.name;
    return `<article class="place"><div class="place-head"><div><h3>${escapeHtml(x.name)} <button class="lnk" data-place="${escapeHtml(x.name)}" aria-label="Byt namn på ${escapeHtml(x.name)}" onclick="askPlaceName(this.dataset.place)">${ic("pencil")}</button></h3><p>${plural(x.list.length,"växt","växter")}</p>
      <p>${readingsText(readings)}</p>${climateHtml(readings)}</div>${mapOf(x.name)?"":`<span class="prow-pic stack n${Math.min(3,x.list.length)}">${x.list.slice(0,3).map(plantPic).join("")}</span>`}</div>
      <div class="due-btns"><button class="due-btn" data-place="${escapeHtml(x.name)}" onclick="openBulkDialog(this.dataset.place)">Logga</button><button class="due-btn ghost" data-place="${escapeHtml(x.name)}" onclick="showPlace(this.dataset.place)">Visa</button>${charts.length?`<button class="due-btn ghost" data-place="${escapeHtml(x.name)}" aria-expanded="${!!open}" onclick="togglePlaceChart(this.dataset.place)">${open?"Dölj":"Kurva"}</button>`:""}</div>${open?placeChartHtml(x.name,charts):""}${mapHtml(x.name)}</article>`;
  }).join("")}</div>${without?`<p class="rg-note small">${plural(without,"växt","växter")} saknar plats.</p>`:""}
    <button class="link-btn" onclick="openSensorDialog()">Läs in mätvärden från en sensor</button></section>`;
}
function showPlace(name){
  ui.q="";
  ui.filter="plats:"+name;
  go("home");
}

/* ── Comparison: up to four plants, or places, in the same chart ── */
const CMP_COLORS=[1,2,3,4].map(i=>`var(--cmp${i})`);   /* defined per theme and validated for colour vision deficiency */
const CMP_ROWS=8,PLACE_DAYS=90;
/* list(key, data) gives what can be compared, as {id, name, pts}, and value(x) the number shown beside the name. data is
   worked out once for all keys. Plants start on the same day in the chart, their first measurement, while places are
   compared date by date. */
const COMPARE={
  compareGrowth:{title:"Jämför tillväxt",sub:"Dagar sedan varje växts första mätning",pick:"Välj en växt nedan.",full:"Högst fyra växter åt gången",keys:["height","leaves","largestLeaf"],
    list:key=>scope().filter(p=>!isGone(p)).map(p=>({id:p.id,name:p.name,pts:metricPoints(p,key)})),value:x=>x.pts[x.pts.length-1].v},
  comparePlaces:{title:"Jämför platserna",sub:"De senaste tre månaderna, med snittet för varje plats",pick:"Välj en plats nedan.",full:"Högst fyra platser åt gången",keys:PLACE_KEYS,dates:true,data:placeLog,
    list:(key,log)=>{
      const from=plusDays(today(),-PLACE_DAYS);
      return placesOf(scope().filter(p=>!isGone(p))).map(({name})=>({id:name,name,pts:placePoints(name,key,log).filter(q=>q.date>from)}));
    },value:x=>x.pts.reduce((a,q)=>a+q.v,0)/x.pts.length}
};
/* Something keeps its colour for as long as it is selected */
function compareSlots(kind,key,list){
  const id=activeGroup+kind+key;
  if(!ui.cmpSlots[id]){
    const slots=[null,null,null,null];
    list.slice().sort((a,b)=>b.pts.length-a.pts.length).slice(0,4).forEach((x,i)=>{slots[i]=x.id});
    ui.cmpSlots[id]=slots;
  }
  ui.cmpSlots[id]=ui.cmpSlots[id].map(v=>list.some(x=>x.id===v)?v:null);
  return ui.cmpSlots[id];
}
function comparisonHtml(kind){
  const c=COMPARE[kind],data=c.data&&c.data(),avail=c.keys.map(k=>({m:METRICS.find(m=>m.key===k),list:c.list(k,data).filter(x=>x.pts.length>1)})).filter(x=>x.list.length>1);
  if(!avail.length)return "";
  const cur=avail.find(x=>x.m.key===ui.cmpMetric[kind])||avail[0],slots=compareSlots(kind,cur.m.key,cur.list);
  const shown=slots.map((id,i)=>{const x=cur.list.find(q=>q.id===id);return x&&{...x,color:CMP_COLORS[i]}}).filter(Boolean);
  const tabs=avail.length>1?`<div class="metric-row" role="group" aria-label="Välj mätvärde">${avail.map(x=>`<button class="preset${x===cur?" on":""}" aria-pressed="${x===cur}" onclick="setCompareMetric('${kind}','${x.m.key}')">${x.m.label}</button>`).join("")}</div>`:"";
  /* The selected ones first. The rest are hidden behind a button when there are many. */
  const order=cur.list.slice().sort((a,b)=>slots.includes(b.id)-slots.includes(a.id)),all=ui.open[kind];
  const visible=all?order:order.slice(0,CMP_ROWS);
  const legend=visible.map(x=>{
    const i=slots.indexOf(x.id);
    return `<button class="cmp-key${i<0?"":" on"}" aria-pressed="${i>=0}" data-id="${escapeHtml(x.id)}" onclick="toggleCompare('${kind}','${cur.m.key}',this.dataset.id)"><i style="${i<0?"":`background:${CMP_COLORS[i]}`}"></i><span>${escapeHtml(x.name)}</span><b>${dec(c.value(x))} ${cur.m.unit}</b></button>`;
  }).join("")+(order.length>CMP_ROWS?`<button class="link-btn" onclick="ui.open.${kind}=!ui.open.${kind};repaintCompare('${kind}')">${all?"Visa färre":`Visa alla ${order.length}`}</button>`:"");
  return `<section class="sec" id="${kind}"><div class="sec-head"><h2 class="display">${c.title}</h2></div>
    <p class="sec-sub">${c.sub}</p>
    ${tabs}${shown.length?compareChart(cur.m,shown,c.dates):`<p class="rg-note">${c.pick}</p>`}
    <div class="cmp-keys">${legend}</div></section>`;
}
function compareChart(m,list,dates){
  const W=chartWidth(),H=220,L=38,R=14,T=26,B=34;
  const vals=list.flatMap(x=>x.pts.map(q=>q.v)),tk=niceTicks(Math.min(...vals),Math.max(...vals),m.whole),y0=tk[0],y1=tk[tk.length-1];
  const starts=list.map(x=>dayNum(x.pts[0].date)),earliest=Math.min(...starts),from=i=>dates?earliest:starts[i];
  const span=Math.max(1,...list.map((x,i)=>dayNum(x.pts[x.pts.length-1].date)-from(i)));
  const X=d=>L+d/span*(W-L-R),Y=v=>T+(y1-v)/(y1-y0)*(H-T-B);
  const read=[];
  const lines=list.map((x,i)=>{
    const P=x.pts.map(q=>{const d=dayNum(q.date)-from(i);return {x:X(d),y:Y(q.v),v:q.v,at:dates?shortDate(q.date):`dag ${d}`}});
    P.forEach(q=>read.push([+q.x.toFixed(1),+q.y.toFixed(1),`${dec(q.v)} ${m.unit}`,`${x.name}, ${q.at}`]));
    return `<polyline class="gc-line" style="stroke:${x.color}" points="${P.map(q=>q.x.toFixed(1)+","+q.y.toFixed(1)).join(" ")}"/>${P.length>14?"":P.map(q=>`<circle class="gc-dot" style="fill:${x.color}" cx="${q.x}" cy="${q.y}" r="4"/>`).join("")}`;
  }).join("");
  const label=list.map(x=>`${x.name} från ${dec(x.pts[0].v)} till ${dec(x.pts[x.pts.length-1].v)}`).join(", "),band=goodBand(m.key,L,W-L-R,Y,y0,y1);
  const first=list[starts.indexOf(earliest)].pts[0].date,last=plusDays(first,span);
  return `<div class="gc"><svg class="gc-read" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(`${m.label} i ${m.unit}: ${label}`)}" data-pts="${escapeHtml(JSON.stringify(read))}">
    ${band}<g class="gc-grid">${tk.map(v=>`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L-8}" y="${Y(v)+4}" text-anchor="end">${dec(v,2)}</text>`).join("")}</g>
    ${lines}
    <text class="gc-x" x="${L}" y="${H-6}">${dates?escapeHtml(shortDate(first)):"dag 0"}</text><text class="gc-x" x="${W-R}" y="${H-6}" text-anchor="end">${dates?escapeHtml(shortDate(last)):`dag ${span}`}</text>
    ${chartMarker(T,H-B)}
  </svg><div class="gc-tip" hidden></div></div>${band?`<div class="rg-legend">${GOOD_KEY}</div>`:""}`;
}
function repaintCompare(kind){
  const el=$(kind);
  if(el)el.outerHTML=comparisonHtml(kind);
}
function setCompareMetric(kind,key){ui.cmpMetric[kind]=key;repaintCompare(kind)}
function toggleCompare(kind,key,id){
  const s=ui.cmpSlots[activeGroup+kind+key],i=s.indexOf(id);
  if(i>=0)s[i]=null;
  else{
    const free=s.indexOf(null);
    if(free<0){toast(COMPARE[kind].full);return}
    s[free]=id;
  }
  repaintCompare(kind);
}
