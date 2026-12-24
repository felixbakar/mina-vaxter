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
