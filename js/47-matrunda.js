/* ───────── Measuring round ─────────
   Height, leaves and the largest leaf of several plants, one after the other, without opening each of them. */
const TOUR_FIELDS={height:"tourHeight",leaves:"tourLeaves",largestLeaf:"tourLargest"};
let tour=null;   /* {ids, i, added: [[plantId, entryId]]} */
function startTour(ids){
  if(!ids.length)return;
  tour={ids,i:0,added:[]};
  paintTour();
  $("tourDialog").showModal();
  $("tourHeight").focus();
}
/* The plant whose turn it is, with its latest values shown in the empty fields */
function paintTour(){
  const p=plantById(tour.ids[tour.i]),last=tour.i===tour.ids.length-1;
  sheetFor("tourDialog",p);
  $("tourCount").textContent=`Växt ${tour.i+1} av ${tour.ids.length}`;
  for(const k in TOUR_FIELDS){
    const q=k==="leaves"?leavesNow(p):metricPoints(p,k).pop(),v=q&&(k==="leaves"?q.n:q.v),el=$(TOUR_FIELDS[k]);
    el.value="";
    el.placeholder=v?`senast ${dec(v)}`:"";
  }
  $("tourNext").textContent=last?"Spara":"Nästa";
  $("tourSkip").textContent=last?"Avsluta":"Hoppa över";
}
function tourStep(){
  if(++tour.i<tour.ids.length){paintTour();$("tourHeight").focus();return}
  $("tourDialog").close();
}
async function tourSave(){
  const p=plantById(tour.ids[tour.i]),v={};
  for(const k in TOUR_FIELDS)v[k]=$(TOUR_FIELDS[k]).value.trim();
  const problem=readingProblem(v);
  if(problem){toast(problem);return}
  if(p&&Object.values(v).some(x=>x!=="")){
    const d=Object.assign(emptyDoc(today()),v),had=p.documents;
    p.documents=[...had,d];
    tour.added.push([p.id,d.id]);
    /* The next plant is shown at once, in the same tap, otherwise the iPhone keyboard closes between them */
    put(p).catch(()=>{});
  }
  tourStep();
}
/* What has been filled in is kept however the round ends */
function finishTour(){
  if(!tour)return;
  const added=tour.added;
  tour=null;
  render();
  if(!added.length)return;
  toast(`${plural(added.length,"växt","växter")} mättes`,{label:"Ångra",run:async()=>{
    const list=added.map(([id,doc])=>{
      const p=plantById(id);
      if(p)p.documents=p.documents.filter(d=>d.id!==doc);
      return p;
    }).filter(Boolean);
    await putTogether(list);
    render();
    toast("Mätningarna är borttagna");
  }});
}
$("tourNext").onclick=tourSave;
$("tourSkip").onclick=tourStep;
$("tourDialog").addEventListener("close",e=>{if(e.target===$("tourDialog")&&!$("tourDialog").open)finishTour()});
/* Enter goes to the next field, and from the last one to the next plant */
Object.values(TOUR_FIELDS).forEach((id,i,all)=>$(id).addEventListener("keydown",e=>{
  if(e.key!=="Enter")return;
  e.preventDefault();
  if(all[i+1])$(all[i+1]).focus();else tourSave();
}));
/* The chosen plants in "Logga flera" */
$("bulkMeasure").onclick=()=>{
  const ids=bulkPlants.map(p=>p.id).filter(id=>bulkSel.has(id));
  $("bulkDialog").close();
  startTour(ids);
};
