/* ───────── Milestones ─────────
   Worked out from the photos, the measurements and the family, so there is nothing extra to fill in. */
const LEAF_MARKS=[1,5,10,25,50,75,100,150,200],LEAF_CM=[10,20,30,40,50,60,80,100],HEIGHT_CM=[50,100,150,200,250,300];
/* The day the plant came: bought, started as a cutting, or first seen in the app */
function homeSince(p){
  if(p.info&&goodDate(p.info.kopt)&&p.info.kopt<=today())return p.info.kopt;
  if(p.cutting&&p.cutting.startDate)return p.cutting.startDate;
  return [p.createdAt,...plantPhotos(p).map(x=>x.date)].filter(Boolean).sort()[0]||today();
}
function yearsLater(iso,n){
  const d=`${+iso.slice(0,4)+n}${iso.slice(4)}`;
  return goodDate(d)?d:`${+iso.slice(0,4)+n}-03-01`;   /* 29 February */
}
/* Reached milestones, latest first: {date, big, unit, icon, small, photo}. big is a number, and icon is shown where there is none. */
function milestonesOf(p){
  const out=[],end=p.left?p.left.date:isSold(p)?p.sale.soldDate:today(),from=homeSince(p);
  const leaves=plantPhotos(p).filter(x=>x.newLeaf);
  LEAF_MARKS.forEach(n=>{const x=leaves[n-1];if(x)out.push({date:x.date,big:n,small:n===1?"första bladet":"nya blad",photo:x.id})});
  /* The first measurement says what the plant was like when it came. Only what it has grown to since then counts. */
  const grown=(key,marks,big,small)=>{
    const pts=metricPoints(p,key);
    marks.forEach(cm=>{const q=pts.find(q=>q.v>=cm);if(q&&q!==pts[0])out.push({date:q.date,...big(cm),small})});
  };
  grown("largestLeaf",LEAF_CM,cm=>({big:cm,unit:"cm"}),"största blad");
  grown("height",HEIGHT_CM,heightMark,"på höjden");
  const c=cuttingInfo(p);
  if(c&&c.firstRootsDate)out.push({date:c.firstRootsDate,icon:"root",small:`rötter efter ${plural(c.firstRootDay,"dag","dagar")}`});
  if(c&&c.pottedDate)out.push({date:c.pottedDate,icon:"pot",small:"planterad i jord"});
  const kids=childrenOf(p.id).filter(k=>k.cutting&&k.cutting.startDate).sort((a,b)=>a.cutting.startDate.localeCompare(b.cutting.startDate));
  if(kids.length)out.push({date:kids[0].cutting.startDate,icon:"cutting",small:"första sticklingen"});
  const hundred=plusDays(from,100);
  if(hundred<=end)out.push({date:hundred,big:100,small:"dagar hemma"});
  for(let n=1,d;(d=yearsLater(from,n))<=end;n++)out.push({date:d,big:n,unit:"år",small:"hemma"});
  return out.sort(latestFirst);
}
/* When the next round height is reached at the pace of the latest three months: {big, unit, date}. Null when the
   measurements are too few, too old or do not grow, or when it is more than two years away. */
const PACE_DAYS=90;
function heightGoal(p){
  const pts=metricPoints(p,"height"),last=pts[pts.length-1];
  if(isGone(p)||pts.length<2||daysBetween(last.date,today())>PACE_DAYS)return null;
  const recent=pts.find(q=>daysBetween(q.date,last.date)<=PACE_DAYS),first=recent===last?pts[pts.length-2]:recent;
  const days=daysBetween(first.date,last.date),pace=(last.v-first.v)/days,cm=HEIGHT_CM.find(n=>n>last.v);
  if(days<14||!(pace>0)||!cm)return null;
  const date=[plusDays(last.date,Math.ceil((cm-last.v)/pace)),plusDays(today(),1)].sort()[1];
  return daysBetween(today(),date)>730?null:Object.assign({date},heightMark(cm));
}
function heightMark(cm){return cm<100?{big:cm,unit:"cm"}:{big:dec(cm/100),unit:"m"}}
function aroundText(iso){return daysBetween(today(),iso)<60?`runt ${dm(iso)}`:`i ${MONTHS_LONG[+iso.slice(5,7)-1]} ${iso.slice(0,4)}`}
/* The next round number of leaves, the next height or the next day to celebrate, whichever is closest */
function nextMilestone(p){
  if(isGone(p))return null;
  const have=plantPhotos(p).filter(x=>x.newLeaf).length,goal=LEAF_MARKS.find(n=>n>have),f=leafForecast(p),from=homeSince(p);
  const list=[];
  if(goal&&f)list.push({date:plusDays(f.date,(goal-have-1)*f.avg),big:goal,small:"nya blad",left:`${goal-have} kvar`});
  const tall=heightGoal(p);
  if(tall)list.push({...tall,small:"på höjden",left:aroundText(tall.date)});
  let day=plusDays(from,100),big=100,unit="",small="dagar hemma";
  for(let n=1;day<=today();n++){day=yearsLater(from,n);big=n;unit="år";small="hemma"}
  list.push({date:day,big,unit,small,left:`om ${plural(daysBetween(today(),day),"dag","dagar")}`});
  return list.sort(byDate)[0];
}
const MILESTONES_SHOWN=5;
function markText(m){return [m.big,m.unit,m.small].filter(Boolean).join(" ")}
function milestonesHtml(p){
  const all=milestonesOf(p),next=nextMilestone(p),open=!!ui.open.marks;
  if(!all.length&&!next)return "";
  const mark=(m,foot)=>`<b class="display">${m.icon?ic(m.icon):m.big}${m.unit?` <small>${m.unit}</small>`:""}</b><span>${m.small}</span><time>${foot}</time>`;
  const items=(open?all:all.slice(0,MILESTONES_SHOWN)).map(m=>m.photo
    ?`<li><button onclick="openPhotoById('${p.id}','${m.photo}')" aria-label="${markText(m)}, visa bilden">${mark(m,shortDate(m.date))}</button></li>`
    :`<li><div>${mark(m,shortDate(m.date))}</div></li>`);
  if(next)items.unshift(`<li class="next"><div>${mark(next,cap(next.left))}</div></li>`);
  return `<section class="sec" id="milestones"><div class="sec-head"><h2 class="display">Milstolpar</h2>${all.length?`<span class="count">${all.length}</span>`:""}</div>
    <ul class="marks">${items.join("")}</ul>
    ${all.length>MILESTONES_SHOWN?`<button class="link-btn" onclick="toggleOpen('marks')">${open?"Visa färre":`Visa alla ${all.length}`}</button>`:""}</section>`;
}
/* On the day itself the photo in the collection says so. A new leaf is already announced when it is saved. */
function todaysMilestone(p){
  const m=milestonesOf(p).find(m=>m.date===today()&&!m.photo);
  return m?cap(markText(m)):"";
}
