/* ───────── Two plants at the same age ─────────
   Shows two plants beside each other as they looked the same number of days after the start, for example two cuttings
   in different media. The start is when the cutting was made, otherwise the first photo. */
function ageStart(p){return p.cutting&&p.cutting.startDate||mainPhotos(p)[0].date}
function ageSpan(p){const ph=mainPhotos(p);return daysBetween(ageStart(p),ph[ph.length-1].date)}
/* Those with the most photos first */
function ageCandidates(){return scope().map(p=>({p,n:mainPhotos(p).length})).filter(x=>x.n>1&&ageSpan(x.p)>0).sort((a,b)=>b.n-a.n).map(x=>x.p)}
/* The photo closest to the day, and how many new leaves there had been by then */
function atAge(p,day){
  const start=dayNum(ageStart(p)),ph=mainPhotos(p),age=x=>dayNum(x.date)-start;
  const x=ph.reduce((a,b)=>Math.abs(age(b)-day)<Math.abs(age(a)-day)?b:a);
  return {photo:x,day:Math.max(0,age(x)),leaves:plantPhotos(p).filter(q=>q.newLeaf&&q.date<=x.date).length};
}
function agePair(list){
  const pick=(id,not)=>list.find(p=>p.id===id&&p!==not)||list.find(p=>p!==not),a=pick(ui.ageA,null);
  return [a,pick(ui.ageB,a)];
}
function sameAgeHtml(){
  const list=ageCandidates();
  if(list.length<2)return "";
  /* The slider ends where the younger of the two ends, so that there is always something to compare with */
  const pair=agePair(list),max=Math.min(...pair.map(ageSpan)),day=Math.min(ui.ageDay===undefined?max:ui.ageDay,max);
  const col=(p,side)=>{
    const s=atAge(p,day);
    return `<div><select aria-label="Växt ${side}" onchange="setAge('age${side}',this.value)">${list.map(q=>`<option value="${q.id}"${q===p?" selected":""}>${escapeHtml(q.name)}</option>`).join("")}</select>
      <button onclick="openPlant('${p.id}')" aria-label="Öppna ${escapeHtml(p.name)}"><img id="age${side}Img" src="${imgSrc(s.photo)}" data-pid="${s.photo.id}" alt=""><b class="display" id="age${side}Day">Dag ${s.day}</b></button>
      <span id="age${side}Text">${ageText(p,s)}</span></div>`;
  };
  return `<section class="sec" id="sameAge"><div class="sec-head"><h2 class="display">Samma ålder</h2></div>
    <p class="sec-sub">Dagar sedan sticklingen togs eller första bilden</p>
    <div class="ages">${col(pair[0],"A")}${col(pair[1],"B")}</div>
    <input type="range" class="age-range" min="0" max="${max}" value="${day}" aria-label="Ålder i dagar" aria-valuetext="Dag ${day}" oninput="showAge(this)"></section>`;
}
function ageText(p,s){
  const c=cuttingInfo(p);
  return [s.leaves?plural(s.leaves,"nytt blad","nya blad"):"Inga nya blad",c&&c.medium?`i ${c.medium.toLowerCase()}`:""].filter(Boolean).map(escapeHtml).join(" ");
}
function setAge(key,id){
  /* Choosing the plant on the other side swaps the two */
  const pair=agePair(ageCandidates()),other=key==="ageA"?"ageB":"ageA",now=pair[key==="ageA"?0:1],opposite=pair[key==="ageA"?1:0];
  ui[key]=id;
  ui[other]=opposite.id===id?now.id:opposite.id;
  const el=$("sameAge");
  if(el)el.outerHTML=sameAgeHtml();
}
function showAge(range){
  const day=ui.ageDay=Number(range.value);
  range.setAttribute("aria-valuetext",`Dag ${day}`);
  agePair(ageCandidates()).forEach((p,i)=>{
    const s=atAge(p,day),side="AB"[i],img=$(`age${side}Img`);
    if(img.dataset.pid!==s.photo.id)showPhoto(img,s.photo.id);
    $(`age${side}Day`).textContent=`Dag ${s.day}`;
    $(`age${side}Text`).innerHTML=ageText(p,s);
  });
}
