/* ───────── Moves, and places that get another name ─────────
   When a plant gets another place, the day and the place it came from are remembered in p.moves: [{date, from, to}], the
   oldest first. That tells where it stood when an older reading was taken or a leaf came out. */
const MOVES_MAX=100;
function normalizeMoves(list){
  const out=objectsOf(list).filter(m=>goodDate(m.date)&&textOf(m.from).trim()).map(m=>({date:m.date,from:textOf(m.from).trim(),to:textOf(m.to).trim()}))
    .filter(m=>m.from!==m.to).sort(byDate).slice(-MOVES_MAX);
  return out.length?out:null;
}
/* A place is known by its name, so "växtskåpet" is taken for the Växtskåpet where other plants already stand */
function knownPlace(name,ids=[]){
  const same=placesOf(scope().filter(p=>!ids.includes(p.id))).find(x=>x.name.toLowerCase()===name.toLowerCase());
  return same?same.name:name;
}
/* Called before the place of a plant is changed. A second change on the same day corrects the first. */
function noteMove(p,to){
  const from=p.info&&p.info.plats||"",moves=(p.moves||[]).slice(),last=moves[moves.length-1];
  if(!from||from===to)return;
  if(last&&last.date===today()){
    moves.pop();
    if(last.from!==to)moves.push({...last,to});
  }else moves.push({date:today(),from,to});
  if(moves.length)p.moves=moves;else delete p.moves;
}
/* Where the plant stood on a day */
function placeOn(p,date){
  const next=(p.moves||[]).find(m=>m.date>date);
  return next?next.from:p.info&&p.info.plats||"";
}
/* The latest reading of the plant where it stands now. What was measured before it was moved says nothing about that. */
function readingHere(p,key){
  const moved=(p.moves||[]).map(m=>m.date).pop()||"";
  return metricPoints(p,key).filter(q=>q.date>=moved).pop()||null;
}
/* Whether new leaves have come clearly faster or slower since the latest move: {move, before, after} in days per leaf, or
   null. A leaf that was on its way during the move counts for neither place. */
const MOVE_SHOWN=180,MOVE_DIFF=.25;
function moveEffect(p){
  const move=(p.moves||[]).slice(-1)[0],prev=(p.moves||[]).slice(-2,-1)[0];
  if(!move||!move.to||daysBetween(move.date,today())>MOVE_SHOWN)return null;
  const pace=list=>list.length>=GAPS_NEEDED?Math.round(list.reduce((s,g)=>s+g.days,0)/list.length):null,gaps=gapsOf(p);
  const before=pace(gaps.filter(g=>g.to<=move.date&&(!prev||g.from>=prev.date))),after=pace(gaps.filter(g=>g.from>=move.date));
  return before&&after&&Math.abs(after-before)>=before*MOVE_DIFF?{move,before,after}:null;
}
function moveEvents(p){
  return (p.moves||[]).map(m=>({date:m.date,k:"",icon:"move",type:m.to?`Flyttad till ${m.to}`:`Flyttad från ${m.from}`,note:m.to?`Från ${m.from}`:""}));
}

/* ── Another name for a place ──
   The name is what ties readings, sensor logs, moves and the map to a place, so it is changed in all of them. */
async function renamePlace(from,to){
  const group=activeGroup,name=s=>s===from?to:s;
  await changeTogether([...plants,...trash].filter(p=>groupOf(p)===group),p=>{
    const here=p.info&&p.info.plats===from,read=p.documents.filter(d=>d.place===from),moved=(p.moves||[]).some(m=>m.from===from||m.to===from);
    if(!here&&!read.length&&!moved)return false;
    if(here)p.info=Object.assign({},p.info,{plats:to});
    read.forEach(d=>{d.place=to});
    if(moved){
      const moves=normalizeMoves(p.moves.map(m=>({...m,from:name(m.from),to:name(m.to)})));
      if(moves)p.moves=moves;else delete p.moves;
    }
  });
  if(climate.some(c=>c.group===group&&c.place===from)){
    const mine=c=>c.group===group&&c.place===from;
    /* Where both places have a day, the one that keeps its name decides */
    await saveClimate(withClimate(climate.filter(mine).map(c=>({...c,place:to})),climate.filter(c=>!mine(c))));
  }
  const map=maps.find(m=>m.group===group&&m.place===from);
  if(map)await saveShared("maps",maps.some(m=>m.group===group&&m.place===to)?maps.filter(m=>m!==map):maps.map(m=>m===map?{...m,place:to,at:new Date().toISOString()}:m));
  if(ui.filter==="plats:"+from)ui.filter="plats:"+to;
  if(ui.place===from)ui.place=to;
}
async function askPlaceName(from){
  const to=(await ask({title:"Byt namn på platsen",text:"Mätvärden, karta och växter följer med.",input:from,ok:"Spara"})||"").trim().slice(0,40);
  if(!to||to===from)return;
  const taken=placesOf(scope()).some(x=>x.name===to);
  if(taken&&!(await ask({title:`Slå ihop med ${to}?`,text:`${to} finns redan. Växter och mätvärden från ${from} läggs dit. Det går inte att ångra.`,ok:"Slå ihop"})))return;
  await renamePlace(from,to);
  render();
  toast(taken?`${from} ingår nu i ${to}`:`Platsen heter nu ${to}`,taken?null:{label:"Ångra",run:async()=>{await renamePlace(to,from);render();toast(`Platsen heter ${from} igen`)}});
}
