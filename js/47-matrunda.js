/* ───────── Measuring round ─────────
   Height, leaves and the largest leaf of several plants, or the light where they stand, one after the other without
   opening each of them. */
const TOUR_FIELDS={ppfd:"tourPpfd",height:"tourHeight",leaves:"tourLeaves",largestLeaf:"tourLargest"};
const TOUR_SIZE=["height","leaves","largestLeaf"],TOUR_LIGHT=["ppfd"];
let tour=null;   /* {ids, keys: what is measured, i, added: [[plantId, entryId, whether it was saved (a promise)]]} */
function startTour(ids,keys=TOUR_SIZE){
  if(!ids.length)return;
  tour={ids:walkOrder(ids),keys,i:0,added:[]};
  for(const k in TOUR_FIELDS)$(TOUR_FIELDS[k]).parentElement.hidden=!keys.includes(k);
  $("tourTitle").textContent=keys===TOUR_LIGHT?"Mät ljuset":"Mätrunda";
  paintTour();
  $("tourDialog").showModal();
  tourFocus();
}
function tourFocus(){$(TOUR_FIELDS[tour.keys[0]]).focus()}
/* The plant whose turn it is, with its latest values shown in the empty fields */
function paintTour(){
  const p=plantById(tour.ids[tour.i]),last=tour.i===tour.ids.length-1;
  sheetFor("tourDialog",p);
  $("tourCount").textContent=`Växt ${tour.i+1} av ${tour.ids.length}`;
  for(const k in TOUR_FIELDS){
    const q=k==="leaves"?leavesNow(p):k==="ppfd"?readingHere(p,k):metricPoints(p,k).pop(),v=q&&(k==="leaves"?q.n:q.v),el=$(TOUR_FIELDS[k]);
    el.value="";
    el.placeholder=v?`senast ${dec(v)}`:"";
  }
  $("tourNext").textContent=last?"Spara":"Nästa";
  $("tourSkip").textContent=last?"Avsluta":"Hoppa över";
}
function tourStep(){
  if(++tour.i<tour.ids.length){paintTour();tourFocus();return}
  $("tourDialog").close();
}
async function tourSave(){
  const p=plantById(tour.ids[tour.i]),v={};
  for(const k in TOUR_FIELDS)v[k]=$(TOUR_FIELDS[k]).value.trim();
  const problem=readingProblem(v);
  if(problem){toast(problem);return}
  if(p&&Object.values(v).some(x=>x!=="")){
    const d=Object.assign(emptyDoc(today()),v),had=p.documents;
    stampPlace(p,d);
    p.documents=[...had,d];
    /* The next plant is shown at once, in the same tap, otherwise the iPhone keyboard closes between them. A save that
       fails is reported by put, and is not counted when the round is over. */
    tour.added.push([p.id,d.id,put(p).then(()=>true,()=>false)]);
  }
  tourStep();
}
/* What has been filled in is kept however the round ends */
async function finishTour(){
  if(!tour)return;
  const all=tour.added,added=[];
  tour=null;
  for(const x of all)if(await x[2])added.push(x);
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
$("tourNext").onclick=()=>{restAfterTap($("tourNext"));tourSave()};
$("tourSkip").onclick=()=>{restAfterTap($("tourSkip"));tourStep()};
$("tourDialog").addEventListener("close",e=>{if(e.target===$("tourDialog")&&!$("tourDialog").open)finishTour()});
/* Enter goes to the next field, and from the last one to the next plant */
Object.keys(TOUR_FIELDS).forEach(k=>$(TOUR_FIELDS[k]).addEventListener("keydown",e=>{
  if(e.key!=="Enter")return;
  e.preventDefault();
  const next=tour.keys[tour.keys.indexOf(k)+1];
  if(next)$(TOUR_FIELDS[next]).focus();else tourSave();
}));
/* The chosen plants in "Logga flera" */
$("bulkMeasure").onclick=()=>{
  const ids=bulkPlants.map(p=>p.id).filter(id=>bulkSel.has(id));
  $("bulkDialog").close();
  startTour(ids);
};
