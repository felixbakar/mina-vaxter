/* ───────── New water for cuttings ─────────
   A cutting that roots in water needs fresh water now and then. cutting.change = {every (days), since (the latest
   change, or the day the reminder was turned on), snooze}. The reminder ends by itself when the cutting is potted or moved to another medium. */
const CHANGE_CHOICES=[[0,"Ingen påminnelse"],[4,"Var fjärde dag"],[7,"Varje vecka"],[10,"Var tionde dag"],[14,"Varannan vecka"]];
const CHANGE_START=7;
function changeOptions(value){
  return CHANGE_CHOICES.concat(CHANGE_CHOICES.some(c=>c[0]===value)?[]:[[value,`Var ${value}:e dag`]]).map(([v,l])=>`<option value="${v}"${v===value?" selected":""}>${l}</option>`).join("");
}
function changeInfo(p){
  const c=p&&p.cutting;
  if(!c||!c.change||c.pottedDate||c.medium!=="Vatten"||isGone(p))return null;
  const due=plusDays(c.change.since,c.change.every);
  return {last:c.change.since,due,daysLeft:dayNum(due)-dayNum(today())};
}
function changeDue(p){
  const i=changeInfo(p),s=i&&p.cutting.change.snooze;
  return !i||i.daysLeft>0||(s&&s>today())?null:i;
}
function changeDueRow(p,i){
  return dueCard("change",{list:[p],title:currentPlant()?"Byt vatten":`Byt vatten till ${escapeHtml(p.name)}`,sub:`Senast ${dm(i.last)}, ${agoText(i.last)}`,
    done:["Bytt",`changeWater(['${p.id}'])`],later:["Senare",`snoozeChange('${p.id}')`]});
}
function allChanged(){changeWater(scope().filter(changeDue).map(p=>p.id))}
async function changeWater(ids){
  const before=new Map();
  await changeTogether(ids.map(plantById),p=>{
    if(!p.cutting||!p.cutting.change)return false;
    before.set(p.id,{...p.cutting.change});
    Object.assign(p.cutting.change,{since:today(),snooze:null});
  });
  if(!before.size)return;
  render();
  toast(before.size===1?"Vattnet är bytt":`Vattnet är bytt till ${before.size} sticklingar`,{label:"Ångra",run:async()=>{
    await changeTogether([...before.keys()].map(plantById),p=>{
      if(!p.cutting||!p.cutting.change)return false;
      p.cutting.change=before.get(p.id);
    });
    render();
    toast("Vattenbytet är ångrat");
  }});
}
async function snoozeChange(id){
  const p=plantById(id);
  if(!p||!p.cutting||!p.cutting.change)return;
  p.cutting.change.snooze=plusDays(today(),1);
  await put(p);
  render();
  toast("Vi påminner igen imorgon");
}
/* The choice is only there for cuttings in water */
function syncChange(){$("cutChangeRow").hidden=$("cutMedium").value!=="Vatten"}
function syncSplitChange(){$("splitChangeRow").hidden=$("splitMedium").value!=="Vatten"}
$("cutMedium").addEventListener("change",syncChange);
$("splitMedium").addEventListener("change",syncSplitChange);

/* The cuttings that are rooting right now, on their way through the days when roots usually show */
function rootingRows(){
  const rows=scope().filter(p=>!isGone(p)).map(p=>({p,c:cuttingInfo(p)})).filter(x=>x.c&&!x.c.potted).sort((a,b)=>b.c.days-a.c.days).map(({p,c})=>{
    const [lo,hi]=rootWindow(c.medium),max=hi*1.5,at=d=>Math.min(100,d/max*100);
    const text=c.firstRootDay!==null?`Rötter dag ${c.firstRootDay}, nu dag ${c.days}`:`Dag ${c.days}${c.medium?` i ${c.medium.toLowerCase()}`:""}`;
    return `<div class="root-row">${plantRow(p,text)}<div class="root-line" aria-hidden="true"><i class="when" style="left:${at(lo)}%;width:${at(hi)-at(lo)}%"></i><i class="${c.firstRootDay!==null?"rooted":""}" style="left:${Math.max(2,at(c.firstRootDay!==null?c.firstRootDay:c.days))}%"></i></div></div>`;
  }).join("");
  return rows&&`${rows}<p class="rg-note small">Det gröna är dagarna då rötter brukar synas.</p>`;
}
