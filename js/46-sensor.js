/* ───────── Readings from a sensor ─────────
   Thermometers and hygrometers with an app can usually save their log as a CSV file, and so can a home-built sensor. Here
   such a file becomes one entry per day for a place: the average, the lowest and the highest. Kept in the META store under
   "climate", and in complete backups: {place, group, date, temperature: [average, lowest, highest] or null, humidity and
   ppfd: the same}. The light is the average while it is on, which is what PPFD means in the rest of the app. */
let climate=[];
const CLIMATE_DAYS=4000,SENSOR_MB=20;
const SENSOR_LIMITS={temperature:[-30,60],humidity:[0,100],ppfd:[0,3000]};
const LIGHT_ON=5,LUX_PER_PPFD=60;   /* below this it is night, and a rule of thumb for white LED lamps */
function normalizeClimate(list){
  const three=(v,key)=>{
    const [lo,hi]=SENSOR_LIMITS[key];
    return Array.isArray(v)&&v.length===3&&v.every(n=>typeof n==="number"&&n>=lo&&n<=hi)&&v[1]<=v[0]&&v[0]<=v[2]?v:null;
  };
  return objectsOf(list).map(c=>({place:textOf(c.place).slice(0,60),group:c.group==="other"?"other":"monstera",date:c.date,
    temperature:three(c.temperature,"temperature"),humidity:three(c.humidity,"humidity"),ppfd:three(c.ppfd,"ppfd")}))
    .filter(c=>c.place&&goodDate(c.date)&&(c.temperature||c.humidity||c.ppfd)).sort(byDate).slice(-CLIMATE_DAYS);
}
function saveClimate(list){return saveShared("climate",normalizeClimate(list))}
/* Days that are already in the app are kept as they are when a backup is restored */
share("climate",{get:()=>climate,set:v=>{climate=v},clean:normalizeClimate,merge:(mine,file)=>file.length?normalizeClimate(withClimate(file,mine)):mine});
/* New days replace old ones for the same place, so the same file can be read again when it has grown */
function withClimate(old,add){
  const key=c=>[c.group,c.place,c.date].join("\n"),fresh=new Set(add.map(key));
  return [...old.filter(c=>!fresh.has(key(c))),...add];
}

