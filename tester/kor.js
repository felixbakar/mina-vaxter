/* Kör: node tester/kor.js   (kräver playwright). Skärmbilder: BILDER=mapp node tester/kor.js */
let pw;try{pw=require("playwright")}catch(e){pw=require("/opt/node22/lib/node_modules/playwright")}
const http=require("http"),fs=require("fs"),path=require("path"),os=require("os");
const ROOT=path.join(__dirname,".."),PORT=8123,URL0=`http://localhost:${PORT}/mina-vaxter/`;
const seed=()=>JSON.parse(JSON.stringify(require("./testvaxter.js")()));
const T={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".webmanifest":"application/manifest+json"};
let versionOverride=null;
const server=http.createServer((q,r)=>{
  let u=decodeURIComponent(q.url.split("?")[0]).replace(/^\/mina-vaxter/,"");
  if(u.endsWith("/"))u+="index.html";
  fs.readFile(path.join(ROOT,u),(e,b)=>{
    if(e){r.writeHead(404);r.end();return}
    if(u==="/version.js"&&versionOverride)b=Buffer.from(versionOverride);
    r.writeHead(200,{"content-type":T[path.extname(u)]||"application/octet-stream"});r.end(b);
  });
}).listen(PORT);
const SHOTS=process.env.BILDER;
const tests=[],only=process.argv[2];
const test=(name,fn,opt={})=>tests.push({name,fn,opt});
const eq=(a,b,m="")=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(`${m} fick ${JSON.stringify(a)}, väntade ${JSON.stringify(b)}`)};
const ok=(v,m)=>{if(!v)throw new Error(m)};
const load=async(p,s=seed())=>{await p.evaluate(async s=>{for(const x of s.plants)await put(x);await loadPlants();go("home")},s)};
const text=(p,sel)=>p.evaluate(s=>document.querySelector(s)?.innerText??null,sel);
const shot=async(p,n)=>{if(SHOTS)await p.screenshot({path:path.join(SHOTS,n+".png"),fullPage:true})};
const toastText=p=>p.evaluate(()=>document.getElementById("toast").textContent);
const iso=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};

