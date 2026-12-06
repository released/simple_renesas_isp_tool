// Shared loopback preview for the canonical website; no private source overlay.
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
export async function previewServer(webRoot,port=0){
 const web=resolve(webRoot);assert.equal(web.split(/[\\/]/).at(-1),'released.github.io');
 const mime={'.html':'text/html','.md':'text/plain','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.pdf':'application/pdf'};
 const server=createServer(async(req,res)=>{
  try{
   let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   if(path==='/favicon.ico'){res.writeHead(204).end();return;}
   assert.ok(!path.startsWith('/docs/internal/'),'Private records are unavailable');
   if(path==='/'||path.endsWith('/'))path+='index.html';
   const file=resolve(web,'.'+path);assert.ok(file.startsWith(web+sep),'Traversal rejected');
   assert.ok((await stat(file)).isFile());const bytes=await readFile(file);
   const type=mime[extname(file)]||'application/octet-stream';
   res.writeHead(200,{'Content-Type':type+(type.startsWith('text/')||type==='application/json'?'; charset=utf-8':''),'Cache-Control':'no-store'});res.end(bytes);
  }catch{res.writeHead(404).end('Preview resource unavailable');}
 });
 await new Promise((ok,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',ok);});
 return {server,base:'http://127.0.0.1:'+server.address().port};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.ok(process.argv[2],'Supply the canonical website root');
 const {server,base}=await previewServer(process.argv[2],Number(process.argv[3]||0));
 console.log('Guide preview: '+base+'/');
 process.on('SIGINT',()=>server.close());process.on('SIGTERM',()=>server.close());
}
