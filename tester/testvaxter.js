// Bygger en påhittad backup med testväxter (inga riktiga bilder)
module.exports = function(){
  const iso=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};
  const svg=(c,s,t)=>"data:image/svg+xml;base64,"+Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750"><rect width="600" height="750" fill="#dfe6d2"/><ellipse cx="300" cy="${520-s}" rx="${80+s}" ry="${110+s}" fill="${c}"/><rect x="230" y="560" width="140" height="130" fill="#9a6b4a"/><text x="20" y="50" font-size="34" font-family="sans-serif">${t}</text></svg>`).toString("base64");
  const ph=(id,n,c,s,o={})=>({id,date:iso(n),data:svg(c,s,id),newLeaf:false,newLeafPending:false,rootPhoto:false,note:"",...o});
  return {app:"MonsteraTimeline",version:1,exportedAt:new Date().toISOString(),plants:[
    {id:"albo1",name:"Albo #1",createdAt:iso(-210),group:"monstera",
      photos:[ph("a1",-210,"#2f7a4f",10),ph("a2",-170,"#2f7a4f",30,{newLeaf:true}),ph("a3",-128,"#2f7a4f",55,{newLeaf:true,note:"Första fenestreringen"}),ph("a4",-90,"#2f7a4f",80,{newLeaf:true}),ph("a5",-40,"#2f7a4f",110,{newLeaf:true}),ph("a6",-9,"#2f7a4f",130,{newLeafPending:true}),ph("ar1",-60,"#c9a36a",10,{rootPhoto:true,note:"Vita rötter"})],
      documents:[
        {id:"d1",date:iso(-200),height:"42",leaves:"3",shoots:"",largestLeaf:"14",ppfd:"110",humidity:"45",temperature:"21",watered:true,fertilized:false,repotted:true,pruned:false,note:"Ny jord"},
        {id:"d2",date:iso(-140),height:"55",leaves:"5",shoots:"1",largestLeaf:"19",ppfd:"150",humidity:"50",temperature:"22",watered:true,fertilized:true,repotted:false,pruned:false,note:""},
        {id:"d3",date:iso(-70),height:"71",leaves:"6",shoots:"",largestLeaf:"26",ppfd:"210",humidity:"55",temperature:"22",watered:false,fertilized:true,repotted:false,pruned:false,note:""},
        {id:"d4",date:iso(-12),height:"82",leaves:"7",shoots:"",largestLeaf:"31",ppfd:"260",humidity:"60",temperature:"21.5",watered:true,fertilized:false,repotted:false,pruned:false,note:"Ser fin ut"}]},
    {id:"thai",name:"Thai Constellation",createdAt:iso(-20),group:"monstera",parentId:"albo1",cutting:{startDate:iso(-20),medium:"Sphagnum",pottedDate:null,firstRoots:null,logs:[]},photos:[ph("t1",-19,"#7fae7a",0),ph("t2",-3,"#7fae7a",15)],documents:[]},
    {id:"del",name:"Deliciosa",createdAt:iso(-100),group:"monstera",sale:{price:450,note:"3 blad",since:iso(-5),sold:false},photos:[ph("e1",-90,"#356b45",40),ph("e2",-50,"#356b45",50,{newLeaf:true}),ph("e3",-20,"#356b45",70,{newLeaf:true})],documents:[]},
    {id:"sold",name:"Såld planta",createdAt:iso(-150),group:"monstera",sale:{price:300,note:"",since:iso(-60),sold:true,soldDate:iso(-30),soldPrice:280},photos:[],documents:[]},
    {id:"hoya",name:"Porslinsblomma",createdAt:iso(-60),group:"other",water:{every:12,season:true,log:[iso(-30)],since:iso(-60)},photos:[ph("h1",-58,"#4d8a63",5),ph("h2",-6,"#4d8a63",25)],documents:[]},
    {id:"ros",name:"Rosstickling",createdAt:iso(-15),group:"other",water:{every:4,season:true,log:[iso(-1)],since:iso(-15)},photos:[ph("r1",-14,"#a5475f",5)],documents:[]}
  ]};
};