/* ── Grund ── */
test("tom app visar välkomstsidan",async p=>{ok((await text(p,"#app")).includes("Lägg till första växten"),"välkomst saknas")});
test("alla filer i index.html finns i sw.js och på disk",async()=>{
  const h=fs.readFileSync(path.join(ROOT,"index.html"),"utf8"),sw=fs.readFileSync(path.join(ROOT,"sw.js"),"utf8");
  const want=[...h.matchAll(/(?:src|href)="((?:js|css|ikoner)\/[^"]+|version\.js|manifest\.webmanifest)"/g)].map(m=>m[1]);
  ok(want.length>20,"hittade för få filer");
  for(const f of want)ok(sw.includes(`"${f}"`),f+" saknas i sw.js");
  for(const m of sw.matchAll(/"((?:js|css|ikoner)\/[^"]+)"/g))ok(fs.existsSync(path.join(ROOT,m[1])),m[1]+" finns inte");
  for(const f of fs.readdirSync(path.join(ROOT,"js")))ok(h.includes("js/"+f),f+" laddas inte");
});
test("skapa växt, lägg till bild och starta om",async p=>{
  await p.click("text=Lägg till första växten");
  await p.fill("#plantName","Testväxt <b>&\"'");
  await p.click("#savePlant");
  await p.waitForSelector(".hero.empty");
  await p.click(".hero.empty .primary");
  const png=fs.readFileSync(path.join(ROOT,"ikoner/ikon-192.png"));
  await p.setInputFiles("#photoFile",{name:"a.png",mimeType:"image/png",buffer:png});
  await p.check("#newLeaf");await p.click("#savePhoto");
  await p.waitForSelector("#heroImg");
  await p.reload();await p.waitForSelector("#heroImg");
  eq(await p.evaluate(()=>currentPlant().name),"Testväxt <b>&\"'");
  eq(await p.evaluate(()=>document.querySelectorAll("#app h1 b").length),0,"HTML i namn");
});
test("alla vyer ritas utan fel och utan sidledsrullning",async p=>{
  await load(p);
  for(const w of [320,390,768])for(const v of ["home","sale","stats","albo1","thai","del","sold","hoya","ros"]){
    await p.setViewportSize({width:w,height:844});
    await p.evaluate(x=>{const q=plants.find(y=>y.id===x);if(q&&groupOf(q)!==activeGroup)setGroup(groupOf(q));if(!q&&activeGroup!=="monstera")setGroup("monstera");go(x)},v);
    await p.waitForTimeout(40);
    const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    ok(o<=0,`${v} är ${o}px för bred vid ${w}`);
    if(w===390)await shot(p,"vy-"+v);
  }
  await p.setViewportSize({width:390,height:844});
  for(const v of ["home","stats"]){await p.evaluate(v=>{setGroup("other");go(v)},v);await p.waitForTimeout(60);await shot(p,"andra-"+v)}
});
test("adresser och bakåtknapp",async p=>{
  await load(p);
  await p.click(".tab:nth-child(3)");eq(await p.evaluate(()=>location.hash),"#/oversikt");
  await p.evaluate(()=>go("albo1"));await p.goBack();await p.waitForTimeout(100);
  eq(await p.evaluate(()=>view),"stats");
  await p.goto(URL0+"#/andra/oversikt");await p.reload();await p.waitForSelector(".kpis");
  eq(await p.evaluate(()=>[view,activeGroup]),["stats","other"]);
});
/* ── Samlingen ── */
test("sök, filter och sortering",async p=>{
  await load(p);
  const names=()=>p.$$eval(".tile-name",e=>e.map(x=>x.textContent));
  eq((await names()).length,3);
  await p.fill("#plantSearch","thai");eq(await names(),["Thai Constellation"]);
  eq(await p.evaluate(()=>document.activeElement.id),"plantSearch","fokus tappat");
  await p.fill("#plantSearch","finns inte");ok((await text(p,"#gridWrap")).includes("Ingen växt passar"),"tomt läge");
  await p.fill("#plantSearch","");
  await p.selectOption(".tools select","namn");eq(await names(),["Albo #1","Deliciosa","Thai Constellation"]);
  await p.selectOption(".tools select","snabb");eq((await names())[0],"Deliciosa");
  await p.click(".filters >> text=Till salu");eq(await names(),["Deliciosa"]);
  await p.click(".filters >> text=Alla");
  await p.evaluate(async()=>{plants[0].info={plats:"Kök \"norr\""};await put(plants[0]);render()});
  await p.click(".filters >> text=Kök");eq((await names()).length,1);
});
test("många påminnelser fälls ihop",async p=>{
  const s=seed();for(let i=0;i<8;i++)s.plants.push({id:"x"+i,name:"Extra "+i,createdAt:iso(-30),group:"monstera",photos:[],documents:[]});
  await load(p,s);
  eq(await p.$$eval(".due-row",e=>e.length),3);
  await p.click(".due-more");eq(await p.$$eval(".due-row",e=>e.length),12);
  await p.click(".due-more");eq(await p.$$eval(".due-row",e=>e.length),3);
});
/* ── Skötsel ── */
test("snabblogg loggar och ångrar",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  await p.click(".ql-btn >> text=Gödslad");await p.waitForSelector(".ql-btn.on");
  eq(await p.evaluate(()=>plants.find(x=>x.id==="albo1").documents.length),5);
  eq(await p.evaluate(()=>lastCare(plants.find(x=>x.id==="albo1"),"fertilized")),iso(0));
  await p.click(".ql-btn >> text=Vattnad");await p.waitForFunction(()=>document.querySelectorAll(".ql-btn.on").length===2);
  eq(await p.evaluate(()=>plants.find(x=>x.id==="albo1").documents.length),5,"ska samlas i en post");
  await p.click(".ql-btn >> text=Gödslad");await p.click(".ql-btn >> text=Vattnad");
  await p.waitForFunction(()=>!document.querySelector(".ql-btn.on"));
  eq(await p.evaluate(()=>plants.find(x=>x.id==="albo1").documents.length),4);
});
test("snabblogg av vatten fyller droppen",async p=>{
  await load(p);await p.evaluate(()=>go("hoya"));
  eq(await p.evaluate(()=>waterInfo(currentPlant()).empty),true);
  await p.click(".ql-btn >> text=Vattnad");await p.waitForSelector(".ql-btn.on");
  eq(await p.evaluate(()=>waterInfo(currentPlant()).level),1);
});
test("näringspåminnelse",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openFeedDialog("albo1")});
  await p.click("#feedPresets >> text=En gång i månaden");await p.click("#feedSave");
  await p.waitForSelector(".due-row.feed");
  ok((await text(p,".due-row.feed")).includes("40 dagar över tiden"),"fel antal: "+await text(p,".due-row.feed"));
  await p.click(".due-row.feed >> text=Gödslad");await p.waitForFunction(()=>!document.querySelector(".due-row.feed"));
  eq(await p.evaluate(()=>feedInfo(currentPlant()).daysLeft),30);
});
test("växtkort och ljus per dygn",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openInfoDialog("albo1")});
  await p.fill("#info_sort","Albo <i>");await p.fill("#info_lampa","16");await p.fill("#info_plats","Vardagsrum");await p.fill("#info_pris","399");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-kort.png")});
  await p.click("#infoSave");await p.waitForSelector(".light .rg-verdict");
  ok((await text(p,".light")).includes("15"),"260 × 16 × 0,0036 ska bli 15");
  eq(await p.evaluate(()=>document.querySelectorAll("#profile dd i").length),0,"HTML i kort");
  await shot(p,"vy-albo-ljus");
});
test("logga flera",async p=>{
  await load(p);await p.click("text=Logga flera");await p.click("#bulkAll");
  await p.check("#bulk_watered");await p.fill("#bulkNote","Regnvatten");
  eq(await text(p,"#bulkSave"),"Logga 3 växter");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-flera.png")});
  await p.click("#bulkSave");await p.waitForFunction(()=>!document.getElementById("bulkDialog").open);
  eq(await p.evaluate(()=>plants.filter(q=>(q.documents||[]).some(d=>d.note==="Regnvatten"&&d.watered)).length),3);
});
/* ── Tillväxt ── */
test("diagram, avläsning och prognos",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  ok((await text(p,".gc-sum")).includes("+40 cm"),await text(p,".gc-sum"));
  const b=await p.locator("#growthSvg").boundingBox();
  await p.locator("#growthSvg").scrollIntoViewIfNeeded();
  const c=await p.locator("#growthSvg").boundingBox();
  await p.mouse.click(c.x+c.width-20,c.y+80);
  ok((await text(p,"#gcTipBox")).includes("82 cm"),"tooltip");
  await p.click(".metric-row >> text=PPFD");ok((await text(p,".gc-sum")).includes("260"),"ppfd");
  const f=await p.evaluate(()=>leafForecast(currentPlant()));
  eq([f.n,f.avg],[3,43]);eq(f.date,iso(-40+43));
});
test("blad på väg försvinner när nya bladet är registrerat",async p=>{
  await load(p);
  eq(await p.evaluate(()=>activePending(plants.find(x=>x.id==="albo1"))),true);
  await p.evaluate(async()=>{const a=plants.find(x=>x.id==="albo1");a.photos.push({id:"ny",date:today(),data:a.photos[0].data,newLeaf:true})});
  eq(await p.evaluate(()=>activePending(plants.find(x=>x.id==="albo1"))),false);
});
/* ── Översikt ── */
test("översikten räknar rätt",async p=>{
  await load(p);await p.evaluate(()=>go("stats"));
  const k=await p.$$eval(".kpis strong",e=>e.map(x=>x.textContent));
  eq([k[0],k[2]],["3","11"]);
  eq(await p.evaluate(()=>leafMonths().reduce((a,b)=>a+b.n,0)),6);
  const a=await text(p,".agenda");
  for(const t of ["Idag","Titta efter rötter","Ta ny bild","Nytt blad väntas"])ok(a.includes(t),t+" saknas");
  ok((await text(p,"#app")).includes("280"),"ekonomi");
});
/* ── Papperskorg ── */
test("ta bort, återställ och släkt",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  await p.click("#dkMore");await p.click(".menu-danger");await p.click("#askOk");
  await p.waitForSelector(".tile");eq(await p.evaluate(()=>[plants.length,trash.length,view]),[5,1,"home"]);
  await p.reload();await p.waitForSelector(".tile");eq(await p.evaluate(()=>trash.length),1);
  await p.evaluate(()=>go("thai"));await p.waitForSelector("#care");
  await p.evaluate(()=>go("home"));await p.click(".dk >> text=Backup");await p.click("#openTrash");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-korg.png")});
  await p.click("#trashList .due-btn");await p.waitForFunction(()=>plants.length===6);
  eq(await p.evaluate(()=>parentOf(plants.find(x=>x.id==="thai")).id),"albo1","släktskapet ska finnas kvar");
});
test("papperskorgen töms efter 30 dagar",async p=>{
  const s=seed();s.plants[0].trashedAt=iso(-31);s.plants[1].parentId="albo1";s.plants[2].trashedAt=iso(-29);
  await load(p,s);await p.reload();await p.waitForSelector(".tile");
  eq(await p.evaluate(()=>[trash.map(x=>x.id),plants.find(x=>x.id==="thai").parentId]),[["del"],null]);
});
/* ── Backup ── */
test("backup ut och in ger samma data",async p=>{
  await load(p);
  const before=await p.evaluate(async()=>JSON.stringify(await getAll()));
  await p.evaluate(()=>{navigator.canShare=undefined;openBackupDialog()});
  const [d]=await Promise.all([p.waitForEvent("download"),p.click("#exportBackupBtn")]);
  const f=path.join(os.tmpdir(),"vaxt-test-backup.json");await d.saveAs(f);
  JSON.parse(fs.readFileSync(f,"utf8"));
  await p.evaluate(async()=>{for(const x of await getAll())await remove(x.id);await loadPlants();localStorage.clear();render()});
  await p.setInputFiles("#importFile",f);await p.click("#askOk");await p.waitForFunction(()=>plants.length===6);
  eq(await p.evaluate(async()=>JSON.stringify(await getAll())),before);
  ok(await p.evaluate(()=>!!getLastBackup()),"datum för backup sattes inte");
});
test("backuppåminnelse visas och kan skjutas upp",async p=>{
  await load(p);ok(await text(p,".due-row.backup"),"saknas");
  await p.click(".due-row.backup >> text=Senare");await p.waitForFunction(()=>!document.querySelector(".due-row.backup"));
});
test("trasig backupfil avvisas",async p=>{
  await load(p);
  for(const c of ["inte json","{}",'{"plants":[{"id":1}]}',"[]"]){
    await p.evaluate(()=>$("toast").textContent="");
    await p.setInputFiles("#importFile",{name:"x.json",mimeType:"application/json",buffer:Buffer.from(c)});
    await p.waitForFunction(()=>$("toast").textContent!=="");
  }
  eq(await p.evaluate(()=>plants.length),6);
});
/* ── Film ── */
test("film av tidslinjen",async p=>{
  await load(p);await p.evaluate(()=>{go("del");openFilmDialog("del")});
  await p.selectOption("#filmSpeed","450");await p.click("#filmMake");
  await p.waitForSelector("#filmSave:visible",{timeout:30000});
  ok(await p.evaluate(()=>film.blob.size>5000),"tom film");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-film.png")});
  await p.click("#filmClose");await p.waitForFunction(()=>film===null);
});
/* ── Offline och uppdatering ── */
test("startar utan internet och uppdaterar sig",async(p,c)=>{
  await p.evaluate(()=>navigator.serviceWorker.ready);
  await load(p);await p.reload();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await c.setOffline(true);await p.reload();await p.waitForSelector(".tile");await c.setOffline(false);
  versionOverride='self.APP_VERSION="9.9.9";';
  await p.evaluate(async()=>{(await navigator.serviceWorker.getRegistration()).update()});
  await p.waitForSelector("#updateBar.show",{timeout:15000});
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"uppdatera.png")});
  await Promise.all([p.waitForEvent("load"),p.click("#updateBtn")]);
  await p.waitForFunction(()=>self.APP_VERSION==="9.9.9");
  eq(await p.evaluate(()=>plants.length),6,"växterna ska finnas kvar");
  eq((await p.evaluate(()=>caches.keys())).filter(k=>/\d/.test(k)),["vaxter-9.9.9"],"gammal cache kvar");
  versionOverride=null;
},{sw:true});

