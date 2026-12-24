$("cancelPlant").onclick=closePlantDialog;
$("savePlant").onclick=createPlant;
$("cancelPhoto").onclick=closePhotoDialog;
$("savePhoto").onclick=savePhoto;
$("cancelDocumentation").onclick=()=>$("documentationDialog").close();
$("saveDocumentation").onclick=saveDocumentation;
$("plantName").addEventListener("keydown",e=>{if(e.key==="Enter")createPlant()});
$("plantDialog").addEventListener("click",e=>{if(e.target===$("plantDialog"))closePlantDialog()});
$("photoDialog").addEventListener("click",e=>{if(e.target===$("photoDialog"))closePhotoDialog()});
$("documentationDialog").addEventListener("click",e=>{if(e.target===$("documentationDialog"))$("documentationDialog").close()});

/* Screen readers announce the dialog heading, and fields with the same name in different dialogs can be told apart */
document.querySelectorAll("dialog").forEach(d=>{
  const h=d.querySelector("h2");
  if(!h){d.setAttribute("aria-label","Kamera");return}
  if(!h.id)h.id=d.id+"Title";
  d.setAttribute("aria-labelledby",h.id);
  /* Focus the heading instead of the first field, which would open the keyboard on a phone.
     Dialogs that ask for a name keep their focus in the text field. */
  if(["plantDialog","askDialog"].includes(d.id))return;
  h.tabIndex=-1;
  h.setAttribute("autofocus","");
});

(async()=>{
  if(scriptMissing)return;   /* handled in 00-tema.js */
  try{
    myRevision=readRevision()||"";
    await loadPlants((i,n)=>{
      $("app").innerHTML=`<section class="welcome">${leafmark()}<h1 class="display">Ett ögonblick</h1><p>Bilderna flyttas till appens nya lagring. Växt ${i} av ${n}. Det görs bara en gång.</p></section>`;
    });
    const h0=parseHash();
    activeGroup=h0.group;
    view=normView(h0.view);
    /* The leaf in the header is drawn once per launch, see the end of plus.css */
    document.documentElement.classList.add("intro");
    setTimeout(()=>document.documentElement.classList.remove("intro"),1700);
    render();
    window.addEventListener("hashchange",syncView);
    /* Defer cleanup until the first view has been rendered */
    setTimeout(()=>emptyOldTrash().then(sweepImages).then(protectStorage).catch(e=>console.warn("Startup cleanup failed",e)),1500);
  }catch(e){
    console.error("Startup failed",e);
    $("app").innerHTML=`<section class="welcome"><h1 class="display">Databasen startade inte</h1><p>Din webbläsare verkar blockera lokal lagring. Tillåt webbplatsdata och öppna filen i en vanlig flik, inte i privat läge.</p></section>`;
  }
})();
