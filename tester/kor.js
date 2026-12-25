/* Usage: node tester/kor.js [filter]   (requires playwright). Screenshots: BILDER=dir node tester/kor.js
   BROWSER=webkit runs the same tests in the engine used by Safari and all browsers on iPhone.
   WORKERS=1 runs one test at a time, which is easier to follow. The default is 2, but 1 in WebKit,
   which only draws the page in front. */
let pw;try{pw=require("playwright")}catch(e){pw=require("/opt/node22/lib/node_modules/playwright")}
const fs=require("fs"),path=require("path"),os=require("os");
const BROWSER=process.env.BROWSER||"chromium";
const WORKERS=Number(process.env.WORKERS)||(BROWSER==="webkit"?1:2);
const ROOT=path.join(__dirname,".."),PORT=8123,URL0=`http://localhost:${PORT}/mina-vaxter/`;
const seed=()=>JSON.parse(JSON.stringify(require("./testvaxter.js")()));
let versionOverride=null,workerOverride=null,files=0;
const server=require("./server.js")(PORT,u=>u==="/version.js"&&versionOverride?Buffer.from(versionOverride):u==="/sw.js"&&workerOverride?Buffer.from(workerOverride):null);
const SHOTS=process.env.BILDER;
const tests=[],only=process.argv[2];
const test=(name,fn,opt={})=>tests.push({name,fn,opt});
const eq=(a,b,m="")=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(`${m} got ${String(JSON.stringify(a)).slice(0,300)}, expected ${String(JSON.stringify(b)).slice(0,300)}`)};
const ok=(v,m)=>{if(!v)throw new Error(m)};
const load=async(p,s=seed())=>{await p.evaluate(async s=>{for(const x of s.plants)await put(x);await loadPlants();go("home")},s)};
const text=(p,sel)=>p.evaluate(s=>document.querySelector(s)?.innerText??null,sel);
const shot=async(p,n)=>{if(SHOTS)await p.screenshot({path:path.join(SHOTS,n+".png"),fullPage:true})};
/* Opens one of the tabs in the plant view */
const tab=(p,t)=>p.evaluate(t=>{ui.tab=t;render()},t);
/* Waits until a sheet has stopped moving */
const still=(p,id)=>p.waitForFunction(id=>!$(id).getAnimations().length,id);
const toastText=p=>p.evaluate(()=>document.getElementById("toast").textContent);
const iso=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};

