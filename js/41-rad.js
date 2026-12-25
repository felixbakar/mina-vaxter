/* ───────── Worth a thought ─────────
   Short remarks built from the user's own figures, shown under "Skötsel". They are hints, not reminders: nothing is due,
   and each can be hidden for a month. plant.hints = {kind: the day it was hidden}.

   The guideline values for monstera follow NC State Extension (16 to 29 °C and high humidity) and New York Botanical
   Garden (growth resumes at about 18 °C after a cooler winter rest). 50 % is where common advice for indoor humidity starts. */
const HINT_HIDE=30,HINT_FRESH=45,HINTS_SHOWN=3;
const CLIMATE={cold:16,hot:29,dry:50,dark:5};
/* The latest value of a reading, if it is recent enough to say something about now */
function freshReading(p,key){
  const q=latestClimate(p,key);
  return q&&daysBetween(q.date,today())<=HINT_FRESH?q:null;
}
/* The latest value from the plant itself or from a sensor where it stands: {date, v}. Without either, the air is taken
   from what was last measured on another plant at the same place. Light differs from shelf to shelf, so that is not. */
function latestClimate(p,key){
  const own=readingHere(p,key),at=p.info&&p.info.plats,group=groupOf(p);
  const there=at?climate.filter(c=>c.group===group&&c.place===at&&c[key]).pop():null;
  if(there&&(!own||there.date>=own.date))return {date:there.date,v:there[key][0]};
  return own||(at&&key!=="ppfd"&&group===activeGroup?placePoints(at,key).pop()||null:null);
}
/* What a temperature or a humidity means for monstera: {kind, title, text}, or null when it is fine */
function climateRemark(key,v){
  const best=`Monstera växer bäst mellan ${CLIMATE.cold} och ${CLIMATE.hot} °C.`;
  if(key==="temperature"&&v<CLIMATE.cold)return {kind:"cold",icon:"temp",title:`${dec(v)} °C är svalt`,text:best};
  if(key==="temperature"&&v>CLIMATE.hot)return {kind:"hot",icon:"temp",title:`${dec(v)} °C är varmt`,text:best};
  if(key==="humidity"&&v<CLIMATE.dry)return {kind:"dry",icon:"humidity",title:`${dec(v)} % luftfuktighet är torrt`,text:`Monstera trivs i hög luftfuktighet, gärna över ${CLIMATE.dry} %.`};
  return null;
}
/* The values that suit the collection, to be shaded in a chart: [from, to], or null when there is no guideline */
function goodRange(key){
  if(activeGroup!=="monstera")return null;
  return key==="temperature"?[CLIMATE.cold,CLIMATE.hot]:key==="humidity"?[CLIMATE.dry,100]:null;
}
/* The same remarks for a place, from its latest readings */
function climateHtml(readings){
  if(activeGroup!=="monstera")return "";
  return readings.filter(r=>daysBetween(r.date,today())<=HINT_FRESH).map(r=>climateRemark(r.key,r.v)).filter(Boolean)
    .map(x=>`<p class="place-note">${ic(x.icon)}<span>${{cold:"Svalt",hot:"Varmt",dry:"Torrt"}[x.kind]} för monstera. ${x.kind==="dry"?`Gärna över ${CLIMATE.dry} %.`:`Bäst är ${CLIMATE.cold} till ${CLIMATE.hot} °C.`}</span></p>`).join("");
}
function hintsOf(p){
  if(isGone(p))return [];
  const out=[],add=(kind,icon,title,text)=>out.push({kind,icon,title,text});
  const winter=[11,0,1].includes(+today().slice(5,7)-1),nth=n=>`var ${n}:${ordinalEnd(n)} dag`;
  if(groupOf(p)==="monstera"){
    ["temperature","humidity"].forEach(key=>{
      const q=freshReading(p,key),x=q&&climateRemark(key,q.v);
      if(x)add(x.kind,x.icon,x.title,`Mätt ${dm(q.date)}. ${x.text}`);
    });
    const l=dliInfo(p);
    if(l.dli!==null&&l.dli<CLIMATE.dark&&daysBetween(l.date,today())<=HINT_FRESH)add("dark","light",`${dec(l.dli)} mol ljus per dygn är lågt`,"Flytta växten närmare lampan eller fönstret, eller låt lampan lysa längre.");
  }
  const f=leafForecast(p);
  if(f&&f.daysLeft<-14&&-f.daysLeft>f.avg/2)add("late","leaf",`Nästa blad är ${-f.daysLeft} dagar sent`,`Växten brukar få ett blad ${nth(f.avg)}. ${winter?"På vintern är det vanligt att det går långsammare.":"Titta på ljuset och på rötterna."}`);
  const m=moveEffect(p);
  if(m)add("move-"+m.move.date,"move",`Nya blad kommer ${m.after<m.before?"snabbare":"långsammare"} sedan flytten`,`Ett blad ${nth(m.after)} i ${m.move.to}, mot ${nth(m.before)} i ${m.move.from}. Årstiden kan också spela in.`);
  const pot=lastRepotted(p),months=pot?Math.floor(daysBetween(pot,today())/MONTH):0;
  if(months>=24&&!p.repot)add("pot","pot",`Samma kruka i ${plural(Math.floor(months/12),"år","år")}`,"Kika under krukan. Sticker rötterna ut är det dags för en större.");
  activeIssues(p).filter(i=>i.treatments.length>=3&&daysBetween(i.since,today())>=30)
    .forEach(i=>add("issue-"+i.id,"bug",`${i.type} finns kvar efter ${i.treatments.length} behandlingar`,`Upptäckt för ${daysBetween(i.since,today())} dagar sedan. Prova gärna ett annat medel eller en annan metod.`));
  const hidden=p.hints||{};
  return out.filter(x=>!hidden[x.kind]||daysBetween(hidden[x.kind],today())>=HINT_HIDE);
}
/* 1:a, 2:a, 3:e, 11:e, 21:a */
function ordinalEnd(n){return [1,2].includes(n%10)&&![11,12].includes(n%100)?"a":"e"}
function hintsHtml(p){
  const list=hintsOf(p).slice(0,HINTS_SHOWN);
  if(!list.length)return "";
  return `<section class="sec" id="hints"><div class="sec-head"><h2 class="display">Att tänka på</h2></div>
    <ul class="hints">${list.map(x=>`<li><i>${ic(x.icon)}</i><div><b>${escapeHtml(x.title)}</b><p>${escapeHtml(x.text)}</p></div><button class="icon-btn" aria-label="Dölj: ${escapeHtml(x.title)}" onclick="hideHint('${p.id}','${x.kind}')">${ic("close")}</button></li>`).join("")}</ul></section>`;
}
async function hideHint(id,kind){
  const p=plantById(id);
  if(!p)return;
  p.hints=Object.assign({},p.hints,{[kind]:today()});
  await put(p);
  render();
  toast("Dolt i en månad",{label:"Ångra",run:()=>undoOn(id,q=>{if(q.hints)delete q.hints[kind];if(q.hints&&!Object.keys(q.hints).length)delete q.hints},"Rådet visas igen")});
}
function normalizeHints(v){
  if(!isObject(v))return null;
  const out=Object.fromEntries(Object.entries(v).filter(([k,d])=>/^[\w-]{1,90}$/.test(k)&&goodDate(d)));
  return Object.keys(out).length?out:null;
}
