/* ───────── How much of a leaf is white ─────────
   For variegated plants. The finger draws around a leaf, and every point inside is sorted by how much greener it is than
   red and blue. The parts that count as white are marked, so that it shows whether the result can be trusted. */
const WHITE_WIDTH=420,WHITE_GREEN=.15,WHITE_DARK=.42,WHITE_AREA=150;   /* the width it is worked out in, the limits for green and for shadow, and the least number of points */
/* Gives {share: 0 to 1, mask: a canvas where the white parts are marked}, or null when there is too little to judge */
function whiteShare(img,path){
  const [w,h]=sizeOf(img),W=WHITE_WIDTH,H=Math.max(1,Math.round(W*h/w)),mask=document.createElement("canvas"),ctx=mask.getContext("2d",{willReadFrequently:true});
  mask.width=W;mask.height=H;
  ctx.beginPath();
  path.forEach(([x,y],i)=>i?ctx.lineTo(x*W,y*H):ctx.moveTo(x*W,y*H));
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img,0,0,W,H);
  const data=ctx.getImageData(0,0,W,H),p=data.data;
  let white=0,green=0;
  for(let i=0;i<p.length;i+=4){
    if(p[i+3]<200){p[i+3]=0;continue}
    const top=Math.max(p[i],p[i+1],p[i+2]),greener=top?(p[i+1]-(p[i]+p[i+2])/2)/top:0;
    if(greener>=WHITE_GREEN){green++;p[i+3]=0}
    else if(top<WHITE_DARK*255)p[i+3]=0;   /* shadow and background, which say nothing */
    else{white++;p[i]=233;p[i+1]=48;p[i+2]=150;p[i+3]=165}
  }
  ctx.putImageData(data,0,0);
  return white+green<WHITE_AREA?null:{share:white/(white+green),mask};
}
MEASURE_MODES.outline={
  hint:"Rita runt ett blad",empty:"Rita runt ett blad med fingret",note:"Följ kanten noga, för en ljus vägg bakom bladet räknas också. Det rosa är det som räknas som vitt. Färgat ljus gör mätningen osäker.",
  started:()=>measure.path.length>0,
  value:()=>measure.share===null?null:Math.round(measure.share*100),
  result:v=>`Ungefär ${v} % av bladet är vitt`,
  saved:v=>`Sparat: ${v} % vitt`,origin:"Mätt i bilden",
  paint(){
    const box=$("measureBox"),W=box.clientWidth,H=box.clientHeight,at=measure.path.map(([x,y])=>`${(x*W).toFixed(1)},${(y*H).toFixed(1)}`).join(" ");
    setLines(at?`<polygon class="around under" points="${at}"/><polygon class="around" points="${at}"/>`:"");
    $("measureMask").hidden=!measure.mask;
  },
  down(x,y){
    measure.path=[[x,y]];measure.share=null;measure.mask=null;
    paintMeasure();
    return {};
  },
  move(d,x,y){
    const last=measure.path[measure.path.length-1];
    if(Math.hypot(x-last[0],y-last[1])<.006)return;
    measure.path.push([x,y]);
    MEASURE_MODES.outline.paint();
  },
  up(){
    const r=measure.path.length>7?whiteShare(measure.img,measure.path):null;
    if(r){
      const cv=$("measureMask");
      cv.width=r.mask.width;cv.height=r.mask.height;
      cv.getContext("2d").drawImage(r.mask,0,0);
      measure.share=r.share;measure.mask=true;
    }else measure.path=[];
    paintMeasure();
  }
};
