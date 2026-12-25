/* ───────── Calendar ─────────
   One month at a time. A day shows a photo from that day, or marks for what was done, and what is planned ahead.
   Tapping a day lists it below. ui.month is the month shown and ui.day the chosen day. */
const CAL_MARKS={Vattnad:"water",Gödslad:"feed"},CAL_NAMES={water:"Vatten",feed:"Näring",issue:"Problem",other:"Annat"};
/* Everything that happened, per day: Map of date → [{p, text, photo, mark}] */
function eventsPerDay(from,to){
  const days=new Map(),add=(date,x)=>{
    if(date<from||date>to)return;
    if(!days.has(date))days.set(date,[]);
    days.get(date).push(x);
  };
  scope().forEach(p=>{
    const watered=new Set();
    eventsOf(p).forEach(e=>{
      const text=e.short||e.type;
      if(/^vattnad/i.test(text))watered.add(e.date);
      add(e.date,{p,text,photo:e.photo,mark:CAL_MARKS[text.split(",")[0]]||(e.k==="issue"?"issue":"other")});
    });
    /* Waterings from the drop are not among the events of the plant */
    if(p.water)p.water.log.forEach(d=>{if(!watered.has(d))add(d,{p,text:"Vattnad",mark:"water"})});
  });
  return days;
}
function monthOf(iso,step=0){
  const n=+iso.slice(0,4)*12+ +iso.slice(5,7)-1+step;
  return `${Math.floor(n/12)}-${String(n%12+1).padStart(2,"0")}`;
}
/* Rows for one day. The same thing done to several plants is one row. */
function dayRows(list){
  const by=new Map();
  list.forEach(x=>{if(!by.has(x.text))by.set(x.text,[]);if(!by.get(x.text).includes(x.p))by.get(x.text).push(x.p)});
  return [...by].map(([text,ps])=>`<li>${ps.length===1?plantRow(ps[0],text)
    :`<div class="prow"><span class="prow-pic stack">${ps.slice(0,3).map(plantPic).join("")}</span><span class="prow-text"><b>${ps.length} växter</b><span>${escapeHtml(text)}: ${escapeHtml(ps.slice(0,4).map(p=>p.name).join(", "))}${ps.length>4?` och ${ps.length-4} till`:""}</span></span></div>`}</li>`).join("");
}
function calendarHtml(){
  const pool=scope();
  if(!pool.length)return "";
  const t=today(),first=pool.flatMap(p=>[p.createdAt,...p.photos.map(x=>x.date),...p.documents.map(x=>x.date)]).sort()[0],last=plusDays(t,AGENDA_DAYS);
  let month=ui.month||monthOf(t);
  month=month<monthOf(first)?monthOf(first):month>monthOf(last)?monthOf(last):month;
  const y=+month.slice(0,4),m=+month.slice(5),count=new Date(y,m,0).getDate(),iso=d=>`${month}-${String(d).padStart(2,"0")}`;
  const done=eventsPerDay(iso(1),iso(count)>t?t:iso(count)),plan=new Map();
  if(iso(count)>t)agendaItems().forEach(i=>{const d=numIso(i.n);if(d>t&&d.startsWith(month)){if(!plan.has(d))plan.set(d,[]);plan.get(d).push({p:i.p,text:i.type})}});
  const busy=[...done.keys()].sort();
  const day=ui.day&&(done.has(ui.day)||plan.has(ui.day))?ui.day:busy[busy.length-1]||[...plan.keys()].sort()[0]||"";
  const empty=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7;   /* the week starts on a Monday */
  const cells=Array.from({length:count},(_,i)=>{
    const d=iso(i+1),list=done.get(d)||[],planned=plan.get(d)||[],pic=list.find(x=>x.photo),marks=[...new Set(list.filter(x=>!x.photo).map(x=>x.mark))].slice(0,3);
    const cls=[pic?"pic":"",d===day?"on":"",d===t?"now":"",planned.length?"plan":""].filter(Boolean).join(" ");
    const inside=`${pic?`<img src="${imgSrc({id:pic.photo})}" data-pid="${pic.photo}" alt="" loading="lazy">`:""}<b>${i+1}</b>${marks.length?`<span>${marks.map(k=>`<i class="${k}"></i>`).join("")}</span>`:""}`;
    if(!list.length&&!planned.length)return `<div class="${cls}">${inside}</div>`;
    return `<button class="${cls}" aria-pressed="${d===day}" aria-label="${formatDate(d)}, ${planned.length&&!list.length?`${planned.length} planerat`:plural(list.length,"händelse","händelser")}" onclick="showDay('${d}')">${inside}</button>`;
  }).join("");
  const used=Object.keys(CAL_NAMES).filter(k=>[...done.values()].some(list=>list.some(x=>!x.photo&&x.mark===k)));
  const rows=dayRows(done.get(day)||plan.get(day)||[]);
  return `<section class="sec" id="calendar"><div class="sec-head"><h2 class="display">Kalender</h2><div class="cal-nav">
      <button aria-label="Förra månaden"${month<=monthOf(first)?" disabled":""} onclick="showMonth('${monthOf(month+"-01",-1)}')">${ic("prev")}</button>
      <strong>${cap(MONTHS_LONG[m-1])} ${y}</strong>
      <button aria-label="Nästa månad"${month>=monthOf(last)?" disabled":""} onclick="showMonth('${monthOf(month+"-01",1)}')">${ic("next")}</button></div></div>
    <div class="cal">${WEEKDAYS.slice(1).concat(WEEKDAYS[0]).map(w=>`<span class="cal-wd">${w}</span>`).join("")}${"<div></div>".repeat(empty)}${cells}</div>
    ${used.length?`<div class="rg-legend cal-key">${used.map(k=>`<span><i class="${k}"></i>${CAL_NAMES[k]}</span>`).join("")}</div>`:""}
    ${day?`<h3 class="cal-day">${dayLabel(dayNum(day))}</h3><ul class="cal-list">${rows}</ul>`:`<p class="muted">Inget hände den här månaden.</p>`}</section>`;
}
function repaintCalendar(){
  const el=$("calendar");
  if(el)el.outerHTML=calendarHtml();
}
function showMonth(m){ui.month=m;ui.day="";repaintCalendar()}
function showDay(d){ui.day=d;repaintCalendar()}
