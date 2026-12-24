/* ───────── Theme: light, dark or the system setting ─────────
   Loaded in <head> so that the correct theme is in place before the first paint. */
const THEME_KEY="vaxterTema",THEMES=[["light","Ljust"],["dark","Mörkt"],["auto","Som telefonen"]];
const THEME_BAR={light:"#EDF1E4",dark:"#0D1611"};
const systemDark=window.matchMedia("(prefers-color-scheme: dark)");
function themeChoice(){
  try{const v=localStorage.getItem(THEME_KEY);return THEMES.some(t=>t[0]===v)?v:"light"}catch(e){return "light"}
}
function applyTheme(){
  const c=themeChoice(),name=c==="auto"?(systemDark.matches?"dark":"light"):c;
  document.documentElement.dataset.theme=name;
  document.querySelector("meta[name=theme-color]").content=THEME_BAR[name];
}
function setTheme(c){
  try{localStorage.setItem(THEME_KEY,c)}catch(e){}
  applyTheme();
  paintThemeChoice();
}
function paintThemeChoice(){
  document.getElementById("themeChoice").innerHTML=THEMES.map(([id,label])=>`<button type="button" class="preset${id===themeChoice()?" on":""}" aria-pressed="${id===themeChoice()}" onclick="setTheme('${id}')">${label}</button>`).join("");
}
systemDark.addEventListener("change",applyTheme);
applyTheme();

/* ───────── Incomplete start ─────────
   If a script cannot be loaded, for example on a poor connection, the app must not start without it.
   The page is reloaded once. If that does not help, the user is told what is wrong. */
const RELOAD_KEY="vaxterOmladdad";
let scriptMissing=false;
window.addEventListener("error",e=>{if(e.target instanceof HTMLScriptElement)scriptMissing=true},true);
window.addEventListener("load",()=>{
  let again=true;
  try{
    again=!!sessionStorage.getItem(RELOAD_KEY);
    if(scriptMissing)sessionStorage.setItem(RELOAD_KEY,"1");else sessionStorage.removeItem(RELOAD_KEY);
  }catch(e){}
  if(!scriptMissing)return;
  if(!again){location.reload();return}
  document.getElementById("app").innerHTML='<section class="welcome"><h1 class="display">Appen laddades inte helt</h1><p>Kontrollera nätet och försök igen. Dina växter och bilder finns kvar.</p><button class="primary" onclick="location.reload()">Försök igen</button></section>';
});
