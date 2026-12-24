/* Minimal static server for the tests. override(path) may return other content for a file. */
const http=require("http"),fs=require("fs"),path=require("path"),ROOT=path.join(__dirname,"..");
const TYPES={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".webmanifest":"application/manifest+json"};
module.exports=function(port,override=()=>null){
  return http.createServer((q,r)=>{
    let u=decodeURIComponent(q.url.split("?")[0]).replace(/^\/mina-vaxter/,"");
    if(u.endsWith("/"))u+="index.html";
    fs.readFile(path.join(ROOT,u),(e,b)=>{
      if(e){r.writeHead(404);r.end();return}
      r.writeHead(200,{"content-type":TYPES[path.extname(u)]||"application/octet-stream"});
      r.end(override(u)||b);
    });
  }).listen(port);
};