/* ── Reading the file ── */
function splitRow(line,mark){
  const out=[];
  let cell="",quoted=false;
  for(const c of line){
    if(c==='"')quoted=!quoted;
    else if(c===mark&&!quoted){out.push(cell.trim());cell=""}
    else cell+=c;
  }
  out.push(cell.trim());
  return out;
}
/* The day of a time stamp. Dates written with the year last are ambiguous, so monthFirst is worked out from the whole file. */
function sensorDay(text,monthFirst=false){
  const iso=(y,m,d)=>{const s=`${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;return goodDate(s)?s:null};
  let m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(text);
  if(m)return iso(m[1],m[2],m[3]);
  m=/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(text);
  if(m)return monthFirst?iso(m[3],m[1],m[2]):iso(m[3],m[2],m[1]);
  m=/^(\d{10})(\d{3})?$/.exec(text);
  return m?localDay(new Date(+m[1]*1000)):null;
}
/* Gives {days: [{date, temperature, humidity, ppfd}], rows}, or null when the file has no columns that can be understood */
function readSensorLog(text){
  const lines=text.replace(/^\ufeff/,"").split(/\r\n|\r|\n/).filter(l=>l.trim());
  let head=null,mark="",at=-1;
  for(let i=0;i<Math.min(lines.length,30)&&!head;i++)for(const m of [";","\t",","]){
    const cells=splitRow(lines[i],m).map(c=>c.toLowerCase());
    if(cells.length>1&&cells.some(c=>/dat|time|tid|stamp/.test(c))&&cells.some(c=>/temp|°c|℃|°f|hum|fukt|\brh\b|ppfd|\bpar\b|lux/.test(c))){head=cells;mark=m;at=i;break}
  }
  if(!head)return null;
  const find=(...tests)=>{for(const t of tests){const i=head.findIndex(c=>t.test(c));if(i>=0)return i}return -1};
  const col={date:find(/dat(e|um)/,/stamp/,/tid|time/),temperature:find(/^temp(?!.*(min|max|low|high))/,/temp/,/°c|℃|°f/),humidity:find(/^(relative )?hum(?!.*(min|max|low|high))/,/hum|fukt|\brh\b/),ppfd:find(/ppfd|\bpar\b/,/lux/)};
  const fahrenheit=col.temperature>=0&&/°\s*f|℉|fahrenheit|_f\b|\(f\)/.test(head[col.temperature]);
  const lux=col.ppfd>=0&&/lux/.test(head[col.ppfd]);
  const rows=lines.slice(at+1).map(l=>splitRow(l,mark));
  const monthFirst=rows.some(r=>{const m=/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{4}/.exec(r[col.date]||"");return m&&+m[2]>12});
  const days=new Map(),now=today();
  let used=0;
  rows.forEach(r=>{
    const date=sensorDay(r[col.date]||"",monthFirst);
    if(!date||date>now)return;
    let any=false;
    Object.keys(SENSOR_LIMITS).forEach(key=>{
      if(col[key]<0)return;
      let v=num((r[col[key]]||"").replace(/[^\d.,+-]/g,""));
      if(v===null)return;
      if(key==="temperature"&&fahrenheit)v=(v-32)/1.8;
      if(key==="ppfd"){if(lux)v/=LUX_PER_PPFD;if(v<LIGHT_ON)return}
      if(v<SENSOR_LIMITS[key][0]||v>SENSOR_LIMITS[key][1])return;
      if(!days.has(date))days.set(date,{});
      const d=days.get(date),s=d[key]||(d[key]={sum:0,n:0,lo:v,hi:v});
      s.sum+=v;s.n++;s.lo=Math.min(s.lo,v);s.hi=Math.max(s.hi,v);
      any=true;
    });
    if(any)used++;
  });
  const round=v=>Math.round(v*10)/10,three=s=>s?[round(s.sum/s.n),round(s.lo),round(s.hi)]:null;
  return days.size?{rows:used,days:[...days].map(([date,d])=>({date,temperature:three(d.temperature),humidity:three(d.humidity),ppfd:three(d.ppfd)})).sort(byDate)}:null;
}

/* ── The form ── */
let sensorLog=null;
function openSensorDialog(place=""){
  const names=placesOf(scope().filter(p=>!isGone(p))).map(x=>x.name);
  if(!names.length)return;
  sensorLog=null;
  $("sensorPlace").innerHTML=names.map(n=>`<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("");
  if(names.includes(place))$("sensorPlace").value=place;
  $("sensorFile").value="";
  paintSensor();
  $("sensorDialog").showModal();
}
function paintSensor(){
  const have=climate.filter(c=>c.group===activeGroup&&c.place===$("sensorPlace").value).length,l=sensorLog;
  $("sensorSave").disabled=!l;
  $("sensorSave").textContent=l?`Lägg till ${plural(l.days.length,"dag","dagar")}`:"Lägg till";
  $("sensorClear").hidden=!have;
  if(!l){$("sensorText").textContent=have?`${plural(have,"dag","dagar")} från sensorn finns redan för den här platsen.`:"";return}
  const mean=key=>{const v=l.days.map(d=>d[key]).filter(Boolean).map(d=>d[0]);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null};
  const t=mean("temperature"),h=mean("humidity"),l1=mean("ppfd"),first=l.days[0].date,last=l.days[l.days.length-1].date;
  $("sensorText").textContent=`${plural(l.rows,"mätning","mätningar")} från ${shortDate(first)}${last===first?"":` till ${shortDate(last)}`}. I snitt ${[t!==null?`${dec(t)} °C`:"",h!==null?`${dec(h)} % luftfuktighet`:"",l1!==null?`${dec(l1,0)} PPFD`:""].filter(Boolean).join(", ").replace(/, (?=[^,]*$)/," och ")}.`;
}
$("sensorFile").onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  sensorLog=null;
  if(file.size>SENSOR_MB*1048576)toast(`Filen är för stor. Högst ${SENSOR_MB} MB går att läsa.`);
  else{
    sensorLog=await file.text().then(readSensorLog).catch(()=>null);
    if(!sensorLog)toast("Hittade inga mätvärden. Filen ska vara en CSV-fil med datum och temperatur, luftfuktighet eller ljus.");
  }
  paintSensor();
};
$("sensorPlace").onchange=paintSensor;
$("sensorSave").onclick=async()=>{
  if(!sensorLog)return;
  const place=$("sensorPlace").value,before=climate,add=sensorLog.days.map(d=>({...d,place,group:activeGroup}));
  await saveClimate(withClimate(climate,add));
  $("sensorDialog").close();
  ui.place=place;
  render();
  toast(`${plural(add.length,"dag","dagar")} lades till för ${place}`,{label:"Ångra",run:async()=>{await saveClimate(before);render();toast("Mätvärdena är borttagna igen")}});
};
$("sensorClear").onclick=async()=>{
  const place=$("sensorPlace").value,before=climate;
  await saveClimate(climate.filter(c=>!(c.group===activeGroup&&c.place===place)));
  $("sensorDialog").close();
  render();
  toast(`Sensorns värden för ${place} togs bort`,{label:"Ångra",run:async()=>{await saveClimate(before);render();toast("Värdena är tillbaka")}});
};
$("sensorCancel").onclick=()=>$("sensorDialog").close();
