/* ───────── What is new ─────────
   The changelog is for developers. This is for the user: what can be done, and where it is. The latest first.
   v is the version a thing arrived in. After an update a message offers the list, if there is something new in it. */
const NEWS=[
  {v:"3.52.0",icon:"light",title:"Mät ljuset, växt för växt",text:"Tryck på Ljus under kartan. Växter där ljuset inte är mätt får ett frågetecken, och appen går igenom dem i hyllans ordning."},
  {v:"3.52.0",icon:"move",title:"Blev det bättre av flytten?",text:"När växten fått några blad på sin nya plats säger Att tänka på om de kommer snabbare eller långsammare än förut."},
  {v:"3.51.0",icon:"restore",title:"Hämta en enda växt ur en backup",text:"Välj Återställ från backup och sedan Välj vilka växter. Allt annat i appen är som förut."},
  {v:"3.50.0",icon:"water",title:"Vattna hyllan från kartan",text:"Tryck på Vatten under kartan. Då ser du hur många dagar varje växt har kvar och kan logga alla som behöver vatten på en gång."},
  {v:"3.49.0",icon:"bell",title:"Lista till en växtvakt",text:"Ska du resa? Välj datum, så skrivs en lista dag för dag att skicka, med bilder och namn. Finns under Översikt, Planering."},
  {v:"3.48.0",icon:"tag",title:"Annonsen skriver sig själv",text:"Tryck på Annons under Till salu. Du får rubrik, text och bilder från din logg att ändra, kopiera och dela."},
  {v:"3.47.0",icon:"camera",title:"Fotorundan följer hyllan",text:"Fotorundan och mätrundan går plats för plats. Har platsen en karta går de hylla för hylla från vänster."},
  {v:"3.46.0",icon:"light",title:"Ljuskarta över skåpet",text:"Tryck på Ljus under kartan, så syns senaste PPFD vid varje växt. Du kan också visa namn, vattning och antal blad."},
  {v:"3.45.0",icon:"search",title:"Leta efter dubbletter",text:"Hittar samma bild på två växter och sådant som sparats två gånger. Finns under Backup."},
  {v:"3.44.0",icon:"move",title:"Flyttar och nya namn på platser",text:"Appen minns när en växt flyttades. Tryck på pennan vid en plats för att byta namn, så följer mätvärden och karta med."},
  {v:"3.43.0",icon:"camera",title:"Karta över växtskåpet",text:"Fota skåpet eller hyllan och tryck där varje växt står. Finns under Översikt, Planering, Platser."},
  {v:"3.42.0",icon:"share",title:"Alla växter i en bild",text:"Dela allt som är till salu med namn och pris, eller hela samlingen. Finns under Till salu och under Översikt, Samlingen."},
  {v:"3.41.0",icon:"film",title:"Film utan flimmer",text:"Välj Jämna ut ljuset när du gör en film, så blir mörka och ljusa foton mer lika."},
  {v:"3.40.0",icon:"gallery",title:"Sortera in bilder",text:"Välj alla foton från telefonen på en gång och tryck på rätt växt för varje bild. Finns under Översikt, Samlingen."},
  {v:"3.39.0",icon:"humidity",title:"Jämför platserna",text:"Ljus, fukt och temperatur på upp till fyra platser i samma kurva. Finns under Översikt, Planering."},
  {v:"3.39.0",icon:"still",title:"Växten står still när du jämför",text:"Tryck på siktet på bilden, så passas även Jämför och delade bilder in efter varandra."},
  {v:"3.35.0",icon:"leafsize",title:"Mått under varje blad",text:"Mät bladet samma dag som du fotar det, så visas storleken i Blad för blad."},
  {v:"3.33.0",icon:"white",title:"Hur vitt är bladet?",text:"Öppna en bild och tryck på Mät i bilden, Vitt. Rita runt bladet med fingret."},
  {v:"3.30.0",icon:"height",title:"Mätrunda",text:"Mät flera växter efter varandra. Tryck på Logga flera, välj växter och tryck på Mät."},
  {v:"3.29.0",icon:"leaf",title:"Räkna bladen i en bild",text:"Öppna en bild, tryck på Mät i bilden, Antal blad, och tryck på varje blad."},
  {v:"3.28.0",icon:"table",title:"Mätvärden från en sensor",text:"Läs in loggen från en termometer eller ljussensor. Finns under Översikt, Planering, Platser."},
  {v:"3.27.0",icon:"gallery",title:"Alla bilder på ett ställe",text:"Senaste bilder under Översikt, Samlingen. Tryck på Alla för varje månad."},
  {v:"3.26.0",icon:"tag",title:"Ekonomi med utgifter",text:"Lägg in jord, krukor och lampor under Översikt, Samlingen, och se varje år för sig."},
  {v:"3.26.0",icon:"share",title:"Tidslinjen som bild",text:"Upp till tolv foton i en enda bild. Finns under Mer på växten."},
  {v:"3.25.0",icon:"bug",title:"Bilder på ett problem",text:"Tryck på Fota på problemet under Skötsel, så ser du om det blir bättre."},
  {v:"3.25.0",icon:"camera",title:"Välj hur ofta du ska fota",text:"Bildpåminnelse under Mer på växten: varje vecka, varannan, varje månad eller aldrig."},
  {v:"3.24.0",icon:"bell",title:"Egna påminnelser",text:"För en växt eller hela samlingen. Finns under Skötsel på växten och under Översikt, Planering."},
  {v:"3.23.0",icon:"fall",title:"Appen räknar bladen åt dig",text:"Fyll i Tappade blad när du dokumenterar. Blad för blad visar hur många som finns nu."},
  {v:"3.22.0",icon:"macro",title:"Närbilder",text:"Markera en bild som Närbild, så hoppar inte tidslinjen till."},
  {v:"3.22.0",icon:"card",title:"Skötselkort till köparen",text:"Dela skötselkort under Om växten. Pris, plats och anteckningar kommer aldrig med."},
  {v:"3.21.0",icon:"light",title:"Att tänka på",text:"Korta råd från dina egna siffror, under Skötsel."},
  {v:"3.20.0",icon:"still",title:"Samma ålder",text:"Jämför två växter när de var lika gamla, under Översikt, Tillväxt."}
];
const NEWS_KEY="mina-vaxter-nytt";
/* Negative when a is older than b */
function compareVersions(a,b){
  const x=String(a).split(".").map(Number),y=String(b).split(".").map(Number);
  return x[0]-y[0]||(x[1]||0)-(y[1]||0)||(x[2]||0)-(y[2]||0);
}
let newsSince=null;   /* the version that was used before this one, while the app is open */
function newsAfter(version){return NEWS.filter(n=>compareVersions(n.v,version)>0)}
function openNews(){
  const fresh=new Set(newsSince?newsAfter(newsSince):[]);
  $("newsList").innerHTML=NEWS.map(n=>`<li${fresh.has(n)?' class="fresh"':""}><i>${ic(n.icon)}</i><div><b>${n.title}</b><p>${n.text}</p></div></li>`).join("");
  $("newsDialog").showModal();
}
/* Called when the app has started. Someone who has just begun is not told about news. */
function offerNews(){
  const seen=lsGet(NEWS_KEY),now=self.APP_VERSION;
  lsSet(NEWS_KEY,now);
  if(seen===now||!plants.length)return;
  newsSince=/^\d+\.\d+/.test(seen||"")?seen:"0";
  const n=newsAfter(newsSince).length;
  if(n)toast(`Appen är uppdaterad med ${plural(n,"nyhet","nyheter")}`,{label:"Visa",run:openNews});
}
$("openNews").onclick=()=>{$("backupDialog").close();openNews()};
$("newsClose").onclick=()=>$("newsDialog").close();
