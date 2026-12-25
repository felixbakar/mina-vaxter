/* ───────── Even light ─────────
   Photos are taken in different light, which makes a film flicker. Dark photos are lifted to the brighter ones around
   them, and a photo with a cast, such as yellow from a lamp, gets the colours that most of the others have. Slow changes
   are kept. The photos themselves are not changed. */
const LIGHT_W=40,LIGHT_NEAR=5,LIGHT_MOST=2.4;   /* width that is measured, photos on each side, and the largest change */
/* The value that a part of the list lies below: .5 is the middle one */
function valueAt(list,part){
  const s=[...list].sort((a,b)=>a-b),at=(s.length-1)*part,i=Math.floor(at);
  return s[i]+(s[Math.min(i+1,s.length-1)]-s[i])*(at-i);
}
/* The middle value of red, green and blue in the part of the photo that is shown in a box with this shape */
async function lightOf(photo,place,ratio){
  const cv=document.createElement("canvas"),c=cv.getContext("2d",{willReadFrequently:true});
  cv.width=LIGHT_W;cv.height=Math.round(LIGHT_W/ratio);
  drawFit(c,cv.width,cv.height,await loadImage(await photoUrl(photo.id,"thumb")),place||FIT_START,!!place);
  const px=c.getImageData(0,0,cv.width,cv.height).data;
  return [0,1,2].map(k=>Math.max(4,valueAt(px.filter((_,i)=>i%4===k),.5)));
}
/* How much each channel of every photo has to be multiplied by. Brightness and colour are looked at separately, so that
   a photo that is only dark keeps its colours. */
function lightGains(lights){
  const bright=lights.map(([r,g,b])=>r*.3+g*.59+b*.11);
  return lights.map((mine,i)=>{
    const near=(list,n)=>list.slice(Math.max(0,i-n),i+n+1),to=valueAt(near(bright,LIGHT_NEAR),.7);
    return mine.map((v,k)=>{
      const share=valueAt(near(lights,LIGHT_NEAR*2).map((l,j)=>l[k]/near(bright,LIGHT_NEAR*2)[j]),.5);
      return Math.max(1/LIGHT_MOST,Math.min(LIGHT_MOST,to*share/v));
    });
  });
}
/* What each value from 0 to 255 becomes. The brightest quarter bends towards white, so that nothing is burnt out and
   white stays white. */
function lightTable(gain){
  const knee=.75;
  return Uint8ClampedArray.from({length:256},(_,i)=>{
    const x=i/255,y=x*gain;
    if(gain>=1){
      if(y<=knee)return 255*y;
      return 255*(knee+(1-knee)*(1-(1-(y-knee)/(gain-knee))**((gain-knee)/(1-knee))));
    }
    const t=Math.max(0,(x-knee)/(1-knee));
    return 255*(y+(1-gain)*t*t);
  });
}
/* A photo that cannot be read gets the light of the one before it */
async function evenLight(photos,places,ratio,alive){
  const lights=[];
  for(const x of photos){
    if(!alive())return null;
    lights.push(await lightOf(x,places.get(x.id),ratio).catch(()=>lights[lights.length-1]||[128,128,128]));
  }
  return lightGains(lights).map(g=>g.map(lightTable));
}
function applyLight(cv,[r,g,b]){
  const c=cv.getContext("2d"),img=c.getImageData(0,0,cv.width,cv.height),px=img.data;
  for(let i=0;i<px.length;i+=4){px[i]=r[px[i]];px[i+1]=g[px[i+1]];px[i+2]=b[px[i+2]]}
  c.putImageData(img,0,0);
}
