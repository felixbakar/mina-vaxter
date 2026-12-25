/* ───────── What gives new leaves ─────────
   Every gap between two new leaves is sorted by where the plant stood, the season, the light and whether it was fed.
   The averages show a connection, not a cause, and small groups are uncertain. That is said on the page. */
const GAPS_NEEDED=2;   /* gaps in a group before it is shown */
const LIGHT_STEPS=[[100,"Under 100 PPFD"],[200,"100 till 200 PPFD"],[400,"200 till 400 PPFD"],[Infinity,"Över 400 PPFD"]];
/* The value of a field in the entry closest to the middle of the gap, and no more than two months from it */
function valueDuring(p,key,gap){
  const mid=(dayNum(gap.from)+dayNum(gap.to))/2;
  let best=61.5,value=null;
  for(const d of p.documents){
    if(!d[key])continue;
    const far=Math.abs(dayNum(d.date)-mid);
    if(far<best){best=far;value=d[key]}
  }
  return value;
}
const LEAF_FACTORS={
  /* A plant that was moved while the leaf was on its way says nothing about either place */
  place:{label:"Plats",of:g=>{
    const at=placeOn(g.p,g.from);
    return at!==placeOn(g.p,g.to)?null:g.p.moves?at:valueDuring(g.p,"place",g)||at||null;
  }},
  season:{label:"Årstid",of:g=>cap(SEASON_NAMES[+numIso(Math.round((dayNum(g.from)+dayNum(g.to))/2)).slice(5,7)-1])},
  light:{label:"Ljus",of:g=>{const v=num(valueDuring(g.p,"ppfd",g));return v===null?null:LIGHT_STEPS.find(s=>v<s[0])[1]}},
  feed:{label:"Näring",of:g=>{
    const fed=g.p.documents.filter(d=>d.fertilized).map(d=>d.date).sort();
    /* A plant that has never been fed in the app says nothing about feeding */
    return !fed.length||fed[0]>g.to?null:fed.some(d=>d>=g.from&&d<=g.to)?"Fick näring":"Utan näring";
  }}
};
function gapsOf(p){
  const dates=plantPhotos(p).filter(x=>x.newLeaf).map(x=>x.date);
  return dates.slice(1).map((to,i)=>({p,from:dates[i],to,days:daysBetween(dates[i],to)})).filter(g=>g.days>0);
}
function leafGaps(){return scope().flatMap(gapsOf)}
/* Groups with enough gaps, fastest first. A single group has nothing to be compared with. */
function leafGroups(gaps,key){
  const by=new Map();
  gaps.forEach(g=>{const k=LEAF_FACTORS[key].of(g);if(k)by.set(k,[...(by.get(k)||[]),g.days])});
  const out=[...by].filter(([,v])=>v.length>=GAPS_NEEDED).map(([name,v])=>({name,n:v.length,avg:Math.round(v.reduce((a,b)=>a+b,0)/v.length)})).sort((a,b)=>a.avg-b.avg);
  return out.length>1?out:[];
}
function insightsHtml(){
  const gaps=leafGaps(),found=Object.keys(LEAF_FACTORS).map(key=>({key,list:leafGroups(gaps,key)})).filter(x=>x.list.length);
  if(!found.length)return "";
  const cur=found.find(x=>x.key===ui.factor)||found[0],best=cur.list[0];
  return `<section class="sec" id="insights"><div class="sec-head"><h2 class="display">Vad ger blad?</h2></div>
    ${found.length>1?`<div class="metric-row" role="group" aria-label="Jämför efter">${found.map(x=>`<button class="preset${x===cur?" on":""}" aria-pressed="${x===cur}" onclick="setFactor('${x.key}')">${LEAF_FACTORS[x.key].label}</button>`).join("")}</div>`:""}
    <dl class="speed">${cur.list.map((x,i)=>`<div class="${i?"":"best"}"><dt>${escapeHtml(x.name)}</dt><dd>${plural(x.avg,"dag","dagar")}</dd><i style="width:${Math.max(6,Math.round(best.avg/x.avg*100))}%"></i></div>`).join("")}</dl>
    <p class="rg-note small">Snitt mellan nya blad, längre stapel är snabbare. Räknat på ${plural(cur.list.reduce((s,x)=>s+x.n,0),"mellanrum","mellanrum")}${cur.list.some(x=>x.n<4)?", så siffrorna är osäkra än":""}.</p></section>`;
}
function setFactor(k){
  ui.factor=k;
  const el=$("insights");
  if(el)el.outerHTML=insightsHtml();
}