/* ── Basics ── */
test("empty app shows the welcome page",async p=>{ok((await text(p,"#app")).includes("Lägg till första växten"),"welcome text missing")});
test("every file in index.html exists in sw.js and on disk",async()=>{
  const h=fs.readFileSync(path.join(ROOT,"index.html"),"utf8"),sw=fs.readFileSync(path.join(ROOT,"sw.js"),"utf8");
  const want=[...h.matchAll(/(?:src|href)="((?:js|css|ikoner)\/[^"]+|version\.js|manifest\.webmanifest)"/g)].map(m=>m[1]);
  ok(want.length>20,"too few files found");
  for(const f of want)ok(sw.includes(`"${f}"`),f+" is missing in sw.js");
  for(const m of sw.matchAll(/"((?:js|css|ikoner)\/[^"]+)"/g))ok(fs.existsSync(path.join(ROOT,m[1])),m[1]+" does not exist");
  for(const f of fs.readdirSync(path.join(ROOT,"js")))ok(h.includes("js/"+f),f+" is not loaded");
});
test("version.js and CHANGELOG have the same version",async()=>{
  const v=/"([\d.]+)"/.exec(fs.readFileSync(path.join(ROOT,"version.js"),"utf8"))[1],c=/^## ([\d.]+)/m.exec(fs.readFileSync(path.join(ROOT,"CHANGELOG.md"),"utf8"))[1];
  eq(v,c);
});
test("create a plant, add a photo and reload",async p=>{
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
  eq(await p.evaluate(()=>document.querySelectorAll("#app h1 b").length),0,"HTML injected through name");
});
test("a plant created just now works everywhere before a reload",async p=>{
  await load(p);await p.evaluate(()=>openPlantDialog());await p.fill("#plantName","Färsk");await p.click("#savePlant");await p.waitForFunction(()=>currentPlant()&&currentPlant().name==="Färsk");
  for(const v of ["stats","sale","home"])await p.evaluate(v=>go(v),v);
  await p.click("#searchBtn");await p.fill("#plantSearch","ny jord");eq(await p.$$eval(".tile-name",e=>e.length),1);await p.fill("#plantSearch","");
  await p.evaluate(()=>{measurementsCsv();const q=plants.find(x=>x.name==="Färsk");go(q.id);[openInfoDialog,openCuttingDialog,openSplitDialog,openIssueDialog,openFeedDialog].forEach(f=>f(q.id));document.querySelectorAll("dialog[open]").forEach(d=>d.close());openDocumentationDialog(q.id)});
  await p.fill("#docHeight","12");await p.click("#saveDocumentation");await p.waitForFunction(()=>!$("documentationDialog").open);
  await p.evaluate(()=>loadPlants());eq(await p.evaluate(()=>plants.find(x=>x.name==="Färsk").documents.map(d=>d.height)),["12"]);
});
test("no name is declared twice, since all scripts share one scope",async()=>{
  const dir=path.join(__dirname,"..","js"),seen=new Map(),twice=[];
  for(const f of fs.readdirSync(dir).sort())for(const m of fs.readFileSync(path.join(dir,f),"utf8").matchAll(/^(?:(?:async )?function\*?|const|let|var)\s+([\w$]+)/gm)){
    if(seen.has(m[1]))twice.push(`${m[1]} in ${seen.get(m[1])} and ${f}`);
    seen.set(m[1],f);
  }
  eq(twice,[]);ok(seen.size>300,"found only "+seen.size);
});
test("all views render without errors or horizontal scrolling",async p=>{
  await load(p);await p.evaluate(()=>saveWishes([{id:"w1",name:"Monstera deliciosa Albo Variegata half moon",price:12500,link:"https://example.com/x",note:"En lång anteckning om var den ska stå",group:"monstera"}]));
  for(const w of [320,390,768,1280])for(const v of ["home","sale","stats/plan","stats/vaxt","stats/alla","albo1","albo1/skotsel","albo1/om","thai","del","sold","hoya","ros"].map(x=>x.split("/"))){
    await p.setViewportSize({width:w,height:844});await p.evaluate(t=>{ui.tab=ui.part=t},v[1]);
    await p.evaluate(x=>{const q=plants.find(y=>y.id===x);if(q&&groupOf(q)!==activeGroup)setGroup(groupOf(q));if(!q&&activeGroup!=="monstera")setGroup("monstera");go(x)},v[0]);
    await p.waitForTimeout(40);
    const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    ok(o<=0,`${v} is ${o}px too wide at ${w}`);
    const odd=await p.evaluate(()=>($("app").innerText.match(/.{0,40}(NaN|undefined|Infinity|\[object).{0,30}/)||[])[0]);ok(!odd,`${v} shows "${odd}"`);
    if(w===390)await shot(p,"vy-"+v.join("-"));
  }
  await p.setViewportSize({width:390,height:844});
  for(const v of ["home","stats"]){await p.evaluate(v=>{setGroup("other");go(v)},v);await p.waitForTimeout(60);await shot(p,"andra-"+v)}
});
test("leaf mark is visible on plants without a photo",async p=>{
  const s=seed();s.plants[2].photos=[];await load(p,s);
  const c=()=>p.evaluate(()=>{const f=document.querySelector(".fallback .leafmark");return getComputedStyle(f).color!==getComputedStyle(f.closest(".tile-photo,.sale-photo")).backgroundColor});
  ok(await c(),"collection");await p.evaluate(()=>go("sale"));ok(await c(),"for sale");
});
test("routes and back button",async p=>{
  await load(p);
  await p.click(".tab:nth-child(3)");eq(await p.evaluate(()=>location.hash),"#/oversikt");
  await p.evaluate(()=>go("albo1"));await p.goBack();await p.waitForTimeout(100);
  eq(await p.evaluate(()=>view),"stats");
  await p.goto(URL0+"#/andra/oversikt");await p.reload();await p.waitForSelector(".parts");
  eq(await p.evaluate(()=>[view,activeGroup]),["stats","other"]);
  /* From an empty collection back to the overview of the other one */
  eq(await p.evaluate(async()=>{const wait=()=>new Promise(r=>setTimeout(r,120)),all=plants;plants=plants.filter(x=>groupOf(x)==="monstera");location.hash="#/andra";await wait();const empty=[view,activeGroup];location.hash="#/oversikt";await wait();const back=[view,activeGroup];location.hash="#/andra/oversikt";await wait();const none=[view,activeGroup];plants=all;return [empty,back,none]}),[["home","other"],["stats","monstera"],["home","other"]]);
});
test("coming back from a plant returns to the same place in the list",async p=>{
  const s=seed();for(let i=0;i<14;i++)s.plants.push({id:"y"+i,name:"Y"+i,createdAt:iso(-3),group:"monstera",photos:[],documents:[]});
  await load(p,s);await p.setViewportSize({width:390,height:600});
  await p.evaluate(()=>scrollTo(0,900));await p.click('.tile[data-id="y5"]');await p.waitForSelector("#plantTabs");await p.waitForFunction(()=>scrollY===0);
  await p.click(".dk >> text=Alla växter");await p.waitForSelector(".tile");await p.waitForTimeout(400);
  const y=await p.evaluate(()=>[scrollY,listScroll.y]);ok(y[1]>300&&Math.abs(y[0]-y[1])<2,"scrolled to "+y);
  eq(await p.evaluate(()=>[...document.querySelectorAll("*")].filter(e=>e.style.viewTransitionName).length),0,"transition names must be cleaned up");
});
test("tabs in the plant view: remembered, and each starts from its beginning",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  await p.click("#plantTabs >> text=Skötsel");eq(await p.evaluate(()=>[!!$("care"),!!$("growth"),!!$("profile")]),[true,false,false]);
  await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));
  const at=()=>p.evaluate(()=>[Math.round($("plantTabs").getBoundingClientRect().top),Math.round(document.querySelector(".tab-body").getBoundingClientRect().top)]);
  ok((await at())[0]>=0&&(await at())[0]<30,"the bar must stick: "+await at());
  await p.click("#plantTabs >> text=Om växten");ok((await at())[1]>40&&(await at())[1]<140,"tab body at "+await at());
  await p.evaluate(()=>go("thai"));eq(await p.evaluate(()=>[!!$("profile"),plantTab()]),[true,"om"]);
});
test("every icon that is used exists",async p=>{
  const h=fs.readFileSync(path.join(ROOT,"index.html"),"utf8"),have=new Set([...h.matchAll(/<symbol id="i-(\w+)"/g)].map(m=>m[1]));
  const js=fs.readdirSync(path.join(ROOT,"js")).map(f=>fs.readFileSync(path.join(ROOT,"js",f),"utf8")).join("\n");
  const used=new Set([...h.matchAll(/href="#i-(\w+)"/g),...js.matchAll(/\bic\("(\w+)"\)/g),...js.matchAll(/\bitem\("(\w+)",/g),...js.matchAll(/icon:"(\w+)"/g)].map(m=>m[1]));
  Object.values(await p.evaluate(()=>DUE_ICONS)).forEach(x=>used.add(x));
  eq([...used].filter(x=>!have.has(x)),[],"missing");eq([...have].filter(x=>!used.has(x)),[],"unused");
  ok(!/[\u{1F300}-\u{1FAFF}]/u.test(h+js),"emoji found, use an icon");
});
/* ── Collection ── */
test("search, filter and sort",async p=>{
  await load(p);
  const names=()=>p.$$eval(".tile-name",e=>e.map(x=>x.textContent));
  eq((await names()).length,3);
  await p.click("#searchBtn");eq(await p.evaluate(()=>document.activeElement.id),"plantSearch","the field must be focused");
  await p.fill("#plantSearch","thai");eq(await names(),["Thai Constellation"]);
  eq(await p.evaluate(()=>document.activeElement.id),"plantSearch","focus lost");
  await p.fill("#plantSearch","finns inte");ok((await text(p,"#gridWrap")).includes("Ingen växt passar"),"empty state");
  await p.click("#searchBtn");eq((await names()).length,3,"closing the search must show everything again");
  await p.selectOption(".tools select","namn");eq(await names(),["Albo #1","Deliciosa","Thai Constellation"]);
  await p.selectOption(".tools select","snabb");eq((await names())[0],"Deliciosa");
  await p.click(".filters >> text=Till salu");eq(await names(),["Deliciosa"]);
  await p.click(".filters >> text=Alla");
  await p.evaluate(async()=>{plants[0].info={plats:"Kök \"norr\""};await put(plants[0]);render()});
  await p.click(".filters >> text=Kök");eq((await names()).length,1);
  /* Where they stand: by place, along the shelf of a map, and without a place last */
  await p.click(".filters >> text=Alla");eq(await p.evaluate(()=>{const by=n=>plants.find(x=>x.name===n);by("Albo #1").info={plats:"Skåpet"};by("Thai Constellation").info={plats:"Skåpet"};delete by("Deliciosa").info;maps=[{place:"Skåpet",group:"monstera",ratio:1,image:"",pins:[{id:by("Albo #1").id,x:.8,y:.5},{id:by("Thai Constellation").id,x:.1,y:.5}]}];setSort("plats");const out=[...document.querySelectorAll(".tile-name")].map(x=>x.textContent);maps=[];setSort("egen");return out}),["Thai Constellation","Albo #1","Deliciosa"]);
});
test("the plants can be put in an own order, and new plants come last",async p=>{
  await load(p);const names=()=>p.$$eval(".tile-name",e=>e.map(x=>x.textContent)),before=await names();
  await p.selectOption(".sort","andra");await p.waitForSelector("#orderDialog[open]");eq(await p.inputValue(".sort"),"egen");
  eq(await p.$$eval("#orderList b",e=>e.map(x=>x.textContent)),before);
  /* The last row is dragged to the top */
  const grip=await p.locator(".order-grip").last().boundingBox(),first=await p.locator(".order-grip").first().boundingBox();
  await p.mouse.move(grip.x+20,grip.y+25);await p.mouse.down();await p.mouse.move(grip.x+20,first.y+60,{steps:12});await p.mouse.move(grip.x+20,first.y,{steps:4});await p.mouse.up();
  const dragged=[before[before.length-1],...before.slice(0,-1)];eq(await p.$$eval("#orderList b",e=>e.map(x=>x.textContent)),dragged);
  /* And one step down with the keyboard */
  await p.locator(".order-grip").first().focus();await p.keyboard.press("ArrowDown");
  const wanted=[dragged[1],dragged[0],...dragged.slice(2)];
  ok((await p.evaluate(()=>document.activeElement.getAttribute("aria-label"))).endsWith(`plats 2 av ${before.length}`),"the grip keeps its focus and says its new place");
  await p.click("#orderSave");await p.waitForFunction(()=>!$("orderDialog").open);eq(await names(),wanted);
  await p.reload();await p.waitForSelector(".tile");eq(await names(),wanted,"after a reload");
  await p.evaluate(()=>{openPlantDialog();$("plantName").value="Helt ny";return createPlant()});await p.reload();await p.waitForFunction(()=>plants.length>3);await p.evaluate(()=>go("home"));eq(await names(),[...wanted,"Helt ny"],"a new plant comes last");
  await p.selectOption(".sort","andra");await p.locator(".order-grip").first().focus();await p.keyboard.press("ArrowDown");await p.click("#orderSave");await p.click("#toast button");
  await p.waitForFunction(()=>/tillbaka/.test($("toast").textContent));eq(await names(),[...wanted,"Helt ny"],"undo");
});
test("holding a plant opens its quick log, and letting go does not open the plant",async p=>{
  await load(p);ok(await p.$(".hold-hint"),"hint is shown until it has been used");
  const box=await p.locator('.tile[data-id="albo1"]').boundingBox(),x=box.x+box.width/2;
  await p.evaluate(()=>document.querySelector('.tile[data-id="albo1"]').scrollIntoView({block:"center"}));
  const y=await p.evaluate(()=>{const r=document.querySelector('.tile[data-id="albo1"]').getBoundingClientRect();return r.top+r.height/3});
  await p.mouse.move(x,y);await p.mouse.down();await p.waitForSelector("#quickDialog[open]");await p.mouse.up();await p.waitForTimeout(80);
  eq(await p.evaluate(()=>[view,$("quickDialog").open,$("quickDialogWho").textContent]),["home",true,"Albo #1"]);
  await p.click("#quickDialog >> text=Vattnad");await p.waitForFunction(()=>/Vattnad idag/.test($("toast").textContent));
  eq(await p.evaluate(()=>[view,$("quickDialog").open,quickDoc(plants.find(q=>q.id==="albo1")).watered,!!document.querySelector(".hold-hint")]),["home",false,true,false]);
  /* A finger that moves is scrolling, and a short tap still opens the plant */
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(2,y+40,{steps:3});await p.waitForTimeout(600);eq(await p.evaluate(()=>$("quickDialog").open),false);await p.mouse.up();
  await p.click('.tile[data-id="albo1"]');await p.waitForFunction(()=>view==="albo1");
});
test("then and now shows the first and latest photo and opens the comparison",async p=>{
  await load(p);const id=await p.evaluate(()=>/openThenNow\('(.+?)'\)/.exec(document.querySelector(".then-now button").outerHTML)[1]);
  eq(await p.evaluate(id=>{const ph=mainPhotos(plants.find(q=>q.id===id));return [ph[0].id,ph[ph.length-1].id].join()===[...document.querySelectorAll(".then-now img")].map(i=>i.dataset.pid).join()},id),true);
  await p.click(".then-now button");eq(await p.evaluate(()=>[view,$("cmpFold").open]),[id,true]);
  const top=await p.evaluate(()=>[$("cmpFold").getBoundingClientRect().top,$("plantTabs").getBoundingClientRect().bottom]);ok(top[0]>=top[1]-1,"the heading is hidden behind the tabs: "+top);
});
test("a search does not follow along to the other collection",async p=>{
  await load(p);await p.click("#searchBtn");await p.fill("#plantSearch","albo");await p.click(".gswitch");
  eq(await p.evaluate(()=>[ui.q,!!ui.search,activeGroup]),["",false,"other"]);
});
test("search also finds notes and shows them",async p=>{
  await load(p);await p.click("#searchBtn");await p.fill("#plantSearch","FENESTRERING");
  eq(await p.$$eval(".tile-name",e=>e.map(x=>x.textContent)),["Albo #1"]);ok((await text(p,".tile-sub")).includes("Första fenestreringen"),await text(p,".tile-sub"));
  await p.fill("#plantSearch","albo");ok((await text(p,".tile-sub")).includes("4 nya blad"),"a name match must keep the normal text");
});
test("long reminder lists do not push the collection down",async p=>{
  const s=seed();for(let i=0;i<8;i++)s.plants.push({id:"x"+i,name:"Extra "+i,createdAt:iso(-30),group:"monstera",photos:[],documents:[],remind:false,cutting:{startDate:iso(-20),medium:"Vatten",logs:[]}});
  await load(p,s);
  eq(await p.$$eval(".due-row",e=>e.length),11);
  const m=await p.evaluate(()=>{const d=document.querySelector(".due");return [d.clientHeight,d.scrollWidth>d.clientWidth*5,document.documentElement.scrollWidth,document.querySelector(".tile").getBoundingClientRect().top+scrollY]});
  ok(m[0]<190&&m[1]&&m[2]===390&&m[3]<640,"the collection must start on the first screen: "+m);
  /* Handling a card must not throw the row back to its start */
  await p.evaluate(()=>{document.querySelector(".due").scrollLeft=900});await p.evaluate(()=>snoozeRoots("x7"));
  ok(await p.evaluate(()=>document.querySelector(".due").scrollLeft)>600,"the row jumped back");
});
test("overdue photos share one reminder that can be expanded",async p=>{
  await load(p);ok((await text(p,".due")).includes("2 växter behöver ny bild"),await text(p,".due"));
  await p.click(".due-row >> text=En i taget");eq(await p.$$eval(".due-row strong",e=>e.filter(x=>/^Ny bild för/.test(x.textContent)).length),2);
  await p.click(".due-row >> text=Dölj");eq(await p.$$eval(".due-row strong",e=>e.filter(x=>/^Ny bild för/.test(x.textContent)).length),0);
});
test("everything due is watered or fed with one tap, and can be undone",async p=>{
  const s=seed();s.plants.filter(x=>x.group==="other").forEach(x=>{x.water.log=[iso(-40)];x.feed={every:7,since:iso(-30),snooze:null};x.remind=false});
  await load(p,s);await p.evaluate(()=>setGroup("other"));
  const state=()=>p.evaluate(()=>["hoya","ros"].map(id=>{const q=plants.find(x=>x.id===id);return [waterInfo(q).empty,!!feedDue(q),q.documents.length,q.water.log.length]}));
  const start=await state();eq(start,[[true,true,0,1],[true,true,0,1]]);
  eq(await p.$$eval(".due-row strong",e=>e.map(x=>x.textContent)),["2 växter behöver vatten","Dags för backup","2 växter behöver näring"]);await shot(p,"hem-grupperade");
  await p.click(".due-row.water >> text=En i taget");eq(await p.$$eval(".due-row.water",e=>e.length),3);
  await p.click(".due-row.water >> text=Dölj");await p.click("text=Alla vattnade");await p.waitForFunction(()=>!document.querySelector(".due-row.water"));
  eq(await state(),[[false,true,0,2],[false,true,0,2]]);
  await p.click("#toast button");await p.waitForSelector(".due-row.water");eq(await state(),start);
  await p.click("text=Alla gödslade");await p.waitForFunction(()=>!document.querySelector(".due-row.feed"));
  eq(await state(),[[true,false,1,1],[true,false,1,1]]);
  await p.click("#toast button");await p.waitForSelector(".due-row.feed");eq(await state(),start);
});
/* ── Care ── */
test("one tap on a reminder can be undone, and an empty list says what is next",async p=>{
  const s=seed();s.plants=s.plants.filter(x=>x.group==="other");s.plants.forEach(x=>{x.remind=false});await load(p,s);await p.evaluate(()=>{setLastBackup();setGroup("other")});
  await p.click(".due-row.water >> text=Vattnad");await p.waitForSelector(".todo-none");
  ok(/Näst på tur är Rosstickling, vattna (imorgon|\S+ \d+ \S+)\./.test(await text(p,".todo-none")),await text(p,".todo-none"));await shot(p,"inget-att-gora");
  await p.click("#toast button");await p.waitForSelector(".due-row.water");
  eq(await p.evaluate(()=>plants.find(x=>x.id==="hoya").water.log),[iso(-30)]);
});
test("a double tap on a reminder does not answer the one that moves up after it",async p=>{
  const s=seed();s.plants=["ett","två","tre"].map((n,i)=>({id:"w"+i,name:n,createdAt:iso(-60),photos:[],documents:[],group:"other",remind:false,water:{every:7,season:false,log:[iso(-20+i)],since:iso(-60)}}));await load(p,s);await p.evaluate(()=>{setLastBackup();setGroup("other");toggleOpen("due_water")});
  const left=()=>p.evaluate(()=>plants.filter(x=>waterDue(x)).length);eq(await left(),3);
  await p.locator(".due-row.water").nth(1).locator("text=Vattnad").dblclick();await p.waitForTimeout(300);eq(await left(),2);eq(await p.textContent("#toast button"),"Ångra");
  await p.waitForTimeout(500);await p.locator(".due-row.water").nth(1).locator("text=Vattnad").click();await p.waitForFunction(()=>plants.filter(x=>waterDue(x)).length===1);
});
test("a form is saved once however many times its button is tapped while the phone is busy",async p=>{
  await load(p);await p.evaluate(()=>{setLastBackup()});
  const total=()=>p.evaluate(()=>[plants.length,wishes.length,chores.length,costs.length,plants.reduce((n,x)=>n+x.documents.length+(x.issues||[]).length,0)]);
  for(const [open,button,grown] of [['openPlantDialog();$("plantName").value="Ny"',"#savePlant",[1,0,0,0,0]],['openSplitDialog("albo1")',"#splitSave",[1,0,0,0,0]],['openWishDialog();$("wish_name").value="Gloriosum"',"#wishSave",[0,1,0,0,0]],
    ['openChoreDialog();$("choreName").value="Putsa"',"#choreSave",[0,0,1,0,0]],['openCostDialog();$("costName").value="Jord";$("costAmount").value="50"',"#costSave",[0,0,0,1,0]],['openIssueDialog("albo1")',"#issueSave",[0,0,0,0,1]],['openDocumentationDialog("albo1");$("docHeight").value="20"',"#saveDocumentation",[0,0,0,0,1]]]){
    const before=await total();
    await p.evaluate(open=>{eval(open);saveChain=saveChain.then(()=>new Promise(r=>setTimeout(r,500)))},open);
    await p.evaluate(b=>{const e=document.querySelector(b);e.click();setTimeout(()=>e.click(),60);setTimeout(()=>e.click(),240)},button);
    await p.waitForFunction(()=>!document.querySelector("dialog[open]"));await p.waitForTimeout(80);
    eq((await total()).map((n,i)=>n-before[i]),grown,button);eq(await p.evaluate(b=>document.querySelector(b).ariaBusy,button),null);
  }
  /* The actions without a form */
  eq(await p.evaluate(async()=>{const w=wishes[0].id,n=plants.length;await Promise.all([buyWish(w),buyWish(w)]);return [plants.length-n,wishes.length]}),[1,0]);
  eq(await p.evaluate(async()=>{const x=plants.find(q=>q.water);setGroup("other");await Promise.all([waterNow(x.id),waterNow(x.id)]);return $("toast").textContent.endsWith("Ångra")}),true);
  eq(await p.evaluate(async()=>{const x=plants.find(q=>q.id==="hoya");await Promise.all([feedNow(x.id),feedNow(x.id)]);return [$("toast").textContent.endsWith("Ångra"),quickDoc(x).fertilized]}),[true,true]);
  /* Nor does the second tap reach what was behind the sheet */
  await p.evaluate(()=>{go("home");openPlantDialog();$("plantName").value="Till"});await still(p,"plantDialog");const at=await p.locator("#cancelPlant").boundingBox();
  await p.evaluate(()=>{window.hits=0;document.body.addEventListener("click",e=>{if(!e.target.closest("dialog"))hits++})});await p.mouse.dblclick(at.x+at.width/2,at.y+at.height/2,{delay:20});eq(await p.evaluate(()=>[hits,!!document.querySelector("dialog[open]")]),[0,false]);
});
test("the watering form suggests the interval the user really keeps",async p=>{
  const s=seed(),h=s.plants.find(x=>x.group==="other");h.documents=[];h.water={every:14,season:false,log:[-41,-31,-22,-12,-2].map(iso),since:iso(-60)};
  await load(p,s);await p.evaluate(id=>{setGroup("other");openWaterDialog(id)},h.id);
  ok(/Som du brukar 10 dagar/.test((await text(p,"#waterPresets")).replace(/\s+/g," ")),await text(p,"#waterPresets"));
  await p.click("#waterPresets .own");eq(await p.inputValue("#waterEvery"),"10");await p.click("#waterSave");await p.waitForFunction(()=>!$("waterDialog").open);
  eq(await p.evaluate(id=>plants.find(x=>x.id===id).water.every,h.id),10);
  /* With the season included, waterings that follow the reminder exactly give back the same interval, whatever the time of year */
  eq(await p.evaluate(id=>{const x=plants.find(q=>q.id===id);return [3,8,14].map(every=>{x.water={every,season:true,since:plusDays(today(),-300),log:[plusDays(today(),-300)]};for(let i=0;i<60;i++){const w=waterInfo(x);if(!w||w.dueDate>today())break;x.water.log.push(w.dueDate)}return Math.abs(ownInterval(x)-every)<=1})},h.id),[true,true,true]);
  eq(await p.evaluate(id=>{const x=plants.find(q=>q.id===id);x.water={every:7,season:true,since:today(),log:[plusDays(today(),-9),today()]};return ownInterval(x)},h.id),null,"too few waterings to say");
});
test("quick log records and undoes",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));await tab(p,"skotsel");
  await p.click(".ql-btn >> text=Gödslad");await p.waitForSelector(".ql-btn.on");
  eq(await p.evaluate(()=>plants.find(x=>x.id==="albo1").documents.length),5);
  eq(await p.evaluate(()=>lastCare(plants.find(x=>x.id==="albo1"),"fertilized")),iso(0));
  await p.click(".ql-btn >> text=Vattnad");await p.waitForFunction(()=>document.querySelectorAll(".ql-btn.on").length===2);
  eq(await p.evaluate(()=>plants.find(x=>x.id==="albo1").documents.length),5,"must be merged into one entry");
  await p.click(".ql-btn >> text=Gödslad");await p.click(".ql-btn >> text=Vattnad");
  await p.waitForFunction(()=>!document.querySelector(".ql-btn.on"));
  eq(await p.evaluate(()=>plants.find(x=>x.id==="albo1").documents.length),4);
});
test("undoing the latest watering finds it wherever it was logged",async p=>{
  await load(p);await p.evaluate(()=>{ui.tab="skotsel";go("hoya")});await p.click(".ql-btn >> text=Vattnad");await p.waitForSelector(".ql-btn.on");
  const s=()=>p.evaluate(()=>{const q=currentPlant();return [waterDates(q),q.documents.length]});
  eq(await s(),[[iso(-30),iso(0)],1]);
  await p.evaluate(()=>openWaterDialog("hoya"));await p.click("#waterUndo");await p.waitForFunction(()=>!$("waterDialog").open);
  eq(await s(),[[iso(-30)],0],"the older watering must stay");
  await p.click("#toast button");await p.waitForFunction(()=>currentPlant().documents.length===1);eq(await s(),[[iso(-30),iso(0)],1]);
  await p.evaluate(()=>openWaterDialog("hoya"));await p.fill("#waterLast",iso(-3));await p.click("#waterSave");
  ok((await toastText(p)).startsWith("Under Dokumentation"),await toastText(p));eq(await s(),[[iso(-30),iso(0)],1]);
});
test("quick-logged watering refills the drop",async p=>{
  await load(p);await p.evaluate(()=>{ui.tab="skotsel";go("hoya")});
  eq(await p.evaluate(()=>waterInfo(currentPlant()).empty),true);
  await p.click(".ql-btn >> text=Vattnad");await p.waitForSelector(".ql-btn.on");
  eq(await p.evaluate(()=>waterInfo(currentPlant()).level),1);
});
test("feeding reminder",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openFeedDialog("albo1")});
  await p.click("#feedPresets >> text=En gång i månaden");await p.click("#feedSave");
  await p.waitForSelector(".due-row.feed");
  ok((await text(p,".due-row.feed")).includes("40 dagar över tiden"),"wrong count: "+await text(p,".due-row.feed"));
  await p.click(".due-row.feed >> text=Gödslad");await p.waitForFunction(()=>!document.querySelector(".due-row.feed"));await p.click("#toast button");await p.waitForSelector(".due-row.feed");await p.waitForTimeout(650);
  await p.click(".due-row.feed >> text=Gödslad");await p.waitForFunction(()=>!document.querySelector(".due-row.feed"));
  eq(await p.evaluate(()=>feedInfo(currentPlant()).daysLeft),30);
});
test("plant card and daily light",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openInfoDialog("albo1")});
  await p.fill("#info_sort","Albo <i>");await p.fill("#info_lampa","16");await p.fill("#info_plats","Vardagsrum");await p.fill("#info_pris","399");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-kort.png")});
  await p.click("#infoSave");await p.waitForSelector(".light .rg-verdict");
  ok((await text(p,".light")).includes("15"),"260 × 16 × 0.0036 must equal 15");
  eq(await p.evaluate(()=>document.querySelectorAll("#profile dd i").length),0,"HTML injected through plant card");
  await shot(p,"vy-albo-ljus");
});
test("bulk logging",async p=>{
  await load(p);await p.click("text=Logga flera");await p.click("#bulkAll");
  await p.check("#bulk_watered");await p.fill("#bulkNote","Regnvatten");
  eq(await text(p,"#bulkSave"),"Logga 3 växter");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-flera.png")});
  await p.click("#bulkSave");await p.waitForFunction(()=>!document.getElementById("bulkDialog").open);
  eq(await p.evaluate(()=>plants.filter(q=>(q.documents||[]).some(d=>d.note==="Regnvatten"&&d.watered)).length),3);
});
test("documentation can be edited",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));await tab(p,"skotsel");
  await p.click(".log-item >> nth=0 >> text=Ändra");
  eq(await p.evaluate(()=>[$("docHeight").value,$("docWatered").checked,$("docNote").value]),["82",true,"Ser fin ut"]);
  await p.fill("#docHeight","84,5".replace(",","."));await p.setInputFiles("#docFileInput",{name:"b.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p)});
  await p.click("#saveDocumentation");await p.waitForSelector(".dmg-thumb");
  eq(await p.evaluate(()=>[currentPlant().documents.length,currentPlant().documents.find(d=>d.id==="d4").height]),[4,"84.5"]);
  await p.click(".log-item >> nth=0 >> text=Ändra");await p.waitForFunction(()=>$("docPreview").naturalWidth>0);
  await p.click("#docPhotoClear");await p.click("#saveDocumentation");await p.waitForFunction(()=>!document.querySelector(".dmg-thumb"));
  eq(await p.evaluate(async()=>[await imageBlob("d4"),"damagePhoto" in (await getAll()).find(x=>x.id==="albo1").documents.find(d=>d.id==="d4")]),[null,false]);
  await p.click("#docs .compare-btn");eq(await p.evaluate(()=>[$("docHeight").value,$("docHeight").placeholder,$("docPreview").style.display]),["","senast 84,5","none"]);
  await p.click("#saveDocumentation");ok((await toastText(p)).includes("Fyll i något"),"empty entry was saved");
});
test("long documentation lists collapse",async p=>{
  const s=seed();for(let i=0;i<20;i++)s.plants[0].documents.push({id:"m"+i,date:iso(-i-13),watered:true});
  await load(p,s);await p.evaluate(()=>{ui.tab="skotsel";go("albo1")});eq(await p.$$eval(".log-item",e=>e.length),8);
  await p.click("#docs >> text=Visa alla 24");eq(await p.$$eval(".log-item",e=>e.length),24);
});
/* ── Health ── */
test("problem: reminder, treatment, undo and solved",async p=>{
  const s=seed();s.plants[0].info={plats:"Skåpet"};s.plants[1].info={plats:"Skåpet"};await load(p,s);await p.evaluate(()=>go("albo1"));
  await p.click("#dkMore");await p.click(".menu-item >> text=Problem");
  await p.fill("#issueSince",iso(-3));await p.fill("#issueNote","Prickar <b>");if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-problem.png")});
  await p.click("#issueSave");await p.waitForSelector(".issue-card");
  const t=await text(p,".issue-card");ok(t.includes("Trips")&&t.includes("Inte behandlad ännu")&&t.includes("På samma plats står Thai Constellation"),t);
  ok(await text(p,".due-row.issue"),"reminder missing");await shot(p,"halsa");
  await p.click(".issue-card >> text=Behandlad idag");await p.waitForFunction(()=>!document.querySelector(".due-row.issue"));
  ok((await text(p,".issue-card")).includes("Behandlad 1 gång"),"treatment missing");
  eq(await p.evaluate(()=>issueInfo(currentPlant().issues[0]).due),iso(7));
  await p.click("#toast button");await p.waitForSelector(".due-row.issue");
  await p.click(".due-row.issue >> text=Senare");await p.waitForFunction(()=>!document.querySelector(".due-row.issue"));
  await p.evaluate(()=>go("home"));ok((await p.$$eval(".chip.issue",e=>e.length))===1,"chip missing");
  await p.click(".filters >> text=Har problem");eq(await p.$$eval(".tile-name",e=>e.map(x=>x.textContent)),["Albo #1"]);
  await p.evaluate(()=>go("stats"));ok((await text(p,".agenda")).includes("Behandla mot trips"),"agenda");
  await p.evaluate(()=>go("albo1"));await p.click(".issue-card >> text=Löst");await p.waitForFunction(()=>!document.querySelector(".issue-card"));
  ok(/Trips\s+löst/.test(await text(p,"#health")),await text(p,"#health"));
  await tab(p,"om");ok((await text(p,"#profile")).includes("Trips löst"),"event missing");
});
test("treatments from both sides survive a merge",async p=>{
  const s=seed();s.plants[0].issues=[{id:"i1",type:"Trips",since:iso(-20),every:7,treatments:[iso(-14)],solved:null}];
  await load(p,s);const f=JSON.parse(fs.readFileSync(await exportFile(p),"utf8"));
  f.plants.find(x=>x.id==="albo1").issues[0].treatments=[iso(-14),iso(-10)];
  await p.evaluate(()=>treatIssue("albo1","i1"));await importText(p,f);
  eq(await p.evaluate(()=>plants.find(x=>x.id==="albo1").issues[0].treatments),[iso(-14),iso(-10),iso(0)]);
});
test("the overview has three parts, and the chosen one is kept",async p=>{
  await load(p);await p.evaluate(()=>go("stats"));const heads=()=>p.$$eval("#app .part h2",e=>e.map(x=>x.innerText.trim().replace(/\s+/g," ")));
  ok((await heads()).includes("Kalender"),"planning first");eq(await p.$$eval(".parts button",e=>e.map(x=>[x.textContent,x.getAttribute("aria-selected")])),[["Planering","true"],["Tillväxt","false"],["Samlingen","false"]]);
  await p.click(".parts >> text=Tillväxt");ok(/^\d+ nya blad på ett år$/.test((await heads())[0]),await heads());
  await p.evaluate(()=>go("albo1"));await p.goBack();await p.waitForFunction(()=>view==="stats");ok(/nya blad/.test((await heads())[0]),"kept after a visit to a plant");
  await p.click(".parts >> text=Samlingen");ok((await heads()).includes("Önskelista"));await shot(p,"samlingen");
  await p.evaluate(()=>{ui.part="nej";render()});ok((await heads()).includes("Kommande"),"unknown part");
});
test("the number of plants over time follows purchases, cuttings, sales and losses",async p=>{
  const s=seed(),mk=(id,x)=>({id,name:id,group:"monstera",createdAt:iso(-100),photos:[],documents:[],...x});
  s.plants=[mk("a",{info:{kopt:iso(-300)}}),mk("b",{}),mk("c",{cutting:{startDate:iso(-50),medium:"Vatten",logs:[]}}),mk("d",{sale:{sold:true,forSale:false,soldDate:iso(-20),soldPrice:100}}),mk("e",{left:{date:iso(-10),reason:"dead"}}),mk("f",{group:"other"})];
  await load(p,s);await p.evaluate(()=>{ui.part="alla";go("stats")});
  eq(await p.evaluate(()=>sizePoints().map(q=>[daysBetween(q.date,today()),q.v])),[[300,1],[100,4],[50,5],[20,4],[10,3],[0,3]]);
  ok(/Som flest hade du 5\./.test(await text(p,"#size"))&&/3 nu/.test(await text(p,"#size")),await text(p,"#size"));eq(await p.$$eval("#size .gc-grid text",e=>e.every(x=>/^\d+$/.test(x.textContent))),true,"whole numbers");
});
/* ── Fertilizer mix and wish list ── */
test("fertilizer mix is calculated, remembered and shown in the reminder",async p=>{
  const s=seed();s.plants[2].feed={every:30,since:iso(-60)};await load(p,s);await p.evaluate(()=>{go("albo1");openFeedDialog("albo1")});
  await p.fill("#doseMl","2");await p.fill("#doseLiter","1.5");eq(await text(p,"#doseResult"),"Blanda 3 ml i 1,5 liter vatten.");
  await p.click("#dosePart >> text=Halv dos");eq(await text(p,"#doseResult"),"Blanda 1,5 ml i 1,5 liter vatten.");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-naring.png")});
  await p.click("#feedCancel");await p.waitForFunction(async()=>(await metaGet("dose"))?.part===.5);
  await p.reload();await p.waitForSelector("#plantTabs");await p.evaluate(()=>go("home"));
  ok((await text(p,".due-row.feed")).includes("Blanda 1,5 ml i 1,5 liter vatten"),await text(p,".due-row.feed"));
});
test("repotting: soil is calculated, pot and mix are saved, and everything can be undone",async p=>{
  await load(p);await p.evaluate(async()=>{const x=plants.find(q=>q.id==="albo1");x.info={kruka:"14",sort:"Albo"};await put(x);ui.tab="skotsel";go("albo1")});
  /* A 12, 17 and 21 cm pot hold about 1, 2.7 and 5 litres */
  eq(await p.evaluate(()=>[12,17,21].map(c=>dec(potLitres(c)))),["0,9","2,7","5"]);
  await p.click("#potCard >> text=Planta om");
  eq(await p.evaluate(()=>[$("repotOld").value,$("repotNew").value,$("mixResult").textContent]),["14","17","Blanda ungefär 1,2 liter. Den gamla jordklumpen fyller resten."]);
  await still(p,"repotDialog");await p.check("#repotAll",{force:true});ok(/2,7 liter\.$/.test(await text(p,"#mixResult")),"all soil replaced");
  await p.click("#mixAdd");await p.keyboard.type("Kokos");eq(await p.$$eval("#mixRows output",e=>e.map(x=>x.textContent)),["9 dl","9 dl","4 dl","4 dl"]);
  await p.locator("#mixRows button").nth(2).click();eq(await p.locator("#mixRows .mix-row").count(),3);
  await p.fill("#repotNew","19");await p.selectOption("#repotEvery","18");await p.fill("#repotNote","Beskar rötterna");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"omplantering.png")});
  await p.click("#repotSave");await p.waitForFunction(()=>!$("repotDialog").open);
  const state=()=>p.evaluate(()=>{const q=currentPlant(),d=q.documents.filter(x=>x.repotted&&x.date===today());return [q.info.kruka,q.info.jord||"",q.info.sort,d.map(x=>[x.pot,x.note]),q.repot?q.repot.every:0]});
  const saved=["19","Krukjord 2 delar, Orkidébark 2 delar, Kokos 1 del","Albo",[["19","Från 14 till 19 cm. Beskar rötterna"]],18];eq(await state(),saved);
  ok((await text(p,"#potCard")).includes("19 cm")&&/19\scm kruka/.test(await text(p,"#docs")),"shown on the page");
  await p.evaluate(async()=>{await saveChain;await loadPlants();render()});eq([await state(),await p.evaluate(()=>mix.map(x=>x.name).join())],[saved,"Krukjord,Orkidébark,Kokos"],"after a reload");
  await p.evaluate(()=>openRepotDialog("albo1"));eq(await p.evaluate(()=>[$("repotOld").value,$("repotEvery").value,readMix().length]),["19","18",3]);await p.click("#repotCancel");
  /* One tap first, the details afterwards: still one entry */
  await p.evaluate(()=>{go("thai");ui.tab="skotsel";delete currentPlant().cutting;render()});await p.click('.ql-btn >> text=Omplanterad');await p.click("#toast >> text=Ange kruka");
  await p.fill("#repotNew","12");await p.click("#repotSave");await p.waitForFunction(()=>!$("repotDialog").open);eq((await state()).slice(3),[[["12",""]],0]);
  await p.click("#toast button");await p.waitForFunction(()=>/ångrad/.test($("toast").textContent));eq(await p.evaluate(()=>[currentPlant().info?.kruka||"",currentPlant().documents.filter(x=>x.repotted).map(x=>x.pot||"")]),["",[""]]);
});
test("remarks are built from the figures of the plant and can be hidden",async p=>{
  const s=seed(),a=s.plants.find(x=>x.id==="albo1"),img=a.photos[0].data;
  a.info={lampa:"8"};a.repot=undefined;a.issues=[{id:"seg",type:"Trips",since:iso(-50),every:7,treatments:[iso(-40),iso(-30),iso(-20)],solved:null}];
  a.photos=[-150,-120,-90].map((d,i)=>({id:"r"+i,date:iso(d),data:img,newLeaf:true}));
  a.documents=[{id:"d1",date:iso(-900),repotted:true},{id:"d2",date:iso(-10),humidity:"38",temperature:"14,5",ppfd:"60"}];
  await load(p,s);const kinds=id=>p.evaluate(id=>hintsOf(plantById(id)).map(x=>x.kind),id||"albo1");
  eq(await kinds(),["cold","dry","dark","late","pot","issue-seg"]);
  const t=await p.evaluate(()=>hintsOf(plantById("albo1")).map(x=>x.title));eq([t[0],t[1],t[3],t[4],t[5]],["14,5 °C är svalt","38 % luftfuktighet är torrt","Nästa blad är 60 dagar sent","Samma kruka i 2 år","Trips finns kvar efter 3 behandlingar"]);ok(/^1,7 mol/.test(t[2]),t[2]);
  await p.evaluate(()=>{ui.tab="skotsel";go("albo1")});eq(await p.locator(".hints li").count(),3);if(SHOTS)await p.locator("#hints").screenshot({path:path.join(SHOTS,"rad.png")});
  await p.locator(".hints button").first().click();await p.waitForFunction(()=>/Dolt/.test($("toast").textContent));eq((await kinds())[0],"dry");
  await p.evaluate(async()=>{await saveChain;await loadPlants();render()});eq((await kinds())[0],"dry","still hidden after a reload");
  await p.evaluate(async()=>{const x=plantById("albo1");x.hints.cold=plusDays(today(),-31);await put(x)});eq((await kinds())[0],"cold","shown again after a month");
  /* Old readings say nothing about now, good ones are not mentioned, and other plants have no values for monstera */
  await p.evaluate(async()=>{const x=plantById("albo1");delete x.hints;x.issues=[];x.repot={every:12,since:today()};x.photos=x.photos.slice(0,1);x.documents[1].date=plusDays(today(),-60);await put(x)});eq(await kinds(),[]);
  await p.evaluate(async()=>{const x=plantById("albo1");x.documents[1]={id:"d2",date:today(),humidity:"65",temperature:"22",ppfd:"300"};await put(x)});eq(await kinds(),[]);
  await p.evaluate(async()=>{const x=plantById("hoya");x.documents=[{id:"h9",date:today(),humidity:"20",temperature:"5"}];await put(x)});eq(await kinds("hoya"),[]);
  eq(await p.evaluate(()=>[1,2,3,11,12,21,22,30,43,111].map(ordinalEnd).join("")),"aaeeeaaeee");
});
test("repotting reminder: shown, snoozed, planned and answered",async p=>{
  const s=seed();s.plants.find(x=>x.id==="albo1").repot={every:12,since:iso(-500)};s.plants.find(x=>x.id==="albo1").documents=[{id:"om1",date:iso(-400),repotted:true}];
  s.plants.find(x=>x.id==="del").repot={every:12,since:iso(-360)};s.plants.find(x=>x.id==="del").documents=[];
  await load(p,s);ok((await text(p,".due")).includes("Planta om Albo #1"),"reminder on the home page");
  eq(await p.evaluate(()=>agendaItems().filter(x=>x.cls==="repot").map(x=>x.p.id)),["albo1","del"]);
  await p.locator(".due-row.repot >> text=Senare").click();await p.waitForFunction(()=>!document.querySelector(".due-row.repot"));
  await p.evaluate(async()=>{const q=plants.find(x=>x.id==="albo1");q.repot.snooze=null;await put(q);go("home")});
  await p.locator(".due-row.repot .due-btn").first().click();await p.fill("#repotNew","21");await p.click("#repotSave");await p.waitForFunction(()=>!document.querySelector(".due-row.repot"));
});
test("wish list: add, edit, buy and undo",async p=>{
  await load(p);await p.evaluate(()=>{ui.part="alla";go("stats")});
  const add=async(n,pr,l)=>{await p.click("text=Lägg till önskan");await p.fill("#wish_name",n);await p.fill("#wish_price",pr);await p.fill("#wish_link",l);await p.click("#wishSave");await p.waitForFunction(()=>!$("wishDialog").open)};
  await add("Ormbunke <b>","79","ormbunker.se/x?a=1&b=2");await add("Alocasia","","javascript:alert(1)").catch(()=>{});
  await p.evaluate(()=>$("wishDialog").close());
  await p.waitForSelector(".wish");
  eq(await p.evaluate(()=>[...document.querySelectorAll(".wish a")].every(a=>a.protocol==="https:")),true,"unsafe link");
  eq(await p.evaluate(()=>[wishes[0].name,wishes[0].price,document.querySelector(".wish a").href,document.querySelectorAll(".wish b").length]),["Ormbunke <b>",79,"https://ormbunker.se/x?a=1&b=2",0]);
  await shot(p,"onskelista");
  await p.click(".wish >> nth=0 >> text=Köpt");await p.waitForSelector("#plantTabs");
  eq(await p.evaluate(()=>[currentPlant().name,currentPlant().info]),["Ormbunke <b>",{kopt:iso(0),pris:"79"}]);
  await p.click("#toast button");await p.waitForFunction(()=>view==="stats"&&wishes.some(w=>w.price===79));
  eq(await p.evaluate(async()=>(await getAll()).length),6);
  await p.evaluate(()=>{setGroup("other");go("stats")});eq(await p.evaluate(()=>document.querySelectorAll(".wish").length),0,"wishes must follow the collection");
});
test("wishes and mix are part of the backup",async p=>{
  await load(p);await p.evaluate(async()=>{await saveWishes(normalizeWishes([{id:"w1",name:'Knepig "} ] {',price:10,note:"\\"}]));dose=normalizeDose({ml:2,liter:5,part:.5});await metaPut("dose",dose)});
  const f=await exportFile(p),j=JSON.parse(fs.readFileSync(f,"utf8"));eq([j.extras.wishes[0].id,j.extras.dose.ml],["w1",2]);ok("mix" in j.extras,"the soil mix is part of the backup");
  await wipe(p);await p.evaluate(async()=>{await metaPut("dose",null);await saveWishes([]);await loadPlants()});eq(await p.evaluate(()=>[dose,wishes.length]),[null,0]);
  await importText(p,j);
  eq(await p.evaluate(()=>[dose,wishes.map(w=>w.name),plants.length]),[{ml:2,liter:5,part:.5},['Knepig "} ] {'],6]);
  await importText(p,j);eq(await p.evaluate(()=>wishes.length),1,"wishes were duplicated");
});
/* ── Growth ── */
test("chart, readout and forecast",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  ok((await text(p,".gc-sum")).includes("+40 cm"),await text(p,".gc-sum"));
  const b=await p.locator("#growth .gc-read").boundingBox();
  await p.locator("#growth .gc-read").scrollIntoViewIfNeeded();
  const c=await p.locator("#growth .gc-read").boundingBox();
  await p.mouse.click(c.x+c.width-20,c.y+80);
  ok((await text(p,"#growth .gc-tip")).includes("82 cm"),"tooltip");
  await p.click(".metric-row >> text=PPFD");ok((await text(p,".gc-sum")).includes("260"),"ppfd");
  const f=await p.evaluate(()=>leafForecast(currentPlant()));
  eq([f.n,f.avg],[3,43]);ok(/ och \d+ \w+\. Räknat på dina 3/.test(await text(p,".next-leaf")),await text(p,".next-leaf"));eq(f.date,iso(-40+43));
});
test("every new leaf is shown in order with the next one last",async p=>{
  await load(p);await p.evaluate(()=>{ui.tab="tillvaxt";go("albo1")});
  const r=await p.evaluate(()=>{const li=[...document.querySelectorAll("#leafRow li")],row=$("leafRow");return {n:li.map(x=>x.querySelector("b").textContent),gaps:li.slice(1,-1).map(x=>x.querySelector("span").textContent),next:li[li.length-1].className,end:row.scrollLeft+row.clientWidth>=row.scrollWidth-2,avg:document.querySelector("#leaves .count").textContent,dates:mainPhotos(currentPlant()).filter(x=>x.newLeaf).map(x=>x.date)}});
  eq(r.n,r.dates.map((_,i)=>String(i+1)).concat(String(r.dates.length+1)));eq(r.gaps.length,r.dates.length-1);eq([r.next,r.end,r.avg],["next",true,"43 dagar i snitt"]);
  /* A redraw keeps the place in the row, and a leaf opens its photo */
  await p.evaluate(()=>{$("leafRow").scrollLeft=0;render()});eq(await p.evaluate(()=>$("leafRow").scrollLeft),0);
  await p.click("#leafRow button >> nth=1");eq(await p.evaluate(()=>[$("lightbox").classList.contains("show"),lightboxPhotoId===mainPhotos(currentPlant()).filter(x=>x.newLeaf)[1].id]),[true,true]);
});
test("the time from a leaf on its way to a new leaf is worked out",async p=>{
  const s=seed(),a=s.plants.find(x=>x.id==="albo1"),img=a.photos[0].data,ph=(id,d,k)=>({id,date:iso(d),data:img,...(k?{[k]:true}:{})});
  a.photos=[ph("u1",-60,"newLeafPending"),ph("u2",-55,"newLeafPending"),ph("u3",-50,"newLeaf"),ph("u4",-30,"newLeafPending"),ph("u5",-16,"newLeaf"),ph("u6",-14),ph("u7",-6,"newLeafPending")];
  await load(p,s);eq(await p.evaluate(()=>[unfurlTimes(plantById("albo1")).times,unfurlText(plantById("albo1"))]),[[10,14],"Bladet på väg syntes för 6 dagar sedan. Växtens blad brukar vecklas ut på 12 dagar."]);
  await p.evaluate(()=>{ui.tab="tillvaxt";go("albo1")});ok((await text(p,".next-leaf")).includes("12 dagar"),await text(p,".next-leaf"));
  /* A plant without leaves of its own is compared with the collection */
  eq(await p.evaluate(()=>{const x=plantById("thai");x.photos=[{id:"t9",date:today(),newLeafPending:true}];return unfurlText(x)}),"Bladet på väg syntes idag. Dina blad brukar vecklas ut på 12 dagar.");
});
test("repotting is marked in the growth chart",async p=>{
  await load(p);await p.evaluate(async()=>{const x=plants.find(q=>q.id==="albo1"),pts=metricPoints(x,"height");x.documents.push({id:"om9",date:plusDays(pts[0].date,3),repotted:true},{id:"om8",date:plusDays(pts[0].date,-9),repotted:true});await put(x);ui.tab="tillvaxt";ui.metric="height";go("albo1")});
  eq(await p.evaluate(()=>[document.querySelectorAll(".gc-read .gc-pot").length,/Omplanterad/.test(document.querySelector("#growth .rg-legend").textContent)]),[2,true],"only repotting within the period of the chart");
});
test("upcoming leaf disappears once the new leaf is recorded",async p=>{
  await load(p);
  eq(await p.evaluate(()=>activePending(plants.find(x=>x.id==="albo1"))),true);
  await p.evaluate(async()=>{const a=plants.find(x=>x.id==="albo1");a.photos.push({id:"ny",date:today(),data:a.photos[0].data,newLeaf:true})});
  eq(await p.evaluate(()=>activePending(plants.find(x=>x.id==="albo1"))),false);
});
/* ── Overview ── */
test("overview figures are correct",async p=>{
  await load(p);await p.evaluate(()=>{ui.part="vaxt";go("stats")});
  eq(await p.$$eval(".kpis dd",e=>e.slice(0,2).map(x=>x.textContent)),["3","11"]);
  eq(await p.evaluate(()=>[document.querySelector(".leaf-year strong").textContent,document.querySelectorAll(".mbars i").length,document.querySelectorAll(".mbars .bar").length]),["6",6,0],"one leaf per new leaf");
  eq(await p.evaluate(()=>leafMonths().reduce((a,b)=>a+b.n,0)),6);
  await p.evaluate(()=>showPart("plan"));const a=await text(p,".agenda");
  for(const t of ["Idag","Titta efter rötter","Ta ny bild","Nytt blad väntas"])ok(a.includes(t),t+" missing");
  await p.evaluate(()=>showPart("alla"));ok((await text(p,"#app")).includes("280"),"economy");
});
/* Two locations and height readings on three plants */
const placed=()=>{
  const s=seed(),by=id=>s.plants.find(x=>x.id===id);
  by("albo1").info={plats:"Växtskåpet"};by("thai").info={plats:"Växtskåpet"};by("del").info={plats:"Fönstret \"söder\""};
  by("thai").documents=[{id:"t1d",date:iso(-18),height:"10",humidity:"80"},{id:"t2d",date:iso(-2),height:"16",humidity:"85",temperature:"24"}];
  by("del").documents=[{id:"e1d",date:iso(-80),height:"30"},{id:"e2d",date:iso(-10),height:"52"}];
  return s;
};
test("leaf gaps are compared by place, season, light and feeding",async p=>{
  const s=seed(),img=s.plants.find(x=>x.id==="albo1").photos[0].data;
  /* Leaves on fixed dates, so that the seasons are known: every 20 days in a cabinet during summer, every 50 on a shelf during winter */
  const grow=(id,place,start,gap,n,ppfd)=>({id,name:id,createdAt:start,group:"monstera",info:{plats:place},photos:Array.from({length:n},(_,i)=>{const d=new Date(start+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+i*gap);return {id:id+i,date:d.toISOString().slice(0,10),data:img,newLeaf:true}}),documents:[{id:id+"d",date:start,ppfd}]});
  s.plants=[grow("snabb","Växtskåpet","2025-06-05",20,4,"450"),grow("seg","Hyllan","2024-12-02",50,3,"80")];
  s.plants[1].documents[0].date="2025-01-21";
  s.plants[0].documents.push({id:"f1",date:"2025-06-10",fertilized:true},{id:"f2",date:"2025-07-01",fertilized:true});
  await load(p,s);const g=k=>p.evaluate(k=>leafGroups(leafGaps(),k).map(x=>[x.name,x.avg,x.n]),k);
  eq(await g("place"),[["Växtskåpet",20,3],["Hyllan",50,2]]);eq(await g("season"),[["Sommar",20,3],["Vinter",50,2]]);
  eq(await g("light"),[["Över 400 PPFD",20,3],["Under 100 PPFD",50,2]]);eq(await g("feed"),[],"one group is nothing to compare");
  await p.evaluate(()=>{ui.part="vaxt";go("stats")});eq(await p.$$eval("#insights .preset",e=>e.map(x=>x.textContent)).then(x=>x.slice(0,1)),["Plats"]);
  await p.click("#insights >> text=Ljus");ok(/Över 400 PPFD\s*20 dagar/.test(await text(p,"#insights")),await text(p,"#insights"));ok(/osäkra än/.test(await text(p,"#insights")));
  if(SHOTS)await p.locator("#insights").screenshot({path:path.join(SHOTS,"insikter.png")});
});
test("places show the latest readings and filter the collection",async p=>{
  await load(p,placed());await p.evaluate(()=>go("stats"));
  const t=(await p.$$eval(".place",e=>e.map(x=>x.innerText.replace(/\s+/g," "))));
  eq(t.length,2);ok(/Växtskåpet 2 växter/.test(t[1])&&t[1].includes("85 % luftfuktighet")&&t[1].includes("24 °C")&&t[1].includes("260 PPFD ("),t[1]);
  eq(new Set(t[1].match(/\(\d+ \w+\)/g)).size,2,"each reading needs its own date");
  await p.click(".place >> nth=0 >> text=Visa");
  eq(await p.$$eval(".tile-name",e=>e.map(x=>x.textContent)),["Deliciosa"]);
});
test("readings stay with the place and are drawn as a curve",async p=>{
  const s=placed(),at=s.plants.filter(x=>x.info&&x.info.plats==="Växtskåpet"),d=(id,n,h,place)=>({id,date:iso(n),humidity:h,...(place?{place}:{})});
  at[0].documents=[d("k1",-20,"50"),d("k2",-10,"70"),d("k3",-2,"99","Köket")];at[1].documents=[d("k4",-10,"80"),d("k5",-1,"90")];
  await load(p,s);await p.evaluate(()=>go("stats"));
  eq(await p.evaluate(()=>placePoints("Växtskåpet","humidity").map(x=>x.v)),[50,75,90]);
  await p.click(".place >> nth=1 >> text=Kurva");ok((await text(p,".place-chart")).includes("Lägst 50, högst 90 och i snitt 71,7 %"),await text(p,".place-chart"));
  await shot(p,"plats-kurva");
  /* Moving a plant must not move its earlier readings */
  await p.evaluate(async()=>{const q=scope().find(x=>x.info&&x.info.plats==="Växtskåpet");openDocumentationDialog(q.id)});
  await p.fill("#docHumidity","60");await p.click("#saveDocumentation");await p.waitForFunction(()=>!$("documentationDialog").open);
  await p.evaluate(async()=>{const q=scope().find(x=>x.documents.some(d=>d.humidity==="60"));q.info={plats:"Hallen"};await put(q);render()});
  eq(await p.evaluate(()=>[placePoints("Växtskåpet","humidity").pop().v,placePoints("Hallen","humidity").some(x=>x.v===60)]),[60,false]);
  await p.click(".place >> text=Dölj");eq(await p.$$eval(".place-chart",e=>e.length),0);
});
test("a photo can be shared from the viewer",async p=>{
  await load(p);await p.evaluate(()=>{navigator.canShare=undefined;go("albo1");openPhotoById("albo1","a3")});await shot(p,"bildvisare");
  const [d]=await Promise.all([p.waitForEvent("download"),p.click(".lb-share")]);ok(/^Albo[ _]1-/.test(d.suggestedFilename())&&d.suggestedFilename().includes(iso(-128)),d.suggestedFilename());
  ok(await p.evaluate(()=>$("lightbox").classList.contains("show")),"viewer closed");
});
test("one reading is logged on every plant at a place",async p=>{
  await load(p,placed());await p.evaluate(()=>go("stats"));await p.click(".place >> nth=1 >> text=Logga");
  eq(await text(p,"#bulkSave"),"Logga 2 växter");
  await p.fill("#bulkHumidity","120");await p.click("#bulkSave");ok((await toastText(p)).includes("högst 100"),"impossible humidity accepted");
  await p.fill("#bulkHumidity","72");await p.fill("#bulkTemperature","23.5");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-platser.png")});
  await p.click("#bulkSave");await p.waitForFunction(()=>!$("bulkDialog").open);
  eq(await p.evaluate(()=>["albo1","thai","del"].map(id=>metricPoints(plants.find(x=>x.id===id),"humidity").pop()?.v??null)),[72,72,null]);
  ok(/72 % luftfuktighet \(.+?\), 23,5 °C/.test(await text(p,"#places")),await text(p,"#places"));
});
test("several plants can be moved to a new place without logging care",async p=>{
  await load(p);await p.evaluate(()=>go("stats"));await p.click("text=Ange plats för flera");
  const n=await p.evaluate(()=>plants.reduce((s,x)=>s+x.documents.length,0));
  await p.click("#bulkAll");await p.fill("#bulkPlace","Växtskåpet");await p.click("#bulkSave");await p.waitForFunction(()=>!$("bulkDialog").open);
  eq(await p.evaluate(()=>[placesOf(scope()).map(x=>[x.name,x.list.length]),plants.reduce((s,x)=>s+x.documents.length,0)]),[[["Växtskåpet",3]],n]);
});
test("growth comparison: selection, colours and readout",async p=>{
  const s=placed();for(let i=0;i<3;i++)s.plants.push({id:"g"+i,name:"G"+i,createdAt:iso(-50),group:"monstera",photos:[],documents:[{id:"g"+i+"a",date:iso(-40),height:"5"},{id:"g"+i+"b",date:iso(-5),height:String(9+i)}]});
  await load(p,s);await p.evaluate(()=>{ui.part="vaxt";go("stats")});
  eq(await p.$$eval("#compareGrowth .gc-line",e=>e.length),4);
  const color=()=>p.evaluate(()=>[...document.querySelectorAll(".cmp-key.on")].map(b=>[b.querySelector("span").textContent,b.querySelector("i").style.background]));
  const before=await color();
  await p.click(".cmp-key:not(.on) >> nth=0");ok((await toastText(p)).includes("Högst fyra"),"a fifth plant was accepted");
  await p.click(".cmp-key.on >> nth=1");eq((await color()).length,3);
  const after=await color();for(const [n,c] of after)eq(c,before.find(x=>x[0]===n)[1],"colour of "+n);
  await p.locator("#compareGrowth svg").scrollIntoViewIfNeeded();
  const b=await p.locator("#compareGrowth svg").boundingBox();await p.mouse.click(b.x+b.width-16,b.y+30);
  ok((await text(p,"#compareGrowth .gc-tip")).includes("82 cm"),await text(p,"#compareGrowth .gc-tip"));
  await shot(p,"jamfor");
});
test("a place opened from the overview shows its filter as chosen",async p=>{
  const s=seed();["Arbetsrummet","Balkongen","Växtskåpet"].forEach((x,i)=>{s.plants[i].info={plats:x}});
  await load(p,s);await p.evaluate(()=>go("stats"));await p.evaluate(()=>[...document.querySelectorAll("#app button")].filter(b=>b.textContent.trim()==="Visa").pop().click());
  const r=await p.evaluate(()=>{const o=document.querySelector(".filters .preset.on"),a=o.getBoundingClientRect(),b=o.parentElement.getBoundingClientRect();return [view,ui.filter.startsWith("plats:"),a.left>=b.left&&a.right<=b.right]});eq(r,["home",true,true]);
});
test("the other plants are at the end of the plant page, neighbours first",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  const names=await p.$$eval(".shelf b",e=>e.map(x=>x.textContent)),here=await p.evaluate(()=>plants.filter(q=>q.id!=="albo1"&&!isSold(q)&&groupOf(q)==="monstera"&&q.info&&q.info.plats===plants.find(x=>x.id==="albo1").info.plats).map(q=>q.name));
  ok(names.length>1&&!names.includes("Albo #1"),names.join());ok(here.every(n=>names.indexOf(n)<here.length),`${names} / ${here}`);
  await p.click(".shelf button >> nth=0");eq(await text(p,"#app h1"),names[0]);eq(await p.evaluate(()=>scrollY),0,"the next plant must start at the top");
});
test("calendar: photos and care per day, planned days, and browsing by month",async p=>{
  const s=seed();s.plants.find(x=>x.group==="other").water={every:7,season:false,log:[iso(-1)],since:iso(-20)};
  await load(p,s);await p.evaluate(async()=>{for(const id of ["albo1","thai"])await quickLog(id,"watered");go("stats")});
  const list=async()=>(await text(p,"#calendar .cal-list")).replace(/\s+/g," ");
  eq(await p.evaluate(()=>document.querySelector(".cal-day").textContent),"Idag");ok(/2 växter Vattnad: Thai Constellation, Albo #1|2 växter Vattnad: Albo #1, Thai Constellation/.test(await list()),await list());
  ok(await p.evaluate(()=>!!document.querySelector(".cal .now.on i.water")&&/Vatten/.test(document.querySelector(".cal-key").textContent)));
  /* The first of the month stands under the right weekday */
  eq(await p.evaluate(()=>{const c=[...document.querySelector(".cal").children].slice(7),k=c.findIndex(x=>x.querySelector("b")?.textContent==="1"),t=today();return k===(new Date(t.slice(0,8)+"01T12:00:00").getDay()+6)%7}),true);
  /* The month of the oldest photo is where browsing ends, and the month after the planned days */
  const first=await p.evaluate(()=>monthOf(scope().flatMap(q=>[q.createdAt,...q.photos.map(x=>x.date),...q.documents.map(x=>x.date)]).sort()[0]));
  for(let i=0;i<30&&await p.locator('[aria-label="Förra månaden"]').isEnabled();i++)await p.click('[aria-label="Förra månaden"]');
  eq(await p.evaluate(()=>ui.month),first);
  /* A day with a photo shows it, and tapping it lists what happened */
  const day=await p.evaluate(()=>{const d=mainPhotos(plants.find(q=>q.id==="albo1"))[2];ui.month=monthOf(d.date);ui.day="";go("stats");return d.date});
  const cell=p.locator(".cal button.pic").filter({has:p.locator(`b:text-is("${+day.slice(8)}")`)});eq(await cell.count(),1);await cell.click();ok((await list()).includes("Albo #1"),await list());
  if(SHOTS)await p.locator("#calendar").screenshot({path:path.join(SHOTS,"kalender.png")});
  eq(await p.evaluate(()=>[monthOf("2026-01-31",-1),monthOf("2026-12-31",1),monthOf("2026-05-01")]),["2025-12","2027-01","2026-05"]);
  /* Waterings from the drop are included, and planned days can be opened */
  const w=await p.evaluate(()=>{setGroup("other");go("stats");const d=plusDays(today(),-1);return eventsPerDay(d,d).get(d)?.some(x=>x.text==="Vattnad")});eq(w,true);
  const plan=await p.evaluate(()=>{const i=agendaItems().find(x=>x.n>dayNum(today()));if(!i)return null;showMonth(monthOf(numIso(i.n)));showDay(numIso(i.n));return [i.p.name,i.type]});
  if(plan)ok((await list()).includes(plan[0]),`${plan} / ${await list()}`);
});
test("a month is shared as a picture with the photos of its days",async p=>{
  await load(p);const day=await p.evaluate(()=>{navigator.canShare=undefined;navigator.share=undefined;const d=mainPhotos(plantById("albo1"))[2].date;ui.month=monthOf(d);go("stats");return d});
  const [d]=await Promise.all([p.waitForEvent("download"),p.click("#calendar >> text=Dela månaden som bild")]);
  eq(d.suggestedFilename(),`${["januari","februari","mars","april","maj","juni","juli","augusti","september","oktober","november","december"][+day.slice(5,7)-1]}-${day.slice(0,4)}.jpg`);
  const f=path.join(SHOTS||os.tmpdir(),`manad-${process.pid}.jpg`);await d.saveAs(f);
  /* The cell of the day has the colours of the photo, and an empty day has not */
  const px=await p.evaluate(async([src,day])=>{const i=await loadImage(src),cv=document.createElement("canvas");cv.width=i.width;cv.height=i.height;const c=cv.getContext("2d");c.drawImage(i,0,0);
    const [y,m,d]=day.split("-").map(Number),empty=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,n=new Date(y,m,0).getDate(),rows=Math.ceil((empty+n)/7),w=(1080-120-60)/7,h=Math.min(172,(900-(rows-1)*10)/rows),at=k=>{const j=empty+k-1;return [...c.getImageData(60+j%7*(w+10)+w*.8,236+Math.floor(j/7)*(h+10)+h*.6,1,1).data]};return [i.width,i.height,at(d)]},["data:image/jpeg;base64,"+fs.readFileSync(f).toString("base64"),day]);
  eq(px.slice(0,2),[1080,1350]);ok(!(Math.abs(px[2][0]-0x15)<14&&Math.abs(px[2][1]-0x49)<14),"no photo in the cell: "+px[2]);
});
test("the timeline is shared as one picture with evenly spread photos",async p=>{
  const s=seed(),a=s.plants.find(x=>x.id==="albo1"),img=a.photos[0].data;a.photos=Array.from({length:20},(_,i)=>({id:"t"+i,date:iso(-100+(i<10?i:i*5)),data:img,newLeaf:i%5===4}));await load(p,s);
  const pick=n=>p.evaluate(n=>{const q=plantById("albo1");return seriesPhotos({photos:q.photos.slice(0,n)}).map(x=>x.id)},n);
  for(const [n,want] of [[2,2],[3,3],[5,4],[8,6],[11,9],[20,12]]){const l=await pick(n);eq([l.length,new Set(l).size,l[0],l[l.length-1]],[want,want,"t0","t"+(n-1)],n+" photos")}
  const days=await p.evaluate(()=>seriesPhotos(plantById("albo1")).map(x=>daysBetween("2020-01-01",x.date)));eq(days.slice().sort((x,y)=>x-y),days,"in order");
  await p.evaluate(()=>{navigator.canShare=undefined;go("albo1");toggleMenu()});const [d]=await Promise.all([p.waitForEvent("download"),p.click("#plantMenu >> text=Tidslinjen som bild")]);ok(/-tidslinje\.jpg$/.test(d.suggestedFilename()));if(SHOTS)await d.saveAs(path.join(SHOTS,"tidslinje.jpg"));
  eq(await p.evaluate(async()=>{const i=await loadImage(URL.createObjectURL(await seriesImage(plantById("albo1"))));return [i.width,i.height>1700]}),[1080,true]);
});
test("the good range is shaded in the climate charts of monsteras only",async p=>{
  await load(p);const band=(id,key,vals)=>p.evaluate(([id,key,vals])=>{const x=plantById(id);if(groupOf(x)!==activeGroup)setGroup(groupOf(x));x.documents=vals.map((v,i)=>({id:"b"+i,date:plusDays(today(),i-9),[key]:String(v)}));ui.metric=key;ui.tab="tillvaxt";go(id);const r=document.querySelector(".gc-band"),s=document.querySelector("#growth .gc-grid");return r&&[r.y.baseVal.value>=20,Math.round(r.height.baseVal.value),/Bra för monstera/.test($("growth").innerText),s.getBBox().height>=r.height.baseVal.value-1]},[id,key,vals]);
  const h=await band("albo1","humidity",[40,60]);eq([h[0],h[2],h[3]],[true,true,true]);ok(h[1]>60&&h[1]<90,"half of the chart, "+h[1]);
  eq(await band("albo1","humidity",[20,30]),null,"nothing to shade when every value is too low");ok((await band("albo1","temperature",[20,24]))[1]>120,"all of it");eq(await band("albo1","height",[20,24]),null);eq(await band("hoya","humidity",[40,60]),null);
});
test("the readings of several places are compared in one chart",async p=>{
  const s=placed(),day=(k,at,v)=>({id:"r"+at+k,date:iso(k),place:at,humidity:String(v),temperature:"21"});s.plants.forEach(x=>{x.documents=[]});
  for(let k=-200;k<=0;k+=10)s.plants[0].documents.push(day(k,"Växtskåpet",k<-90?20:62),day(k,'Fönstret "söder"',50));
  await load(p,s);await p.evaluate(()=>{ui.part="plan";ui.cmpMetric.comparePlaces="humidity";go("stats")});
  eq(await p.$$eval("#comparePlaces .gc-line",e=>e.length),2);ok(/Växtskåpet\s*62 %/.test(await text(p,"#comparePlaces"))&&/Fönstret "söder"\s*50 %/.test(await text(p,"#comparePlaces")),await text(p,"#comparePlaces"));
  ok(await p.evaluate(()=>!!document.querySelector("#comparePlaces .gc-band")&&/Bra för monstera/.test($("comparePlaces").innerText)));await p.evaluate(()=>$("comparePlaces").scrollIntoView());await shot(p,"jamfor-platser");
  const b=await p.locator("#comparePlaces svg").first().boundingBox();await p.mouse.click(b.x+b.width-15,b.y+30);ok(/62 % Växtskåpet, /.test(await text(p,"#comparePlaces .gc-tip")),await text(p,"#comparePlaces .gc-tip"));
  await p.click("#comparePlaces .cmp-key >> text=Fönstret");eq(await p.$$eval("#comparePlaces .gc-line",e=>e.length),1);await p.click("#comparePlaces >> text=Temperatur");eq(await p.$$eval("#comparePlaces .gc-line",e=>e.length),2);
});
test("duplicates are found and removed one at a time, and relatives may share a photo",async p=>{
  await load(p);await p.evaluate(async()=>{
    const pic=n=>{const c=document.createElement("canvas");c.width=60;c.height=80;const x=c.getContext("2d");x.fillStyle="#ccc";x.fillRect(0,0,60,80);x.fillStyle="#174";x.fillRect(5+n*9,10+n*8,22,30);return c.toDataURL("image/jpeg")},day=plusDays(today(),-4),shot=(id,n)=>({id,date:day,data:pic(n)});
    const a=plantById("albo1"),b=plantById("del"),t=plantById("thai");[a,b,t].forEach(x=>{x.photos=[];x.documents=[]});t.parentId="albo1";b.parentId=null;a.parentId=null;
    /* Two walls that are as bright as each other but have different colours */
    const wall=c=>{const cv=document.createElement("canvas");cv.width=60;cv.height=80;const x=cv.getContext("2d");x.fillStyle=c;x.fillRect(0,0,60,80);x.fillStyle="#2a6b45";x.fillRect(20,25,20,30);return cv.toDataURL("image/jpeg")};
    a.photos=[shot("f1",0),shot("f2",3),{id:"v1",date:"2026-05-05",data:wall("#888899")}];b.photos=[{id:"v2",date:"2026-05-05",data:wall("#779988")}];b.photos.push(shot("f3",3),shot("f4",5));t.photos=[shot("f5",0)];
    b.documents=[{id:"e1",date:day,watered:true,note:"Hej"},{id:"e2",date:day,watered:true,note:"Hej",quick:true},{id:"e3",date:day,watered:true,note:"Annat"}];
    for(const x of [a,b,t])await put(x);await addPlant("Tom");await addPlant("Tom");
    await saveWishes(normalizeWishes([{id:"w1",name:"Burle"},{id:"w2",name:"Burle"},{id:"w3",name:"Spiritus"}]));openBackupDialog()});
  await p.click("#openTwins");await p.waitForFunction(()=>/ser ut att finnas/.test($("twinText").textContent));await shot(p,"dubbletter");
  eq(await p.evaluate(()=>twins.map(t=>t.photos?t.photos.map(e=>e.x.id).join("="):t.title)),["f2=f3","Deliciosa","Tom","Burle"]);
  await p.click("#twinList [data-k='1']");await p.waitForFunction(()=>twins.length===3);eq(await p.evaluate(()=>[plantById("albo1").photos.length,plantById("del").photos.map(x=>x.id)]),[3,["v2","f4"]]);
  await p.click('#twinList [aria-label="Ta bort: Deliciosa"]');await p.waitForFunction(()=>twins.length===2);eq(await p.evaluate(()=>plantById("del").documents.map(d=>d.id)),["e1","e3"]);
  /* Saying no to deleting a plant leaves it in the list */
  await p.click('#twinList [aria-label="Ta bort: Tom"]');await p.click("#askCancel");await p.waitForTimeout(400);eq(await p.evaluate(()=>[twins.length,plants.filter(x=>x.name==="Tom").length]),[2,2]);await p.click('#twinList [aria-label="Ta bort: Tom"]');await p.click("#askOk");await p.waitForFunction(()=>twins.length===1);
  await p.evaluate(()=>hideToast());await p.click('#twinList [aria-label="Ta bort: Burle"]');await p.waitForFunction(()=>/Inget finns två gånger/.test($("twinText").textContent));eq(await p.evaluate(()=>[wishes.map(w=>w.name),plants.filter(x=>x.name==="Tom").length]),[["Burle","Spiritus"],1]);
  await p.click("#toast button");await p.waitForFunction(()=>wishes.length===3);await p.click("#twinClose");await p.waitForFunction(()=>twins===null);
});
test("moves are remembered, shown among the events and used for older readings",async p=>{
  await load(p,placed());const at=(...d)=>p.evaluate(d=>d.map(n=>placeOn(plantById("albo1"),plusDays(today(),n))),d),events=()=>p.evaluate(()=>eventsOf(plantById("albo1")).filter(e=>/^Flyttad/.test(e.type)).map(e=>[e.type,e.note]));
  await p.evaluate(()=>{go("albo1");openInfoDialog("albo1")});await p.fill("#info_plats","Fönstret");await p.click("#infoSave");await p.waitForFunction(()=>!$("infoDialog").open);eq(await events(),[["Flyttad till Fönstret","Från Växtskåpet"]]);eq(await at(-1,0),["Växtskåpet","Fönstret"]);
  /* A correction the same day replaces the move, and going back removes it */
  await p.evaluate(()=>openBulkDialog());await p.locator('#bulkList label:has(input[value="albo1"])').click();await p.fill("#bulkPlace","Köket");await p.click("#bulkSave");await p.waitForFunction(()=>!$("bulkDialog").open);eq(await events(),[["Flyttad till Köket","Från Växtskåpet"]]);
  await p.click("#toast button");await p.waitForFunction(()=>plantById("albo1").info.plats==="Fönstret");eq(await events(),[["Flyttad till Fönstret","Från Växtskåpet"]],"undone");
  await p.evaluate(async()=>{await saveChain;await loadPlants()});eq((await events()).length,1,"stored");
  await p.evaluate(()=>openInfoDialog("albo1"));await p.fill("#info_plats","Växtskåpet");await p.click("#infoSave");await p.waitForFunction(()=>!$("infoDialog").open);eq(await events(),[]);
  /* The same name with other capitals is the same place, unless it is the plant's own that is being corrected */
  eq(await p.evaluate(()=>[knownPlace("växtSKÅPET"),knownPlace("Växtskåpet 2"),knownPlace('fönstret "söder"',plants.filter(q=>q.info&&/söder/.test(q.info.plats)).map(q=>q.id))]),["Växtskåpet","Växtskåpet 2",'fönstret "söder"']);
  /* Readings without a place belong to where the plant stood, and a leaf that was on its way during the move is left out */
  eq(await p.evaluate(async()=>{const x=plantById("albo1");x.moves=normalizeMoves([{date:plusDays(today(),-20),from:"Köket",to:"Växtskåpet"},{date:"skräp",from:"x"}]);x.documents=[{id:"o1",date:plusDays(today(),-30),humidity:"41"},{id:"o2",date:plusDays(today(),-3),humidity:"66"}];await put(x);
    const of=(a,b)=>LEAF_FACTORS.place.of({p:x,from:plusDays(today(),a),to:plusDays(today(),b)});return [placePoints("Köket","humidity").map(q=>q.v),placePoints("Växtskåpet","humidity").some(q=>q.v===66),of(-60,-30),of(-30,-5),of(-10,-1)]}),[[41],true,"Köket",null,"Växtskåpet"]);
});
test("a place can be renamed with everything that belongs to it, or joined with another",async p=>{
  await load(p,placed());await p.evaluate(async()=>{await saveClimate([{place:"Växtskåpet",group:"monstera",date:today(),temperature:[21,20,22]}]);await saveShared("maps",normalizeMaps([{place:"Växtskåpet",image:"data:image/jpeg;base64,"+dataUrlOf(),ratio:.75,pins:[{id:"thai",x:.5,y:.5}],at:"2026-01-01"}]));
    function dataUrlOf(){const c=document.createElement("canvas");c.width=30;c.height=40;return c.toDataURL("image/jpeg").split(",")[1]}
    const x=plantById("thai");x.documents[0].place="Växtskåpet";x.moves=[{date:"2026-01-05",from:"Köket",to:"Växtskåpet"}];await put(x);ui.part="plan";go("stats")});
  const all=()=>p.evaluate(()=>JSON.stringify([plants.map(x=>[x.info,x.moves,x.documents.map(d=>d.place)]),climate,maps.map(m=>[m.place,m.pins])])),before=await all();
  await p.click('[aria-label="Byt namn på Växtskåpet"]');await p.fill("#askInput","Vitrinen");await p.click("#askOk");await p.waitForFunction(()=>/Platsen heter nu Vitrinen/.test($("toast").textContent));const after=await all();ok(!/Växtskåpet/.test(after)&&after===before.replace(/Växtskåpet/g,"Vitrinen"),after);
  ok(await p.locator(".place",{hasText:"Vitrinen"}).locator(".map .pin").count()===1);await p.click("#toast button");await p.waitForFunction(()=>/heter Växtskåpet igen/.test($("toast").textContent));eq(await all(),before);
  /* The name of another place joins them, after a question */
  await p.click('[aria-label="Byt namn på Växtskåpet"]');await p.fill("#askInput",'Fönstret "söder"');await p.click("#askOk");await p.waitForFunction(()=>/^Slå ihop med/.test($("askTitle").textContent)&&$("askDialog").open);await p.waitForTimeout(400);await p.click("#askOk");await p.waitForFunction(()=>/ingår nu i/.test($("toast").textContent));
  eq(await p.evaluate(()=>[placesOf(scope()).map(x=>[x.name,x.list.length]),maps.map(m=>m.place),climate.map(c=>c.place)]),[[['Fönstret "söder"',3]],['Fönstret "söder"'],['Fönstret "söder"']]);
});
test("a place gets a map: a photo with a pin for every plant",async p=>{
  await load(p,placed());await p.evaluate(()=>{ui.part="plan";go("stats")});
  await p.locator(".place",{hasText:"Växtskåpet"}).locator("text=Gör en karta med foto").click();await still(p,"mapDialog");eq(await p.isVisible("#mapStage"),false);
  const jpg=Buffer.from(await p.evaluate(()=>{const c=document.createElement("canvas");c.width=600;c.height=800;const x=c.getContext("2d");x.fillStyle="#cbb";x.fillRect(0,0,600,800);return c.toDataURL("image/jpeg").split(",")[1]}),"base64");
  await p.setInputFiles("#mapFile",{name:"skap.jpg",mimeType:"image/jpeg",buffer:jpg});await p.waitForFunction(()=>!$("mapStage").hidden);
  const names=await p.$$eval("#mapLeft b",e=>e.map(x=>x.textContent));eq(names.length,2);eq(await text(p,"#mapText"),`Var står ${names[0]}? Tryck på fotot.`);
  const box=()=>p.locator("#mapStage").boundingBox(),pins=()=>p.evaluate(()=>mapOf("Växtskåpet").pins.map(q=>[Math.round(q.x*10),Math.round(q.y*10)]));
  let b=await box();await p.mouse.click(b.x+b.width*.3,b.y+b.height*.2);await p.waitForFunction(()=>document.querySelectorAll("#mapPins .pin").length===1);
  b=await box();await p.mouse.click(b.x+b.width*.7,b.y+b.height*.3);await p.waitForFunction(()=>/Alla växter är utplacerade/.test($("mapText").textContent));eq(await pins(),[[3,2],[7,3]]);eq(await p.isVisible("#mapLeft"),false);
  /* Drag one, take the other up and put it somewhere else, and move that one with the keyboard */
  b=await box();await p.mouse.move(b.x+b.width*.3,b.y+b.height*.2);await p.mouse.down();await p.mouse.move(b.x+b.width*.4,b.y+b.height*.3,{steps:4});await p.mouse.move(b.x+b.width*.5,b.y+b.height*.4,{steps:4});await p.mouse.up();await p.waitForFunction(()=>mapOf("Växtskåpet").pins.some(q=>Math.abs(q.x-.5)<.01&&Math.abs(q.y-.4)<.01));eq((await pins()).length,2);
  await p.waitForTimeout(80);await p.mouse.click(b.x+b.width*.7,b.y+b.height*.3);await p.waitForFunction(()=>document.querySelectorAll("#mapPins .pin").length===1);b=await box();await p.mouse.click(b.x+b.width*.2,b.y+b.height*.3);await p.waitForFunction(()=>document.querySelectorAll("#mapPins .pin").length===2);
  await p.locator("#mapPins .pin").nth(1).focus();for(let i=0;i<5;i++){await p.keyboard.press("ArrowRight");await p.waitForTimeout(40)}eq((await pins())[1],[3,3]);await shot(p,"karta-andra");
  await p.click("#mapDone");await p.waitForSelector(".place .map .pin");await shot(p,"karta");
  /* The pins can show something else than the plant. A view without any values is not offered. */
  await p.evaluate(async()=>{const x=plantsAt("Växtskåpet")[0];x.documents.push({id:"lj",date:today(),ppfd:"234"});await put(x);repaintMaps()});
  eq(await p.$$eval(".place .map-views .preset",e=>e.map(x=>x.textContent)),["Växt","Namn","Ljus","Blad"]);await p.click(".place .map-views >> text=Ljus");eq(await p.$$eval(".place .map .pin",e=>e.map(x=>x.textContent).sort()),["234","?"]);eq(await p.$$eval(".place .map .pin",e=>e.map(x=>/, (234|inte mätt här)/.exec(x.getAttribute("aria-label"))[1]).sort()),["234","inte mätt här"]);
  await p.click(".place .map-views >> text=Namn");eq(await p.$$eval(".place .map .pin",e=>e.map(x=>x.textContent).sort()),await p.evaluate(()=>plantsAt("Växtskåpet").map(x=>x.name).sort()));await p.click(".place .map-views >> text=Växt");
  /* With the days to the next watering shown, everything at the place that needs water is logged at once */
  eq(await p.evaluate(async()=>{const old=[plants,maps,activeGroup],mk=(id,plats,ago)=>normalizePlant({id,name:id,createdAt:plusDays(today(),-60),photos:[],documents:[],group:"other",info:{plats},water:{every:5,season:false,log:[plusDays(today(),-ago)],since:plusDays(today(),-60)}});
    plants=[mk("a1","Hylla",9),mk("a2","Hylla",7),mk("a3","Hylla",1),mk("a4","Annat",9)];maps=[{place:"Hylla",group:"other",ratio:1,image:old[1][0].image,pins:[{id:"a1",x:.2,y:.2},{id:"a2",x:.5,y:.2},{id:"a3",x:.8,y:.2}]}];activeGroup="other";ui.mapView="water";const box=document.createElement("div");box.innerHTML=mapPicture(maps[0]);
    const seen=[...box.querySelectorAll(".pin")].map(x=>x.textContent),label=box.querySelector(".due-btn").textContent;await careAllDue("water","Hylla");const left=plants.filter(waterDue).map(x=>x.id),none=waterHereHtml("Hylla");for(const id of ["a1","a2","a3","a4"])await remove(id);[plants,maps,activeGroup]=old;ui.mapView="pic";render();return [seen,label,left,none]}),[["Nu","Nu","4 dagar"],"Alla 2 vattnade",["a4"],""]);
  /* Holding a pin opens the quick log, as for a tile */
  await p.evaluate(()=>document.querySelector(".place .map .pin").scrollIntoView({block:"center"}));const pin=await p.locator(".place .map .pin").first().boundingBox();await p.mouse.move(pin.x+18,pin.y+18);await p.mouse.down();await p.waitForSelector("#quickDialog[open]");await p.mouse.up();await p.waitForTimeout(80);eq(await p.evaluate(()=>[view,$("quickDialog").open]),["stats",true]);await p.click("#quickClose");
  /* It follows a backup, leaves out plants that have been moved, and opens the plant that is tapped */
  const f=await exportFile(p);await p.evaluate(()=>saveShared("maps",[]));await p.evaluate(()=>openBackupDialog());await p.setInputFiles("#importFile",f);await p.click("#askOk");await p.waitForFunction(()=>maps.length===1&&maps[0].pins.length===2&&!$("backupDialog").open);
  eq(await p.evaluate(()=>[normalizeMaps([{place:"A",image:"data:text/html;base64,AAAA",ratio:1,pins:[]},{place:"B",image:"data:image/jpeg;base64,AA",ratio:1,pins:[{id:"x",x:2,y:0},{id:'"><b',x:0,y:0}]}]).map(m=>[m.place,m.pins.length])]),[[["B",0]]],"what is read from a file is checked");
  await p.evaluate(async()=>{await changeTogether([plantsAt("Växtskåpet")[0]],q=>{q.info.plats="Köket"});go("stats")});eq(await p.locator(".place .map .pin").count(),1);await p.locator(".place .map .pin").click();await p.waitForFunction(()=>!!currentPlant());
  /* The page of the plant shows where it stands, and so does the collection when only this place is shown */
  eq(await p.evaluate(()=>{const id=plantsAt("Växtskåpet")[0].id;go(id);showTab("om");const on=document.querySelectorAll(".map.where .pin.on");return [on.length,on[0]&&on[0].dataset.id===id]}),[1,true]);await p.click(".map.where .map-edit");await p.click("#mapDone");await p.waitForFunction(()=>!$("mapDialog").open);eq(await p.locator(".map.where .pin.on").count(),1);
  await p.evaluate(()=>showPlace("Växtskåpet"));eq(await p.locator("#gridWrap .map .pin").count(),1);await p.evaluate(()=>setFilter(""));eq(await p.locator("#gridWrap .map").count(),0);
  /* A round goes shelf by shelf from the left, and one place at a time */
  eq(await p.evaluate(async()=>{const old=maps,x=[["a","S",.8,.2],["b","S",.2,.22],["c","S",.5,.8],["d","S",null],["e","",null],["f","T",null]].map(([id,place])=>normalizePlant({id,name:id,createdAt:today(),photos:[],documents:[],group:"monstera",info:place?{plats:place}:undefined}));
    plants.push(...x);maps=[{place:"S",group:"monstera",pins:[{id:"a",x:.8,y:.2},{id:"b",x:.2,y:.22},{id:"c",x:.5,y:.8}]}];const got=[walkOrder(["f","d","a","e","c","b"]),walkOrder(["e","d"])];plants=plants.filter(q=>!x.includes(q));maps=old;return got.map(l=>l.join(""))}),["fbacde","ed"]);
  /* Fast taps place one plant each, also while something else is being saved */
  eq(await p.evaluate(async()=>{const list=plants.filter(q=>groupOf(q)==="monstera"&&!isGone(q)),old=list.map(q=>[q,q.info]);await changeTogether(list,q=>{q.info={...(q.info||{}),plats:"Hyllan"}});await saveMap("Hyllan",{image:maps[0].image,ratio:1,pins:[]});openMap("Hyllan");saveChain=saveChain.then(()=>new Promise(r=>setTimeout(r,300)));
    const r=$("mapStage").getBoundingClientRect();for(const x of [30,80])$("mapStage").dispatchEvent(new MouseEvent("click",{bubbles:true,detail:1,clientX:r.left+x,clientY:r.top+40}));await saveChain;const n=new Set(mapOf("Hyllan").pins.map(q=>q.id)).size;
    $("mapDialog").close();await changeTogether(old.map(o=>o[0]),q=>{const o=old.find(x=>x[0]===q)[1];if(o)q.info=o;else delete q.info});await saveShared("maps",maps.filter(m=>m.place!=="Hyllan"));return n}),2);
  /* A place with a new name takes over the map of the old one */
  await p.evaluate(async()=>{await changeTogether(plantsAt("Växtskåpet"),q=>{q.info.plats="Skåpet"});openMap("Skåpet")});eq(await text(p,"#mapOld"),"Använd kartan över Växtskåpet");await p.click("#mapOld");await p.waitForFunction(()=>mapOf("Skåpet")&&!mapOf("Växtskåpet")&&$("mapOld").hidden);eq([await p.locator("#mapPins .pin").count(),await p.isVisible("#mapOld")],[1,false]);
  await p.evaluate(async()=>{$("mapDialog").close();await changeTogether(plantsAt("Skåpet"),q=>{q.info.plats="Växtskåpet"});await saveShared("maps",maps.map(m=>({...m,place:"Växtskåpet"})))});
  await p.evaluate(()=>{go("stats");openMap("Växtskåpet")});await p.click("#mapDelete");await p.waitForFunction(()=>!maps.length);await p.click("#toast button");await p.waitForFunction(()=>maps.length===1);
});
test("the latest photos of the collection, and all of them by month",async p=>{
  const s=seed();s.plants.push({id:"many",name:"Många",group:"monstera",createdAt:iso(-400),documents:[],photos:Array.from({length:120},(_,i)=>({id:"mm"+i,date:iso(-300+i),data:s.plants[0].photos[0].data}))});
  await load(p,s);await p.evaluate(()=>{ui.part="alla";go("stats")});eq(await p.locator("#latestPhotos .gal button").count(),6);const n=await p.evaluate(()=>allPhotos().length);
  eq(await p.evaluate(()=>{const l=allPhotos().map(x=>x.date);return l.every((d,i)=>!i||l[i-1]>=d)}),true,"latest first");await shot(p,"senaste-bilder");
  await p.click("#latestPhotos .link-btn");await still(p,"photosDialog");eq(await p.locator("#photosBody .gal button").count(),90);ok(/^[A-ZÅÄÖ][a-zåäö]+ \d{4}$/.test((await p.locator("#photosBody h3 >> nth=0").innerText()).trim()));await shot(p,"alla-bilder-manader");
  await p.click("#photosMore");eq(await p.locator("#photosBody .gal button").count(),n);eq(await p.locator("#photosMore").count(),0);
  const id=await p.evaluate(()=>{const b=document.querySelector("#photosBody .gal button");b.click();return b.dataset.id});eq(await p.evaluate(()=>[$("photosDialog").open,$("lightbox").classList.contains("show"),lightboxPhotoId]),[false,true,id]);
});
test("log files from different sensors are understood",async p=>{
  await load(p);const read=t=>p.evaluate(t=>{const r=readSensorLog(t);return r&&[r.rows,r.days.map(d=>[d.date,d.temperature,d.humidity,...(d.ppfd?[d.ppfd]:[])])]},t);
  const want=[4,[["2026-11-01",[21,20,22],[60,55,65]],["2026-11-02",[18.5,18,19],[70,70,70]]]];
  eq(await read("Timestamp,Temperature_C,Humidity_%\n2026-11-01 08:00,20,55\n2026-11-01 20:00,22,65\n2026-11-02 08:00,18,70\n2026-11-02 20:00,19,70\n"),want,"commas");
  eq(await read("\ufeffEnhet: Skåpet\r\nDatum;Tid;Temperatur (°C);Luftfuktighet (%)\r\n2026-11-01;08:00;20,0;55\r\n2026-11-01;20:00;22,0;65\r\n2026-11-02;08:00;18,0;70\r\n2026-11-02;20:00;19,0;70\r\n"),want,"Swedish, with a line above the heading");
  eq(await read('"Time","Temp(°F)","RH"\n"11/01/2026 08:00",68,55\n"11/01/2026 20:00",71.6,65\n"11/13/2026 08:00",64.4,70\n'),[3,[["2026-11-01",[21,20,22],[60,55,65]],["2026-11-13",[18,18,18],[70,70,70]]]],"Fahrenheit and the month first");
  const s=new Date(iso(-2)+"T12:00:00").getTime()/1000;eq(await read(`timestamp\ttemp\n${s}\t21\n${s*1000}\t23\n`),[2,[[iso(-2),[22,21,23],null]]],"seconds and milliseconds");
  eq(await read("datum;temp;fukt\n1.11.2026;21;60\n2026-11-02;999;101\n"+iso(3)+";20;50\nskräp;1;2\n"),[1,[["2026-11-01",[21,21,21],[60,60,60]]]],"impossible values and future days are left out");
  eq(await read("time,ppfd\n2026-11-01 02:00,0\n2026-11-01 12:00,240\n2026-11-01 14:00,260\n2026-11-02 03:00,1\n"),[2,[["2026-11-01",null,null,[250,240,260]]]],"light only counts while it is on");
  eq(await read("tid;temperatur;lux\n2026-11-01 12:00;22;15000\n2026-11-01 23:00;20;0\n"),[2,[["2026-11-01",[21,20,22],null,[250,250,250]]]],"lux is turned into PPFD");
  for(const t of ["","hej","a,b,c\n1,2,3","datum;temp\n"])eq(await read(t),null,JSON.stringify(t));
});
test("sensor readings for a place are drawn, used in remarks, undone and backed up",async p=>{
  await load(p,placed());await p.evaluate(()=>{ui.part="plan";go("stats")});await p.click("text=Läs in mätvärden från en sensor");await still(p,"sensorDialog");
  await p.selectOption("#sensorPlace","Växtskåpet");ok(await p.isDisabled("#sensorSave"));eq(await p.evaluate(()=>getComputedStyle($("sensorSave")).opacity),"0.45","looks as if there is nothing to add yet");
  const rows=[];for(let d=-40;d<=-1;d++)for(const [h,v] of [["08:00",13],["20:00",15]])rows.push(`${iso(d)} ${h},${v},${40+(d+40)%5}`);
  await p.setInputFiles("#sensorFile",{name:"log.csv",mimeType:"text/csv",buffer:Buffer.from("Time,Temp,Humidity\n"+rows.join("\n"))});await p.waitForFunction(()=>!$("sensorSave").disabled);
  ok(/^80 mätningar från .+ till .+\. I snitt 14 °C och 42 % luftfuktighet\.$/.test(await p.textContent("#sensorText")),await p.textContent("#sensorText"));await shot(p,"sensor");
  await p.click("#sensorSave");await p.waitForFunction(()=>climate.length===40&&!$("sensorDialog").open);
  ok(/Svalt för monstera/.test(await text(p,"#places"))&&/Torrt för monstera/.test(await text(p,"#places")));await p.evaluate(()=>{ui.placeMetric="temperature";repaintPlaces()});
  eq(await p.evaluate(()=>[!!document.querySelector("#places .gc-span"),(/Lägst \d.+/.exec($("places").innerText)||[])[0]]),[true,"Lägst 13, högst 22 och i snitt 14,5 °C."]);await p.evaluate(()=>$("places").scrollIntoView());await shot(p,"sensor-kurva");
  eq(await p.evaluate(()=>[hintsOf(plantById("albo1")).slice(0,2).map(x=>x.kind),latestClimate(plantById("albo1"),"temperature").v,latestClimate(plantById("del"),"temperature")]),[["cold","dry"],14,null]);
  /* The same file again replaces the days */
  await p.evaluate(()=>openSensorDialog("Växtskåpet"));eq(await p.evaluate(()=>[/40 dagar från sensorn/.test($("sensorText").textContent),$("sensorClear").hidden]),[true,false]);await p.evaluate(()=>$("sensorDialog").close());
  eq(await p.evaluate(()=>withClimate(climate,[{...climate[0],temperature:[1,1,1]}]).length),40);
  const f=await exportFile(p);await p.evaluate(()=>saveClimate([]));await p.evaluate(()=>openBackupDialog());await p.setInputFiles("#importFile",f);await p.click("#askOk");await p.waitForFunction(()=>climate.length===40&&!$("backupDialog").open);
  await p.evaluate(()=>openSensorDialog("Växtskåpet"));await p.click("#sensorClear");await p.waitForFunction(()=>!climate.length);await p.click("#toast button");await p.waitForFunction(()=>climate.length===40);
  await p.evaluate(async()=>{await saveChain;await loadPlants()});eq(await p.evaluate(()=>[climate.length,normalizeClimate([null,{place:"x",date:"igår",temperature:[1,1,1]},{place:"x",date:"2026-01-01",temperature:[1,5,2]},{place:"x",date:"2026-01-01",humidity:[50,40,60]}]).length]),[40,1]);
});
test("a message with a button can be used while a sheet is open, and stays when the sheet closes",async p=>{
  await load(p);await p.evaluate(()=>{window.ran=0;openInfoDialog("albo1");toast("Borttaget",{label:"Ångra",run:()=>{ran++}})});await still(p,"infoDialog");await p.click("#toast button");eq(await p.evaluate(()=>[ran,$("toast").classList.contains("show"),$("infoDialog").open]),[1,false,true]);
  await p.evaluate(()=>{toast("Borttaget",{label:"Ångra",run:()=>{ran++}});$("infoDialog").close()});await p.waitForFunction(()=>$("toast").parentElement===document.body);ok(await p.isVisible("#toast"));await p.click("#toast button");eq(await p.evaluate(()=>ran),2);
  /* A message that has gone away does not come back when the sheet closes */
  await p.evaluate(()=>{openInfoDialog("albo1");toast("Borttaget",{label:"Ångra",run(){}});hideToast();$("infoDialog").close()});await p.waitForFunction(()=>$("toast").parentElement===document.body);eq(await p.evaluate(()=>[$("toast").classList.contains("show"),$("toast").matches(":popover-open")]),[false,false]);
});
test("a message with a button stays on the screen however long it is",async p=>{
  await load(p);for(const w of [320,390])for(const t of ["Kort","40 dagar lades till för Växtskåpet i vardagsrummet","Donaudampfschifffahrtsgesellschaftskapitän är nu en av dina växter"]){
    await p.setViewportSize({width:w,height:700});await p.evaluate(t=>toast(t,{label:"Ångra",run:()=>{}}),t);
    eq(await p.evaluate(()=>{const r=$("toast").getBoundingClientRect(),b=$("toast").querySelector("button").getBoundingClientRect();return [r.left>=19,r.right<=innerWidth-19,b.right<=r.right]}),[true,true,true],w+" "+t);
  }
});
test("every form with something to fill in can be brought back after closing it by accident",async p=>{
  await load(p);
  /* The photo form asks instead, the feeding form keeps its mix when it closes, the name of a plant is asked for in a dialog of its own, measuring fills the screen, and a round keeps what has been filled in */
  eq(await p.evaluate(()=>[...document.querySelectorAll("dialog")].filter(d=>d.querySelector("input[type=text],input[type=number],input[type=date]")&&!RESUMABLE.includes(d.id)&&!["photoDialog","feedDialog","askDialog","measureDialog","tourDialog","sortDialog"].includes(d.id)).map(d=>d.id)),[]);
  eq(await p.evaluate(()=>RESUMABLE.filter(id=>!$(id))),[]);
  await p.evaluate(()=>openChoreDialog());await still(p,"choreDialog");await p.fill("#choreName","Rensa fläkten");await p.keyboard.press("Escape");await p.click("#toast button");eq(await p.evaluate(()=>[$("choreDialog").open,$("choreName").value]),[true,"Rensa fläkten"]);
});
test("several plants are measured one after the other",async p=>{
  await load(p);await p.click("text=Logga flera");await still(p,"bulkDialog");eq(await p.evaluate(()=>$("bulkMeasure").hidden),true);await p.click("#bulkAll");eq((await text(p,"#bulkMeasure")).trim(),"Mät 3 växter");await p.click("#bulkMeasure");await still(p,"tourDialog");
  const who=()=>text(p,"#tourDialogWho"),names=[await who()];eq(await text(p,"#tourCount"),"Växt 1 av 3");eq(await p.evaluate(()=>document.activeElement.id),"tourHeight");await shot(p,"matrunda");
  const before=await p.evaluate(()=>plants.map(x=>x.documents.length).reduce((a,b)=>a+b,0));
  await p.keyboard.type("91,5".replace(",","."));await p.keyboard.press("Enter");await p.keyboard.type("9");await p.keyboard.press("Enter");await p.keyboard.type("33");await p.keyboard.press("Enter");
  eq(await text(p,"#tourCount"),"Växt 2 av 3");names.push(await who());ok(names[0]!==names[1]);eq(await p.evaluate(()=>[document.activeElement.id,$("tourHeight").value]),["tourHeight",""]);
  await p.click("#tourSkip");eq(await text(p,"#tourNext"),"Spara");await p.fill("#tourLeaves","-1");await p.click("#tourNext");eq(await p.evaluate(()=>$("tourDialog").open),true,"a negative number is refused");
  await p.fill("#tourLeaves","4");await p.click("#tourNext");await p.waitForFunction(()=>!$("tourDialog").open);await p.waitForFunction(()=>/2 växter mättes/.test($("toast").textContent));
  await p.evaluate(async()=>{await saveChain});eq(await p.evaluate(async()=>(await getAll()).flatMap(x=>x.documents).filter(d=>d.date===today()&&(d.height==="91.5"&&d.leaves==="9"&&d.largestLeaf==="33"||d.leaves==="4"&&!d.height)).length),2);
  await p.click("#toast button");await p.waitForFunction(n=>plants.map(x=>x.documents.length).reduce((a,b)=>a+b,0)===n,before);
  /* Closed half way: what was filled in is kept */
  await p.evaluate(()=>startTour(["albo1","thai"]));await p.fill("#tourHeight","95");await p.click("#tourNext");await p.keyboard.press("Escape");await p.waitForFunction(()=>/1 växt mättes/.test($("toast").textContent));eq(await p.evaluate(()=>metricPoints(plantById("albo1"),"height").pop().v),95);
});
test("everything that is stored outside the plants is part of the backup",async p=>{
  await load(p);await p.evaluate(async()=>{
    await saveShared("dose",normalizeDose({ml:2,liter:5}));await saveWishes(normalizeWishes([{id:"w1",name:"Burle"}]));await saveShared("mix",normalizeMix([{name:"Bark",parts:2}]));
    await saveChores(normalizeChores([{id:"c1",name:"Rengör",next:today()}]));await saveCosts(normalizeCosts([{id:"k1",name:"Jord",amount:50}]));await saveClimate([{place:"Skåpet",date:today(),temperature:[21,20,22]}]);
    /* Photos of several places, so that this part of the file is longer than what is read first */
    await saveShared("maps",normalizeMaps(["Skåpet","Köket"].map(place=>({place,image:"data:image/jpeg;base64,"+"A".repeat(1200000),ratio:.75,pins:[{id:"albo1",x:.5,y:.5}],at:"2026-01-01"}))))});
  const all=()=>p.evaluate(()=>JSON.stringify(sharedData())),before=await all();
  /* What is stored under a key of its own has to be registered. The places of photos are worked out again when they are needed. */
  eq(await p.evaluate(async()=>{await saveChain;const keys=await withTx(META,"readonly",t=>t.objectStore(META).getAllKeys());return keys.filter(k=>!SHARED.has(k)&&k!=="fits")}),[]);eq(await p.evaluate(()=>[...SHARED.keys()].filter(k=>!sharedData()[k]||!Object.keys(sharedData()[k]).length)),[],"all of them are filled in here");
  const f=await exportFile(p);await p.evaluate(async()=>{for(const k of SHARED.keys())await saveShared(k,SHARED.get(k).clean(null))});ok((await all())!==before);
  await p.evaluate(()=>openBackupDialog());await p.setInputFiles("#importFile",f);await p.click("#askOk");await p.waitForFunction(()=>!$("backupDialog").open);eq(await all(),before);
  await p.evaluate(async()=>{await saveChain;await loadPlants()});eq(await all(),before,"after a reload");
  /* Restoring once more changes nothing, and what has been changed in the app since is kept */
  await p.evaluate(()=>saveWishes([{...wishes[0],name:"Ändrad"}]));await p.evaluate(()=>openBackupDialog());await p.setInputFiles("#importFile",f);await p.click("#askOk");await p.waitForFunction(()=>!$("backupDialog").open);eq(await p.evaluate(()=>[wishes.map(w=>w.name),chores.length,costs.length,climate.length]),[["Ändrad"],1,1,1]);
});
test("a cutting that has been sold no longer counts its days, and the family tree says what became of it",async p=>{
  const s=seed(),mk=(id,x)=>({id,name:id,parentId:"albo1",group:"monstera",createdAt:iso(-40),photos:[],documents:[],cutting:{startDate:iso(-40),medium:"Vatten",logs:[]},...x});
  s.plants.push(mk("såld",{sale:{sold:true,forSale:false,soldDate:iso(-30),soldPrice:250}}),mk("död",{left:{date:iso(-25),reason:"dead",note:""}}),mk("kvar",{}));await load(p,s);
  eq(await p.evaluate(()=>["såld","död","kvar"].map(n=>cuttingInfo(plants.find(x=>x.name===n)).days)),[10,15,40]);
  await p.evaluate(()=>openTree());const t=await text(p,"#treeBody");ok(/såld\s*Såld .+, 250\skr/.test(t)&&/död\s*Dog /.test(t)&&/kvar\s*Rotar sig, dag 40/.test(t),t);
  eq(await p.evaluate(()=>[0,1,59,60,76,729,731,1100].map(n=>agoText(plusDays(today(),-n)))),["idag","igår","59 dagar sedan","2 månader sedan","3 månader sedan","1 år sedan","2 år sedan","3 år sedan"]);
});
test("a plant that has left shows its history but nothing to do",async p=>{
  const s=seed(),a=s.plants.find(x=>x.id==="albo1");a.sale={sold:true,forSale:false,soldDate:iso(-3),soldPrice:900};await load(p,s);await p.evaluate(()=>{ui.tab="skotsel";go("albo1")});
  eq(await p.evaluate(()=>["care","hints","chores","potCard","docs"].filter(id=>$(id))),["docs"]);await p.evaluate(()=>showTab("om"));ok(/Såld\s*För 900\skr/.test(await text(p,".events")),await text(p,".events"));
  eq(await p.evaluate(()=>eventsPerDay(plusDays(today(),-3),today()).get(plusDays(today(),-3)).some(x=>x.text==="Såld")),true);
});
test("the month that was is summed up during the first week of the next",async p=>{
  eq(await p.evaluate(()=>["2027-01-01","2027-01-07","2027-01-08","2026-03-05","2026-12-25"].map(recapMonth)),["2026-12","2026-12",null,"2026-02",null]);
  const s=seed(),a=s.plants.find(x=>x.id==="albo1"),img=a.photos[0].data;a.createdAt="2026-01-01";a.photos=[["2026-05-02",true],["2026-05-20",true],["2026-06-01",true],["2026-05-31",false]].map(([date,newLeaf],i)=>({id:"r"+i,date,newLeaf,data:img}));a.documents=[{id:"h1",date:"2026-05-01",height:"50"},{id:"h2",date:"2026-05-30",height:"56,5"}];
  s.plants=s.plants.filter(x=>x.group==="other"||x.id==="albo1");await load(p,s);
  const html=await p.evaluate(()=>{const d=document.createElement("div");d.innerHTML=monthRecapHtml("2026-05");$("app").append(d);return d.innerText.replace(/\s+/g," ")});ok(/^Maj 2 nya blad 3 bilder Flest nya blad fick Albo #1, 2 st\. Mest på höjden: Albo #1, 6,5 cm\. Dela som bild$/.test(html.trim()),html);
  if(SHOTS)await p.locator("#monthRecap >> nth=-1").screenshot({path:path.join(SHOTS,"manaden.png")});eq(await p.evaluate(()=>monthRecapHtml("2026-04")),"");
});
test("suggested reminders fit what they are about",async p=>{
  await load(p);const names=id=>p.evaluate(id=>{openChoreDialog(null,id);const l=[...$("chorePresets").children].map(b=>b.textContent);$("choreDialog").close();return l},id);
  eq(await names("albo1"),["Vrid växten","Torka av bladen","Fukta mosspinnen"]);eq(await names(""),["Fyll på luftfuktaren","Rengör växtskåpet"]);
  await p.evaluate(()=>openChoreDialog(null,"albo1"));await still(p,"choreDialog");await p.click("#chorePresets >> text=Fukta mosspinnen");eq(await p.inputValue("#choreEvery"),"3");await p.click("#choreSave");await p.waitForFunction(()=>chores.length===1);
  await p.evaluate(()=>choreDone(chores[0].id));await p.waitForFunction(()=>chores[0].log.length===1);eq(await p.evaluate(()=>eventsOf(plantById("albo1"))[0].type),"Fukta mosspinnen","no care of its own, so it is an event");
});
test("light from a sensor is used for the daily light of the plants at the place",async p=>{
  await load(p);await p.evaluate(async()=>{const x=plantById("albo1");x.info={plats:"Skåpet",lampa:"16"};x.documents=[{id:"o",date:plusDays(today(),-20),ppfd:"100"}];await put(x);await saveClimate([{place:"Skåpet",group:"monstera",date:plusDays(today(),-1),ppfd:[300,250,320]}]);ui.metric="ppfd";go("albo1")});
  eq(await p.evaluate(()=>{const i=dliInfo(plantById("albo1"));return [i.ppfd,i.date===plusDays(today(),-1),Math.round(i.dli*10)/10]}),[300,true,17.3]);
  await p.evaluate(()=>{ui.part="plan";ui.placeMetric="ppfd";go("stats")});ok(/300 PPFD/.test(await text(p,"#places")),await text(p,"#places"));
  /* A newer reading of the plant itself wins */
  await p.evaluate(async()=>{const x=plantById("albo1");x.documents.push({id:"n",date:today(),ppfd:"150"});await put(x)});eq(await p.evaluate(()=>dliInfo(plantById("albo1")).ppfd),150);
  await p.evaluate(async()=>{const x=plantById("albo1");delete x.info.plats;x.documents=[];await put(x)});eq(await p.evaluate(()=>dliInfo(plantById("albo1")).ppfd),null);
});
test("the light is measured plant by plant from the map",async p=>{
  await load(p);await p.evaluate(async()=>{for(const id of ["albo1","del"]){const x=plantById(id);x.info={plats:"Skåpet"};x.documents=[];await put(x)}lightTour("Skåpet")});
  eq(await p.evaluate(()=>[$("tourTitle").textContent,document.activeElement.id,...Object.values(TOUR_FIELDS).filter(id=>$(id).offsetParent)]),["Mät ljuset","tourPpfd","tourPpfd"]);await shot(p,"mat-ljuset");
  await p.fill("#tourPpfd","210");await p.keyboard.press("Enter");await p.waitForFunction(()=>/2 av 2/.test($("tourCount").textContent));eq(await p.evaluate(()=>document.activeElement.id),"tourPpfd");
  await p.fill("#tourPpfd","95");await p.keyboard.press("Enter");await p.waitForFunction(()=>!$("tourDialog").open&&/2 växter mättes/.test($("toast").textContent));
  eq(await p.evaluate(()=>["albo1","del"].map(id=>latestClimate(plantById(id),"ppfd").v).sort((a,b)=>a-b)),[95,210]);eq(await p.evaluate(()=>plantById("del").documents.length),1);
  /* The ordinary round still asks for the size, and not for the light */
  await p.evaluate(()=>startTour(["albo1"]));eq(await p.evaluate(()=>[$("tourTitle").textContent,document.activeElement.id,$("tourPpfd").offsetParent===null,$("tourLeaves").offsetParent!==null]),["Mätrunda","tourHeight",true,true]);
});
test("a remark tells whether leaves come faster since the plant was moved",async p=>{
  const s=seed(),a=s.plants.find(x=>x.id==="albo1"),img=a.photos[0].data;
  /* 40 days between leaves before the move, one leaf on its way during it, 21 days after */
  a.info={plats:"Skåpet"};a.documents=[];a.issues=[];a.moves=[{date:iso(-60),from:"Fönstret",to:"Skåpet"}];
  a.photos=[-160,-120,-80,-50,-29,-8].map((d,i)=>({id:"r"+i,date:iso(d),data:img,newLeaf:true}));
  await load(p,s);const hint=()=>p.evaluate(()=>{const h=hintsOf(plantById("albo1")).find(x=>/^move-/.test(x.kind));return h?[h.title,h.text]:null});
  eq(await hint(),["Nya blad kommer snabbare sedan flytten","Ett blad var 21:a dag i Skåpet, mot var 40:e dag i Fönstret. Årstiden kan också spela in."]);
  await p.evaluate(()=>{ui.tab="skotsel";go("albo1")});ok(/snabbare sedan flytten/.test(await text(p,"#hints")));await shot(p,"rad-flytt");
  /* A small difference, too few leaves and a move that was long ago say nothing */
  const set=js=>p.evaluate(async js=>{const x=plantById("albo1");eval(js);await put(x)},js);
  await set('x.photos=mainPhotos(x).slice(0,5)');eq(await hint(),null,"one gap after the move");
  await set('x.moves[0].date=plusDays(today(),-200)');eq(await hint(),null,"long ago");
});
test("a plant that has been moved is judged by its new place",async p=>{
  await load(p);await p.evaluate(async()=>{const x=plantById("albo1"),y=plantById("del");x.info={plats:"Fönstret",lampa:"12"};x.documents=[{id:"o",date:plusDays(today(),-10),ppfd:"300",temperature:"12",humidity:"30"}];x.moves=undefined;y.info={plats:"Skåpet"};y.documents=[{id:"y",date:plusDays(today(),-2),temperature:"24",humidity:"70",ppfd:"500"}];await put(x);await put(y)});
  const now=()=>p.evaluate(()=>{const x=plantById("albo1");return [...["temperature","humidity","ppfd"].map(k=>{const q=latestClimate(x,k);return q&&q.v}),hintsOf(x).map(h=>h.kind).filter(k=>/cold|dry/.test(k)).join()]});eq(await now(),[12,30,300,"cold,dry"]);
  /* The air of the new place is known from another plant there, and the light has to be measured again */
  await p.evaluate(async()=>{const x=plantById("albo1");noteMove(x,"Skåpet");x.info.plats="Skåpet";await put(x)});eq(await now(),[24,70,null,""]);
  await p.evaluate(async()=>{const x=plantById("albo1");x.documents.push({id:"n",date:today(),ppfd:"180",temperature:"22"});await put(x)});eq(await now(),[22,70,180,""]);
});
test("each new leaf shows what was measured on its day",async p=>{
  const s=seed(),a=s.plants.find(x=>x.id==="albo1"),img=a.photos[0].data;a.photos=[-60,-30,-5].map((d,i)=>({id:"s"+i,date:iso(d),data:img,newLeaf:true}));
  a.documents=[{id:"q1",date:iso(-60),largestLeaf:"24"},{id:"q2",date:iso(-29),largestLeaf:"27"},{id:"q3",date:iso(-5),largestLeaf:"31,5",white:"0"}];await load(p,s);await p.evaluate(()=>go("albo1"));
  eq(await p.$$eval("#leafRow li:not(.next)",e=>e.map(x=>(x.querySelector(".leaf-size")||{}).textContent||"")),["24 cm","","31,5 cm, 0 % vitt"]);
});
test("a measuring round only counts what was really saved",async p=>{
  await load(p);await p.evaluate(()=>startTour(["albo1","thai"]));await p.fill("#tourHeight","95");await p.click("#tourNext");await p.evaluate(()=>saveChain);
  await p.evaluate(()=>{const o=IDBObjectStore.prototype.put;window._put=o;IDBObjectStore.prototype.put=function(){throw new DOMException("full","QuotaExceededError")}});
  await p.fill("#tourHeight","12");await p.click("#tourNext");await p.waitForFunction(()=>/1 växt mättes/.test($("toast").textContent)||/2 växter mättes/.test($("toast").textContent));ok(/1 växt mättes/.test(await toastText(p)),await toastText(p));
  await p.evaluate(()=>{IDBObjectStore.prototype.put=_put});eq(await p.evaluate(async()=>(await getAll()).filter(x=>x.documents.some(d=>d.date===today()&&["95","12"].includes(d.height))).map(x=>x.id)),["albo1"]);
});
test("logging for several plants is saved for all of them or none",async p=>{
  await load(p);await p.evaluate(()=>{const o=IDBObjectStore.prototype.put;let n=0;window._put=o;IDBObjectStore.prototype.put=function(...a){if(this.name===STORE&&++n===2)throw new DOMException("full","QuotaExceededError");return o.apply(this,a)}});
  await p.click("text=Logga flera");await still(p,"bulkDialog");await p.click("#bulkAll");await p.check("#bulk_pruned");await p.click("#bulkSave");await p.waitForFunction(()=>/slut på utrymme/.test($("toast").textContent));
  eq(await p.evaluate(async()=>{IDBObjectStore.prototype.put=_put;await saveChain;return (await getAll()).filter(x=>x.documents.some(d=>d.pruned&&d.date===today())).length}),0,"the first plant must not be logged on its own");
  await p.evaluate(()=>{$("bulkDialog").close();hideToast()});await p.click("text=Logga flera");await still(p,"bulkDialog");await p.click("#bulkAll");await p.check("#bulk_pruned");await p.click("#bulkSave");await p.waitForFunction(()=>/loggades/.test($("toast").textContent));
  eq(await p.evaluate(async()=>(await getAll()).filter(x=>x.documents.some(d=>d.pruned&&d.date===today())).length),3);
});
test("writing plants together keeps their images, also one that cannot be read",async p=>{
  await load(p);const n=await p.evaluate(async()=>{
    const a=plantById("albo1"),b=plantById("thai"),img=await imageBlob(a.photos[0].id);a.photos.push({id:"fresh",date:today(),data:img});b.photos.push({id:"broken",date:today(),data:"data:image/png;base64,%%%"});
    await putTogether([a,b]);await loadPlants();const x=plantById("albo1").photos.find(q=>q.id==="fresh"),y=plantById("thai").photos.find(q=>q.id==="broken");return [!!x&&!x.data,!!await imageBlob("fresh"),!!y&&y.data]});
  eq(n,[true,true,"data:image/png;base64,%%%"]);
});
/* Lets a number of plants be written, and then says that the phone is full */
const fullAfter=(p,n)=>p.evaluate(n=>{const o=IDBObjectStore.prototype.put;let k=0;window._put=o;IDBObjectStore.prototype.put=function(...a){if(this.name===STORE&&++k>n)throw new DOMException("full","QuotaExceededError");return o.apply(this,a)}},n);
test("photos that were saved before the phone got full are kept and counted",async p=>{
  await load(p);const jpg=await jpegWithDate(p,"2026-03-05"),files=[1,2,3,4].map(i=>({name:i+".jpg",mimeType:"image/jpeg",buffer:jpg})),n=()=>p.evaluate(async()=>{await saveChain;return (await getAll()).find(x=>x.id==="albo1").photos.length}),before=await n();
  await p.evaluate(()=>openPhotoDialog("albo1"));await p.setInputFiles("#photoFile",files);await p.waitForFunction(()=>/4 bilder/.test($("savePhoto").textContent));await fullAfter(p,2);await p.click("#savePhoto");
  await p.waitForFunction(()=>/2 av 4 bilder lades till\. Telefonen har slut på utrymme/.test($("toast").textContent));eq([await p.evaluate(()=>$("photoDialog").open),await n()],[false,before+2]);
  /* When not even the first one could be saved, the form stays open so that it can be tried again */
  const more=[];for(const f of files)more.push({...f,buffer:await jpegWithDate(p,"2026-03-06")});
  await p.evaluate(()=>{IDBObjectStore.prototype.put=_put;openPhotoDialog("albo1")});await p.setInputFiles("#photoFile",more);await p.waitForFunction(()=>/4 bilder/.test($("savePhoto").textContent));await fullAfter(p,0);await p.click("#savePhoto");
  await p.waitForFunction(()=>/Ändringen sparades inte/.test($("toast").textContent));eq([await p.evaluate(()=>{IDBObjectStore.prototype.put=_put;return $("photoDialog").open}),await n()],[true,before+2]);
});
test("a backup that only fits in part says how much was restored, and can be restored again",async p=>{
  await load(p);const f=await exportFile(p),whole=await dump(p);await p.evaluate(async()=>{for(const x of [...plants])await remove(x.id);await loadPlants();go("home")});
  await fullAfter(p,3);await p.evaluate(()=>openBackupDialog());await p.setInputFiles("#importFile",f);await p.click("#askOk");await p.waitForFunction(()=>/3 av 6 växter återställdes.+Telefonen har slut på utrymme/.test($("toast").textContent));eq(await p.evaluate(()=>plants.length),3);
  await p.evaluate(()=>{IDBObjectStore.prototype.put=_put});await p.setInputFiles("#importFile",f);await p.click("#askOk");await p.waitForFunction(()=>plants.length===6&&!$("backupDialog").open);
  const ids=x=>JSON.parse(x).map(q=>[q.x.id,q.x.photos.length,Object.keys(q.im).length]).sort();eq(ids(await dump(p)),ids(whole),"nothing is doubled");
});
test("after an update the app offers a list of what is new",async p=>{
  await load(p);eq(await p.evaluate(()=>lsGet(NEWS_KEY)===APP_VERSION&&newsSince===null),true,"someone who has just begun is not told");
  const start=async seen=>{await p.evaluate(v=>v===null?localStorage.removeItem(NEWS_KEY):localStorage.setItem(NEWS_KEY,v),seen);await p.reload();await p.waitForSelector(".tile");return p.evaluate(()=>$("toast").classList.contains("show")?$("toast").textContent:"")};
  ok(/^Appen är uppdaterad med \d+ nyheter/.test(await start(null)),"from before there was a list");eq(await start(await p.evaluate(()=>APP_VERSION)),"","nothing new the next time");
  const n=await p.evaluate(()=>newsAfter("3.28.0").length);ok((await start("3.28.0")).includes(`med ${n} nyheter`));await p.click("#toast button");await still(p,"newsDialog");eq(await p.evaluate(()=>[document.querySelectorAll("#newsList li").length===NEWS.length,document.querySelectorAll("#newsList .fresh").length]),[true,n]);await shot(p,"nytt-i-appen");
  await p.evaluate(()=>{$("newsDialog").close();openBackupDialog()});await p.click("#openNews");await still(p,"newsDialog");eq(await p.evaluate(()=>$("backupDialog").open),false);
  eq(await p.evaluate(()=>[["3.9.0","3.10.0"],["3.10.0","3.10.0"],["4.0.0","3.99.9"],["3.10.1","3.10"]].map(([a,b])=>Math.sign(compareVersions(a,b)))),[-1,0,1,1]);
  eq(await p.evaluate(()=>NEWS.every((x,i)=>(!i||compareVersions(NEWS[i-1].v,x.v)>=0)&&compareVersions(x.v,APP_VERSION)<=0)),true,"latest first, and nothing that has not been released");
});
test("the screen is kept on while a backup is made and let go afterwards",async p=>{
  await load(p);await p.evaluate(()=>{window._lock=[];Object.defineProperty(navigator,"wakeLock",{configurable:true,value:{request:async t=>{_lock.push("on "+t);return {release:async()=>{_lock.push("off")}}}}})});
  await exportFile(p);await p.waitForFunction(()=>_lock.length>=2);const l=await p.evaluate(()=>_lock);eq([l[0],l.filter(x=>x==="off").length],["on screen",l.length/2]);
  await p.evaluate(()=>{Object.defineProperty(navigator,"wakeLock",{configurable:true,value:{request:async()=>{throw new Error("no")}}});const off=keepScreenOn();off();off();Object.defineProperty(navigator,"wakeLock",{configurable:true,value:undefined});keepScreenOn()()});
});
test("economy: purchases, other costs and sales, in total and per year",async p=>{
  const s=seed();s.plants.forEach(x=>{delete x.info;delete x.sale});const a=s.plants.find(x=>x.id==="albo1"),b=s.plants.find(x=>x.id==="del");a.info={pris:"900",kopt:"2024-05-05"};b.info={pris:"100",kopt:"2025-03-03"};b.sale={sold:true,forSale:false,soldDate:"2025-09-09",soldPrice:450};
  await load(p,s);await p.evaluate(()=>{ui.part="alla";go("stats")});const facts=()=>p.$$eval("#economy .facts div",e=>e.map(x=>x.innerText.replace(/\s+/g," ")));
  eq(await facts(),["Inköpta växter 1 000 kr","Sålda växter 450 kr","Sålt minus inköpt −550 kr"]);
  await p.click("#economy >> text=Lägg till utgift");await still(p,"costDialog");await p.click("#costNames >> text=Jord");await p.fill("#costAmount","120");await p.fill("#costDate","2025-01-02");await p.click("#costSave");await p.waitForFunction(()=>!$("costDialog").open);
  eq((await facts()).slice(1),["Jord, krukor och annat 120 kr","Sålda växter 450 kr","Sålt minus utgifter −670 kr"]);await shot(p,"ekonomi");
  await p.click("#economy .preset >> text=2025");eq(await facts(),["Inköpta växter 100 kr","Jord, krukor och annat 120 kr","Sålda växter 450 kr","Sålt minus utgifter 230 kr"]);
  await p.click("#economy .preset >> text=2024");eq(await facts(),["Inköpta växter 900 kr","Sålda växter 0 kr","Sålt minus inköpt −900 kr"]);eq(await p.locator(".cost-list li").count(),0);await p.click("#economy >> text=Totalt");
  await p.click(".cost-list button");eq(await p.evaluate(()=>[$("costName").value,$("costAmount").value,$("costDelete").hidden]),["Jord","120",false]);await p.click("#costDelete");await p.waitForFunction(()=>!costs.length);await p.click("#toast button");await p.waitForFunction(()=>costs.length===1);
  const f=await exportFile(p);await p.evaluate(()=>saveCosts([]));await p.evaluate(()=>openBackupDialog());await p.setInputFiles("#importFile",f);await p.click("#askOk");await p.waitForFunction(()=>costs.length===1&&!$("backupDialog").open);
  await p.evaluate(async()=>{await saveChain;await loadPlants()});eq(await p.evaluate(()=>[costs[0].name,normalizeCosts([null,{amount:"-5"},{amount:"12,5",date:"igår"}]).map(c=>[c.name,c.amount])]),["Jord",[["Utgift",0],["Utgift",12.5]]]);
});
test("a plant shows what its cuttings have been sold for",async p=>{
  const s=seed(),mk=(id,parentId,price)=>({id,name:id,parentId,group:"monstera",createdAt:iso(-50),photos:[],documents:[],...(price===undefined?{}:{sale:{sold:true,forSale:false,soldDate:iso(-5),soldPrice:price}})});
  s.plants=s.plants.filter(x=>x.id==="albo1").concat([mk("k1","albo1",300),mk("k2","albo1"),mk("k3","k2",250),mk("k4","k2",null),mk("a","b"),mk("b","a",100)]);await load(p,s);
  eq(await p.evaluate(()=>["albo1","k2","k1"].map(id=>{const x=soldOffspring(plantById(id));return [x.n,x.sum]})),[[3,550],[2,250],[0,0]]);
  await p.evaluate(()=>{ui.tab="om";go("albo1")});ok(/Sålda sticklingar\s*3 för 550\skr/.test(await text(p,".family")),await text(p,".family"));
  await p.evaluate(async()=>{const x=plantById("albo1");x.info={...x.info,pris:"99"};await put(x);render()});ok(/Efter inköpet på 99\skr\s*\+451\skr/.test(await text(p,".family")),await text(p,".family"));
  await p.evaluate(()=>{ui.part="alla";go("stats")});ok(/Moderväxter\s*Albo #1\s*3 sålda sticklingar\s*550\skr\s*k2/.test(await text(p,"#app")),"mothers in order");
});
test("photos of a problem are followed on its card",async p=>{
  const s=seed(),a=s.plants.find(x=>x.id==="albo1");a.issues=[{id:"i1",type:"Trips",since:iso(-20),every:7,treatments:[iso(-1)],solved:null}];a.photos[0].closeUp=true;a.photos[0].issue="i1";a.photos[0].date=iso(-15);
  await load(p,s);await p.evaluate(()=>{ui.tab="skotsel";go("albo1")});eq(await p.$$eval(".issue-card .close-row span",e=>e.map(x=>x.textContent)),["dag 5"]);
  await p.click(".issue-card >> text=Fota");eq(await p.evaluate(()=>[$("closeUp").checked,$("photoIssue").value,$("photoIssueRow").hidden]),[true,"i1",false]);
  await p.setInputFiles("#photoFile",{name:"n.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p,iso(0))});await p.waitForFunction(()=>!$("photoBox").hidden);await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);
  eq(await p.$$eval(".issue-card .close-row span",e=>e.map(x=>x.textContent)),["dag 5","dag 20"]);await p.locator(".issue-card").scrollIntoViewIfNeeded();await shot(p,"problem-bilder");
  await p.evaluate(async()=>{await solveIssue("albo1","i1");await saveChain;await loadPlants();render();const x=plantById("albo1").photos.find(q=>q.issue);editPhoto("albo1",x.id)});eq(await p.evaluate(()=>[$("photoIssue").value,$("photoIssueRow").hidden]),["i1",false],"a solved problem keeps its photos");
  await p.selectOption("#photoIssue","");await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);await p.evaluate(async()=>{await saveChain;await loadPlants()});eq(await p.evaluate(()=>plantById("albo1").photos.filter(q=>"issue" in q).length),1);
  await p.evaluate(()=>openPhotoDialog("thai"));eq(await p.evaluate(()=>$("photoIssueRow").hidden),true,"no problems to choose from");
});
test("how often a new photo is asked for is chosen per plant or for all",async p=>{
  await load(p);await p.evaluate(()=>go("del"));const left=id=>p.evaluate(id=>{const i=reminderInfo(plantById(id));return i&&i.days},id);const days=await left("del");ok(days>=7&&days<30,"days "+days);
  const choose=async(t,all)=>{await p.evaluate(()=>openRemindDialog("del"));await still(p,"remindDialog");await p.click(`#remindChoices >> text=${t}`);if(all)await p.check("#remindAll");await shot(p,"bildpaminnelse");await p.click("#remindSave");await p.waitForFunction(()=>!$("remindDialog").open)};
  await choose("Varje månad");eq([await left("del"),await p.evaluate(()=>[plantById("del").remindEvery,remindOf(plantById("albo1"))])],[null,[30,7]]);
  await choose("Aldrig",true);eq(await p.evaluate(()=>scope().filter(q=>!isGone(q)).map(remindOf)),[0,0,0]);eq(await p.evaluate(()=>agendaItems().some(i=>i.cls==="photo")),false);
  await p.click("#toast button");await p.waitForFunction(()=>remindOf(plantById("albo1"))===7);eq(await p.evaluate(()=>remindOf(plantById("del"))),30,"undo brings back what each had");
  await choose("Varje vecka");eq(await p.evaluate(async()=>{await saveChain;await loadPlants();const x=plantById("del");return [remindOf(x),"remind" in x,"remindEvery" in x]}),[7,false,false]);
});
test("the next height is worked out from the latest measurements",async p=>{
  await load(p);const goal=docs=>p.evaluate(docs=>{const x=plantById("albo1");x.documents=docs.map(([n,height],i)=>({id:"g"+i,date:plusDays(today(),n),height}));const g=heightGoal(x);return g&&[g.big,g.unit,daysBetween(today(),g.date)]},docs);
  eq(await goal([[-40,"70"],[0,"80"]]),[1+"","m",80]);eq(await goal([[-300,"10"],[-30,"20"],[0,"26"]]),[50,"cm",120],"only the latest three months count");
  eq(await goal([[0,"80"]]),null);eq(await goal([[-40,"80"],[0,"80"]]),null,"does not grow");eq(await goal([[-5,"70"],[0,"80"]]),null,"too short");eq(await goal([[-200,"70"],[-150,"80"]]),null,"too old");eq(await goal([[-60,"80"],[0,"80,1"]]),null,"too far away");
  await goal([[-40,"70"],[0,"80"]]);await p.evaluate(()=>{ui.tab="tillvaxt";ui.metric="height";go("albo1")});ok(/I samma takt blir den 1 m i [a-z]+ \d{4}\./.test(await text(p,"#growth")),await text(p,"#growth"));
});
test("own reminders: for a plant or everything, repeated, once, undone and tied to care",async p=>{
  await load(p);const add=async(plant,name,every,next)=>{await p.evaluate(x=>openChoreDialog(null,x),plant);await still(p,"choreDialog");if(typeof name==="number")await p.click(`#chorePresets button >> nth=${name}`);else await p.fill("#choreName",name);if(every!==undefined)await p.selectOption("#choreEvery",String(every));if(next)await p.fill("#choreNext",next);await shot(p,"paminnelse-"+(plant||"alla"));await p.click("#choreSave");await p.waitForFunction(()=>!$("choreDialog").open)};
  const mine=()=>p.evaluate(()=>chores.map(c=>[c.name,c.every,c.next&&daysBetween(today(),c.next),c.plant,c.log.length]));
  await add("",0);eq(await mine(),[["Fyll på luftfuktaren",3,0,null,0]]);
  await add("albo1",0);await add("albo1","Byt stöd <b>",0,iso(5));eq((await mine()).slice(1),[["Vrid växten",14,0,"albo1",0],["Byt stöd <b>",0,5,"albo1",0]]);
  await p.evaluate(()=>go("home"));eq(await p.$$eval(".due-row.chore strong",e=>e.map(x=>x.textContent)),["Fyll på luftfuktaren","Vrid växten"]);eq(await p.evaluate(()=>[needsCare(plantById("albo1")),choresDue("thai").length]),[true,0]);
  /* Turning the plant is care: it is logged with the reminder, and undone with it */
  const turned=()=>p.evaluate(()=>lastCare(plantById("albo1"),"turned")===today());
  await p.click(".due-row.chore:has-text('Vrid') >> text=Klart");await p.waitForFunction(()=>document.querySelectorAll(".due-row.chore").length===1);eq([await turned(),(await mine())[1][2]],[true,14]);
  await p.click("#toast button");await p.waitForFunction(()=>document.querySelectorAll(".due-row.chore").length===2);eq([await turned(),(await mine())[1][2]],[false,0]);
  await p.evaluate(()=>quickLog("albo1","turned"));eq(await p.evaluate(()=>choresDue("albo1").length),0,"care logged elsewhere counts");
  /* The list, the plan and the calendar */
  await p.evaluate(()=>{ui.part="plan";go("stats")});eq(await p.locator("#chores li").count(),3);ok(/Hela samlingen\s*Fyll på luftfuktaren/.test(await text(p,".agenda")),await text(p,".agenda"));eq(await p.locator("#chores li b >> nth=1").textContent(),"Byt stöd <b>");await shot(p,"egna-paminnelser");
  await p.click(".agenda .prow:has-text('Hela samlingen')");ok(await p.evaluate(()=>view==="stats"&&$("chores").getBoundingClientRect().top<innerHeight));
  await p.evaluate(()=>choreDone(chores[0].id));await p.waitForFunction(()=>chores[0].log.length===1);eq((await mine())[0],["Fyll på luftfuktaren",3,3,null,1]);ok(await p.evaluate(()=>eventsPerDay(today(),today()).get(today()).some(x=>x.text==="Fyll på luftfuktaren")),"done chores are in the calendar");
  /* One that is done once is kept as an event */
  await p.evaluate(()=>choreDone(chores[2].id));await p.waitForFunction(()=>chores[2].next===null);eq(await p.evaluate(()=>[activeChores("albo1").length,eventsOf(plantById("albo1")).some(e=>e.type==="Byt stöd <b>")]),[1,true]);
  await p.evaluate(async()=>{await choreLater(chores[0].id);await saveChain;await loadPlants();render()});eq((await mine())[0][2],1);
  /* In the backup, and restored without doubling */
  const f=await exportFile(p);await p.evaluate(()=>saveChores([chores[1]]));await p.evaluate(()=>openBackupDialog());await p.setInputFiles("#importFile",f);await p.click("#askOk");await p.waitForFunction(()=>chores.length===3&&!$("backupDialog").open);
  /* A plant that has left takes its reminders with it */
  await p.evaluate(async()=>{const x=plantById("albo1");x.left={date:today(),reason:"gift",note:""};await put(x);render()});eq(await p.evaluate(()=>activeChores().length),1);
  await p.evaluate(()=>{setGroup("other");go("stats")});eq(await p.evaluate(()=>activeChores().length),0,"each collection has its own");
  eq(await p.evaluate(()=>normalizeChores([null,"x",{name:5,every:"abc",next:"igår",plant:{},log:["x",today()]}]).map(c=>[c.name,c.every,c.next,c.plant,c.log.length])),[["5",0,null,null,1]]);
});
test("the number of leaves is kept up to date from the latest count",async p=>{
  const s=seed(),a=s.plants.find(x=>x.id==="albo1");a.documents=[{id:"l1",date:iso(-90),leaves:"4"},{id:"l2",date:iso(-60),leaves:"6",lost:"1"},{id:"l3",date:iso(-30),lost:"2"}];
  a.photos=[-100,-60,-50,-20,-10].map((d,i)=>({id:"n"+i,date:iso(d),data:a.photos[0].data,newLeaf:true,closeUp:i===4}));await load(p,s);
  const now=()=>p.evaluate(()=>{const x=leavesNow(plantById("albo1"));return x&&[x.n,x.fresh,x.lost]});eq(await now(),[7,3,2]);
  await p.evaluate(()=>go("albo1"));ok(/^7 blad nu\. 6 räknades .+, sedan dess 3 nya och 2 tappade\.$/.test(await text(p,".leaf-now")),await text(p,".leaf-now"));
  eq(await p.evaluate(()=>eventsOf(plantById("albo1")).filter(e=>/Tappade/.test(e.type)).map(e=>e.type)),["Tappade 2 blad","Tappade ett blad"]);ok((await p.evaluate(()=>adText(plantById("albo1")))).includes("7 blad"),"the ad uses the same number");
  await p.evaluate(()=>openDocumentationDialog("albo1"));await p.fill("#docLost","1");await p.locator(".tick:has(#docCleaned)").click();await p.click("#saveDocumentation");await p.waitForFunction(()=>!$("documentationDialog").open);eq(await now(),[6,3,3]);
  await p.evaluate(async()=>{await saveChain;await loadPlants();ui.tab="skotsel";render()});ok(/Senast avtorkad/.test(await text(p,"#care")));ok(/1.tappat blad/.test(await text(p,"#docs")),await text(p,"#docs"));
  await p.click(".ql-btn >> text=Vriden");await p.waitForSelector(".ql-btn.on");await shot(p,"skotsel-sex");
  await p.evaluate(async()=>{const x=plantById("albo1");x.documents=[{id:"z",date:today(),leaves:"1"},{id:"y",date:plusDays(today(),-1),lost:"5"}].map(d=>({...d}));await put(x)});eq(await now(),[1,0,0]);
  await p.evaluate(async()=>{const x=plantById("albo1");x.documents=[];await put(x);render()});eq([await now(),await p.locator(".leaf-now").count()],[null,0]);
});
test("a care card for the next owner is built from the log and leaves out what is private",async p=>{
  const s=seed(),a=s.plants.find(x=>x.id==="albo1");a.info={sort:"Albo",plats:"Hemliga skåpet",fran:"Kalle",pris:"900",not:"Privat",jord:"Bark och perlit",kruka:"17",lampa:"12"};a.feed={every:14,since:iso(-3)};
  a.documents=[-60,-20,-12,-4].map((d,i)=>({id:"w"+i,date:iso(d),watered:true})).concat([{id:"m",date:iso(-1),ppfd:"260",humidity:"62",temperature:"22,5"},{id:"r",date:"2026-02-03",repotted:true}]);
  await load(p,s);const facts=id=>p.evaluate(id=>careFacts(plantById(id)),id);
  const f=await facts("albo1");eq(f.slice(0,6),[["Vatten","Var 8:e dag"],["Näring","Var 14:e dag"],["Ljus","260 PPFD, 12 timmar per dygn"],["Luft","62 % fukt, 22,5 °C"],["Jord","Bark och perlit"],["Kruka","17 cm, planterad 3 feb 2026"]]);
  ok(!/Hemliga|Kalle|900|Privat/.test(JSON.stringify(f)),"private facts on the card");eq(f[6][0],"Nytt blad");
  eq((await facts("thai")).some(x=>x[0]==="Stickling"),true);eq(await p.evaluate(()=>[1,2,3,21].map(everyText)),["Varje dag","Varannan dag","Var 3:e dag","Var 21:a dag"]);eq(await p.evaluate(()=>[usualGap([]),usualGap(["2026-01-01","2026-01-08","2026-01-15"])]),[null,null]);
  await p.evaluate(()=>{navigator.canShare=undefined;ui.tab="om";go("albo1")});
  const [d]=await Promise.all([p.waitForEvent("download"),p.click("text=Dela skötselkort")]);eq(/^Albo[ _]1-skotsel\.jpg$/.test(d.suggestedFilename()),true,d.suggestedFilename());if(SHOTS)await d.saveAs(path.join(SHOTS,"skotselkort.jpg"));
  const size=await p.evaluate(async()=>{const q=plantById("albo1"),i=await loadImage(URL.createObjectURL(await careCardImage(q)));q.photos=[];const j=await loadImage(URL.createObjectURL(await careCardImage(q)));return [i.width,i.height>1500,j.height<i.height-700]});eq(size,[1080,true,true]);
});
test("close-ups stay out of the timeline but count as photos and leaves",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  const n=()=>p.evaluate(()=>{const q=plantById("albo1");return [mainPhotos(q).length,plantPhotos(q).length,closeUpsOf(q).length,plantPhotos(q).filter(x=>x.newLeaf).length]}),[all,,,leaves]=await n();
  /* Added through the form, where roots and close-up exclude each other and there is nothing to fit to */
  await p.evaluate(()=>openPhotoDialog("albo1"));await p.setInputFiles("#photoFile",{name:"n.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p,iso(0))});await p.waitForFunction(()=>!$("photoBox").hidden);
  await still(p,"photoDialog");await p.locator(".tick:has(#rootPhoto)").click();await p.locator(".tick:has(#closeUp)").click();eq(await p.evaluate(()=>[$("rootPhoto").checked,photoBefore(today())]),[false,null]);
  await p.locator(".tick:has(#newLeaf)").click();await shot(p,"bildruta");await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);
  eq(await n(),[all,all+1,1,leaves+1]);eq(await p.evaluate(()=>[lastPhotoDay(plantById("albo1"))===today(),leafForecast(plantById("albo1")).last===today(),document.querySelectorAll("#closeUps li").length]),[false,true,0],"a new leaf has its own row");
  /* Several at once from the gallery, with undo and after a reload */
  await p.evaluate(()=>{openGallery("albo1");$("galleryPick").click()});const plain=await p.evaluate(()=>mainPhotos(plantById("albo1")).filter(x=>!x.newLeaf).slice(0,2).map(x=>x.id));
  for(const id of plain)await p.click(`#galleryBody [data-id="${id}"]`);eq(await p.textContent("#galleryMark"),"Gör till närbild");if(SHOTS){await p.waitForTimeout(400);await shot(p,"valj-narbilder")}await p.click("#galleryMark");
  await p.waitForFunction(()=>document.querySelectorAll("#closeUps li").length===2);eq((await n())[0],all-2);if(SHOTS)await p.locator("#closeUps").screenshot({path:path.join(SHOTS,"narbilder.png")});
  await p.click("#toast button");await p.waitForFunction(()=>!document.querySelector("#closeUps"));eq((await n())[0],all);
  await p.evaluate(async()=>{await setCloseUp("albo1",mainPhotos(plantById("albo1")).map(x=>x.id),true);await saveChain;await loadPlants();render()});
  eq(await n(),[all+1,all+1,all+1,leaves+1],"nothing but close-ups are shown as the timeline");eq(await p.locator("#closeUps").count(),0);
  await p.evaluate(()=>{openGallery("albo1");$("galleryPick").click()});await p.click(`#galleryBody [data-id="${plain[0]}"]`);eq(await p.textContent("#galleryMark"),"Till tidslinjen");await p.click("#galleryMark");await p.waitForFunction(()=>mainPhotos(plantById("albo1")).length===1);
});
test("two plants are compared at the same age",async p=>{
  const s=seed(),img=s.plants.find(x=>x.id==="albo1").photos[0].data,mk=(id,start,days,cut)=>({id,name:id,group:"monstera",createdAt:iso(start),documents:[],photos:days.map((d,i)=>({id:id+i,date:iso(start+d),data:img,newLeaf:i>0})),...(cut?{cutting:{startDate:iso(start-10),medium:"Vatten",logs:[]}}:{})});
  s.plants=[mk("A",-100,[0,20,40,90]),mk("B",-60,[0,30,50],true),mk("C",-9,[0])];await load(p,s);await p.evaluate(()=>{ui.part="vaxt";go("stats")});
  /* B is counted from the day the cutting was made. A plant with a single photo cannot be chosen. */
  const now=()=>p.evaluate(()=>["A","B"].map(k=>[$(`age${k}Img`).dataset.pid,$(`age${k}Day`).textContent,$(`age${k}Text`).textContent]));
  eq(await p.evaluate(()=>[+document.querySelector(".age-range").max,[...document.querySelectorAll(".ages select")][0].options.length]),[60,2]);
  eq(await now(),[["A2","Dag 40","2 nya blad"],["B2","Dag 60","2 nya blad i vatten"]]);
  await p.locator(".age-range").evaluate(e=>{e.value=18;e.dispatchEvent(new Event("input"))});eq(await now(),[["A1","Dag 20","1 nytt blad"],["B0","Dag 10","Inga nya blad i vatten"]]);
  /* Choosing the plant that is already on the other side swaps them, and the age is kept */
  await p.locator(".ages select").first().selectOption("B");eq((await now()).map(x=>x[0]),["B0","A1"]);
  if(SHOTS)await p.locator("#sameAge").screenshot({path:path.join(SHOTS,"samma-alder.png")});
  await p.locator(".ages button").first().click();eq(await p.evaluate(()=>view),"B");
});
test("year in review: season, figures and shareable image",async p=>{
  eq(await p.evaluate(()=>["2026-12-09","2026-12-10","2026-12-31","2027-01-01","2027-01-31","2027-02-01"].map(d=>reviewYear(d))),[null,2026,2026,2026,2026,null]);
  const y=+iso(0).slice(0,4),s=seed();
  for(const q of s.plants)for(const x of q.photos)x.date=y+x.date.slice(4);
  await load(p,s);
  const r=await p.evaluate(y=>{const s=yearStats(y);return [s.champion.p.id,s.champion.leaves,s.leaves,s.photos,yearStats(y-5).photos]},y);
  eq(r,["albo1",4,6,11,0]);
  await p.evaluate(y=>{go("stats");document.querySelector("#yearReview")?.remove();$("app").insertAdjacentHTML("beforeend",yearReviewHtml(y));navigator.canShare=undefined},y);
  const [d]=await Promise.all([p.waitForEvent("download"),p.click("#yearShare")]);eq(d.suggestedFilename(),`vaxtaret-${y}.jpg`);
  const f=SHOTS?path.join(SHOTS,"vaxtaret.jpg"):path.join(os.tmpdir(),"vaxtaret.jpg");await d.saveAs(f);
  ok(fs.statSync(f).size>30000,"image is too small");
  await shot(p,"vaxtaret-sida");
  eq(await p.evaluate(()=>{setGroup("other");return yearReviewHtml(2001)}),"");
});
test("a long name never covers the plant on the photo",async p=>{
  await load(p);
  for(const name of ["Monstera deliciosa Albo Variegata half moon nummer 12 köket","M".repeat(60),"Porslinsblomma","Thai Constellation"])for(const w of [320,390,1280]){
    await p.setViewportSize({width:w,height:760});
    const r=await p.evaluate(n=>{const q=plants.find(x=>x.id==="albo1");q.name=n;q.sale={price:12500,note:"",since:today()};go("albo1");render();
      const part=(a,b)=>document.querySelector(a).getBoundingClientRect().height/document.querySelector(b).getBoundingClientRect().height,hero=part(".hero h1",".hero");
      go("sale");return [hero,part(".sale-over h2",".sale-photo")]},name);
    ok(r[0]<.4&&r[1]<.5,`${name} at ${w} px covers ${r.map(x=>Math.round(x*100)+" %")}`);
  }
});
test("two photos can be shared as one picture",async p=>{
  await load(p);await p.evaluate(()=>{navigator.canShare=undefined;go("albo1");$("cmpFold").open=true});
  const [d]=await Promise.all([p.waitForEvent("download"),p.click("#cmpFold >> text=Dela som bild")]);eq(d.suggestedFilename().replace("_"," "),"Albo 1-fore-och-efter.jpg");
  const f=path.join(SHOTS||os.tmpdir(),"fore-och-efter.jpg");await d.saveAs(f);ok(fs.statSync(f).size>20000,"image is too small");
  await p.evaluate(()=>{const m=mainPhotos(currentPlant());setCompare("a",m[1].id);setCompare("b",m[1].id)});await p.click("#cmpFold >> text=Dela som bild");
  ok((await text(p,"#toast")).includes("två olika"),"the same photo twice");
});
test("deleted photo, documentation and plant can be undone",async p=>{
  await load(p);const s=seed().plants[0].photos[0].data;
  await p.evaluate(async d=>{const a=plants.find(x=>x.id==="albo1");a.documents.find(x=>x.id==="d4").damagePhoto=d;await put(a);ui.tab="skotsel";go("albo1")},s);
  const before=await dump(p);
  const undo=async()=>{await p.click("#toast button");await p.waitForFunction(()=>!$("toast").classList.contains("action"));await p.evaluate(()=>saveChain)};
  await p.click(".log-item >> nth=0 >> text=Ändra");await p.click("#docDelete");await p.waitForFunction(()=>currentPlant().documents.length===3);await undo();
  await p.waitForFunction(()=>currentPlant().documents.length===4);
  await p.evaluate(()=>editPhoto("albo1","a3"));await p.click("#deletePhotoBtn");await p.click("#deletePhotoBtn");await p.waitForFunction(()=>currentPlant().photos.length===6);
  await p.waitForFunction(async()=>!(await imageBlob("a3")));await undo();   /* the image goes after the plant has been written */
  await p.waitForFunction(()=>currentPlant().photos.length===7);
  ok(await p.evaluate(async()=>!!await imageBlob("a3")&&!!await imageBlob("d4")),"image was not restored");
  await p.click("#dkMore");await p.click(".menu-danger");await p.click("#askOk");await p.waitForFunction(()=>plants.length===5);await undo();
  await p.waitForFunction(()=>plants.length===6);
  const ids=x=>JSON.parse(x).map(q=>[q.x.id,Object.entries(q.im).sort()]);
  eq(ids(await dump(p)),ids(before));
});
test("bulk logging and moving can be undone",async p=>{
  const s=seed();s.plants[0].info={plats:"Fönstret",sort:"Albo"};await load(p,s);
  await p.click("text=Logga flera");await p.click("#bulkAll");await p.check("#bulk_watered");await p.fill("#bulkPlace","Skåpet");await p.click("#bulkSave");
  await p.waitForFunction(()=>placesOf(scope())[0]?.name==="Skåpet");await p.click("#toast button");await p.waitForFunction(()=>/ångrad/.test($("toast").textContent));
  eq(await p.evaluate(()=>[(({sort,plats})=>({sort,plats}))(plants.find(x=>x.id==="albo1").info),plants.find(x=>x.id==="thai").info??null,plants.map(x=>x.documents.length).join()]),[{sort:"Albo",plats:"Fönstret"},null,await p.evaluate(()=>plants.map(x=>x.id==="albo1"?4:0).join())]);
});
test("large collections get short lists in the overview",async p=>{
  const s=seed();for(let i=0;i<20;i++)s.plants.push({id:"m"+i,name:"M"+i,createdAt:iso(-90),group:"monstera",photos:[-80,-50,-20].map((d,k)=>({id:`m${i}f${k}`,date:iso(d),newLeaf:true})),documents:[-40,-5].map((d,k)=>({id:`m${i}d${k}`,date:iso(d),height:String(10+k)}))});
  await load(p,s);await p.evaluate(()=>{ui.part="vaxt";go("stats")});
  eq(await p.evaluate(()=>[document.querySelectorAll(".cmp-key").length,document.querySelectorAll(".rank .prow").length]),[8,8]);
  await p.evaluate(()=>showPart("plan"));ok((await text(p,".ag-day li.many summary")).includes("22 växter"),await text(p,".ag-day li.many summary"));
  await p.click(".ag-day li.many summary");ok(await p.isVisible(".ag-day li.many p .lnk"),"list did not open");
  await p.evaluate(()=>showPart("vaxt"));await p.click("text=Visa alla 22");eq(await p.evaluate(()=>document.querySelectorAll(".rank .prow").length),22);
  await shot(p,"stor");
});
/* ── Cuttings and ads ── */
test("new cuttings from a plant",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));await p.click("#dkMore");await p.click(".menu-item >> text=Nya sticklingar");
  await p.fill("#splitCount","3");await p.selectOption("#splitMedium","Sphagnum");
  ok((await text(p,"#splitNames")).includes("Albo #1 stickling 1 till 3"),await text(p,"#splitNames"));
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-stickling.png")});
  await p.click("#splitSave");await p.waitForFunction(()=>!$("splitDialog").open);
  const k=await p.evaluate(()=>childrenOf("albo1").filter(x=>/stickling/.test(x.name)).map(x=>[x.name,x.cutting.medium,x.photos.length,cuttingInfo(x).days]));
  eq(k.map(x=>x[0]).sort(),["Albo #1 stickling 1","Albo #1 stickling 2","Albo #1 stickling 3"]);eq(k[0].slice(1),["Sphagnum",1,0]);
  await p.evaluate(()=>openSplitDialog("albo1"));ok((await text(p,"#splitNames")).includes("stickling 4"),"numbering must continue");
  await p.click("#splitCancel");
  eq(await p.evaluate(()=>new Set(childrenOf("albo1").flatMap(imageIds)).size),5,"every image must have its own ID");
});
test("cuttings in water are reminded of new water until they are potted",async p=>{
  await load(p);await p.evaluate(()=>openSplitDialog("albo1"));
  await p.selectOption("#splitMedium","Jord");eq(await p.evaluate(()=>$("splitChangeRow").hidden),true);await p.selectOption("#splitMedium","Vatten");
  await p.fill("#splitCount","2");await p.click("#splitSave");await p.waitForFunction(()=>!$("splitDialog").open);
  const kids=await p.evaluate(()=>plants.filter(x=>x.cutting&&x.cutting.change).map(x=>[x.id,x.cutting.change.every,changeDue(x)]));eq(kids.map(k=>k.slice(1)),[[7,null],[7,null]]);
  await p.evaluate(async()=>{for(const x of plants.filter(x=>x.cutting&&x.cutting.change)){x.cutting.change.since=plusDays(today(),-8);await put(x)}go("home")});
  const card=p.locator(".due-row.change");ok(/2 sticklingar behöver nytt vatten/.test(await card.innerText()),await card.innerText());
  await card.locator("text=Alla bytta").click();await p.waitForFunction(()=>!document.querySelector(".due-row.change"));
  await p.click("#toast button");await p.waitForSelector(".due-row.change");
  await p.locator(".due-row.change >> text=En i taget").click();await p.locator(".due-row.change >> text=Senare").first().click();await p.waitForFunction(()=>plants.filter(changeDue).length===1);
  /* The choice survives other changes to the cutting, and ends when it is potted */
  const id=kids[0][0];await p.evaluate(id=>{go(id);openCuttingDialog(id)},id);eq(await p.inputValue("#cutChange"),"7");await p.selectOption("#cutChange","4");await p.click("#cutSave");await p.waitForFunction(()=>!$("cuttingDialog").open);
  eq(await p.evaluate(async id=>{await saveChain;await loadPlants();const c=plants.find(x=>x.id===id).cutting;return [c.change.every,c.change.since===plusDays(today(),-8)]},id),[4,true]);
  await p.evaluate(id=>openCuttingDialog(id),id);await p.fill("#cutPotted",iso(0));await p.click("#cutSave");await p.waitForFunction(()=>!$("cuttingDialog").open);eq(await p.evaluate(id=>changeInfo(plants.find(x=>x.id===id)),id),null);
  await p.evaluate(()=>{ui.part="alla";go("stats")});ok(/Dag 0 i vatten/.test(await p.evaluate(()=>[...document.querySelectorAll(".root-row")].map(x=>x.innerText).join())),"rooting right now");
});
test("overview shows rooting time per medium",async p=>{
  const s=seed();
  s.plants.push({id:"c1",name:"C1",createdAt:iso(-40),group:"monstera",photos:[],cutting:{startDate:iso(-40),medium:"Vatten",firstRoots:iso(-20),logs:[]}},
    {id:"c2",name:"C2",createdAt:iso(-40),group:"monstera",photos:[],cutting:{startDate:iso(-40),medium:"Vatten",firstRoots:null,logs:[{id:"l",date:iso(-10),roots:2}]}});
  await load(p,s);await p.evaluate(()=>{ui.part="alla";go("stats")});
  const t=await text(p,"#app");ok(/Vatten, 2 sticklingar\s+25 dagar/.test(t),t.slice(t.indexOf("Rotning"),t.indexOf("Rotning")+200));
});
test("an ad is written from the log, can be changed, and is shared with the chosen photos",async p=>{
  await load(p);await p.evaluate(async()=>{const d=plantById("del");d.info={sort:"Monstera deliciosa",kruka:"17"};d.documents=[{id:"z",date:today(),leaves:"3",height:"45,5",largestLeaf:"22"}];d.issues=[{id:"q",type:"Trips",since:plusDays(today(),-20),every:7,treatments:[plusDays(today(),-3)]},{id:"r",type:"Sorgmyggor",since:plusDays(today(),-90),every:7,treatments:[],solved:plusDays(today(),-70)}];
    d.photos.sort(byDate);d.photos[0].closeUp=true;await put(d);go("sale")});
  await p.locator(".sale-card",{hasText:"Deliciosa"}).locator("text=Annons").click();await still(p,"adDialog");eq(await p.inputValue("#adTitle"),"Monstera deliciosa, 3 blad");
  const t=await p.inputValue("#adText"),day=await p.evaluate(()=>dm(plusDays(today(),-3)));for(const x of ["3 blad, det största är 22 cm. 45,5 cm hög.","Står i en kruka på 17 cm.",`Har trips just nu och behandlas. Senast behandlad ${day}.`,"Pris: 450 kr"])ok(t.replace(/\u00a0/g," ").includes(x),`${x} is missing in ${t}`);ok(!/orgmyggor/.test(t),"a problem solved long ago is left out");await shot(p,"annons");
  /* The latest photo of the plant and the close-up are chosen, and one more is added */
  eq(await text(p,"#adShare"),"Dela med 2 bilder");await p.locator("#adPhotos button[aria-pressed=false]").first().click();eq(await text(p,"#adShare"),"Dela med 3 bilder");await p.fill("#adTitle","Fin planta");eq(await text(p,"#adCount"),"10 tecken");
  await p.evaluate(()=>{navigator.canShare=()=>true;navigator.share=async x=>{window._ad=x}});await p.click("#adShare");await p.waitForFunction(()=>window._ad);const ids=await p.evaluate(()=>{const q=plantById("del");return [_ad.files.length,_ad.text.startsWith("Fin planta\n\n3 blad"),_ad.files[0].name]});eq(ids,[3,true,"Deliciosa-1.jpg"]);
  /* Without sharing the text is copied */
  await p.evaluate(()=>{navigator.share=undefined;navigator.clipboard.writeText=async t=>{window._copy=t}});await p.click("#adShare");await p.waitForFunction(()=>window._copy&&_copy.startsWith("Fin planta"));await p.click("#adCopyTitle");await p.waitForFunction(()=>_copy==="Fin planta");await p.click("#adCopy");await p.waitForFunction(()=>_copy.startsWith("3 blad"));
  /* When it has been sold, the care card is offered for the buyer */
  await p.evaluate(()=>{$("adDialog").close()});await p.waitForTimeout(400);await p.locator(".sale-card",{hasText:"Deliciosa"}).locator("text=Såld").click();await p.click("#askOk");await p.waitForFunction(()=>/Skicka med ett skötselkort/.test($("toast").textContent));await p.evaluate(()=>{navigator.canShare=undefined});
  const [card]=await Promise.all([p.waitForEvent("download"),p.click("#toast button")]);eq(card.suggestedFilename(),"Deliciosa-skotsel.jpg");
  eq(await p.evaluate(()=>[adTitle(normalizePlant({id:"x",name:"Albo #3",createdAt:today(),photos:[],documents:[],group:"monstera",cutting:{startDate:today(),medium:"Vatten",firstRoots:today(),logs:[]}})),adTitle(normalizePlant({id:"y",name:"Ormbunke",createdAt:today(),photos:[],documents:[],group:"other"}))]),["Monstera Albo, rotad stickling","Ormbunke"]);
});
test("everything for sale, and the whole collection, are shared as one picture",async p=>{
  const s=seed();s.plants.forEach((x,i)=>{if(i<3){x.sale={price:i?100*i:null,note:"",since:iso(-3),sold:false};delete x.left}});await load(p,s);await p.evaluate(()=>{navigator.canShare=undefined;go("sale")});
  const get=async sel=>{const [d]=await Promise.all([p.waitForEvent("download"),p.click(sel)]);const f=path.join(os.tmpdir(),"vagg-"+Date.now()+".jpg");await d.saveAs(f);const b="data:image/jpeg;base64,"+fs.readFileSync(f).toString("base64");fs.unlinkSync(f);
    return [d.suggestedFilename().replace(/-20\d\d.*/,""),await p.evaluate(async src=>{const i=await loadImage(src),cv=document.createElement("canvas");cv.width=i.width;cv.height=i.height;const c=cv.getContext("2d");c.drawImage(i,0,0);const d=c.getImageData(0,250,i.width,i.height-250).data;let lime=0;for(let k=0;k<d.length;k+=4)if(d[k]>180&&d[k+1]>210&&d[k+2]<130)lime++;return [i.width,i.height>400,lime]},b)]};
  const [sale,a]=await get("text=Dela alla i en bild");eq([sale,a[0],a[1]],["till-salu",1080,true]);ok(a[2]>300,"the prices are missing: "+a[2]);
  await p.evaluate(()=>{ui.part="alla";go("stats")});const [all,b]=await get("text=Samlingen som bild");eq([all,b[0],b[1]],["samlingen",1080,true]);ok(b[2]<100,"there is no price on the plants in the collection: "+b[2]);
  eq(await p.evaluate(async()=>{const h=async n=>{const i=await loadImage(URL.createObjectURL(await wallImage("Titel","Text",Array.from({length:n},(_,k)=>plants[k%plants.length]))));return i.height};return [await h(3)<await h(4),await h(60)<16000]}),[true,true]);
});
test("a list for a plant sitter: every task while away, what to do before, and pictures with names",async p=>{
  const s=seed(),day=n=>iso(n),base=(id,name,plats,extra)=>({id,name,createdAt:day(-90),photos:[],documents:[],group:"other",info:plats?{plats}:undefined,...extra});
  s.plants=[base("a","Hoya","Köket",{water:{every:4,season:false,log:[day(-2)],since:day(-90)}}),base("b","Ormbunke","Köket",{water:{every:4,season:false,log:[day(-2)],since:day(-90)}}),base("c","Palm","",{water:{every:3,season:false,log:[day(-2)],since:day(-90)},feed:{every:30,since:day(-24)}}),
    base("d","Stickling","Köket",{group:"monstera",cutting:{startDate:day(-20),medium:"Vatten",logs:[],change:{every:7,since:day(-1)}}}),base("e","Död","",{water:{every:1,season:false,log:[day(-2)],since:day(-90)},left:{reason:"dead",date:day(-1)}})];
  await load(p,s);await p.evaluate(async()=>{await saveChores(normalizeChores([{id:"k",name:"Fyll luftfuktaren",group:"other",every:3,next:plusDays(today(),4)}]));const c=document.createElement("canvas");c.width=300;c.height=400;c.getContext("2d").fillRect(0,0,300,400);await saveShared("maps",normalizeMaps([{place:"Köket",group:"other",image:c.toDataURL("image/jpeg"),ratio:.75,pins:[{id:"a",x:.5,y:.3}],at:"2026-01-01"}]));setGroup("other");ui.part="plan";go("stats")});
  await p.click("text=Lista till en växtvakt");await still(p,"sitterDialog");await p.fill("#sitterFrom",day(2));await p.fill("#sitterTo",day(7));await p.dispatchEvent("#sitterTo","change");
  const d=n=>p.evaluate(n=>{const i=plusDays(today(),n);return cap(WEEKDAYS[new Date(dayNum(i)*864e5).getUTCDay()])+" "+dm(i)},n);
  /* The palm is watered tomorrow, before leaving, and then every third day */
  eq(await p.inputValue("#sitterText"),[`Växterna ${await p.evaluate(()=>dm(plusDays(today(),2)))} till ${await p.evaluate(()=>dm(plusDays(today(),7)))}`,"",await d(2),"Vattna (Köket): Hoya och Ormbunke","",await d(4),"Vattna: Palm","Fyll luftfuktaren","",await d(6),"Vattna (Köket): Hoya och Ormbunke","Ge näring: Palm","Byt vatten (Köket): Stickling","",await d(7),"Vattna: Palm","Fyll luftfuktaren"].join("\n"));
  eq(await p.evaluate(()=>[...$("sitterBefore").querySelectorAll("span")].map(x=>x.textContent)),["Vattna: Palm"]);await shot(p,"vaxtvakt");
  /* One picture is the map with a name on it, and the other shows the rest. The second tap uses the same pictures. */
  await p.evaluate(()=>{navigator.canShare=()=>true;window.n=0;navigator.share=async x=>{window._s=x;if(!n++)throw Object.assign(new Error("late"),{name:"NotAllowedError"})}});await p.click("#sitterShare");await p.waitForFunction(()=>/Tryck en gång till/.test($("toast").textContent));
  const first=await p.evaluate(()=>{window._f=_s.files;return _s.files.map(f=>f.name)});eq(first,["Köket.jpg","vaxter.jpg"]);await p.click("#sitterShare");await p.waitForFunction(()=>n===2);eq(await p.evaluate(()=>_s.files===_f&&_s.text===$("sitterText").value),true);
  /* An end before the start is moved, and nothing to do is said */
  await p.fill("#sitterTo",day(1));await p.dispatchEvent("#sitterTo","change");eq((await p.inputValue("#sitterText")).split("\n").length,4);await p.evaluate(async()=>{for(const x of plants){delete x.water;delete x.feed;delete x.cutting}chores=[];paintSitter()});ok(/Inget behöver göras/.test(await p.inputValue("#sitterText")));
});
/* ── Trash ── */
test("delete, restore and family links",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  await p.click("#dkMore");await p.click(".menu-danger");await p.click("#askOk");
  await p.waitForSelector(".tile");eq(await p.evaluate(()=>[plants.length,trash.length,view]),[5,1,"home"]);
  await p.reload();await p.waitForSelector(".tile");eq(await p.evaluate(()=>trash.length),1);
  await p.evaluate(()=>go("thai"));await p.waitForSelector("#plantTabs");
  await p.evaluate(()=>go("home"));await p.click(".dk >> text=Backup");await p.click("#openTrash");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-korg.png")});
  await p.click("#trashList .due-btn");await p.waitForFunction(()=>plants.length===6);
  eq(await p.evaluate(()=>parentOf(plants.find(x=>x.id==="thai")).id),"albo1","family link must be preserved");
});
test("a cutting keeps its parent while the parent is in the trash",async p=>{
  await load(p);await p.evaluate(async()=>{const a=plants.find(x=>x.id==="albo1");a.trashedAt=today();await put(a);await loadPlants();go("thai");openCuttingDialog("thai")});
  ok((await p.$eval("#cutParent",e=>e.selectedOptions[0].textContent)).includes("i papperskorgen"),"parent not shown");
  await p.fill("#cutStart",iso(3));await p.click("#cutSave");eq(await toastText(p),"Datumet kan inte ligga i framtiden");
  await p.fill("#cutStart",iso(-21));await p.click("#cutSave");await p.waitForFunction(()=>!$("cuttingDialog").open);
  await p.evaluate(()=>trashRestore("albo1"));
  eq(await p.evaluate(()=>[parentOf(plants.find(x=>x.id==="thai")).name,plants.find(x=>x.id==="thai").cutting.startDate]),["Albo #1",iso(-21)]);
});
test("trash is emptied after 30 days",async p=>{
  const s=seed();s.plants[0].trashedAt=iso(-31);s.plants[1].parentId="albo1";s.plants[2].trashedAt=iso(-29);
  await load(p,s);await p.reload();await p.waitForFunction(()=>trash.length===1);
  eq(await p.evaluate(()=>[trash.map(x=>x.id),plants.find(x=>x.id==="thai").parentId]),[["del"],null]);
});
/* ── Backup ── */
/* The entire database content in a stable order, with images represented by checksums */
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
  const f=path.join(os.tmpdir(),`vaxt-test-${process.pid}-${++files}.json`);await d.saveAs(f);return f;
};
const wipe=p=>p.evaluate(async()=>{for(const x of await getAll())await remove(x.id);await loadPlants();localStorage.clear();render()});
test("backup export and import preserves data and images",async p=>{
  const s=seed();s.plants[0].documents[0].damagePhoto=s.plants[0].photos[0].data;s.plants[0].name=`Knepig "\\" } ] {"plants":[`;
  await load(p,s);
  const before=await dump(p),f=await exportFile(p);
  const j=JSON.parse(fs.readFileSync(f,"utf8"));
  eq([j.app,j.version,j.plants.length],["MonsteraTimeline",1,6]);
  ok(j.plants.find(x=>x.id==="albo1").photos.every(x=>x.data.startsWith("data:image/")),"images missing from the file");
  await wipe(p);
  eq(await p.evaluate(()=>withTx(FULL,"readonly",t=>t.objectStore(FULL).count())),0,"images left after deletion");
  await p.setInputFiles("#importFile",f);await p.click("#askOk");await p.waitForFunction(()=>plants.length===6&&!$("backupDialog").open);
  eq(await dump(p),before);
  ok(await p.evaluate(()=>!!getLastBackup()),"backup date was not set");
});
const importText=async(p,obj)=>{
  await p.evaluate(()=>{$("toast").textContent="";openBackupDialog()});
  await p.setInputFiles("#importFile",{name:"b.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(obj))});
  await p.click("#askOk");await p.waitForFunction(()=>/återställdes/.test($("toast").textContent));
};
test("restoring an old backup keeps newer photos and changes",async p=>{
  await load(p);const f=JSON.parse(fs.readFileSync(await exportFile(p),"utf8"));
  await p.evaluate(async()=>{
    const a=plants.find(x=>x.id==="albo1");a.name="Nytt namn";a.photos.push({id:"ny1",date:today(),data:a.photos[0].data||BLANK,note:"ny"});a.documents.push(Object.assign(emptyDoc(today()),{id:"nyd",height:"99"}));await put(a);
    const h=plants.find(x=>x.id==="hoya");h.water.log.push(today());await put(h);
    const q=plants.find(x=>x.id==="del");q.trashedAt=today();await put(q);await loadPlants();
  });
  await importText(p,f);
  const r=await p.evaluate(async()=>{const a=plants.find(x=>x.id==="albo1");return [a.name,a.photos.length,a.documents.length,!!await imageBlob("ny1"),plants.find(x=>x.id==="hoya").water.log.length,!!plants.find(x=>x.id==="del"),plants.length]});
  eq(r,["Nytt namn",8,5,true,2,true,6]);
});
test("a newer file wins for single values, and photos from both sides are kept",async p=>{
  await load(p);const f=JSON.parse(fs.readFileSync(await exportFile(p),"utf8"));
  const a=f.plants.find(x=>x.id==="albo1");a.name="Från filen";a.updatedAt="2099-01-01T00:00:00.000Z";a.photos=a.photos.filter(x=>x.id!=="a1");
  a.photos.push({id:"fil1",date:iso(-1),data:a.photos[0].data,newLeaf:false});a.photos.find(x=>x.id==="a2").note="ändrad i filen";
  await importText(p,f);
  eq(await p.evaluate(async()=>{const a=plants.find(x=>x.id==="albo1");return [a.name,a.photos.length,a.photos.find(x=>x.id==="a2").note,!!await imageBlob("fil1"),!!await imageBlob("a1")]}),["Från filen",8,"ändrad i filen",true,true]);
});
test("restoring identical data writes no images, and missing images are recovered",async p=>{
  await load(p);const f=JSON.parse(fs.readFileSync(await exportFile(p),"utf8"));
  await p.evaluate(async()=>{await dropImage("a2");window._n=[];const o=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){if(this.name===FULL)_n.push(a[1]);return o.apply(this,a)}});
  await importText(p,f);
  eq(await p.evaluate(async()=>[_n,!!await imageBlob("a2"),withTx&&plants.length]),[["a2"],true,6]);
});
test("a single plant can be saved to a file and imported",async p=>{
  await load(p);await p.evaluate(()=>{navigator.canShare=undefined;go("del")});await p.click("#dkMore");
  const [d]=await Promise.all([p.waitForEvent("download"),p.click(".menu-item >> text=Spara som fil")]);
  ok(/^Deliciosa-\d{4}/.test(d.suggestedFilename()),d.suggestedFilename());
  const f=path.join(os.tmpdir(),"vaxt-test-one.json");await d.saveAs(f);const j=JSON.parse(fs.readFileSync(f,"utf8"));
  eq([j.scope,j.plants.length,j.plants[0].photos.length],["plant",1,3]);
  eq(await p.evaluate(()=>getLastBackup()),null);
  await wipe(p);await importText(p,j);
  eq(await p.evaluate(async()=>[plants.length,!!await imageBlob("e1"),getLastBackup()]),[1,true,null]);
});
test("only the chosen plants are restored from a backup, and nothing else is touched",async p=>{
  await load(p);await p.evaluate(()=>saveWishes(normalizeWishes([{id:"w1",name:"Burle"}])));const f=await exportFile(p),n=await p.evaluate(()=>[plantById("albo1").photos.length,plantById("del").photos.length]);
  /* Afterwards one plant is gone for good, another has lost a photo, a wish is removed and the backup date is forgotten */
  await p.evaluate(async()=>{await remove("albo1");await loadPlants();const d=plantById("del");d.photos.pop();await put(d);await saveWishes([]);localStorage.removeItem(BACKUP_KEY);render();openBackupDialog()});
  await p.setInputFiles("#importFile",f);await p.click("#askMore");await still(p,"restoreDialog");ok(await p.isDisabled("#restoreOk"));const rows=await p.$$eval("#restoreList .check-row",e=>e.map(x=>x.innerText.replace(/\n/g," | ").trim()));eq([rows.length,rows.find(x=>/Albo/.test(x)),/finns i appen/.test(rows.find(x=>/Deliciosa/.test(x)))],[6,`Albo #1 | ${n[0]} bilder, finns inte i appen`,true]);
  await p.click("#restoreList >> text=Albo #1");eq(await text(p,"#restoreOk"),"Återställ 1 växt");await shot(p,"valj-vaxter");await p.click("#restoreOk");await p.waitForFunction(()=>/^1 växt återställdes/.test($("toast").textContent));
  eq(await p.evaluate(async()=>[plantById("albo1").photos.length,!!await imageBlob(plantById("albo1").photos[0].id),plantById("del").photos.length,wishes.length,getLastBackup()]),[n[0],true,n[1]-1,0,null]);
  /* Changing one's mind does nothing */
  const before=await dump(p);await p.evaluate(()=>openBackupDialog());await p.setInputFiles("#importFile",f);await p.click("#askMore");await p.click("#restoreList >> text=Deliciosa");await p.click("#restoreCancel");await p.waitForFunction(()=>!$("restoreDialog").open);await p.waitForTimeout(150);eq(await dump(p),before);
});
test("backups from the original app and bare arrays can be imported",async p=>{
  for(const c of [JSON.stringify(seed()),JSON.stringify(seed(),null,2),JSON.stringify(seed().plants)]){
    await wipe(p);
    await p.setInputFiles("#importFile",{name:"b.json",mimeType:"application/json",buffer:Buffer.from(c)});
    await p.click("#askOk");await p.waitForFunction(()=>plants.length===6);
    eq(await p.evaluate(()=>withTx(FULL,"readonly",t=>t.objectStore(FULL).count())),15);
    await p.waitForFunction(()=>!$("backupDialog").open);
  }
});
test("backup reader handles chunk boundaries at any position",async p=>{
  const s=seed();s.plants=s.plants.slice(3,5);s.plants[0].name='å"\\"}]{["';s.plants[1].photos=[];
  const c=JSON.stringify(s);
  eq(await p.evaluate(async c=>{
    const want=JSON.stringify(JSON.parse(c).plants),bad=[];
    for(let n=1;n<80;n++){const got=[];for await(const x of readPlants(new Blob([c]),n))got.push(x);if(JSON.stringify(got)!==want)bad.push(n)}
    return bad;
  },c),[]);
});
test("backup reminder is shown and can be snoozed",async p=>{
  await load(p);ok(await text(p,".due-row.backup"),"missing");
  await p.click(".due-row.backup >> text=Senare");await p.waitForFunction(()=>!document.querySelector(".due-row.backup"));
});
test("corrupt backup files are rejected",async p=>{
  await load(p);
  for(const c of ["inte json","{}",JSON.stringify(seed()).slice(0,-40),'{"plants":[{"id":1}]}',"[]"]){
    await p.evaluate(()=>$("toast").textContent="");
    await p.setInputFiles("#importFile",{name:"x.json",mimeType:"application/json",buffer:Buffer.from(c)});
    await p.waitForFunction(()=>$("toast").textContent!=="");
  }
  eq(await p.evaluate(()=>plants.length),6);
});
test("measurements are exported for Swedish Excel",async p=>{
  const s=seed();s.plants[0].documents[0].note='=SUM(1;2) "citat"\nny rad';s.plants[0].info={plats:"Skåpet"};
  await load(p,s);await p.evaluate(()=>{navigator.canShare=undefined;openBackupDialog()});
  const [d]=await Promise.all([p.waitForEvent("download"),p.click("#exportCsv")]),f=path.join(os.tmpdir(),"vaxt.csv");await d.saveAs(f);
  const t=fs.readFileSync(f,"utf8"),l=t.split("\r\n");
  eq([t.charCodeAt(0),l.length,l[0].slice(1,42)],[65279,5,"Växt;Samling;Plats;Datum;Höjd (cm);Antal "]);
  ok(l[1].startsWith("Albo #1;Monsteror;Skåpet;")&&l[1].endsWith(`"'=SUM(1;2) ""citat""\nny rad"`),l[1]);ok(l[4].includes(";21,5;Ja;"),l[4]);ok(l[0].endsWith("Ny kruka (cm);Anteckning"),l[0]);
});
/* ── Storage ── */
test("version 1 database is migrated",async p=>{
  const s=seed();
  await p.evaluate(async s=>{
    (await openDB()).close();dbConn=null;
    await new Promise((r,j)=>{const q=indexedDB.deleteDatabase(DB_NAME);q.onsuccess=r;q.onerror=j;q.onblocked=j});
    await new Promise((r,j)=>{const q=indexedDB.open(DB_NAME,1);q.onupgradeneeded=()=>q.result.createObjectStore("plants",{keyPath:"id"});
      q.onsuccess=()=>{const t=q.result.transaction("plants","readwrite");s.plants.forEach(x=>t.objectStore("plants").put(x));t.oncomplete=()=>{q.result.close();r()}};q.onerror=j});
  },s);
  await p.reload();await p.waitForFunction(()=>/Växt \d av 5/.test(document.getElementById("app").textContent),null,{polling:5});
  await p.waitForSelector(".tile");
  eq(await p.evaluate(async()=>[(await getAll()).some(x=>(x.photos||[]).some(q=>q.data)),await withTx(FULL,"readonly",t=>t.objectStore(FULL).count()),await withTx(THUMB,"readonly",t=>t.objectStore(THUMB).count())]),[false,15,15]);
  await p.waitForFunction(()=>[...document.querySelectorAll(".tile img")].every(i=>i.src.startsWith("blob:")&&i.naturalWidth>100));
});
test("corrupt data does not stop the app",async p=>{
  await p.evaluate(async()=>{
    const bad=[{id:"b1"},{id:"b2",name:"Utan datum",photos:[{id:"q1",data:"data:image/png;base64,%%%"},null,{date:"igår"}],documents:"x",cutting:{startDate:null},water:{every:"x"},sale:"nej",info:3,parentId:"');alert(1)//"},{id:"b3",name:"Slinga",parentId:"b3",createdAt:"2026-13-45"}];
    await withTx(STORE,"readwrite",t=>{bad.forEach(x=>t.objectStore(STORE).put(x))});
  });
  await p.reload();await p.waitForFunction(()=>plants.length===3);
  for(const v of ["b1","b2","b3","stats","sale","home"]){await p.evaluate(v=>go(v),v);await p.waitForTimeout(30)}
  await p.evaluate(()=>openTree());await p.evaluate(()=>$("treeDialog").close());
  await p.evaluate(()=>{ui.tab="skotsel";go("b2")});await p.click(".ql-btn >> text=Beskuren");await p.waitForSelector(".ql-btn.on");
  eq(await p.evaluate(async()=>(await getAll()).find(x=>x.id==="b2").photos[0].data),"data:image/png;base64,%%%","corrupt image must be left untouched");
});
test("random corrupt values never reach the screen",async p=>{
  const make=require("./fuzz.js")();
  /* The cleanup 1.5 s after startup would delete expired plants from the trash in the middle of a comparison */
  await p.evaluate(()=>{emptyOldTrash=async()=>{}});
  for(let r=0;r<12;r++){
    const batch=make(6);
    await p.evaluate(async ps=>{await withTx(STORE,"readwrite",t=>{t.objectStore(STORE).clear();ps.forEach(x=>t.objectStore(STORE).put(x))});await loadPlants();
      maps=normalizeMaps(["12","🌿",null,5].flatMap(place=>[{place,image:"data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z",ratio:.75,pins:[null,{id:"f1",x:"a"},...plants.map((q,i)=>({id:q.id,x:i/9,y:.4}))]},{place,image:"x"}]))},batch);
    const bad=await p.evaluate(async()=>{
      const out=[],look=w=>{const m=$("app").innerText.match(/.{0,30}(NaN|undefined|Infinity|\[object).{0,30}/);if(m)out.push(w+": "+m[0])};
      for(const g of ["monstera","other"]){activeGroup=g;for(const v of ["home","sale"]){view=v;render();look(v)}view="stats";for(const [t] of PARTS){ui.part=t;render();look("overview "+t)}}
      for(const q of plants){activeGroup=groupOf(q);view=q.id;for(const [t] of PLANT_TABS){ui.tab=t;render();look("plant "+t)}[openInfoDialog,openCuttingDialog,openSaleDialog,openDocumentationDialog,openSplitDialog,openRepotDialog,openAd,openLeftDialog,openGallery,openQuickDialog,adText.bind(null,q)].forEach(f=>{
        f(q.id);
        document.querySelectorAll("dialog[open]").forEach(d=>{
          const all=d.innerText+" "+[...d.querySelectorAll("input,select,textarea")].map(i=>i.value).join(" "),m=all.match(/.{0,30}(NaN|undefined|Infinity|\[object|null).{0,30}/);
          if(m)out.push(d.id+": "+m[0]);
          d.close();
        });
      })}
      let n=0;for await(const x of readPlants((await buildBackup(()=>{})).blob))n++;
      if(n!==(await getAll()).length)out.push("backup is incomplete");
      return out;
    });
    eq(bad,[],"round "+r);
  }
});
test("long words wrap instead of widening the page",async p=>{
  const s=seed(),L="x".repeat(200);
  for(const q of s.plants){q.name=L.slice(0,60);q.info={sort:L.slice(0,60),plats:L.slice(0,40),jord:L.slice(0,80),not:L};for(const x of [...q.photos,...q.documents])x.note=L;if(q.sale)q.sale.note=L}
  await load(p,s);await p.setViewportSize({width:320,height:800});
  for(const v of ["home","sale","stats/plan","stats/vaxt","stats/alla","albo1","thai","del","sold"]){
    await p.evaluate(v=>{ui.part=v.split("/")[1];go(v.split("/")[0]);document.querySelectorAll("#app details").forEach(d=>d.open=true)},v);
    eq(await p.evaluate(()=>document.documentElement.scrollWidth),320,v);
  }
});
test("full storage is reported and the screen shows what is stored",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));await tab(p,"skotsel");
  await p.evaluate(()=>{const o=IDBObjectStore.prototype.put;window._put=o;IDBObjectStore.prototype.put=function(){throw new DOMException("fullt","QuotaExceededError")}});
  await p.click(".ql-btn >> text=Vattnad");
  await p.waitForFunction(()=>/slut på utrymme/.test($("toast").textContent));
  await p.waitForFunction(()=>!document.querySelector(".ql-btn.on"));
  await p.evaluate(()=>{IDBObjectStore.prototype.put=window._put});
  await p.click(".ql-btn >> text=Vattnad");await p.waitForSelector(".ql-btn.on");
});
test("lost database connection is reopened",async p=>{
  await load(p);await p.evaluate(async()=>{(await openDB()).close()});
  await p.evaluate(()=>{ui.tab="skotsel";go("albo1")});await p.click(".ql-btn >> text=Vattnad");await p.waitForSelector(".ql-btn.on");
});
test("a photo that cannot be read at first is read again",async p=>{
  await load(p);
  const r=await p.evaluate(async()=>{
    const a=plants.find(x=>x.id==="albo1"),b=await imageBlob(a.photos[0].id),real=b.arrayBuffer.bind(b);let n=0;
    b.arrayBuffer=()=>++n<3?Promise.reject(new DOMException("The I/O read operation failed.","NotReadableError")):real();
    a.photos.push({id:"again",date:today(),data:b});await put(a);
    return [n,(await imageBlob("again")).size===b.size,a.photos.length];
  });
  eq(r.slice(0,2),[3,true]);
});
test("rapid taps do not lose data",async p=>{
  await load(p);await p.evaluate(async()=>{go("albo1");await Promise.all(["watered","fertilized","repotted","pruned"].map(k=>quickLog("albo1",k)))});
  eq(await p.evaluate(async()=>{const d=(await getAll()).find(x=>x.id==="albo1").documents.filter(x=>x.quick);return [d.length,d[0].watered&&d[0].fertilized&&d[0].repotted&&d[0].pruned]}),[1,true]);
});
test("memory stays bounded when many photos are shown",async p=>{
  const s=seed(),d=s.plants[0].photos[0].data;s.plants[0].photos=[];for(let i=0;i<60;i++)s.plants[0].photos.push({id:"z"+i,date:iso(-i-1),data:d});
  await load(p,s);await p.evaluate(()=>go("albo1"));
  await p.evaluate(async()=>{for(let i=0;i<60;i++){showFrame(i);await photoUrl(mainPhotos(currentPlant())[i].id)}await new Promise(r=>setTimeout(r,300))});
  const n=await p.evaluate(()=>[urls.full.size,urls.thumb.size]);ok(n[0]<=14&&n[1]>=60&&n[1]<=300,"full-size and thumbnail URLs in memory: "+n);
  ok(await p.evaluate(async()=>{const i=$("heroImg");await i.decode();return i.naturalWidth===600}),"full-size image not shown");
});
test("logging care does not rewrite images",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));
  const n=await p.evaluate(async()=>{let n=0;const o=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){if(this.name!=="plants")n++;return o.apply(this,a)};await quickLog("albo1","watered");return n});
  eq(n,0);
});
test("the overview does not write out notes it never shows",async p=>{
  await load(p);
  const n=await p.evaluate(()=>{let n=0;const real=docReadings;docReadings=d=>{n++;return real(d)};PARTS.forEach(x=>{ui.part=x[0];go("stats");render()});const overview=n;ui.tab="om";go("albo1");docReadings=real;return [overview,n>0,/\d\scm/.test(document.querySelector(".events").innerText)]});
  eq(n,[0,true,true]);
});
test("a new day is shown without a reload",async p=>{
  await load(p);await p.evaluate(()=>toggleOpen("due_photo"));
  await p.evaluate(()=>{const o=today;const d=plusDays(o(),3);window.today=today=()=>d;return refreshIfOld()});
  ok((await text(p,"#app")).includes("23 dagar gammal"),"stale day shown");
});
test("the backup time is shown for the right day after midnight",async p=>{
  await p.evaluate(()=>{setLastBackup(new Date(2026,11,24,0,30).toISOString());openBackupDialog()});
  eq(await text(p,"#lastBackupText"),"24 december 2026 kl. 00:30");
  await p.evaluate(()=>{setLastBackup("skräp");updateBackupText()});eq(await text(p,"#lastBackupText"),"Ingen backup gjord ännu");
},{ctx:{timezoneId:"Europe/Stockholm"}});
/* ── Photos ── */
test("a photo can be turned and moved to another plant",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");editPhoto("albo1","a3")});
  const size=id=>p.evaluate(async id=>{const b=await createImageBitmap(await imageBlob(id));return [b.width,b.height]},id);
  eq(await p.$eval("#photoPlant",e=>[e.value,e.options.length,e.querySelectorAll("optgroup").length]),["albo1",6,2]);
  for(let i=1;i<=3;i++){await p.click("#turnPhoto");await p.waitForFunction(i=>turns===i&&!$("turnPhoto").disabled,i)}
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-bild-flytta.png")});
  await p.selectOption("#photoPlant","del");await p.click("#savePhoto");await p.waitForSelector("#toast.action");
  const s=()=>p.evaluate(()=>["albo1","del"].map(id=>plants.find(x=>x.id===id).photos.filter(x=>x.id==="a3").map(x=>[x.date,x.newLeaf,x.note]).flat()));
  eq(await s(),[[],[iso(-128),true,"Första fenestreringen"]]);eq(await size("a3"),[750,600]);
  await p.evaluate(()=>loadPlants());eq((await s())[0],[],"not stored");
  await p.click("#toast button");await p.waitForFunction(()=>plants.find(x=>x.id==="albo1").photos.some(x=>x.id==="a3"));eq((await s())[1],[]);
  await p.evaluate(()=>{render();openPhotoDialog("albo1")});eq(await p.evaluate(()=>[$("turnPhoto").hidden,$("photoPlantRow").hidden]),[true,true]);
  await p.setInputFiles("#photoFile",{name:"a.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p,"2026-03-05")});
  await p.waitForFunction(()=>$("photoDate").value==="2026-03-05");await p.click("#turnPhoto");await p.waitForFunction(()=>turns===1&&!$("turnPhoto").disabled);
  await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);
  const id=await p.evaluate(()=>currentPlant().photos.find(x=>x.date==="2026-03-05").id);eq(await size(id),[400,300]);
});
test("the launch animation runs once and leaves the leaf fully drawn",async p=>{
  await p.waitForFunction(()=>!document.documentElement.classList.contains("intro"));
  eq(await p.$eval(".leafmark path",e=>[getComputedStyle(e).animationName,getComputedStyle(e).strokeDasharray]),["none","none"]);
});
const jpegWithDate=async(p,day)=>{
  const b=Buffer.from(await p.evaluate(async()=>{const c=document.createElement("canvas");c.width=300;c.height=400;const x=c.getContext("2d");x.fillStyle="#2f7a4f";x.fillRect(0,0,300,400);return c.toDataURL("image/jpeg").split(",")[1]}),"base64");
  if(!day)return b;
  const t=Buffer.alloc(64);t.write("MM\0*",0,"latin1");t.writeUInt32BE(8,4);t.writeUInt16BE(1,8);t.writeUInt16BE(0x8769,10);t.writeUInt16BE(4,12);t.writeUInt32BE(1,14);t.writeUInt32BE(26,18);
  t.writeUInt16BE(1,26);t.writeUInt16BE(0x9003,28);t.writeUInt16BE(2,30);t.writeUInt32BE(20,32);t.writeUInt32BE(44,36);t.write(day.replace(/-/g,":")+" 10:11:12",44,"latin1");
  const ex=Buffer.concat([Buffer.from("Exif\0\0","latin1"),t]),h=Buffer.alloc(4);h.writeUInt16BE(0xFFE1,0);h.writeUInt16BE(ex.length+2,2);
  return Buffer.concat([b.subarray(0,2),h,ex,b.subarray(2)]);
};
test("date is read from the photo",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openPhotoDialog("albo1")});
  await p.setInputFiles("#photoFile",{name:"a.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p,"2026-03-04")});
  await p.waitForFunction(()=>$("photoDate").value==="2026-03-04");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-bild.png")});
  await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);
  eq(await p.evaluate(()=>currentPlant().photos.filter(x=>x.date==="2026-03-04").length),1);
});
test("multiple photos get the correct dates",async p=>{
  await load(p);await p.evaluate(()=>{go("del");openPhotoDialog("del")});
  const f=[];for(const d of ["2026-01-02","2026-02-03",null])f.push({name:d+".jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p,d)});
  f.push({name:"trasig.jpg",mimeType:"image/jpeg",buffer:Buffer.from("nej")});
  await p.setInputFiles("#photoFile",f);eq(await text(p,"#savePhoto"),"Lägg till 4 bilder");
  await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);
  ok((await toastText(p)).includes("3 bilder lades till, 1 gick inte"),await toastText(p));
  eq(await p.evaluate(()=>mainPhotos(currentPlant()).map(x=>x.date)),["2026-01-02","2026-02-03",iso(-90),iso(-50),iso(-20),iso(0)]);
  /* The same photos again are left out, and a single one is pointed out */
  await p.evaluate(()=>openPhotoDialog("del"));await p.setInputFiles("#photoFile",[f[0],{name:"ny.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p,"2026-04-05")},f[1]]);await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);eq(await toastText(p),"1 bild lades till, 2 fanns redan");
  await p.evaluate(()=>openPhotoDialog("albo1"));await p.setInputFiles("#photoFile",f[0]);await p.waitForFunction(()=>/Den finns redan på Deliciosa\.$/.test($("photoHint").textContent));await p.evaluate(()=>{$("photoDialog").close()});
});
test("photos from the phone are sorted in by tapping the plant they show",async p=>{
  await load(p);const jpg=async(name,d)=>({name,mimeType:"image/jpeg",buffer:await jpegWithDate(p,d)}),count=()=>text(p,"#sortCount"),tap=n=>p.click(`#sortPlants button:has(b:text-is("${n}"))`);
  const files=[await jpg("a.jpg","2026-01-02"),await jpg("b.jpg","2026-02-03"),await jpg("c.jpg",null),{name:"d.jpg",mimeType:"image/jpeg",buffer:Buffer.from("nej")},await jpg("e.jpg","2026-03-04")];
  await p.evaluate(()=>{ui.part="alla";go("stats")});const [chooser]=await Promise.all([p.waitForEvent("filechooser"),p.click("#latestPhotos >> text=Sortera in bilder")]);await chooser.setFiles(files);await still(p,"sortDialog");
  eq([await count(),await p.isDisabled("#sortBack")],["Bild 1 av 5",true]);await p.waitForFunction(()=>$("sortDate").value==="2026-01-02");
  /* A double tap counts once */
  const spot=await p.locator('#sortPlants button:has(b:text-is("Deliciosa"))').boundingBox();await p.waitForFunction(()=>!$("sortPlants").inert);await p.mouse.dblclick(spot.x+30,spot.y+30);eq(await count(),"Bild 2 av 5");await tap("Albo #1");eq(await p.$$eval("#sortPlants i",e=>e.map(x=>x.parentElement.querySelector("b").textContent+x.textContent).sort()),["Albo #11","Deliciosa1"]);
  /* The wrong plant: back one step, and the photo is taken away again */
  await p.click("#sortBack");eq(await count(),"Bild 2 av 5");eq(await p.$$eval("#sortPlants i",e=>e.length),1);await tap("Thai Constellation");
  await p.waitForFunction(()=>/saknar datum/.test($("sortNote").textContent));await p.fill("#sortDate","2026-02-10");await tap("Deliciosa");await tap("Deliciosa");await shot(p,"sortera");await p.click("#sortSkip");
  await p.waitForFunction(()=>$("roundDialog").open);eq(await p.$$eval(".round-row b",e=>e.map(x=>x.textContent)),["Deliciosa","Thai Constellation","Deliciosa"]);ok(/^1 bild gick inte att läsa/.test(await toastText(p)),await toastText(p));
  await p.check(".round-row >> nth=2 >> input");await p.click("#roundDone");await p.waitForFunction(()=>plantById("del").photos.some(x=>x.newLeaf&&x.date==="2026-02-10"));
  eq(await p.evaluate(async()=>{await saveChain;const a=await getAll(),on=id=>a.find(x=>x.id===id).photos.filter(x=>/^2026-0[123]/.test(x.date)).map(x=>x.date),keys=await withTx(FULL,"readonly",tx=>tx.objectStore(FULL).getAllKeys());return [on("del"),on("thai"),on("albo1"),keys.filter(k=>!a.some(q=>imageIds(q).includes(k)))]}),[["2026-01-02","2026-02-10"],["2026-02-03"],[],[]]);
  /* The same photo again is recognised. Closing half way asks first, and keeps what has been sorted. */
  await p.setInputFiles("#sortFiles",[files[0],files[4],files[1]]);await p.waitForFunction(()=>$("sortNote").textContent==="Bilden finns redan på Deliciosa.");await p.click("#sortSkip");await p.waitForFunction(()=>$("sortDate").value==="2026-03-04");eq(await text(p,"#sortNote"),"");
  await tap("Ny växt");await p.fill("#askInput","Gloriosum");await p.click("#askOk");await p.waitForFunction(()=>$("sortCount").textContent==="Bild 3 av 3");await p.click("#sortDone");await p.waitForFunction(()=>$("askDialog").open);ok(/1 bild är kvar/.test(await text(p,"#askDialog")));await p.click("#askCancel");eq([await count(),await p.evaluate(()=>$("sortDialog").open)],["Bild 3 av 3",true]);await p.waitForTimeout(400);   /* not a double tap */
  await p.click("#sortDone");await p.click("#askOk");await p.waitForFunction(()=>$("roundDialog").open);eq(await p.$$eval(".round-row b",e=>e.map(x=>x.textContent)),["Gloriosum"]);
});
test("a large and detailed photo is recognised once it has been stored, and a similar one is not",async p=>{
  await load(p);eq(await p.evaluate(async()=>{
    const big=(seed,shift=0)=>{let q=seed*7919+1;const R=()=>{q=(q*1103515245+12345)&0x7fffffff;return q/0x7fffffff},c=document.createElement("canvas"),x=c.getContext("2d");c.width=2400;c.height=3200;x.fillStyle="#cbc4b8";x.fillRect(0,0,2400,3200);
      for(let i=0;i<700;i++){x.fillStyle=`hsl(${90+R()*60} ${30+R()*40}% ${15+R()*50}%)`;x.beginPath();x.ellipse(R()*2400+shift,R()*3200,24+R()*200,16+R()*130,R()*3,0,7);x.fill()}return c};
    const file=c=>new Promise(r=>c.toBlob(r,"image/jpeg",.92)),one=await file(big(1)),x=plantById("del"),day=plusDays(today(),-7);x.photos.push({id:"stor",date:day,data:await resizeImage(one)});await put(x);
    const found=async b=>{const hit=await alreadyIn(await loadImage(URL.createObjectURL(b)),day);return hit&&hit.id};return [await found(one),await found(await file(big(1,120))),await found(await file(big(2)))]}),["del",null,null]);
});
test("a photo of a new leaf is announced with its number",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));const n=await p.evaluate(()=>mainPhotos(currentPlant()).filter(x=>x.newLeaf).length);
  await p.evaluate(()=>openPhotoDialog("albo1"));await p.setInputFiles("#photoFile",{name:"a.png",mimeType:"image/png",buffer:fs.readFileSync(path.join(ROOT,"ikoner/ikon-192.png"))});
  await p.check("#newLeaf");await p.click("#savePhoto");await p.waitForFunction(()=>$("toast").classList.contains("leaf"));
  eq(await text(p,"#toast"),`Nytt blad! Nummer ${n+1} på Albo #1`);eq(await p.$$eval("#toast .leafmark",e=>e.length),1);
  if(SHOTS){await p.waitForTimeout(1600);await p.screenshot({path:path.join(SHOTS,"nytt-blad.png")})}
  await p.evaluate(()=>editSelected());await p.click("#savePhoto");await p.waitForFunction(()=>$("toast").textContent==="Bilden uppdaterades");
});
test("all photos: open one, move several, delete several and undo",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));const n=await p.evaluate(()=>currentPlant().photos.length),to=await p.evaluate(()=>plants.find(x=>x.id==="del").photos.length);
  await p.click(".lineage >> text=Alla "+n+" bilder");eq(await p.locator(".gal button").count(),n);
  if(SHOTS){await p.waitForTimeout(400);await p.screenshot({path:path.join(SHOTS,"alla-bilder.png")})}
  const dates=await p.evaluate(()=>[...document.querySelectorAll(".gal button")].map(b=>currentPlant().photos.find(x=>x.id===b.dataset.id).date));eq(dates,dates.slice().sort().reverse());
  const third=await p.locator(".gal button").nth(2).getAttribute("data-id");await p.locator(".gal button").nth(2).click();
  eq(await p.evaluate(()=>[$("galleryDialog").open,$("lightbox").classList.contains("show"),lightboxPhotoId]),[false,true,third]);await p.evaluate(()=>closeLightbox());
  const choose=async()=>{await p.evaluate(()=>openGallery("albo1"));await p.click("#galleryPick");ok(await p.evaluate(()=>$("galleryDelete").disabled),"nothing chosen yet");for(const i of [0,1,3])await p.locator(".gal button").nth(i).click();await p.locator(".gal button").nth(3).click();eq(await text(p,"#galleryDelete"),"Ta bort 2")};
  await choose();const ids=await p.evaluate(()=>[...gallerySel]);await p.selectOption("#galleryMove","del");await p.waitForFunction(()=>/2 bilder flyttades/.test($("toast").textContent));
  const counts=()=>p.evaluate(()=>["albo1","del"].map(i=>plants.find(x=>x.id===i).photos.length));eq(await counts(),[n-2,to+2]);
  await p.click("#toast button");await p.waitForFunction(()=>/är tillbaka/.test($("toast").textContent));eq(await counts(),[n,to]);
  await choose();await p.click("#galleryDelete");await p.waitForFunction(()=>/2 bilder togs bort/.test($("toast").textContent));eq(await counts(),[n-2,to]);
  eq(await p.evaluate(async ids=>Promise.all(ids.map(async i=>!!(await imageBlob(i)))),ids),[false,false],"the image data is gone too");
  await p.click("#toast button");await p.waitForFunction(()=>/är tillbaka/.test($("toast").textContent));eq(await counts(),[n,to]);
  eq(await p.evaluate(async ids=>Promise.all(ids.map(async i=>!!(await imageBlob(i)))),ids),[true,true]);
});
test("replace and delete a photo",async p=>{
  await load(p);await p.evaluate(()=>go("del"));await p.click(".frame-meta .link-btn");
  await p.setInputFiles("#photoFile",{name:"b.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p)});
  await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);
  eq(await p.evaluate(async()=>(await imageBlob("e3")).type),"image/jpeg");
  await p.click(".frame-meta .link-btn");await p.click("#deletePhotoBtn");await p.click("#deletePhotoBtn");
  await p.waitForFunction(()=>!$("photoDialog").open);
  eq(await p.evaluate(async()=>[currentPlant().photos.length,await imageBlob("e3")]),[2,null]);
  await p.evaluate(()=>openPhotoDialog("del"));eq(await p.evaluate(()=>$("deletePhotoBtn").style.background),"");
});
test("damaged leaf photo is saved, shown and deleted",async p=>{
  await load(p);await p.evaluate(()=>{ui.tab="skotsel";go("del");openDocumentationDialog("del")});
  await p.setInputFiles("#docFileInput",{name:"b.jpg",mimeType:"image/jpeg",buffer:await jpegWithDate(p)});
  await p.click("#saveDocumentation");await p.waitForSelector(".dmg-thumb");
  await p.click(".dmg-thumb");await p.waitForFunction(()=>$("lightboxImg").naturalWidth===300);await p.click(".lightbox-close");
  await p.click(".log-item >> text=Ändra");await p.click("#docDelete");await p.waitForFunction(()=>!document.querySelector(".dmg-thumb"));
  eq(await p.evaluate(()=>withTx(FULL,"readonly",t=>t.objectStore(FULL).count())),15);
});
test("image viewer: browse, zoom and close",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));await p.click("#heroImg");
  await p.waitForFunction(()=>$("lightboxImg").naturalWidth>100);
  const d=await text(p,"#lightboxDate");await p.keyboard.press("ArrowLeft");ok(d!==await text(p,"#lightboxDate"),"did not move to another photo");
  await p.waitForFunction(()=>$("lightboxImg").src.startsWith("blob:"));
  const b=await p.locator("#lightboxImg").boundingBox(),x=b.x+b.width/3,y=b.y+b.height/3;
  await p.mouse.dblclick(x,y);eq(await p.evaluate(()=>lbZoom.s),2.5);
  const now=await text(p,"#lightboxDate");
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-120,y,{steps:4});await p.mouse.up();
  eq(await text(p,"#lightboxDate"),now,"must not change photo while zoomed in");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"zoom.png")});
  await p.mouse.dblclick(x,y);eq(await p.evaluate(()=>lbZoom.s),1);
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+120,y,{steps:4});await p.mouse.up();
  ok(await text(p,"#lightboxDate")!==now,"swipe must change photo");
  await p.evaluate(()=>{resetZoom();lbZoom.lastTap=-1e9;$("lightboxImg").addEventListener("pointerup",()=>{const t=performance.now();while(performance.now()-t<400);},{once:true})});
  await p.waitForTimeout(400);await p.mouse.dblclick(x,y);await p.waitForFunction(()=>lbZoom.s===2.5);
  await p.keyboard.press("Escape");eq(await p.evaluate(()=>$("lightbox").classList.contains("show")),false);
});
test("the photo in the viewer follows the finger, and pulling down closes it",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));await p.click("#heroImg");await p.waitForFunction(()=>$("lightboxImg").naturalWidth>100);
  const state=()=>p.evaluate(()=>[lightboxPhotoId,document.querySelectorAll(".lb-side").length,$("lightboxImg").style.transform,$("lightbox").classList.contains("show")]);
  const [last]=await state(),drag=async(dx,dy)=>{await p.mouse.move(200,300);await p.mouse.down();await p.mouse.move(200+dx/2,300+dy/2,{steps:3});await p.mouse.move(200+dx,300+dy,{steps:3})};
  const calm=()=>p.waitForFunction(()=>!lbDrag.settle&&!document.querySelector(".lb-side"));
  await drag(90,0);const mid=await state();eq(mid.slice(1,3),[1,"translateX(90px)"],"the next photo must be beside the current one");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"drag.png")});
  await p.mouse.up();const [previous]=await state();ok(previous!==last,"the photo must change as soon as the finger is lifted");
  await calm();eq(await p.evaluate(()=>$("lightboxImg").dataset.pid),previous);eq((await state()).slice(1,3),[0,""]);
  await drag(30,0);await p.mouse.up();await calm();eq((await state())[0],previous,"a short pull must not change photo");
  await drag(-90,0);await p.mouse.up();eq((await state())[0],last);await drag(-120,0);eq((await state())[1],0,"there is no photo after the last one");
  ok(/translateX\(-3\d/.test((await state())[2]),"the photo must resist at the end");await p.mouse.up();await calm();eq((await state())[0],last);
  await drag(0,60);ok((await state())[2].includes("translateY(60px)"));await p.mouse.up();await calm();eq((await state()).slice(2),["",true],"a short pull down must not close");
  await drag(0,140);await p.mouse.up();eq((await state())[3],false,"pulling down must close the viewer");
  eq(await p.evaluate(()=>$("lightbox").style.getPropertyValue("--dim")),"");
});
test("swiping on the large photo moves along the timeline without opening the viewer",async p=>{
  await load(p);await p.evaluate(()=>go("albo1"));const at=()=>p.evaluate(()=>[$("scrubRange").value,$("lightbox").classList.contains("show")]),b=await p.locator("#heroImg").boundingBox();
  ok(b.x===0&&b.y===0,"the photo must fill the top of the page");
  const swipe=async dx=>{await p.mouse.move(200,150);await p.mouse.down();await p.mouse.move(200+dx,155,{steps:4});await p.mouse.up()};
  const last=(await at())[0];await swipe(110);eq(await at(),[String(last-1),false]);await swipe(-110);eq(await at(),[last,false]);await swipe(-110);eq(await at(),[last,false],"there is nothing after the last photo");
  await swipe(12);eq((await at())[1],true,"a tap must open the viewer");
});
test("two-finger pinch, including outside the image",async(p,c)=>{
  await load(p);await p.evaluate(()=>go("albo1"));await p.evaluate(()=>openHeroLightbox());await p.waitForFunction(()=>$("lightboxImg").naturalWidth>100);
  const cdp=await c.newCDPSession(p),t=(type,pts)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:pts.map((q,id)=>({x:q[0],y:q[1],id}))});
  await t("touchStart",[[195,400]]);await t("touchStart",[[195,400],[195,120]]);
  for(let i=1;i<=6;i++)await t("touchMove",[[195,400+i*10],[195,120-i*12]]);
  await t("touchEnd",[]);
  const s=await p.evaluate(()=>[lbZoom.s,lbZoom.pts.size,$("lightbox").classList.contains("show")]);
  ok(s[0]>1.3&&s[0]<1.7,"zoom "+s[0]);eq(s.slice(1),[0,true]);
  await p.touchscreen.tap(195,60);await p.waitForTimeout(50);eq(await p.evaluate(()=>$("lightbox").classList.contains("show")),false,"tap outside must close the viewer");
},{touch:true,chromium:"synthetic touch events"});
test("playback runs to the last photo",async p=>{
  await load(p);await p.evaluate(()=>go("del"));await p.click("#playBtn");
  await p.waitForFunction(()=>!ui.playTimer,null,{timeout:6000});eq(await text(p,"#heroDay"),"Dag 70");
});
/* ── Camera ── */
const live=p=>p.waitForFunction(()=>$("camVideo").videoWidth>0&&$("camBox").classList.contains("live"));
test("camera with ghost takes a photo",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openPhotoDialog("albo1")});await p.click("#openCameraBtn");await live(p);
  eq(await p.evaluate(()=>[$("camName").textContent,$("camSkip").hidden,$("camGhost").style.display,$("camGrid").hidden]),["Albo #1",true,"block",true]);
  await p.click("#camShutter");await p.waitForFunction(()=>!$("cameraDialog").open&&$("preview").naturalWidth>0);
  await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);
  eq(await p.evaluate(()=>[currentPlant().photos.length,camStream]),[8,null]);
},{camera:true});
test("photo round: shoot, skip, mark a new leaf and remove a bad shot",async p=>{
  const s=seed();s.plants[1].photos=[];s.plants[1].createdAt=iso(-30);
  await load(p,s);await p.click(".due-row >> text=Fotorunda");await live(p);
  const name=()=>text(p,"#camName"),step=async()=>(await text(p,"#camRefText")).split(".")[0];
  eq([await name(),await step(),await text(p,"#camClose")],["Thai Constellation","1 av 3","Avbryt"]);
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"runda.png")});
  await p.dblclick("#camShutter");await p.waitForFunction(()=>/Deliciosa/.test($("camName").textContent));await p.waitForTimeout(300);eq([await text(p,"#camClose"),await name()],["Klar","Deliciosa"],"a double tap takes one photo");
  await p.click("#camSkip");eq(await name(),"Albo #1");
  await p.click("#camShutter");await p.waitForFunction(()=>$("roundDialog").open);
  eq(await p.$$eval(".round-row b",e=>e.map(x=>x.textContent)),["Thai Constellation","Albo #1"]);
  await p.waitForFunction(()=>[...document.querySelectorAll(".round-row img")].every(i=>i.naturalWidth>50));
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"runda-klar.png")});
  await p.check(".round-row >> nth=1 >> input");await p.click(".round-row >> nth=0 >> .round-drop");await p.waitForFunction(()=>$("roundList").children.length===1);
  await p.click("#roundDone");await p.waitForFunction(()=>plants.find(x=>x.id==="albo1").photos.some(x=>x.newLeaf&&x.date===today()));
  eq(await p.evaluate(async()=>{await saveChain;const a=await getAll(),by=id=>a.find(x=>x.id===id);return [by("thai").photos.length,by("albo1").photos.length,by("del").photos.length,camStream]}),[0,8,3,null]);
},{camera:true});
test("chosen plants can be photographed one after the other",async p=>{
  await load(p);await p.evaluate(()=>openBulkDialog());eq(await p.evaluate(()=>$("bulkPhotos").hidden),true);
  await still(p,"bulkDialog");const names=await p.$$eval("#bulkList label",e=>e.slice(0,2).map(x=>x.textContent.trim()));
  for(const i of [1,0])await p.locator("#bulkList input").nth(i).check({force:true});eq(await text(p,"#bulkPhotos"),"Fotografera 2 växter");
  await p.click("#bulkPhotos");await live(p);eq([await text(p,"#camName"),(await text(p,"#camRefText")).slice(0,6)],[names[0],"1 av 2"]);
  await p.click("#camShutter");await p.waitForFunction(n=>$("camName").textContent===n,names[1]);await p.click("#camShutter");await p.waitForFunction(()=>$("roundDialog").open);
  eq(await p.$$eval(".round-row b",e=>e.map(x=>x.textContent)),names);
},{camera:true});
test("cancelling a photo round keeps the shots already taken",async p=>{
  await load(p);await p.click(".due-row >> text=Fotorunda");await live(p);
  await p.click("#camShutter");await p.waitForFunction(()=>/2 av 2/.test($("camRefText").textContent));await p.click("#camClose");
  await p.waitForFunction(()=>$("roundDialog").open);await p.click("#roundDone");
  eq(await p.evaluate(()=>[plants.find(x=>x.id==="del").photos.length,plants.find(x=>x.id==="albo1").photos.length,round]),[4,7,null]);
},{camera:true});
test("the camera shows lamp and zoom only when the phone has them, and remembers the ghost",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openPhotoDialog("albo1")});
  await p.evaluate(()=>{window.asked=[];window.caps={};MediaStreamTrack.prototype.getCapabilities=()=>window.caps;MediaStreamTrack.prototype.applyConstraints=async c=>{asked.push(c.advanced[0])}});
  const shown=()=>p.evaluate(()=>[!$("camTorch").hidden,!$("camZoom").hidden]);
  await p.click("#openCameraBtn");await live(p);eq(await shown(),[false,false]);await p.click("#camClose");
  await p.evaluate(()=>{caps={torch:true,zoom:{min:1,max:2.5}}});await p.click("#openCameraBtn");await live(p);eq(await shown(),[true,true]);
  await p.click("#camTorch");await p.click("#camZoom");await p.click("#camZoom");eq(await p.evaluate(()=>asked),[{torch:true},{zoom:2},{zoom:1}]);
  await p.click("#camGhostBtn");eq(await p.evaluate(()=>[$("camGhost").style.opacity,$("camGrid").hidden,$("camGhostBtn").getAttribute("aria-pressed")]),["0",false,"false"]);
  await p.fill("#camOpacity","60");await p.evaluate(()=>$("camOpacity").dispatchEvent(new Event("change")));eq(await p.evaluate(()=>$("camGhost").style.opacity),"0.6","moving the slider turns the ghost on");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"kamera.png")});
  await p.click("#camClose");await p.click("#openCameraBtn");await live(p);eq(await p.inputValue("#camOpacity"),"60");
},{camera:true});
/* ── Film ── */
test("timeline film",async p=>{
  await load(p);await p.evaluate(()=>{go("del");openFilmDialog("del")});
  if(!await p.evaluate(()=>filmMime())){ok((await toastText(p)).includes("kan inte spela in film"),"no message without recording support");return}
  await p.selectOption("#filmSpeed","450");await p.click("#filmMake");
  await p.waitForSelector("#filmSave:visible",{timeout:30000});
  ok(await p.evaluate(()=>film.blob.size>5000),"empty film");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"dialog-film.png")});
  await p.click("#filmClose");await p.waitForFunction(()=>film===null);
});
/* A room with furniture, a pot and leaves, drawn from a seed. extra adds a leaf and lets the others move a little. */
const ROOM=`window.room=(n,extra)=>{let q=n*977+5;const R=()=>{q=(q*1103515245+12345)&0x7fffffff;return q/0x7fffffff},J=()=>extra?(R()-.5)*14:0,W=600,H=800,cv=document.createElement("canvas"),c=cv.getContext("2d");
  cv.width=W;cv.height=H;c.fillStyle="#cfc7b8";c.fillRect(0,0,W,H);for(let k=0;k<10;k++){c.fillStyle="hsl("+R()*360+" 30% "+(30+R()*50)+"%)";c.fillRect(R()*W,R()*H*.7,30+R()*110,40+R()*170)}
  c.fillStyle="#8a6b4d";c.fillRect(0,H*.82,W,H*.18);c.fillStyle="#7a4a35";c.fillRect(240,600,130,125);
  for(let k=0;k<6+(extra?1:0);k++){const a=-Math.PI*(.08+.84*k/6),l=170+(k*53)%160,x=305+Math.cos(a)*l+J(),y=600+Math.sin(a)*l+J();c.fillStyle="hsl(125 40% "+(22+k*3)+"%)";c.beginPath();c.ellipse(x,y,70,55,a,0,7);c.fill()}
  return cv}`;
