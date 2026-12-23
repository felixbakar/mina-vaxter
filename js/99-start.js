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

/* Skärmläsare läser upp dialogens rubrik, och fält med samma namn i olika dialoger går att skilja åt */
document.querySelectorAll("dialog").forEach(d=>{
  const h=d.querySelector("h2");
  if(!h){d.setAttribute("aria-label","Kamera");return}
  if(!h.id)h.id=d.id+"Title";
  d.setAttribute("aria-labelledby",h.id);
});

(async()=>{
  try{
    myRevision=readRevision()||"";
    await loadPlants((i,n)=>{
      $("app").innerHTML=`<section class="welcome">${leafmark()}<h1 class="display">Ett ögonblick</h1><p>Bilderna flyttas till appens nya lagring. Växt ${i} av ${n}. Det görs bara en gång.</p></section>`;
    });
    const h0=parseHash();
    activeGroup=h0.group;
    view=normView(h0.view);
    render();
    window.addEventListener("hashchange",syncView);
    /* Städning får vänta tills första sidan syns */
    setTimeout(()=>emptyOldTrash().then(sweepImages).then(protectStorage).catch(e=>console.warn(e)),1500);
  }catch(e){
    console.error(e);
    $("app").innerHTML=`<section class="welcome"><h1 class="display">Databasen startade inte</h1><p>Din webbläsare verkar blockera lokal lagring. Tillåt webbplatsdata och öppna filen i en vanlig flik, inte i privat läge.</p></section>`;
  }
})();
