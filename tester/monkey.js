/* Taps at random through the whole app and reports errors, broken text, horizontal scrolling and lost data.
   Usage: node tester/monkey.js [steps] [seeds, comma separated]   BROWSER=webkit is supported. */
let pw;try{pw=require("playwright")}catch(e){pw=require("/opt/node22/lib/node_modules/playwright")}
const fs=require("fs"),path=require("path"),PORT=8124,URL0=`http://localhost:${PORT}/mina-vaxter/`,server=require("./server.js")(PORT);
const STEPS=+process.argv[2]||200,SEEDS=(process.argv[3]||"1,2,3,4").split(",").map(Number),BROWSER=process.env.BROWSER||"chromium";
const IMAGE={name:"a.png",mimeType:"image/png",buffer:fs.readFileSync(path.join(__dirname,"../ikoner/ikon-192.png"))};
const NUMBERS=["","0","-3","7","999999","2.5"],DATES=["","2026-02-28","1999-01-01","2030-12-31","2026-11-30"],TEXTS=["","a","\"'<b>x</b>","Åäö 🌿","x".repeat(200)];
const ready=p=>p.waitForFunction(()=>document.getElementById("app")&&document.getElementById("app").innerHTML!=="",null,{timeout:8000});
let problems=0;
async function walk(b,seed){
  let r=seed*7919;const rnd=n=>{r=(r*1103515245+12345)&0x7fffffff;return (r>>8)%n};
  const c=await b.newContext({...(BROWSER==="webkit"?pw.devices["iPhone 15"]:{}),viewport:{width:390,height:844},serviceWorkers:"block"});
  await c.route(/fonts\./,x=>x.abort());
  const p=await c.newPage(),log=[],errs=[];
  p.setDefaultTimeout(1500);p.setDefaultNavigationTimeout(15000);
  p.on("pageerror",e=>errs.push(e.message+" "+(e.stack||"").split("\n")[1]));
  p.on("console",m=>{if(["error","warning"].includes(m.type())&&!/Failed to load|Service Worker|preconnect|access control|ERR_/.test(m.text()))errs.push(m.type()+" "+m.text())});
  p.on("filechooser",f=>f.setFiles(IMAGE).catch(()=>{}));
  p.on("dialog",d=>d.dismiss());
  let savedAt=0;p.on("download",()=>{savedAt=Date.now()});
  const noShare=()=>p.evaluate(()=>{navigator.canShare=undefined;navigator.share=undefined});
  await p.goto(URL0);await ready(p);await noShare();
  /* Every fourth seed starts with an empty app, like a new user */
  if(seed%4)await p.evaluate(async s=>{for(const x of s.plants)await put(x);await loadPlants();go("home")},require("./testvaxter.js")());
  for(let i=0;i<STEPS;i++){
    /* Only the topmost dialog or the image viewer can be tapped, as for a real user */
    const h=await p.evaluate(k=>{
      if(!document.getElementById("lightbox"))return null;
      const box=document.getElementById("lightbox"),top=[...document.querySelectorAll("dialog[open]")].pop()||(box.classList.contains("show")?box:document.body);
      const els=[...top.querySelectorAll("button,a[href],input,select,summary,[role=button]")].filter(e=>{const q=e.getBoundingClientRect();return q.width&&q.height&&!e.disabled&&!e.target&&getComputedStyle(e).visibility!=="hidden"&&(top!==document.body||!e.closest("dialog"))});
      if(!els.length)return null;
      const e=els[k%els.length];
      document.querySelectorAll("[data-mk]").forEach(x=>delete x.dataset.mk);
      e.dataset.mk="1";
      return {tag:e.tagName,type:e.type||"",name:(e.getAttribute("aria-label")||e.innerText||e.id||"").slice(0,40).replace(/\s+/g," ")};
    },rnd(100000)).catch(()=>null);
    if(!h){await p.keyboard.press("Escape");continue}
    log.push(`${h.tag}[${h.type}] ${h.name}`);
    const l=p.locator("[data-mk]").first(),pick=a=>a[rnd(a.length)];
    try{
      if(h.tag==="SELECT"){const o=await l.evaluate(e=>[...e.options].map(x=>x.value));await l.selectOption(pick(o))}
      else if(h.type==="number")await l.fill(pick(NUMBERS));
      else if(h.type==="date")await l.fill(pick(DATES));
      else if(h.type==="text"||h.type==="search")await l.fill(pick(TEXTS));
      else if(h.type==="range")await l.evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))},rnd(100));
      else if(h.type==="file")await l.setInputFiles(IMAGE);
      else await l.click({timeout:900,force:true});
    }catch(e){}
    if(rnd(25)===0)await p.goBack().catch(()=>{});
    if(!p.url().startsWith("http"))await p.goto(URL0);
    /* WebKit reports a reload as failed if a file from the previous tap is being saved at that moment. That is accepted
       only when a file really was being saved. Any other failed reload is reported with the taps that led to it. */
    if(rnd(60)===0){
      await p.reload().catch(async e=>{
        await p.waitForTimeout(500);
        if(Date.now()-savedAt>4000)throw new Error(`${e.message.split("\n")[0]} after: ${log.slice(-6).join(" > ")}`);
        await p.goto(URL0);
      });
      /* A photo that was being saved when the page went away cannot be read any more */
      errs.splice(0,errs.length,...errs.filter(e=>!/NotReadableError/.test(e)));
    }
    await ready(p).catch(()=>errs.push("the page is blank"));
    await noShare().catch(()=>{});
    await p.waitForTimeout(15);
    const seen=await p.evaluate(()=>{
      const o=[],t=document.getElementById("app").innerText,m=t.match(/.{0,40}(NaN|undefined|\bnull\b|Infinity|\[object).{0,30}/);
      if(m)o.push("text: "+m[0]);
      if(document.documentElement.scrollWidth>innerWidth)o.push("page is "+document.documentElement.scrollWidth+" px wide");
      return o;
    }).catch(()=>[]);
    const all=[...new Set([...errs.splice(0),...seen])];
    if(all.length){problems++;console.log(`seed ${seed} step ${i}: ${all.join(" | ")}\n   after: ${log.slice(-6).join(" > ")}`);if(seen.length)await p.evaluate(()=>go("home")).catch(()=>{})}
  }
  const end=await p.evaluate(async()=>{
    await saveChain;
    const db=await getAll(),used=new Set(db.flatMap(imageIds)),keys=await withTx(FULL,"readonly",t=>t.objectStore(FULL).getAllKeys());
    return {stored:db.length,shown:plants.length+trash.length,missingImages:[...used].filter(k=>!keys.includes(k)).length};
  });
  if(end.stored!==end.shown||end.missingImages)problems++;
  console.log(`seed ${seed}: ${JSON.stringify(end)}`);
  await c.close();
}
(async()=>{
  const b=await pw[BROWSER].launch();
  console.log(`${BROWSER} ${b.version()}`);
  await Promise.all(SEEDS.map(s=>walk(b,s).catch(e=>{problems++;console.log(`seed ${s} stopped: ${e.message.slice(0,300)}`)})));
  await b.close();server.close();
  console.log(problems?`\n${problems} failed`:"\nNo problems found");
  process.exit(problems?1:0);
})();
