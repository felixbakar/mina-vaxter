/* ───────── Close-ups ─────────
   photo.closeUp = true: a leaf, a spot or a flower. Close-ups are left out of the timeline, the film and the comparisons,
   which would otherwise jump, but they count as photos and as new leaves. */
function closeUpsOf(p){return plantPhotos(p).filter(x=>x.closeUp)}
/* Latest first. New leaves have a row of their own, so they are not repeated here. */
function closeUpsHtml(p){
  const list=closeUpsOf(p).filter(x=>!x.newLeaf).reverse();
  if(!list.length||mainPhotos(p)[0].closeUp)return "";   /* with nothing but close-ups they are the timeline */
  return `<section class="sec" id="closeUps"><div class="sec-head"><h2 class="display">Närbilder</h2><span class="count">${list.length}</span></div>
    ${photoStrip(p,list,x=>clip(x.note||"",60))}</section>`;
}
/* A row of photos to swipe through, each with its day and a line of text */
function photoStrip(p,list,text){
  return list.length?`<ul class="leaf-row close-row">${list.map(x=>`<li><button onclick="openPhotoById('${p.id}','${x.id}')" aria-label="Visa närbilden från ${escapeHtml(formatDate(x.date))}"><img src="${imgSrc(x)}" data-pid="${x.id}" alt="" loading="lazy"></button><time>${shortDate(x.date)}</time><span>${escapeHtml(text(x))}</span></li>`).join("")}</ul>`:"";
}
/* Moves photos between the timeline and the close-ups. Photos of roots are neither. */
async function setCloseUp(plantId,ids,on,undone=false){
  const p=plantById(plantId),list=p?p.photos.filter(x=>ids.includes(x.id)&&!x.rootPhoto&&!!x.closeUp!==on):[];
  if(!list.length)return;
  list.forEach(x=>{if(on)x.closeUp=true;else delete x.closeUp});
  await put(p);
  render();
  const one=list.length===1,what=one?"Bilden":`${list.length} bilder`;
  toast(undone?"Ändringen är ångrad":on?`${what} är nu ${one?"en närbild":"närbilder"}`:`${what} är med i tidslinjen`,undone?null:{label:"Ångra",run:()=>setCloseUp(plantId,list.map(x=>x.id),!on,true)});
}
/* A photo is of the roots or a close-up, not both */
[["rootPhoto","closeUp"],["closeUp","rootPhoto"]].forEach(([a,b])=>$(a).addEventListener("change",()=>{if($(a).checked)$(b).checked=false}));
