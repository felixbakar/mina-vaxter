/* Lets the app start without a network connection. All files are cached together, per version. */
importScripts("version.js");
const CACHE="vaxter-"+self.APP_VERSION,FONTS="vaxter-typsnitt";
const FILES=["./","index.html","version.js","manifest.webmanifest","css/app.css","css/plus.css","css/layout.css","css/forms.css","css/camera.css","css/dark.css","js/00-tema.js",
  "js/01-databas.js","js/02-bilder.js","js/03-navigering.js","js/04-hem.js","js/05-salu.js","js/06-vaxt.js",
  "js/07-meny.js","js/08-rotning.js","js/09-vattning.js","js/10-slakt.js","js/11-backup.js","js/12-kamera.js",
  "js/13-skotsel.js","js/14-tillvaxt.js","js/15-oversikt.js","js/16-film.js","js/17-papperskorg.js","js/18-app.js","js/19-platser.js","js/20-fotorunda.js","js/21-vaxtaret.js","js/22-halsa.js","js/23-onskelista.js","js/24-bildvisare.js","js/25-ark.js","js/26-delbilder.js","js/27-ordning.js","js/28-snabbval.js","js/29-omplantering.js","js/30-tidigare.js","js/31-milstolpar.js","js/32-alla-bilder.js","js/33-insikter.js","js/34-passa-in.js","js/35-kalender.js","js/36-vattenbyte.js","js/37-sikte.js","js/38-stilla.js","js/39-mata.js","js/40-samma-alder.js","js/41-rad.js","js/42-skotselkort.js","js/43-narbilder.js","js/44-paminnelser.js","js/45-ekonomi.js","js/46-sensor.js","js/47-matrunda.js","js/48-vitt.js","js/49-nytt.js","js/50-sortera.js","js/51-ljus.js","js/52-karta.js","js/53-flyttar.js","js/54-dubbletter.js","js/55-annons.js","js/56-vaxtvakt.js","js/99-start.js",
  "ikoner/ikon-180.png","ikoner/ikon-192.png","ikoner/ikon-512.png","ikoner/ikon-mask-512.png"];
const FONT_CSS="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,200..800&display=swap";
/* Caches the web font on first launch. If that fails, the app still starts and falls back to the system font. */
async function saveFonts(){
  const c=await caches.open(FONTS);
  if(await c.match(FONT_CSS,{ignoreVary:true}))return;
  const res=await fetch(FONT_CSS,{signal:AbortSignal.timeout(8000)});
  if(!res.ok)return;
  const css=await res.clone().text();
  for(const m of css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)){
    const f=await fetch(m[1],{signal:AbortSignal.timeout(8000)});
    if(f.ok)await c.put(m[1],f);
  }
  await c.put(FONT_CSS,res);
}
self.addEventListener("install",e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:"reload"})))).then(()=>saveFonts().catch(()=>{})));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys()
    .then(ks=>Promise.all(ks.filter(k=>k.startsWith("vaxter-")&&k!==CACHE&&k!==FONTS).map(k=>caches.delete(k))))
    .then(()=>self.clients.claim()));
});
self.addEventListener("message",e=>{if(e.data==="aktivera")self.skipWaiting()});
self.addEventListener("fetch",e=>{
  const r=e.request;
  if(r.method!=="GET")return;
  const u=new URL(r.url);
  if(u.hostname==="fonts.googleapis.com"||u.hostname==="fonts.gstatic.com"){
    e.respondWith(caches.open(FONTS).then(async c=>{
      const hit=await c.match(r,{ignoreVary:true});
      if(hit)return hit;
      const res=await fetch(r);
      if(res.ok||res.type==="opaque")c.put(r,res.clone());
      return res;
    }));
    return;
  }
  if(u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
  e.respondWith(caches.open(CACHE).then(async c=>{
    const hit=await c.match(r.mode==="navigate"?"index.html":r,{ignoreSearch:true});
    return hit||fetch(r);
  }));
});
