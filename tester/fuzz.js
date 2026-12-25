/* Generates plants with random, mostly invalid values. The sequence is fixed, so failures can be reproduced. */
module.exports=function(){
let seed=12345;
  const rnd=n=>{seed=(seed*1103515245+12345)&0x7fffffff;return (seed>>8)%n},pick=a=>a[rnd(a.length)];
  const day=()=>pick(['2026-01-01','2026-12-24','2026-12-31','2027-05-01','2024-02-29','2026-02-30','','igår',null,undefined,20261224,'2026-6-1','0001-01-01']);
  const val=()=>pick(['',null,undefined,0,-5,'12','12,5','abc',NaN,Infinity,1e12,true,[],{},'<img src=x onerror=alert(1)>','🌿']);
  const maybe=(k,f)=>rnd(3)?{[k]:f()}:{};
  const photo=i=>pick([null,'x',{},{id:'p'+i,date:day(),data:pick(['data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==','data:','nope',undefined]),newLeaf:pick([true,false,undefined,'ja']),newLeafPending:pick([true,false]),rootPhoto:pick([true,false,false]),closeUp:pick([true,false,'x']),issue:val(),note:val()}]);
  const doc=i=>pick([null,{id:'d'+i,date:day(),height:val(),leaves:val(),shoots:val(),largestLeaf:val(),ppfd:val(),humidity:val(),temperature:val(),pot:val(),repotted:val(),lost:val(),white:val(),cleaned:val(),turned:val(),watered:val(),fertilized:val(),note:val(),damagePhoto:pick([undefined,true,'data:x','x'])}]);
  let k=0;const plant=()=>{k++;return {id:'f'+k,...maybe('name',val),...maybe('createdAt',day),...maybe('group',()=>pick(['monstera','other','x',null])),...maybe('photos',()=>pick([null,'x',Array.from({length:rnd(8)},(_,i)=>photo(k+'x'+i))])),...maybe('documents',()=>pick([null,{},Array.from({length:rnd(8)},(_,i)=>doc(k+'x'+i))])),
 ...maybe('parentId',()=>pick(['f'+k,'f'+(k-1),'f'+(k+1),'nope',null,5])),...maybe('repot',()=>pick([null,'x',{every:val(),since:day(),snooze:day()},{every:12,since:day()}])),...maybe('left',()=>pick([null,'x',{reason:pick(['dead','gift','x',null]),date:day(),note:val()}])),...maybe('order',val),...maybe('hints',()=>pick([null,'x',{dry:day(),x:val()}])),
 ...maybe('cutting',()=>pick([null,'x',{startDate:'2026-10-01',medium:'Vatten',change:{every:7,since:day(),snooze:day()}},{startDate:day(),medium:val(),change:pick([null,'x',{every:val(),since:day()}]),pottedDate:day(),firstRoots:day(),rootsSnooze:day(),logs:pick([null,'x',[null,{date:day(),roots:val()},{id:'l',date:'2026-12-01',roots:3}]])}])),
 ...maybe('water',()=>pick([null,'x',{every:val(),season:val(),log:pick([null,'x',[day(),day()]]),since:day(),snooze:day()}])),...maybe('feed',()=>pick([null,{every:val(),since:day(),snooze:day()}])),
 ...maybe('sale',()=>pick([null,5,{price:val(),note:val(),since:day(),sold:pick([true,false]),soldDate:day(),soldPrice:val()}])),...maybe('info',()=>pick([null,'x',{sort:val(),plats:val(),kruka:val(),jord:val(),lampa:val(),kopt:day(),fran:val(),pris:val(),not:val()}])),...maybe('remind',val),...maybe('remindEvery',val),...maybe('issues',()=>pick([null,'x',[null,{},{id:'i1',type:val(),since:day(),every:val(),treatments:pick([null,'x',[day(),day()]]),solved:day(),snooze:day(),note:val()}]])),...maybe('trashedAt',()=>pick([undefined,undefined,undefined,day()]))}};
  return n=>Array.from({length:n},plant);
};