test("a moved, zoomed and turned photo is fitted automatically, and a different one is refused",async p=>{
  await p.evaluate(ROOM);
  const r=await p.evaluate(()=>{
    const out=[],at=(t,[x,y])=>[t.x+t.z*(x*Math.cos(t.r)-y*Math.sin(t.r)),t.y+t.z*(x*Math.sin(t.r)+y*Math.cos(t.r))];
    for(const [n,t0] of [[1,{z:1.15,r:.07,x:.06,y:-.05}],[2,{z:1.3,r:-.09,x:-.08,y:.04}],[3,{z:1,r:0,x:.09,y:0}]]){
      const now=room(n,true),shot=document.createElement("canvas");shot.width=600;shot.height=800;const c=shot.getContext("2d");drawFit(c,600,800,now,t0);
      c.fillStyle="rgba(255,220,150,.25)";c.fillRect(0,0,600,800);   /* evening light */
      const t=matchPhotos(room(n,false),shot);
      out.push(t?Math.max(...[[-.5,-.66],[.5,-.66],[-.5,.66],[.5,.66]].map(q=>{const e=at(t,at(t0,q));return Math.hypot(e[0]-q[0],e[1]-q[1])})):"none");
    }
    /* Another place: other furniture, upside down */
    const other=document.createElement("canvas"),c=other.getContext("2d");other.width=600;other.height=800;c.translate(600,800);c.rotate(Math.PI);c.drawImage(room(8,false),0,0);
    return [out,matchPhotos(room(1,false),other)];
  });
  ok(r[0].every(x=>x<.025),"off by: "+r[0]);eq(r[1],null,"different rooms");
});
test("a photo is fitted by hand and saved in the shape of the previous one",async p=>{
  await load(p);await p.evaluate(ROOM);
  await p.evaluate(async()=>{const x=plants.find(q=>q.id==="del"),cv=document.createElement("canvas");cv.width=900;cv.height=500;cv.getContext("2d").drawImage(room(4),0,0,900,500);x.photos=[{id:"r1",date:plusDays(today(),-30),data:room(4).toDataURL("image/jpeg")},{id:"r2",date:plusDays(today(),-2),data:cv.toDataURL("image/jpeg")}];await put(x);go("del");editPhoto("del","r2")});
  await p.click("#fitPhoto");await p.waitForSelector("#fitDialog[open]");eq(await text(p,"#fitName"),"Deliciosa");
  const b=await p.locator("#fitCanvas").boundingBox();ok(Math.abs(b.width/b.height-.75)<.01,"the frame has the shape of the previous photo");
  const t=()=>p.evaluate(()=>({...fit.t}));
  await p.mouse.move(b.x+100,b.y+100);await p.mouse.down();await p.mouse.move(b.x+130,b.y+90,{steps:4});await p.mouse.up();
  let now=await t();ok(Math.abs(now.x-30/b.width)<.004&&Math.abs(now.y+10/b.width)<.004&&now.z===1,"drag: "+JSON.stringify(now));
  /* Two fingers: the spots under them stay under them */
  await p.evaluate(([x,y])=>{const f=(n,id,a,c)=>$("fitCanvas").dispatchEvent(new PointerEvent(n,{pointerId:id,clientX:a,clientY:c,bubbles:true}));$("fitCanvas").setPointerCapture=()=>{};
    f("pointerdown",11,x+100,y+200);f("pointerdown",12,x+200,y+200);f("pointermove",12,x+300,y+200);f("pointerup",11,x+100,y+200);f("pointerup",12,x+300,y+200)},[b.x,b.y]);
  const z=await t();ok(Math.abs(z.z-2)<.01&&Math.abs(z.r)<.01,"pinch: "+JSON.stringify(z));
  ok(Math.abs((z.x*b.width+b.width/2-100)-2*(now.x*b.width+b.width/2-100))<1,"the spot under the still finger stays");
  await p.fill("#fitTurn","10");ok(Math.abs((await t()).r-.1745)<.001);await p.click("#fitReset");eq(await t(),{z:1,r:0,x:0,y:0});
  await p.focus("#fitCanvas");await p.keyboard.press("ArrowRight");await p.keyboard.press("+");now=await t();ok(now.x>0&&now.z>1,"keys");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"passa-in.png")});
  await p.click("#fitSave");await p.waitForFunction(()=>!$("fitDialog").open&&selectedFile);await p.click("#savePhoto");await p.waitForFunction(()=>!$("photoDialog").open);
  const size=await p.evaluate(async()=>{await saveChain;const i=await loadImage(URL.createObjectURL(await imageBlob("r2")));return [i.naturalWidth/i.naturalHeight,currentPlant().photos.length]});ok(Math.abs(size[0]-.75)<.01&&size[1]===2,"saved: "+size);
  /* The first photo of a plant is compared with the one after it, and a single photo has nothing to be compared with */
  await p.evaluate(()=>editPhoto("del","r1"));eq(await p.evaluate(()=>[$("fitPhoto").hidden,photoBefore($("photoDate").value).id]),[false,"r2"]);
  await p.evaluate(async()=>{$("photoDialog").close();const x=currentPlant();x.photos=x.photos.slice(0,1);await put(x);editPhoto("del",x.photos[0].id)});eq(await p.evaluate(()=>$("fitPhoto").hidden),true);
});
test("the camera says how to move to repeat the previous photo",async p=>{
  await load(p);await p.evaluate(ROOM);
  await p.evaluate(async()=>{
    const x=plants.find(q=>q.id==="albo1");x.photos=[{id:"v1",date:plusDays(today(),-20),data:room(3).toDataURL("image/jpeg")}];await put(x);
    /* The camera is a picture of the room that can be moved */
    window.realFrame=liveFrame;
    window.pose={...FIT_START};window.scene=room(3,true);
    /* The picture is handed over directly, since WebKit without a screen does not always deliver new frames */
    liveFrame=()=>{const cv=document.createElement("canvas");cv.width=99;cv.height=132;drawFit(cv.getContext("2d"),99,132,scene,pose);return cv};
    go("albo1");openPhotoDialog("albo1");
  });
  eq(await p.evaluate(()=>{const cv=realFrame();return cv}),null,"no picture before the camera has started");
  /* Nothing is said until it has been turned on in the settings */
  await p.click("#openCameraBtn");await live(p);await p.waitForTimeout(900);eq(await p.evaluate(()=>[aim,$("camHint").hidden]),[null,true]);await p.click("#camClose");await p.waitForFunction(()=>!camStream);
  await p.evaluate(()=>{$("photoDialog").close();openBackupDialog()});eq(await p.isChecked("#aimToggle"),false);await p.check("#aimToggle");await p.evaluate(()=>{$("backupDialog").close();openBackupDialog()});eq(await p.isChecked("#aimToggle"),true);await p.evaluate(()=>{$("backupDialog").close();openPhotoDialog("albo1")});
  await p.click("#openCameraBtn");await live(p);eq(await p.evaluate(()=>{const cv=realFrame(),v=$("camVideo");return Math.abs(cv.width/cv.height-v.videoWidth/v.videoHeight)<.02}),true);
  const says=(t,pose)=>p.evaluate(v=>{window.pose=v},pose).then(()=>p.waitForFunction(t=>!$("camHint").hidden&&$("camHint").textContent===t,t,{timeout:15000})).catch(async()=>ok(false,`expected ${t}, got ${await text(p,"#camHint")}`));
  await says("Rätt läge",{z:1,r:0,x:0,y:0});eq(await p.evaluate(()=>$("camBox").classList.contains("right")),true);
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"sikte.png")});
  await says("Backa lite",{z:1.2,r:0,x:0,y:0});await says("Rikta åt höger",{z:1,r:0,x:.12,y:0});await says("Rikta nedåt",{z:1,r:0,x:0,y:.12});await says("Luta åt vänster",{z:1,r:-.13,x:0,y:0});
  await p.evaluate(()=>{const c=document.createElement("canvas");c.width=600;c.height=800;const x=c.getContext("2d");x.fillStyle="#889";x.fillRect(0,0,600,800);x.fillStyle="#334";x.fillRect(30,60,90,300);scene=c;pose={...FIT_START}});
  await p.waitForFunction(()=>$("camHint").hidden,null,{timeout:15000});   /* somewhere else: say nothing */
  await p.click("#camClose");await p.waitForFunction(()=>!aim&&!camStream);
},{camera:true});
test("the timeline can keep the plant in place, and only new photos are placed again",async p=>{
  await load(p);await p.evaluate(ROOM);
  await p.evaluate(async()=>{const x=plants.find(q=>q.id==="del"),shot=t=>{const cv=document.createElement("canvas");cv.width=600;cv.height=800;drawFit(cv.getContext("2d"),600,800,room(5),t);return cv.toDataURL("image/jpeg")};window.shot=shot;
    x.photos=[FIT_START,{z:1.12,r:.05,x:.05,y:0}].map((t,i)=>({id:"s"+i,date:plusDays(today(),i-9),data:shot(t)}));await put(x);go("del")});
  eq(await p.evaluate(()=>$("heroImg").style.transform),"");await p.click("#steadyBtn");await p.waitForFunction(()=>/Klart\. Växten står stilla på 2 av 2/.test($("toast").textContent),null,{timeout:20000});
  /* The same spot of the room is in the same place of the box in both photos */
  const spots=()=>p.evaluate(async()=>{const box=$("hero").getBoundingClientRect(),W=$("hero").clientWidth,H=$("hero").clientHeight,m=fitsInBox(validFits(currentPlant()),W,H),wide=Math.max(W,H*.75);
    const made=[FIT_START,{z:1.12,r:.05,x:.05,y:0}],ap=(t,[x,y])=>[t.x+t.z*(x*Math.cos(t.r)-y*Math.sin(t.r)),t.y+t.z*(x*Math.sin(t.r)+y*Math.cos(t.r))];
    return [[.2,.3],[-.3,-.2]].map(q=>["s0","s1"].map((id,i)=>{const t=m.get(id),[x,y]=ap(made[i],q),v=ap({z:t.z,r:t.r,x:t.x*W/wide,y:t.y*W/wide},[x,y]);return v}))});
  for(const [a,b] of await spots())ok(Math.hypot(a[0]-b[0],a[1]-b[1])<.02,`${a} / ${b}`);
  const first=await p.evaluate(()=>{showFrame(0);return $("heroImg").style.transform}),second=await p.evaluate(()=>{showFrame(1);return $("heroImg").style.transform});ok(first&&second&&first!==second,`${first} / ${second}`);
  /* A new photo: the earlier ones keep their places. The choice is remembered. */
  const n=await p.evaluate(async()=>{const real=matchPhotos;let n=0;matchPhotos=(...a)=>{n++;return real(...a)};const x=currentPlant();x.photos.push({id:"s2",date:today(),data:shot({z:1.05,r:-.04,x:-.06,y:.03})});await put(x);render();for(let i=0;i<200&&!validFits(x).complete;i++)await new Promise(r=>setTimeout(r,50));matchPhotos=real;return n});eq(n,1);
  eq(await p.evaluate(async()=>{fitStore=null;await loadFits();return [validFits(currentPlant()).list.length,lsGet(STEADY_KEY)]}),[3,"1"],"stored");
  await p.evaluate(()=>forgetFit("del","s1"));await p.waitForFunction(()=>validFits(currentPlant()).list.length===1);
  /* The comparison and the shared pictures use the same places */
  const pair=()=>p.evaluate(()=>[$("cmpA").style.transform,$("cmpB").style.transform]);
  await p.evaluate(async()=>{const x=currentPlant();x.photos.pop();await put(x);await makeFits(x);render()});await p.click("#cmpFold summary");await p.waitForFunction(()=>$("cmpA").style.transform);
  const [a,b]=await pair();ok(a!==b,`${a} / ${b}`);await shot(p,"stilla-jamfor");
  const differ=()=>p.evaluate(async()=>{const i=await loadImage(URL.createObjectURL(await pairImage(currentPlant(),...mainPhotos(currentPlant())))),cv=document.createElement("canvas");cv.width=i.width;cv.height=i.height;const c=cv.getContext("2d");c.drawImage(i,0,0);
    const d=[80,625].map(x=>c.getImageData(x,80,380,400).data);let sum=0;for(let k=0;k<d[0].length;k+=4)sum+=Math.abs(d[0][k]-d[1][k]);return sum/(d[0].length/4)});
  const steady=await differ();await p.click("#steadyBtn");eq(await p.evaluate(()=>$("heroImg").style.transform),"");eq(await pair(),["",""]);
  const loose=await differ();ok(steady<loose*.6,`the photos differ by ${steady} when steady and ${loose} otherwise`);
});
test("camera and fitting fit the screen, upright, sideways and on a tablet",async p=>{
  await load(p);
  await p.evaluate(()=>{const cv=document.createElement("canvas"),c=cv.getContext("2d");cv.width=640;cv.height=480;setInterval(()=>{c.fillStyle="#597";c.fillRect(0,0,640,480)},50);Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{getUserMedia:async()=>cv.captureStream(20)}})});
  for(const [width,height] of [[390,844],[320,568],[780,360],[820,1180]]){
    await p.setViewportSize({width,height});
    /* Everything that can be tapped has to be on the screen, and the picture must have a size */
    const check=async(dialog,box)=>{
      const r=await p.evaluate(([d,b])=>{const W=innerWidth,H=innerHeight,out=[...$(d).querySelectorAll("button,input")].filter(e=>e.offsetParent).filter(e=>{const r=e.getBoundingClientRect();return r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1||!r.width}).map(e=>e.id),q=$(b).getBoundingClientRect();return [out,Math.round(q.width),Math.round(q.height)]},[dialog,box]);
      eq(r[0],[],`${dialog} ${width}×${height}`);ok(r[1]>120&&r[2]>120,`${box} is ${r[1]}×${r[2]} at ${width}×${height}`);
    };
    await p.evaluate(()=>{openPhotoDialog("albo1");return openCamera("photo")});await live(p);await check("cameraDialog","camBox");
    if(SHOTS)await p.screenshot({path:path.join(SHOTS,`kamera-${width}.png`)});
    await p.evaluate(()=>{$("cameraDialog").close();$("photoDialog").close();editPhoto("albo1",mainPhotos(plantById("albo1"))[2].id);return openFit()});await check("fitDialog","fitCanvas");
    if(SHOTS)await p.screenshot({path:path.join(SHOTS,`passa-in-${width}.png`)});
    await p.evaluate(()=>{$("fitDialog").close();$("photoDialog").close();openPhotoById("albo1",mainPhotos(plantById("albo1"))[2].id);return openMeasure()});await p.waitForTimeout(60);await check("measureDialog","measureBox");
    const apart=await p.evaluate(()=>{const a=$("measureBox").getBoundingClientRect(),b=$("measureResult").getBoundingClientRect(),c=$("measureSave").getBoundingClientRect(),hit=(x,y)=>x.left<y.right&&y.left<x.right&&x.top<y.bottom&&y.top<x.bottom;return [hit(a,b),hit(a,c)]});eq(apart,[false,false],`the photo covers the controls at ${width}×${height}`);
    if(SHOTS)await p.screenshot({path:path.join(SHOTS,`mata-${width}.png`)});
    await p.evaluate(()=>{$("measureDialog").close();closeLightbox()});
  }
},{camera:true});
test("how much of a leaf is white is worked out from an outline",async p=>{
  await load(p);
  /* A leaf that is a quarter cream on a white wall, with a dark stem: only what is inside the outline counts */
  const r=await p.evaluate(async()=>{const cv=document.createElement("canvas");cv.width=900;cv.height=1200;const c=cv.getContext("2d");c.fillStyle="#f2f2ee";c.fillRect(0,0,900,1200);c.fillStyle="#2c6b3a";c.fillRect(200,300,400,400);c.fillStyle="#efe9cf";c.fillRect(200,300,100,400);c.fillStyle="#2a2723";c.fillRect(395,300,10,400);
    const box=[[200,300],[600,300],[600,700],[200,700]].map(([x,y])=>[x/900,y/1200]),all=whiteShare(cv,box),none=whiteShare(cv,[[.5,.4],[.6,.4],[.6,.5],[.5,.5]]),tiny=whiteShare(cv,[[.5,.4],[.51,.4],[.51,.41]]);
    window._leaf=cv.toDataURL("image/png");return [Math.round(all.share*100),all.mask.width,none.share,tiny]});ok(r[0]>=24&&r[0]<=26,"white "+r[0]);eq(r.slice(1),[420,0,null]);
  await p.evaluate(async()=>{const x=plantById("albo1");x.photos=[{id:"leafy",date:today(),data:_leaf}];await put(x);go("albo1");openPhotoById("albo1","leafy");return openMeasure()});await p.waitForTimeout(80);
  await p.click("#measureKind >> text=Vitt");eq([await text(p,"#measureResult"),await p.evaluate(()=>[$("measureSave").disabled,$("measureHint").hidden,$("measureMask").hidden])],["Rita runt ett blad med fingret",[true,false,true]]);
  const b=await p.locator("#measureBox").boundingBox(),pt=(x,y)=>[b.x+b.width*x/900,b.y+b.height*y/1200],ring=[[210,310],[590,310],[590,690],[210,690]];
  await p.mouse.move(...pt(...ring[0]));await p.mouse.down();for(const q of [...ring.slice(1),ring[0]])await p.mouse.move(...pt(...q),{steps:12});await p.mouse.up();
  const t=await text(p,"#measureResult");ok(/^Ungefär 2[3-6] % av bladet är vitt$/.test(t),t);eq(await p.evaluate(()=>[$("measureSave").disabled,$("measureMask").hidden]),[false,false]);await shot(p,"vitt");
  await p.click("#measureKind >> text=Höjd");eq(await p.evaluate(()=>$("measureMask").hidden),true);await p.click("#measureKind >> text=Vitt");await p.click("#measureSave");await p.waitForFunction(()=>!$("measureDialog").open);
  ok(await p.evaluate(()=>{const v=metricPoints(plantById("albo1"),"white").pop();return v.date===today()&&v.v>=23&&v.v<=26}));await p.evaluate(()=>{ui.tab="skotsel";render()});ok(/2\d.% vitt/.test(await text(p,"#docs")),await text(p,"#docs"));
  /* A tap is not an outline */
  await p.evaluate(()=>{openPhotoById("albo1","leafy");return openMeasure()});await p.click("#measureKind >> text=Vitt");await p.mouse.click(...pt(400,500));eq(await text(p,"#measureResult"),"Rita runt ett blad med fingret");
});
test("leaves are counted by tapping them in a photo",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openPhotoById("albo1",mainPhotos(currentPlant())[4].id);return openMeasure()});await p.waitForTimeout(80);
  await p.click("#measureKind >> text=Antal blad");eq(await p.evaluate(()=>[$("measurePot").closest(".measure-row").hidden,$("measureSave").disabled,$("measureHint").textContent,$("measureHint").hidden]),[true,true,"Tryck på bladen",false]);
  const b=await p.locator("#measureBox").boundingBox(),tap=(x,y)=>p.mouse.click(b.x+b.width*x,b.y+b.height*y);
  for(const [x,y] of [[.3,.3],[.6,.35],[.5,.6],[.8,.7]])await tap(x,y);eq(await text(p,"#measureResult"),"4 blad");await shot(p,"rakna-blad");
  await tap(.61,.35);eq([await text(p,"#measureResult"),await p.locator("#measureLines .tap").count()],["3 blad",3],"a tap on a number takes it away");
  await p.mouse.move(b.x+60,b.y+60);await p.mouse.down();await p.mouse.move(b.x+140,b.y+90);await p.mouse.up();eq(await text(p,"#measureResult"),"3 blad","a drag is not a tap");
  await p.click("#measureKind >> text=Höjd");ok(/Höjden är|Skriv hur bred/.test(await text(p,"#measureResult")));await p.click("#measureKind >> text=Antal blad");eq(await text(p,"#measureResult"),"3 blad","kept while measuring something else");
  const date=await p.evaluate(()=>measure.photo.date);await p.click("#measureSave");await p.waitForFunction(()=>!$("measureDialog").open);
  eq(await p.evaluate(d=>{const x=plantById("albo1").documents.find(q=>q.note==="Räknat i bilden");return [x.leaves,x.date===d]},date),["3",true]);await p.click("#toast button");await p.waitForFunction(()=>!plantById("albo1").documents.some(q=>q.note==="Räknat i bilden"));
});
test("a leaf is measured in a photo with the pot as the ruler",async p=>{
  await load(p);
  await p.evaluate(async()=>{const x=plantById("albo1");x.info={...x.info,kruka:"21"};x.documents.push({id:"o1",date:plusDays(mainPhotos(x)[1].date,-1),repotted:true,pot:"12"},{id:"o2",date:plusDays(mainPhotos(x)[3].date,-1),repotted:true,pot:"17"});await put(x);go("albo1")});
  /* The pot is the one the plant stood in when the photo was taken */
  eq(await p.evaluate(()=>{const x=plantById("albo1"),ph=mainPhotos(x);return [potOn(x,ph[0].date),potOn(x,ph[2].date),potOn(x,ph[4].date)]}),[21,12,17]);
  await p.evaluate(()=>openPhotoById("albo1",mainPhotos(currentPlant())[4].id));await p.click('#lightbox [aria-label="Mät i bilden"]');await p.waitForSelector("#measureDialog[open]");
  eq(await p.inputValue("#measurePot"),"17");
  /* The end closest to the finger moves as far as the finger does, wherever the finger is */
  const b=await p.locator("#measureBox").boundingBox(),before=await p.evaluate(()=>measure.pts.map(q=>[...q]));
  await p.mouse.move(b.x+b.width*.30,b.y+b.height*.30);await p.mouse.down();await p.mouse.move(b.x+b.width*.20,b.y+b.height*.20,{steps:5});
  eq(await p.evaluate(()=>[$("measureLoupe").hidden,$("measureLoupe").classList.contains("right"),$("measureHint").hidden]),[false,true,true]);await p.mouse.up();
  const after=await p.evaluate(()=>[measure.pts.map(q=>[...q]),$("measureLoupe").hidden]);eq(after[1],true);
  eq(after[0].map((q,i)=>q.map((v,k)=>Math.round((v-before[i][k])*100)/100)),[[0,0],[0,0],[-.1,-.1],[0,0]]);
  /* 17 cm across .2 of the width, and a line of 3-4-5 in the picture */
  const cm=await p.evaluate(()=>{const [w,h]=sizeOf(measure.img);measure.pts=[[.4,.8],[.6,.8],[.1,.1],[.1+.3,.1+.4*w/h]];paintMeasure();return measuredCm()});ok(Math.abs(cm-17*2.5)<.01,"cm "+cm);
  ok((await text(p,"#measureResult")).includes("Bladet är ungefär 42,5 cm"));
  await p.fill("#measurePot","");eq([await p.evaluate(()=>$("measureSave").disabled),await text(p,"#measureResult")],[true,"Skriv hur bred krukan är"]);await p.fill("#measurePot","8.5");ok((await text(p,"#measureResult")).includes("21,3 cm")||(await text(p,"#measureResult")).includes("21,2 cm"),await text(p,"#measureResult"));
  await p.locator(".measure-end").nth(3).focus();const x0=await p.evaluate(()=>measure.pts[3][0]);await p.keyboard.press("ArrowRight");ok(await p.evaluate(x=>measure.pts[3][0]>x,x0),"arrow keys");
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"mata.png")});
  await p.click("#measureKind >> text=Höjd");await p.click("#measureSave");await p.waitForFunction(()=>!$("measureDialog").open);
  const saved=()=>p.evaluate(()=>{const x=plantById("albo1"),d=x.documents.find(q=>q.note==="Mätt i bilden");return d?[d.date===mainPhotos(x)[4].date,num(d.height)>21,d.largestLeaf]:null});eq(await saved(),[true,true,""]);
  eq(await p.evaluate(()=>$("lightbox").classList.contains("show")),true,"back in the viewer");
  await p.click("#toast button");await p.waitForFunction(()=>/borttaget/.test($("toast").textContent));eq(await saved(),null);
  await p.click('#lightbox [aria-label="Mät i bilden"]');await p.waitForSelector("#measureDialog[open]");await p.keyboard.press("Escape");await p.waitForFunction(()=>!$("measureDialog").open);eq(await p.evaluate(()=>$("lightbox").classList.contains("show")),true,"Escape closes only the tool");
});
test("a film can keep the plant still",async p=>{
  await load(p);await p.evaluate(ROOM);if(!await p.evaluate(()=>filmMime()))return;
  await p.evaluate(async()=>{const x=plants.find(q=>q.id==="del"),shot=t=>{const cv=document.createElement("canvas");cv.width=600;cv.height=800;drawFit(cv.getContext("2d"),600,800,room(5),t);return cv.toDataURL("image/jpeg")};
    x.photos=[FIT_START,{z:1.12,r:.05,x:.05,y:0},{z:1.05,r:-.04,x:-.06,y:.03}].map((t,i)=>({id:"s"+i,date:plusDays(today(),i-9),data:shot(t)}));await put(x);go("del");openFilmDialog("del")});
  await p.check("#filmStill");await p.selectOption("#filmSpeed","450");await p.click("#filmMake");await p.waitForSelector("#filmSave:visible",{timeout:40000});
  const f=await p.evaluate(()=>validFits(currentPlant()).list.map(e=>[e[2],e[3],e[4]]));ok(f.length===3&&Math.abs(f[1][0]-1/1.12)<.03&&Math.abs(f[1][1]+.05)<.02&&Math.abs(f[2][0]-1/1.05)<.03&&Math.abs(f[2][1]-.04)<.02,JSON.stringify(f));
});
test("a film can even out the light without changing slow differences or burning out the photos",async p=>{
  await load(p);await p.evaluate(ROOM);if(!await p.evaluate(()=>filmMime()))return;
  /* Every other photo is dark, and one is yellow from a lamp */
  await p.evaluate(async()=>{const x=plants.find(q=>q.id==="del"),shot=(tint)=>{const cv=document.createElement("canvas");cv.width=600;cv.height=800;const c=cv.getContext("2d");drawFit(c,600,800,room(5),FIT_START);c.globalCompositeOperation="multiply";c.fillStyle=tint;c.fillRect(0,0,600,800);return cv.toDataURL("image/jpeg")};
    x.photos=["#fff","#888","#fff","#777","#fff","#ffd070","#fff","#999"].map((t,i)=>({id:"l"+i,date:plusDays(today(),i-9),data:shot(t)}));await put(x);go("del");openFilmDialog("del")});
  const r=await p.evaluate(async()=>{
    const list=mainPhotos(currentPlant()),light=await evenLight(list,new Map(),FILM_W/FILM_H,()=>true),px=async(i,on)=>{const cv=await filmFrame(list[i],FIT_START,on?light[i]:null);return cv.getContext("2d").getImageData(0,0,cv.width,cv.height).data};
    /* Every frame against the first photo as it was taken, which has good light */
    const first=await px(0,false),far=async on=>{const out=[];for(let i=0;i<list.length;i++){const d=await px(i,on);let sum=0,n=0;for(let q=0;q<d.length;q+=101){if(q%4===3)continue;sum+=Math.abs(d[q]-first[q]);n++}out.push(sum/n)}return Math.max(...out)};
    const slow=lightGains(Array.from({length:14},(_,i)=>[90+i*3,100+i*3,80+i*3])).slice(5,9).flat(),steps=[.4,.9,1,1.3,2.4].every(g=>{const t=lightTable(g);return t[0]===0&&t[255]===255&&t.every((v,i)=>!i||v>=t[i-1])});
    return {raw:await far(false),even:await far(true),steps,slow:Math.max(...slow)-Math.min(...slow)}});
  ok(r.raw>40&&r.even<6,`the frames are ${r.even} from the first photo, ${r.raw} before`);eq([r.steps,r.slow<.03],[true,true],"black, white and a slow change are kept: "+r.slow);
  await p.check("#filmLight");await p.check("#filmSharp");await p.selectOption("#filmSpeed","450");await p.click("#filmMake");ok(await p.isDisabled("#filmLight"));await p.waitForSelector("#filmSave:visible",{timeout:40000});eq(await p.isDisabled("#filmLight"),false);await shot(p,"film-ljus");
  /* The sharper film is larger, with everything in the same place */
  eq(await p.evaluate(async()=>{const v=document.createElement("video");v.muted=true;v.src=URL.createObjectURL(film.blob);await new Promise((r,x)=>{v.onloadedmetadata=r;v.onerror=x});return [v.videoWidth,v.videoHeight]}),[1080,1350]);
  eq(await p.evaluate(()=>{const c=$("filmCanvas").getContext("2d"),lime=(x,y,w,h)=>{const d=c.getImageData(x,y,w,h).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>190&&d[i+1]>220&&d[i+2]<110)n++;return n};return [lime(57,1200,330,100)>800,lime(500,100,400,900)]}),[true,0]);
});
/* ── iPhone ── */
const IPHONE={ua:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 EdgiOS/140.0 Mobile/15E148 Safari/604.1",touch:true};
test("iPhone users get home screen advice that can be dismissed",async p=>{
  ok((await text(p,".install")).includes("innan du återställer"),"advice missing");
  await shot(p,"iphone-start");
  await load(p);await p.click(".install summary");ok((await text(p,".install")).includes("eget minne"),"advice missing when plants exist");
  await p.click(".install >> text=Dölj");eq(await text(p,".install"),null);
},IPHONE);
test("a sheet closes when its handle is pulled down, and unsaved changes can be brought back",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openInfoDialog("albo1")});await still(p,"infoDialog");
  const open=()=>p.evaluate(()=>$("infoDialog").open),pull=async(dy,steps=8)=>{const b=await p.locator("#infoDialog .grab").boundingBox();await p.mouse.move(b.x+b.width/2,b.y+12);await p.mouse.down();for(let i=1;i<=steps;i++){await p.mouse.move(b.x+b.width/2,b.y+12+dy*i/steps);await p.waitForTimeout(30)}await p.mouse.up();await p.waitForTimeout(60);await still(p,"infoDialog");await p.waitForTimeout(60)};
  await pull(50,12);eq(await open(),true,"a short pull must not close the sheet");eq(await p.evaluate(()=>$("infoDialog").style.transform),"");
  await pull(200);eq(await open(),false,"a long pull must close the sheet");eq(await p.evaluate(()=>$("toast").classList.contains("show")),false,"nothing was changed, so there is nothing to say");
  await p.evaluate(()=>openInfoDialog("albo1"));await p.fill("#info_sort","Halvskriven");await still(p,"infoDialog");await pull(200);eq(await open(),false);
  await p.click("#toast button");eq([await open(),await p.inputValue("#info_sort")],[true,"Halvskriven"]);
  await p.mouse.click(200,20);eq(await open(),false,"a tap outside must close the sheet");await p.click("#toast button");await p.keyboard.press("Escape");eq(await open(),false);
  await p.click("#toast button");await p.click("#infoSave");await p.waitForFunction(()=>plants.find(x=>x.id==="albo1").info.sort==="Halvskriven"&&!$("infoDialog").open);
  await p.evaluate(()=>openInfoDialog("albo1"));await p.fill("#info_sort","Ångrad");await p.click("#infoCancel");ok(!(await text(p,"#toast")).includes("utan att spara"),"the cancel button is a clear choice");
});
test("a question that opens right after another one stays open",async p=>{
  await load(p);
  const r=await p.evaluate(async()=>{const a=ask({title:"Ett"});$("askCancel").click();await a;const b=ask({title:"Två"});await new Promise(r=>setTimeout(r,200));const open=$("askDialog").open;$("askOk").click();return [open,await b]});
  eq(r,[true,true]);
});
test("a new photo is not thrown away by a tap outside the form",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openPhotoDialog("albo1")});await p.setInputFiles("#photoFile",{name:"a.png",mimeType:"image/png",buffer:fs.readFileSync(path.join(ROOT,"ikoner/ikon-192.png"))});await p.waitForFunction(()=>!$("photoBox").hidden);
  const state=()=>p.evaluate(()=>[$("photoDialog").open,$("askDialog").open,!!selectedFile]);
  await p.mouse.click(200,10);eq(await state(),[true,true,true]);await p.click("#askCancel");eq(await state(),[true,false,true],"the photo must still be there");
  await p.keyboard.press("Escape");eq(await state(),[true,true,true]);await p.click("#askOk");await p.waitForFunction(()=>!$("photoDialog").open);
  await p.evaluate(()=>openPhotoDialog("albo1"));await p.mouse.click(200,10);eq(await state(),[false,false,false],"without a photo there is nothing to ask");
});
test("a sheet is lifted above the keyboard while a field has focus",async p=>{
  await load(p);await p.evaluate(()=>{go("albo1");openInfoDialog("albo1")});await still(p,"infoDialog");
  /* The test browser has no keyboard on screen, so the visible area is made smaller by hand */
  const area=(height,offsetTop=0)=>p.evaluate(([h,o])=>{Object.defineProperty(visualViewport,"height",{configurable:true,value:h});Object.defineProperty(visualViewport,"offsetTop",{configurable:true,value:o});visualViewport.dispatchEvent(new Event("resize"))},[height,offsetTop]);
  const at=()=>p.evaluate(()=>{const r=$("infoDialog").getBoundingClientRect(),b=$("infoSave").getBoundingClientRect(),f=document.activeElement.getBoundingClientRect();return {top:r.top,bottom:Math.round(r.bottom),save:Math.round(b.bottom),field:[f.top,f.bottom]}}),H=await p.evaluate(()=>innerHeight);
  await area(H-300);eq((await at()).bottom,H,"without a field in focus nothing moves");
  await p.focus("#info_not");await area(H-300);let r=await at();eq(r.bottom,H-300);ok(r.save<=H-300&&r.top>=0,JSON.stringify(r));ok(r.field[0]>r.top&&r.field[1]<r.save,"the field must be visible "+JSON.stringify(r));
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"tangentbord.png")});
  await area(H-300,300);eq((await at()).bottom,H,"Safari has already moved the page");await area(H-60);eq((await at()).bottom,H,"a browser bar is not a keyboard");
  await area(H-300);await p.evaluate(()=>document.activeElement.blur());await p.waitForTimeout(120);eq((await at()).bottom,H,"back down when the keyboard is gone");
});
test("dialogs focus their heading, except where a name is asked for",async p=>{
  await load(p);const focus=js=>p.evaluate(js=>{eval(js);const e=document.activeElement,d=e.closest("dialog");const r=e.tagName+(e.id?"#"+e.id:"");d&&d.close();return r},js);
  for(const js of ["openBulkDialog()","openFeedDialog('albo1')","openBackupDialog()","openInfoDialog('albo1')","openPhotoDialog('albo1')","openWishDialog()"])ok((await focus(js)).startsWith("H2"),js+" focused "+await focus(js));
  eq(await focus("openPlantDialog()"),"INPUT#plantName");
  eq(await focus('ask({title:"Säker?",ok:"Ja",more:"Annat"})'),"H2#askTitle");
});
test("all buttons and fields have accessible names",async p=>{
  await load(p);
  const check=()=>p.evaluate(()=>{
    const named=e=>(($(e.getAttribute("aria-labelledby"))?"x":"")||e.getAttribute("aria-label")||e.getAttribute("title")||e.textContent||"").trim()||[...(e.labels||[])].some(l=>l.textContent.trim());
    const bad=[...document.querySelectorAll("button,a[href],input,select,[role=button]")].filter(e=>!named(e)).map(e=>e.outerHTML.slice(0,90));
    document.querySelectorAll("dialog").forEach(d=>{const h=d.getAttribute("aria-labelledby");if(!(h&&$(h))&&!d.getAttribute("aria-label"))bad.push(d.id)});
    const ids=[...document.querySelectorAll("[id]")].map(e=>e.id);bad.push(...ids.filter((x,i)=>ids.indexOf(x)!==i).map(x=>"duplicate id "+x));
    return bad;
  });
  await p.evaluate(async()=>{const a=plants.find(x=>x.id==="albo1");a.issues=[normalizeIssue({type:"Trips",every:7},today())];await put(a)});
  for(const v of ["home","sale","stats/plan","stats/vaxt","stats/alla","albo1","thai"]){await p.evaluate(v=>{ui.part=v.split("/")[1];go(v.split("/")[0])},v);eq(await check(),[],v)}
  await p.evaluate(()=>{setGroup("other");go("hoya")});eq(await check(),[],"hoya");
});
test("theme is remembered, applied before first paint and can follow the system",async p=>{
  const bg=()=>p.evaluate(()=>[document.documentElement.dataset.theme,getComputedStyle(document.body).backgroundColor,document.querySelector("meta[name=theme-color]").content]);
  eq(await bg(),["light","rgb(237, 241, 228)","#EDF1E4"]);
  await p.evaluate(()=>openBackupDialog());await p.click("#themeChoice >> text=Mörkt");eq(await bg(),["dark","rgb(13, 22, 17)","#0D1611"]);
  await p.reload();await p.waitForFunction(()=>$("app").innerHTML!=="");eq((await bg())[0],"dark");
  await p.evaluate(()=>openBackupDialog());await p.click("#themeChoice >> text=Som telefonen");eq((await bg())[0],"light");
  await p.emulateMedia({colorScheme:"dark"});await p.waitForFunction(()=>document.documentElement.dataset.theme==="dark");
});
test("milestones are worked out from what is already there",async p=>{
  const s=seed(),a=s.plants.find(x=>x.id==="albo1");a.createdAt=iso(-400);a.info={kopt:iso(-370)};
  a.photos=[0,1,2,3,4,5].map(i=>({id:"m"+i,date:iso(-300+i*40),data:a.photos[0].data,newLeaf:true}));
  a.documents=[{id:"h1",date:iso(-300),height:"60",largestLeaf:"18"},{id:"h2",date:iso(-90),height:"104",largestLeaf:"31"}];a.issues=[];
  await load(p,s);const list=()=>p.evaluate(()=>milestonesOf(plants.find(x=>x.id==="albo1")).map(m=>[m.date,markText(m)]));
  const kid=await p.evaluate(()=>{const k=childrenOf("albo1").filter(x=>x.cutting);return k.length?k.map(x=>x.cutting.startDate).sort()[0]:null});
  const wanted=[[iso(-300),"1 första bladet"],[iso(-270),"100 dagar hemma"],[iso(-140),"5 nya blad"],[iso(-90),"20 cm största blad"],[iso(-90),"30 cm största blad"],[iso(-90),"1 m på höjden"]].concat(kid?[[kid,"första sticklingen"]]:[]);
  const got=await list(),year=got.find(x=>x[1]==="1 år hemma");ok(year&&year[0]<=iso(-3)&&year[0]>=iso(-6),"one year at home");
  eq(got.filter(x=>x!==year).map(x=>x.join()).sort(),wanted.map(x=>x.join()).sort(),"a height it already had is not a milestone");
  eq(got.map(x=>x[0]),got.map(x=>x[0]).sort().reverse(),"latest first");
  eq(await p.evaluate(()=>{const n=nextMilestone(plants.find(x=>x.id==="albo1"));return [markText(n),n.left]}),["10 nya blad","4 kvar"]);
  await p.evaluate(()=>{ui.tab="om";go("albo1")});if(SHOTS)await p.locator("#milestones").screenshot({path:path.join(SHOTS,"milstolpar.png")});
  await p.click("#milestones >> text=Visa alla");eq(await p.locator("#milestones li").count(),got.length+1);
  await p.locator("#milestones button >> text=första bladet").click();eq(await p.evaluate(()=>lightboxPhotoId),"m0");await p.evaluate(()=>closeLightbox());
  /* The day itself is mentioned on the home page. 29 February is moved to 1 March in ordinary years. */
  eq(await p.evaluate(()=>[yearsLater("2024-02-29",1),yearsLater("2024-02-29",4),yearsLater("2025-12-31",1)]),["2025-03-01","2028-02-29","2026-12-31"]);
  await p.evaluate(async()=>{const x=plants.find(q=>q.id==="albo1");x.info.kopt=plusDays(today(),-100);await put(x);go("home")});ok((await text(p,'.tile[data-id="albo1"] .tile-chips')).includes("100 dagar hemma"));
});
test("a plant that died leaves the collection and the reminders but keeps its history",async p=>{
  const s=seed();s.plants.find(x=>x.id==="del").feed={every:30,since:iso(-90)};await load(p,s);
  const before=await p.locator(".tile").count(),photos=await p.evaluate(()=>plants.find(x=>x.id==="del").photos.length);
  await p.evaluate(()=>{go("del");toggleMenu()});await p.click("#plantMenu >> text=Dött eller bortskänkt");
  await p.fill("#leftDate",iso(-2));await p.fill("#leftNote","Rotröta");await p.click("#leftSave");await p.waitForFunction(()=>view==="home"&&!$("leftDialog").open);
  eq([await p.locator(".tile").count(),await p.evaluate(()=>document.querySelector(".due").textContent.includes("Deliciosa"))],[before-1,false]);
  eq(await p.evaluate(()=>{const x=plants.find(q=>q.id==="del");return [feedInfo(x),reminderInfo(x),leafForecast(x),agendaItems().some(i=>i.p===x),isForSale(x),x.photos.length]}),[null,null,null,false,false,photos]);
  await p.evaluate(()=>{ui.part="alla";go("stats")});ok(/Deliciosa\s*Dog .+, efter \d+ dagar\. Rotröta/.test(await text(p,"#former")),await text(p,"#former"));
  await p.evaluate(async()=>{await saveChain;await loadPlants();go("del")});ok((await text(p,".head-sale")).startsWith("Dog"),"kept after a reload");
  await p.click(".head-sale >> text=Ångra");await p.evaluate(()=>go("home"));eq(await p.locator(".tile").count(),before);
  /* Undo right away also brings back a sale */
  await p.evaluate(async()=>{const x=plants.find(q=>q.id==="del");x.sale={price:300,note:"",since:today(),sold:false};await put(x);openLeftDialog("del")});
  await p.click("#leftReasons >> text=Bortskänkt");await p.click("#leftSave");await p.click("#toast button");await p.waitForFunction(()=>plants.find(q=>q.id==="del").sale);
  eq(await p.evaluate(()=>[plants.find(q=>q.id==="del").left===undefined,plants.find(q=>q.id==="del").sale.price]),[true,300]);
});
test("the mark for a problem has the warning colour in both themes",async p=>{
  const s=seed();s.plants[0].issues=[{id:"i1",type:"Trips",since:iso(-9),every:7,treatments:[],solved:null}];await load(p,s);await p.evaluate(()=>{ui.tab="tillvaxt";go(plants.find(x=>activeIssues(x).length).id)});
  for(const t of ["light","dark"])for(const tab of ["tillvaxt","skotsel"]){
    const c=await p.evaluate(([t,tab])=>{setTheme(t);ui.tab=tab;render();return getComputedStyle(document.querySelector(".tab .dot")).backgroundColor.match(/[\d.]+/g).map(Number)},[t,tab]);
    ok(c[0]>150&&c[0]>c[1]*1.5&&c.length===3,`${t} ${tab} ${c}`);
  }
});
test("text meets a 4.5:1 contrast in both themes",async p=>{
  const s=seed();s.plants[0].issues=[{id:"i1",type:"Trips",since:iso(-9),every:7,treatments:[],solved:null}];await load(p,s);
  for(const t of ["light","dark"])for(const v of ["home","stats/plan","stats/vaxt","stats/alla","albo1","albo1/skotsel","albo1/om","thai","sale","hoya"]){
    await p.evaluate(([t,v])=>{setTheme(t);setGroup(v==="hoya"?"other":"monstera");ui.tab=ui.part=v.split("/")[1];go(v.split("/")[0])},[t,v]);await p.waitForTimeout(350);
    if(v==="home")eq(await p.$eval("select.sort",e=>getComputedStyle(e).color),"rgba(0, 0, 0, 0)",t+": the sort button must only show its icon");
    eq(await p.evaluate(()=>{
      const parse=c=>{const m=c.match(/[\d.]+/g).map(Number);return [m[0],m[1],m[2],m[3]===undefined?1:m[3]]};
      const over=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1);
      const lum=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
      const out=[];
      for(const e of document.querySelectorAll("#app *,#dock *")){
        if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||!e.getBoundingClientRect().width||e.closest("svg,.hero,.cal .pic,.ages button,.gal button,.tn-pair,.leaf-row button,.tile-photo,.sale-photo,.cmp"))continue;
        const layers=[];let img=false;
        for(let n=e;n;n=n.parentElement){const s=getComputedStyle(n);if(s.backgroundImage!=="none"&&n!==document.documentElement)img=true;const c=parse(s.backgroundColor);if(c[3])layers.push(c);if(c[3]===1)break}
        if(img)continue;
        let bg=layers.pop()||[255,255,255,1];while(layers.length)bg=over(layers.pop(),bg);
        const s=getComputedStyle(e),fg=over(parse(s.color),bg),a=lum(fg),b=lum(bg),k=(Math.max(a,b)+.05)/(Math.min(a,b)+.05),size=parseFloat(s.fontSize);
        if(k<(size>=24||(size>=18.6&&+s.fontWeight>=700)?3:4.5))out.push(`${k.toFixed(2)} ${e.className} ${e.textContent.trim().slice(0,20)}`);
      }
      return out;
    }),[],t+" "+v);
  }
});
/* ── Offline support and updates ── */
test("a waiting update never interrupts a start that is still loading",async p=>{
  /* The last module arrives late from the cache, so that activation would happen in the middle of loading */
  const sw=fs.readFileSync(path.join(ROOT,"sw.js"),"utf8"),mark="e.respondWith(caches.open(CACHE).then(async c=>{";
  ok(sw.split(mark).length===2,"sw.js has changed, update this test");
  workerOverride=sw.replace(mark,mark+'if(r.url.includes("js/23-"))await new Promise(f=>setTimeout(f,700));');
  await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  versionOverride='self.APP_VERSION="9.9.8";';
  await p.evaluate(async()=>{(await navigator.serviceWorker.getRegistration()).update()});
  await p.waitForSelector("#updateBar.show",{timeout:15000});
  await p.reload();await p.waitForFunction(()=>self.APP_VERSION==="9.9.8"&&!$("app").innerHTML.includes("startade inte")&&$("app").innerHTML!=="");
},{sw:true});
test("a file that fails to load is fetched again, and then explained",async(p,c)=>{
  /* Counts page loads, not file requests, because WebKit may request a failed file twice */
  let loads=0,broken=1;
  p.on("request",r=>{if(r.isNavigationRequest())loads++});
  await c.route(/js\/19-platser/,r=>loads<=broken?r.abort():r.continue());
  await p.goto(URL0+"?1");await p.waitForSelector(".welcome >> text=Lägg till första växten");eq(loads,2,"page loads with one failure");
  loads=0;broken=100;await p.goto(URL0+"?2");await p.waitForSelector("text=Appen laddades inte helt");
  await p.waitForTimeout(700);eq(loads,2,"must not reload over and over");
  broken=0;await p.click("#app button.primary");await p.waitForSelector(".welcome >> text=Lägg till första växten");
});
test("starts offline and updates itself",async(p,c)=>{
  await p.evaluate(()=>navigator.serviceWorker.ready);
  await load(p);await p.reload();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await c.setOffline(true);await p.reload();await p.waitForSelector(".tile");await c.setOffline(false);
  versionOverride='self.APP_VERSION="9.9.9";';
  await p.evaluate(async()=>{(await navigator.serviceWorker.getRegistration()).update()});
  await p.waitForSelector("#updateBar.show",{timeout:15000});
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,"uppdatera.png")});
  await Promise.all([p.waitForEvent("load"),p.click("#updateBtn")]);
  await p.waitForFunction(()=>self.APP_VERSION==="9.9.9");
  eq(await p.evaluate(async()=>(await getAll()).length),6,"plants must remain in the database");
  await p.waitForFunction(()=>plants.length===6&&document.querySelector(".tile"));
  eq((await p.evaluate(()=>caches.keys())).filter(k=>/\d/.test(k)),["vaxter-9.9.9"],"old cache was not removed");
  /* A version that is already waiting when the app opens must activate itself */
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
  const webkit=BROWSER==="webkit",phone=webkit?pw.devices["iPhone 15"]:null;
  const b=await pw[BROWSER].launch(webkit?{}:{args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});let bad=0;
  console.log(`${BROWSER} ${b.version()}`);
  const run=async t=>{
    if(webkit&&t.opt.chromium){console.log("SKIP  "+t.name+" ("+t.opt.chromium+")");return}
    const c=await b.newContext({...(phone||{}),viewport:{width:390,height:844},deviceScaleFactor:SHOTS?2:1,serviceWorkers:t.opt.sw?"allow":"block",hasTouch:webkit||!!t.opt.touch,...(t.opt.ua?{userAgent:t.opt.ua}:{}),...(t.opt.ctx||{})});
    if(!process.env.FONTS)await c.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
    /* WebKit has no simulated camera, so a moving canvas is used as the video source */
    if(webkit&&t.opt.camera)await c.addInitScript(()=>{
      Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{getUserMedia:async()=>{
        const cv=document.createElement("canvas"),x=cv.getContext("2d");let n=0;
        cv.width=640;cv.height=480;
        const draw=()=>{x.fillStyle=`hsl(${n++%360} 60% 45%)`;x.fillRect(0,0,640,480)};
        draw();setInterval(draw,40);
        return cv.captureStream(25);
      }}});
    });
    const p=await c.newPage(),errs=[];p.setDefaultTimeout(8000);
    p.on("pageerror",e=>errs.push(e.message));
    p.on("console",m=>{if(m.type()==="error"&&!/ERR_FAILED|ERR_INTERNET|Failed to load resource|Failed to preconnect|due to access control checks/.test(m.text()))errs.push(m.text())});
    try{
      await p.goto(URL0);await p.waitForFunction(()=>document.getElementById("app").innerHTML!=="");
      await t.fn(p,c);
      if(errs.length)throw new Error("console errors: "+errs.join(" | "));
      console.log("PASS  "+t.name);
    }catch(e){bad++;console.log("FAIL  "+t.name+"\n     "+String(e.message).split("\n").slice(0,4).join("\n     "));if(SHOTS)await p.screenshot({path:path.join(SHOTS,"FAIL-"+t.name.replace(/\W+/g,"-")+".png")}).catch(()=>{})}
    versionOverride=workerOverride=null;await c.close();
  };
  /* Several at a time, each in a context of its own. Those with a service worker change what the server answers, so they run alone. */
  const mine=tests.filter(t=>!only||t.name.includes(only)),queue=mine.filter(t=>!t.opt.sw);
  await Promise.all(Array.from({length:WORKERS},async()=>{while(queue.length)await run(queue.shift())}));
  for(const t of mine.filter(t=>t.opt.sw))await run(t);
  await b.close();server.close();
  console.log(bad?`\n${bad} failed`:"\nAll tests passed");process.exit(bad?1:0);
})();
