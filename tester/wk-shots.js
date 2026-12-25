/* Temporary: prints WebKit screenshots to the log in chunks. Never merged to main. */
const pw=require("playwright"),fs=require("fs"),path=require("path"),srv=require("./server.js")(8199);
const LIST=fs.readFileSync(path.join(__dirname,"shots.txt"),"utf8").split("\n").filter(l=>l.trim()&&!l.startsWith("#"));
(async()=>{
  const b=await pw.webkit.launch(),c=await b.newContext({...pw.devices["iPhone 15"],deviceScaleFactor:2,viewport:{width:393,height:700},locale:"sv-SE",timezoneId:"Europe/Stockholm",serviceWorkers:"block"}),p=await c.newPage();
  p.on("pageerror",e=>console.log("PAGEERROR "+e.message));
  await p.goto("http://localhost:8199/mina-vaxter/");await p.waitForFunction(()=>document.getElementById("app").innerHTML!=="");
  await p.waitForTimeout(1500);
  if(!process.env.EMPTY)await p.evaluate(async s=>{for(const x of s.plants)await put(x);await loadPlants();go("home")},require("./demo.js")());
  await p.evaluate(()=>document.fonts.ready);
  for(const l of LIST){
    const m=/^(\w+)(\*?) (.*)$/.exec(l);if(!m){console.log("BAD "+l);continue}
    const [,n,full,js]=m;
    try{
      await p.evaluate(js=>{document.querySelectorAll("dialog[open]").forEach(x=>x.close());closeMenu();hideToast();if($("lightbox").classList.contains("show"))closeLightbox();scrollTo(0,0);return eval("(async()=>{"+js+"})()")},js);
      await p.waitForTimeout(800);
      if(/Dialog/.test(js))console.log("DIAG "+n+" "+await p.evaluate(()=>{const d=document.querySelector("dialog[open]");if(!d)return "no dialog";const c=getComputedStyle(d),r=d.getBoundingClientRect();return JSON.stringify([d.id,c.opacity,c.transform,Math.round(r.top),Math.round(r.height),d.getAnimations().map(a=>a.playState+a.currentTime)])}));
      if(/^fade/.test(n))console.log("DIAG "+n+" "+await p.evaluate(()=>JSON.stringify([...document.querySelectorAll("img[data-pid]")].slice(0,8).map(i=>[i.src.slice(0,9),i.complete,getComputedStyle(i).opacity])))); /* FADE */
      const j=(await p.screenshot({type:"jpeg",quality:70,fullPage:!!full})).toString("base64"),N=Math.ceil(j.length/30000);
      for(let i=0;i<N;i++)console.log(`@@${n} ${i} ${N} ${j.slice(i*30000,(i+1)*30000)}`);
    }catch(e){console.log("FAILED "+n+" "+e.message.split("\n")[0])}
  }
  await b.close();srv.close();process.exit();
})();
