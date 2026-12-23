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
const eq=(a,b,m="")=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(`${m} fick ${String(JSON.stringify(a)).slice(0,300)}, väntade ${String(JSON.stringify(b)).slice(0,300)}`)};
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
test("version.js och CHANGELOG har samma version",async()=>{
  const v=/"([\d.]+)"/.exec(fs.readFileSync(path.join(ROOT,"version.js"),"utf8"))[1],c=/^## ([\d.]+)/m.exec(fs.readFileSync(path.join(ROOT,"CHANGELOG.md"),"utf8"))[1];
  eq(v,c);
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
test("bladet syns på växter utan bild",async p=>{
  const s=seed();s.plants[2].photos=[];await load(p,s);
  const c=()=>p.evaluate(()=>{const f=document.querySelector(".fallback .leafmark");return getComputedStyle(f).color!==getComputedStyle(f.closest(".tile-photo,.sale-photo")).backgroundColor});
  ok(await c(),"samling");await p.evaluate(()=>go("sale"));ok(await c(),"till salu");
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
test("dokumentation går att ändra",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  await p.click(".log-item >> nth=0 >> text=Ändra");
  eq(await p.evaluate(()=>[$("docHeight").value,$("docWatered").checked,$("docNote").value]),["82",true,"Ser fin ut"]);
  await p.fill("#docHeight","84,5".replace(",","."));await p.setInputFiles("#docFileInput",{name:"b.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p)});
  await p.click("#saveDocumentation");await p.waitForSelector(".dmg-thumb");
  eq(await p.evaluate(()=>[currentPlant().documents.length,currentPlant().documents.find(d=>d.id==="d4").height]),[4,"84.5"]);
  await p.click(".log-item >> nth=0 >> text=Ändra");await p.waitForFunction(()=>$("docPreview").naturalWidth>0);
  await p.click("#docPhotoClear");await p.click("#saveDocumentation");await p.waitForFunction(()=>!document.querySelector(".dmg-thumb"));
  eq(await p.evaluate(async()=>[await imageBlob("d4"),"damagePhoto" in (await getAll()).find(x=>x.id==="albo1").documents.find(d=>d.id==="d4")]),[null,false]);
  await p.click("#docs .compare-btn");eq(await p.evaluate(()=>[$("docHeight").value,$("docHeight").placeholder,$("docPreview").style.display]),["","senast 84,5","none"]);
  await p.click("#saveDocumentation");ok((await toastText(p)).includes("Fyll i något"),"tom post sparades");
});
test("lång dokumentation fälls ihop",async p=>{
  const s=seed();for(let i=0;i<20;i++)s.plants[0].documents.push({id:"m"+i,date:iso(-i-13),watered:true});
  await load(p,s);await p.evaluate(()=>go("albo1"));eq(await p.$$eval(".log-item",e=>e.length),8);
  await p.click("#docs >> text=Visa alla 24");eq(await p.$$eval(".log-item",e=>e.length),24);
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
  eq([f.n,f.avg],[3,43]);ok(/ och \d+ \w+\. Räknat på dina 3/.test(await text(p,".next-leaf")),await text(p,".next-leaf"));eq(f.date,iso(-40+43));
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
/* ── Sticklingar och annons ── */
test("nya sticklingar från en växt",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));await p.click("#dkMore");await p.click("text=Nya sticklingar härifrån");
  await p.fill("#splitCount","3");await p.selectOption("#splitMedium","Sphagnum");
  ok((await text(p,"#splitNames")).includes("Albo #1 stickling 1 till 3"),await text(p,"#splitNames"));
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-stickling.png")});
  await p.click("#splitSave");await p.waitForFunction(()=>!$("splitDialog").open);
  const k=await p.evaluate(()=>childrenOf("albo1").filter(x=>/stickling/.test(x.name)).map(x=>[x.name,x.cutting.medium,x.photos.length,cuttingInfo(x).days]));
  eq(k.map(x=>x[0]).sort(),["Albo #1 stickling 1","Albo #1 stickling 2","Albo #1 stickling 3"]);eq(k[0].slice(1),["Sphagnum",1,0]);
  await p.evaluate(()=>openSplitDialog("albo1"));ok((await text(p,"#splitNames")).includes("stickling 4"),"ska räkna vidare");
  await p.click("#splitCancel");
  eq(await p.evaluate(()=>new Set(childrenOf("albo1").flatMap(imageIds)).size),5,"varje bild ska ha eget id");
});
test("översikten visar rotning per medium",async p=>{
  const s=seed();
  s.plants.push({id:"c1",name:"C1",createdAt:iso(-40),group:"monstera",photos:[],cutting:{startDate:iso(-40),medium:"Vatten",firstRoots:iso(-20),logs:[]}},
    {id:"c2",name:"C2",createdAt:iso(-40),group:"monstera",photos:[],cutting:{startDate:iso(-40),medium:"Vatten",firstRoots:null,logs:[{id:"l",date:iso(-10),roots:2}]}});
  await load(p,s);await p.evaluate(()=>go("stats"));
  const t=await text(p,"#app");ok(/Vatten, 2 sticklingar\s+25 dagar/.test(t),t.slice(t.indexOf("Rotning"),t.indexOf("Rotning")+200));
});
test("dela annons",async p=>{
  await load(p);
  await p.evaluate(async()=>{const d=plants.find(x=>x.id==="del");d.info={sort:"Monstera",kruka:"17"};d.documents.push({id:"z",date:today(),leaves:"3",height:"45,5"});await put(d);
    navigator.canShare=()=>true;navigator.share=async x=>{window._ad=x}});
  await p.evaluate(()=>go("sale"));await p.click(".sale-btn >> text=Dela");await p.waitForFunction(()=>window._ad);
  eq(await p.evaluate(()=>[_ad.text.replace(/\u00a0/g," "),_ad.files.length]),["Deliciosa, Monstera\n3 blad, 45,5 cm hög, 17 cm kruka\n3 blad\nPris: 450 kr",1]);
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
  await load(p,s);await p.reload();await p.waitForFunction(()=>trash.length===1);
  eq(await p.evaluate(()=>[trash.map(x=>x.id),plants.find(x=>x.id==="thai").parentId]),[["del"],null]);
});
/* ── Backup ── */
/* Allt innehåll i databasen, med bilderna som kontrollsummor, i fast ordning */
const dump=p=>p.evaluate(async()=>{
  const sort=v=>Array.isArray(v)?v.map(sort):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])])):v;
  const out=[];
  for(const x of await getAll()){
    const im={};
    for(const id of imageIds(x)){const b=await imageBlob(id);im[id]=b?b.type+":"+[...new Uint8Array(await crypto.subtle.digest("SHA-1",await b.arrayBuffer()))].join():null}
    out.push(sort({x,im}));
  }
  return JSON.stringify(out);
});
const exportFile=async p=>{
  await p.evaluate(()=>{navigator.canShare=undefined;openBackupDialog()});
  const [d]=await Promise.all([p.waitForEvent("download"),p.click("#exportBackupBtn")]);
  const f=path.join(os.tmpdir(),"vaxt-test-backup.json");await d.saveAs(f);return f;
};
const wipe=p=>p.evaluate(async()=>{for(const x of await getAll())await remove(x.id);await loadPlants();localStorage.clear();render()});
test("backup ut och in ger samma data och samma bilder",async p=>{
  const s=seed();s.plants[0].documents[0].damagePhoto=s.plants[0].photos[0].data;s.plants[0].name=`Knepig "\\" } ] {"plants":[`;
  await load(p,s);
  const before=await dump(p),f=await exportFile(p);
  const j=JSON.parse(fs.readFileSync(f,"utf8"));
  eq([j.app,j.version,j.plants.length],["MonsteraTimeline",1,6]);
  ok(j.plants.find(x=>x.id==="albo1").photos.every(x=>x.data.startsWith("data:image/")),"bilder saknas i filen");
  await wipe(p);
  eq(await p.evaluate(()=>withTx(FULL,"readonly",t=>t.objectStore(FULL).count())),0,"bilder kvar efter radering");
  await p.setInputFiles("#importFile",f);await p.click("#askOk");await p.waitForFunction(()=>plants.length===6&&!$("backupDialog").open);
  eq(await dump(p),before);
  ok(await p.evaluate(()=>!!getLastBackup()),"datum för backup sattes inte");
});
test("backup från gamla appen och ren lista går att läsa in",async p=>{
  for(const c of [JSON.stringify(seed()),JSON.stringify(seed(),null,2),JSON.stringify(seed().plants)]){
    await wipe(p);
    await p.setInputFiles("#importFile",{name:"b.json",mimeType:"application/json",buffer:Buffer.from(c)});
    await p.click("#askOk");await p.waitForFunction(()=>plants.length===6);
    eq(await p.evaluate(()=>withTx(FULL,"readonly",t=>t.objectStore(FULL).count())),15);
    await p.waitForFunction(()=>!$("backupDialog").open);
  }
});
test("läsaren klarar att filen delas var som helst",async p=>{
  const s=seed();s.plants=s.plants.slice(3,5);s.plants[0].name='å"\\"}]{["';s.plants[1].photos=[];
  const c=JSON.stringify(s);
  eq(await p.evaluate(async c=>{
    const want=JSON.stringify(JSON.parse(c).plants),bad=[];
    for(let n=1;n<80;n++){const got=[];for await(const x of readPlants(new Blob([c]),n))got.push(x);if(JSON.stringify(got)!==want)bad.push(n)}
    return bad;
  },c),[]);
});
test("backuppåminnelse visas och kan skjutas upp",async p=>{
  await load(p);ok(await text(p,".due-row.backup"),"saknas");
  await p.click(".due-row.backup >> text=Senare");await p.waitForFunction(()=>!document.querySelector(".due-row.backup"));
});
test("trasig backupfil avvisas",async p=>{
  await load(p);
  for(const c of ["inte json","{}",JSON.stringify(seed()).slice(0,-40),'{"plants":[{"id":1}]}',"[]"]){
    await p.evaluate(()=>$("toast").textContent="");
    await p.setInputFiles("#importFile",{name:"x.json",mimeType:"application/json",buffer:Buffer.from(c)});
    await p.waitForFunction(()=>$("toast").textContent!=="");
  }
  eq(await p.evaluate(()=>plants.length),6);
});
/* ── Lagring ── */
test("databas från version 1 flyttas över",async p=>{
  const s=seed();
  await p.evaluate(async s=>{
    (await openDB()).close();dbConn=null;
    await new Promise((r,j)=>{const q=indexedDB.deleteDatabase(DB_NAME);q.onsuccess=r;q.onerror=j;q.onblocked=j});
    await new Promise((r,j)=>{const q=indexedDB.open(DB_NAME,1);q.onupgradeneeded=()=>q.result.createObjectStore("plants",{keyPath:"id"});
      q.onsuccess=()=>{const t=q.result.transaction("plants","readwrite");s.plants.forEach(x=>t.objectStore("plants").put(x));t.oncomplete=()=>{q.result.close();r()}};q.onerror=j});
  },s);
  await p.reload();await p.waitForFunction(()=>/Växt \d av 6/.test(document.getElementById("app").textContent),null,{polling:5});
  await p.waitForSelector(".tile");
  eq(await p.evaluate(async()=>[(await getAll()).some(x=>(x.photos||[]).some(q=>q.data)),await withTx(FULL,"readonly",t=>t.objectStore(FULL).count()),await withTx(THUMB,"readonly",t=>t.objectStore(THUMB).count())]),[false,15,15]);
  await p.waitForFunction(()=>[...document.querySelectorAll(".tile img")].every(i=>i.src.startsWith("blob:")&&i.naturalWidth>100));
});
test("trasiga uppgifter stoppar inte appen",async p=>{
  await p.evaluate(async()=>{
    const bad=[{id:"b1"},{id:"b2",name:"Utan datum",photos:[{id:"q1",data:"data:image/png;base64,%%%"},null,{date:"igår"}],documents:"x",cutting:{startDate:null},water:{every:"x"},sale:"nej",info:3,parentId:"');alert(1)//"},{id:"b3",name:"Slinga",parentId:"b3",createdAt:"2026-13-45"}];
    await withTx(STORE,"readwrite",t=>{bad.forEach(x=>t.objectStore(STORE).put(x))});
  });
  await p.reload();await p.waitForFunction(()=>plants.length===3);
  for(const v of ["b1","b2","b3","stats","sale","home"]){await p.evaluate(v=>go(v),v);await p.waitForTimeout(30)}
  await p.evaluate(()=>openTree());await p.evaluate(()=>$("treeDialog").close());
  await p.evaluate(()=>go("b2"));await p.click(".ql-btn >> text=Beskuren");await p.waitForSelector(".ql-btn.on");
  eq(await p.evaluate(async()=>(await getAll()).find(x=>x.id==="b2").photos[0].data),"data:image/png;base64,%%%","trasig bild ska lämnas orörd");
});
test("fullt minne ger besked och skärmen visar det som är sparat",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  await p.evaluate(()=>{const o=IDBObjectStore.prototype.put;window._put=o;IDBObjectStore.prototype.put=function(){throw new DOMException("fullt","QuotaExceededError")}});
  await p.click(".ql-btn >> text=Vattnad");
  await p.waitForFunction(()=>/slut på utrymme/.test($("toast").textContent));
  await p.waitForFunction(()=>!document.querySelector(".ql-btn.on"));
  await p.evaluate(()=>{IDBObjectStore.prototype.put=window._put});
  await p.click(".ql-btn >> text=Vattnad");await p.waitForSelector(".ql-btn.on");
});
test("tappad databasanslutning öppnas igen",async p=>{
  await load(p);await p.evaluate(async()=>{(await openDB()).close()});
  await p.evaluate(()=>go("albo1"));await p.click(".ql-btn >> text=Vattnad");await p.waitForSelector(".ql-btn.on");
});
test("snabba tryck efter varandra tappar inget",async p=>{
  await load(p);await p.evaluate(async()=>{go("albo1");await Promise.all(["watered","fertilized","repotted","pruned"].map(k=>quickLog("albo1",k)))});
  eq(await p.evaluate(async()=>{const d=(await getAll()).find(x=>x.id==="albo1").documents.filter(x=>x.quick);return [d.length,d[0].watered&&d[0].fertilized&&d[0].repotted&&d[0].pruned]}),[1,true]);
});
test("minnet hålls nere när många bilder visas",async p=>{
  const s=seed(),d=s.plants[0].photos[0].data;s.plants[0].photos=[];for(let i=0;i<60;i++)s.plants[0].photos.push({id:"z"+i,date:iso(-i-1),data:d});
  await load(p,s);await p.evaluate(()=>go("albo1"));
  await p.evaluate(async()=>{for(let i=0;i<60;i++){showFrame(i);await photoUrl(mainPhotos(currentPlant())[i].id)}await new Promise(r=>setTimeout(r,300))});
  const n=await p.evaluate(()=>[urls.full.size,urls.thumb.size]);ok(n[0]<=14&&n[1]>=60&&n[1]<=300,"stora och små i minnet: "+n);
  ok(await p.evaluate(async()=>{const i=$("heroImg");await i.decode();return i.naturalWidth===600}),"stor bild visas inte");
});
test("skötsel skriver inte om bilderna",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  const n=await p.evaluate(async()=>{let n=0;const o=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){if(this.name!=="plants")n++;return o.apply(this,a)};await quickLog("albo1","watered");return n});
  eq(n,0);
});
test("ny dag visas utan omstart",async p=>{
  await load(p);
  await p.evaluate(()=>{const o=today;const d=plusDays(o(),3);window.today=today=()=>d;return refreshIfOld()});
  ok((await text(p,"#app")).includes("23 dagar gammal"),"gammal dag visas");
});
/* ── Bilder ── */
const jpegWithDate=async(p,day)=>{
  const b=Buffer.from(await p.evaluate(async()=>{const c=document.createElement("canvas");c.width=300;c.height=400;const x=c.getContext("2d");x.fillStyle="#2f7a4f";x.fillRect(0,0,300,400);return c.toDataURL("image/jpeg").split(",")[1]}),"base64");
  if(!day)return b;
  const t=Buffer.alloc(64);t.write("MM\0*",0,"latin1");t.writeUInt32BE(8,4);t.writeUInt16BE(1,8);t.writeUInt16BE(0x8769,10);t.writeUInt16BE(4,12);t.writeUInt32BE(1,14);t.writeUInt32BE(26,18);
  t.writeUInt16BE(1,26);t.writeUInt16BE(0x9003,28);t.writeUInt16BE(2,30);t.writeUInt32BE(20,32);t.writeUInt32BE(44,36);t.write(day.replace(/-/g,":")+" 10:11:12",44,"latin1");
  const ex=Buffer.concat([Buffer.from("Exif\0\0","latin1"),t]),h=Buffer.alloc(4);h.writeUInt16BE(0xFFE1,0);h.writeUInt16BE(ex.length+2,2);
  return Buffer.concat([b.subarray(0,2),h,ex,b.subarray(2)]);
};
test("datum hämtas ur bilden",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openPhotoDialog("albo1")});
  await p.setInputFiles("#photoFile",{name:"a.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p,"2026-03-04")});
  await p.waitForFunction(()=>$("photoDate").value==="2026-03-04");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-bild.png")});
  await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);
  eq(await p.evaluate(()=>currentPlant().photos.filter(x=>x.date==="2026-03-04").length),1);
});
test("flera bilder på en gång får rätt datum",async p=>{
  await load(p);await p.evaluate(()=>{go("del");openPhotoDialog("del")});
  const f=[];for(const d of ["2026-01-02","2026-02-03",null])f.push({name:d+".jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p,d)});
  f.push({name:"trasig.jpg",mimeType:"image/jpeg",buffer:Buffer.from("nej")});
  await p.setInputFiles("#photoFile",f);eq(await text(p,"#savePhoto"),"Lägg till 4 bilder");
  await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);
  ok((await toastText(p)).includes("3 bilder lades till, 1 gick inte"),await toastText(p));
  eq(await p.evaluate(()=>mainPhotos(currentPlant()).map(x=>x.date)),["2026-01-02","2026-02-03",iso(-90),iso(-50),iso(-20),iso(0)]);
});
test("byta ut och ta bort bild",async p=>{
  await load(p);await p.evaluate(()=>go("del"));await p.click(".frame-meta .link-btn");
  await p.setInputFiles("#photoFile",{name:"b.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p)});
  await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);
  eq(await p.evaluate(async()=>(await imageBlob("e3")).type),"image/jpeg");
  await p.click(".frame-meta .link-btn");await p.click("#deletePhotoBtn");await p.click("#deletePhotoBtn");
  await p.waitForFunction(()=>!$("photoDialog").open);
  eq(await p.evaluate(async()=>[currentPlant().photos.length,await imageBlob("e3")]),[2,null]);
  await p.evaluate(()=>openPhotoDialog("del"));eq(await p.evaluate(()=>$("deletePhotoBtn").style.background),"");
});
test("skadat blad: bild sparas, visas och försvinner",async p=>{
  await load(p);await p.evaluate(()=>{go("del");openDocumentationDialog("del")});
  await p.setInputFiles("#docFileInput",{name:"b.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p)});
  await p.click("#saveDocumentation");await p.waitForSelector(".dmg-thumb");
  await p.click(".dmg-thumb");await p.waitForFunction(()=>$("lightboxImg").naturalWidth===300);await p.click(".lightbox-close");
  await p.click(".log-item .danger");await p.click("#askOk");await p.waitForFunction(()=>!document.querySelector(".dmg-thumb"));
  eq(await p.evaluate(()=>withTx(FULL,"readonly",t=>t.objectStore(FULL).count())),15);
});
test("bildvisaren: bläddra, zooma och stäng",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));await p.click("#heroImg");
  await p.waitForFunction(()=>$("lightboxImg").naturalWidth>100);
  const d=await text(p,"#lightboxDate");await p.keyboard.press("ArrowLeft");ok(d!==await text(p,"#lightboxDate"),"bläddrade inte");
  await p.waitForFunction(()=>$("lightboxImg").src.startsWith("blob:"));
  const b=await p.locator("#lightboxImg").boundingBox(),x=b.x+b.width/3,y=b.y+b.height/3;
  await p.mouse.dblclick(x,y);eq(await p.evaluate(()=>lbZoom.s),2.5);
  const now=await text(p,"#lightboxDate");
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-120,y,{steps:4});await p.mouse.up();
  eq(await text(p,"#lightboxDate"),now,"får inte bläddra när bilden är inzoomad");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"zoom.png")});
  await p.mouse.dblclick(x,y);eq(await p.evaluate(()=>lbZoom.s),1);
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+120,y,{steps:4});await p.mouse.up();
  ok(await text(p,"#lightboxDate")!==now,"svep bläddrar");
  await p.evaluate(()=>{resetZoom();lbZoom.lastTap=-1e9;$("lightboxImg").addEventListener("pointerup",()=>{const t=performance.now();while(performance.now()-t<400);},{once:true})});
  await p.waitForTimeout(400);await p.mouse.dblclick(x,y);await p.waitForFunction(()=>lbZoom.s===2.5);
  await p.keyboard.press("Escape");eq(await p.evaluate(()=>$("lightbox").classList.contains("show")),false);
});
test("nypa med två fingrar, även utanför bilden",async(p,c)=>{
  await load(p);await p.evaluate(()=>go("albo1"));await p.evaluate(()=>openHeroLightbox());await p.waitForFunction(()=>$("lightboxImg").naturalWidth>100);
  const cdp=await c.newCDPSession(p),t=(type,pts)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:pts.map((q,id)=>({x:q[0],y:q[1],id}))});
  await t("touchStart",[[195,400]]);await t("touchStart",[[195,400],[195,120]]);
  for(let i=1;i<=6;i++)await t("touchMove",[[195,400+i*10],[195,120-i*12]]);
  await t("touchEnd",[]);
  const s=await p.evaluate(()=>[lbZoom.s,lbZoom.pts.size,$("lightbox").classList.contains("show")]);
  ok(s[0]>1.3&&s[0]<1.7,"zoom "+s[0]);eq(s.slice(1),[0,true]);
  await p.touchscreen.tap(195,60);await p.waitForTimeout(50);eq(await p.evaluate(()=>$("lightbox").classList.contains("show")),false,"tryck utanför stänger");
},{touch:true});
test("uppspelning går till sista bilden",async p=>{
  await load(p);await p.evaluate(()=>go("del"));await p.click("#playBtn");
  await p.waitForFunction(()=>!ui.playTimer,null,{timeout:6000});eq(await text(p,"#heroDay"),"Dag 70");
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
/* ── iPhone ── */
const IPHONE={ua:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 EdgiOS/140.0 Mobile/15E148 Safari/604.1",touch:true};
test("iPhone får råd om hemskärmen, och rådet går att dölja",async p=>{
  ok((await text(p,".install")).includes("innan du återställer"),"råd saknas");
  await shot(p,"iphone-start");
  await load(p);ok((await text(p,".install")).includes("eget minne"),"råd saknas med växter");
  await p.click(".install >> text=Dölj");eq(await text(p,".install"),null);
},IPHONE);
test("alla knappar och fält har namn för skärmläsare",async p=>{
  await load(p);
  const check=()=>p.evaluate(()=>{
    const named=e=>(($(e.getAttribute("aria-labelledby"))?"x":"")||e.getAttribute("aria-label")||e.getAttribute("title")||e.textContent||"").trim()||[...(e.labels||[])].some(l=>l.textContent.trim());
    const bad=[...document.querySelectorAll("button,a[href],input,select,[role=button]")].filter(e=>!named(e)).map(e=>e.outerHTML.slice(0,90));
    document.querySelectorAll("dialog").forEach(d=>{const h=d.getAttribute("aria-labelledby");if(!(h&&$(h))&&!d.getAttribute("aria-label"))bad.push(d.id)});
    const ids=[...document.querySelectorAll("[id]")].map(e=>e.id);bad.push(...ids.filter((x,i)=>ids.indexOf(x)!==i).map(x=>"dubbelt id "+x));
    return bad;
  });
  for(const v of ["home","sale","stats","albo1","thai"]){await p.evaluate(v=>go(v),v);eq(await check(),[],v)}
  await p.evaluate(()=>{setGroup("other");go("hoya")});eq(await check(),[],"hoya");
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
  eq(await p.evaluate(async()=>(await getAll()).length),6,"växterna ska finnas kvar i databasen");
  await p.waitForFunction(()=>plants.length===6&&document.querySelector(".tile"));
  eq((await p.evaluate(()=>caches.keys())).filter(k=>/\d/.test(k)),["vaxter-9.9.9"],"gammal cache kvar");
  /* En version som redan väntar när appen öppnas ska starta av sig själv */
  versionOverride='self.APP_VERSION="9.9.10";';
  await p.evaluate(async()=>{(await navigator.serviceWorker.getRegistration()).update()});
  await p.waitForSelector("#updateBar.show",{timeout:15000});await p.click("#updateLater");
  eq(await p.evaluate(()=>$("updateBar").classList.contains("show")),false);
  await p.reload();await p.waitForFunction(()=>self.APP_VERSION==="9.9.10");
  await p.waitForFunction(()=>plants.length===6);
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