(async()=>{
  if(SHOTS)fs.mkdirSync(SHOTS,{recursive:true});
  const b=await pw.chromium.launch();let bad=0;
  for(const t of tests.filter(t=>!only||t.name.includes(only))){
    const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:SHOTS?2:1,serviceWorkers:t.opt.sw?"allow":"block",hasTouch:!!t.opt.touch,userAgent:t.opt.ua,...(t.opt.ctx||{})});
    await c.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
    const p=await c.newPage(),errs=[];p.setDefaultTimeout(8000);
    p.on("pageerror",e=>errs.push(e.message));
    p.on("console",m=>{if(m.type()==="error"&&!/ERR_FAILED|ERR_INTERNET|Failed to load resource/.test(m.text()))errs.push(m.text())});
    try{
      await p.goto(URL0);await p.waitForFunction(()=>document.getElementById("app").innerHTML!=="");
      await t.fn(p,c);
      if(errs.length)throw new Error("fel i konsolen: "+errs.join(" | "));
      console.log("OK   "+t.name);
    }catch(e){bad++;console.log("FEL  "+t.name+"\n     "+String(e.message).split("\n").slice(0,4).join("\n     "));if(SHOTS)await p.screenshot({path:path.join(SHOTS,"FEL-"+t.name.replace(/\W+/g,"-")+".png")}).catch(()=>{})}
    versionOverride=null;await c.close();
  }
  await b.close();server.close();
  console.log(bad?`\n${bad} fel`:"\nAllt godkänt");process.exit(bad?1:0);
})();
