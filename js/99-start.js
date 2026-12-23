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

(async()=>{
  try{
    await loadPlants();
    await emptyOldTrash();
    protectStorage();
    const h0=parseHash();
    activeGroup=h0.group;
    view=normView(h0.view);
    render();
    window.addEventListener("hashchange",syncView);
  }catch(e){
    console.error(e);
    $("app").innerHTML=`<section class="welcome"><h1 class="display">Databasen startade inte</h1><p>Din webbläsare verkar blockera lokal lagring. Tillåt webbplatsdata och öppna filen i en vanlig flik, inte i privat läge.</p></section>`;
  }
})();
