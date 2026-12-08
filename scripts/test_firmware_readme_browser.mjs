// Private GFM/Mermaid preview using the already selected guide renderer versions.
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {verifyFirmwareBuildCopy} from './verify_guide_copy.mjs';

const [deviceArg,workArg,evidenceArg,catalogArg]=process.argv.slice(2);
assert.ok(deviceArg&&workArg&&evidenceArg&&catalogArg);
const device=resolve(deviceArg),work=resolve(workArg),evidence=resolve(evidenceArg);
const catalog=JSON.parse(await readFile(catalogArg,'utf8'));
const documents={},languages={};
for(const [name,spec] of Object.entries(catalog.projects))for(const [language,file] of Object.entries(spec.languages||catalog.languages)){
  documents['/'+name+'/'+file]=await readFile(join(device,name,file),'utf8');
  languages['/'+name+'/'+file]=language==='en'?'en':'zh-Hant';
}
const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="readme-language" content="SOURCE_LANG"><title>Local README preview</title>
<script src="https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js" integrity="sha384-/TQbtLCAerC3jgaim+N78RZSDYV7ryeoBCVqTuzRrFec2akfBkHS7ACQ3PQhvMVi" crossorigin="anonymous"></script>
<script src="https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js" integrity="sha384-rbtjAdnIQE/aQJGEgXrVUlMibdfTSa4PQju4HDhN3sR2PmaKFzhEafuePsl9H/9I" crossorigin="anonymous"></script>
<style>body{margin:0;color:#1f2328;background:white;font:16px/1.6 Arial,"Microsoft JhengHei",sans-serif}main{max-width:1012px;padding:32px;margin:auto;overflow-wrap:anywhere}h1,h2{border-bottom:1px solid #d1d9e0;padding-bottom:.3em;line-height:1.3}h1{font-size:30px}h2{font-size:24px;margin-top:24px}a{color:#0969da}pre{overflow:auto;background:#f6f8fa;padding:16px;overflow-wrap:normal}code{font:85% Consolas,monospace;background:#f6f8fa;padding:2px 4px}pre code{padding:0}table{border-collapse:collapse;display:block;max-width:100%;overflow:auto}th,td{border:1px solid #d1d9e0;padding:6px 13px}th{background:#f6f8fa}.mermaid{overflow:auto}.mermaid svg{max-width:100%;height:auto}@media(max-width:600px){main{padding:16px}}</style></head><body><main id="content"></main>
<script>window.renderReadme=async function(source,language){
document.documentElement.lang=language;document.querySelector('#content').innerHTML=marked.parse(source,{gfm:true});
for(const code of document.querySelectorAll('pre code.language-mermaid')){const graph=document.createElement('div');graph.className='mermaid';graph.textContent=code.textContent;code.parentElement.replaceWith(graph);}
mermaid.initialize({startOnLoad:false,securityLevel:'strict',flowchart:{htmlLabels:false},theme:'default'});
await mermaid.run({querySelector:'.mermaid'});await document.fonts.ready;return true;};
fetch('/source'+location.pathname).then(r=>r.text()).then(s=>renderReadme(s,document.querySelector('meta[name="readme-language"]').content)).then(()=>window.ready=true).catch(e=>window.failure=String(e));</script></body></html>`;
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path.startsWith('/source/')&&documents[path.slice(7)]){res.setHeader('Content-Type','text/plain; charset=utf-8');res.end(documents[path.slice(7)]);}
  else if(documents[path]){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html.replace('SOURCE_LANG',languages[path]));}
  else{res.statusCode=404;res.end('Not found');}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const base='http://127.0.0.1:'+server.address().port;
const profile=join(work,'readme_profile');await mkdir(profile);
const child=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
  '--headless=new','--disable-background-networking','--disable-default-apps','--disable-extensions',
  '--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
],{windowsHide:true,stdio:'ignore'});
await writeFile(join(work,'browser_pid.json'),JSON.stringify({pid:child.pid}));
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
async function wait(action,label){for(let i=0;i<250;i++){try{if(await action())return;}catch{}await sleep(100);}throw Error('Timeout: '+label);}
let socket,seq=0;const pending=new Map(),errors=[],records=[];
function call(method,params={}){return new Promise((ok,no)=>{const id=++seq;pending.set(id,{ok,no});socket.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression){const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function capture(name){const r=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(work,name+'.png'),Buffer.from(r.data,'base64'));}
try{
  await wait(()=>readFile(join(work,'browser_registered.ok')),'registered browser');
  let pages;
  await wait(async()=>{const port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();return pages.length;},'CDP');
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,no)=>{socket.addEventListener('open',ok,{once:true});socket.addEventListener('error',no,{once:true});});
  socket.addEventListener('message',({data})=>{const r=JSON.parse(data),p=pending.get(r.id);if(p){pending.delete(r.id);r.error?p.no(Error(r.error.message)):p.ok(r.result);}if(r.method==='Runtime.exceptionThrown')errors.push(r.params.exceptionDetails.text);});
  await call('Page.enable');await call('Runtime.enable');
  const first=Object.keys(documents)[0];await call('Page.navigate',{url:base+first});
  await wait(()=>evaluate('window.ready===true'),'renderer');
  const samples=new Set(['RL78_F13_Boot_loader_CAN_app','RL78_F24_CAN_FD_Transfer','RL78_F24_ISP_Boot_loader_UART','RL78_G16_ISP_Boot_loader_Xmodem','RL78_G22_ISP_Boot_loader_I2C_app','Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem_app','Sample_Project_RA6M3_I2C_Slave_Transfer']);
  for(const [path,source] of Object.entries(documents)){
    const language=languages[path];
    await call('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
    await evaluate('renderReadme('+JSON.stringify(source)+','+JSON.stringify(language)+')');
    const r=await evaluate(`(()=>{const c=document.querySelector('#content');return {h1:c.querySelectorAll('h1').length,headings:c.querySelectorAll('h1,h2,h3,h4,h5,h6').length,tables:[...c.querySelectorAll('table')].map(t=>t.rows.length),lists:c.querySelectorAll('li').length,code:c.querySelectorAll('pre code').length,text:c.innerText,language:document.documentElement.lang,nav:[...c.querySelectorAll('p')[0].querySelectorAll('a')].map(a=>a.getAttribute('href')),graphs:[...c.querySelectorAll('.mermaid svg')].map(s=>({title:!!s.querySelector('title'),description:!!s.querySelector('desc')})),width:innerWidth,scroll:document.documentElement.scrollWidth};})()`);
    const spec=catalog.projects[path.split('/')[1]],files=spec.languages||catalog.languages;
    assert.equal(r.h1,1,path);assert.deepEqual(r.nav,[files['zh-TW'],files.en],path);
    assert.ok(!/\?{3,}|\uFFFD/.test(r.text),path);assert.ok(r.scroll<=r.width+1,path+' body overflow');
    assert.equal(r.graphs.length,(source.match(/^\x60\x60\x60mermaid/gm)||[]).length,path+' graph count');
    assert.ok(r.graphs.every(g=>g.title&&g.description),path+' graph accessibility');
    assert.ok(r.lists>0,path+' actual list layout');
    const name=path.split('/')[1];
    const flow=await evaluate(`(()=>{const c=document.querySelector('#content');const a=[...c.querySelectorAll('a')].filter(a=>a.hash.startsWith('#boot-flow-'));return {links:a.map(a=>a.href),details:[...c.querySelectorAll('details')].map(d=>({open:d.open,summary:d.querySelector('summary')?.textContent,previous:d.previousElementSibling?.textContent}))};})()`);
    assert.equal(flow.links.length,1,path+' one direct model-flow entry');
    verifyFirmwareBuildCopy(source,path);
    assert.ok(!/(?:command[ -]line build|選用命令列|命令列建置)/i.test(r.text),path+' rendered IDE workflow');
    if(language==='zh-Hant'&&samples.has(name))await capture(name+'_desktop');
    if(language==='zh-Hant'&&name==='RL78_G22_ISP_Boot_loader_I2C_app'){
      await evaluate(`([...document.querySelectorAll('#content h2')].find(h=>h.textContent==='Smart Configurator')).scrollIntoView()`);
      await capture(name+'_scfg');await evaluate('scrollTo(0,0)');
    }
    if(name==='Sample_Project_RA6M3_ISP_Boot_loader_UART'){
      const heading=language==='zh-Hant'?'Boot 啟動與 RAM 執行':'Boot startup and RAM execution';
      const items=await evaluate(`(()=>{const h=[...document.querySelectorAll('#content h2')].find(h=>h.textContent===${JSON.stringify(heading)});h.scrollIntoView();return [...h.nextElementSibling.querySelectorAll('li')].map(li=>li.textContent);})()`);
      assert.equal(items.length,6,path+' startup and handoff bullets');
      assert.ok(items[4].includes('MSP/PSP')&&items[5].includes('SystemInit()'),path+' actual monitor handoff copy');
      if(language==='zh-Hant')await capture(name+'_handoff');
      await evaluate('scrollTo(0,0)');
    }
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
    const narrow=await evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})');
    assert.ok(narrow.scroll<=narrow.width+1,path+' narrow body overflow');
    if(language==='zh-Hant'&&samples.has(name))await capture(name+'_narrow');
    delete r.text;records.push({path,...r,narrow});
  }
  for(const [name,spec] of Object.entries(catalog.projects)){
    const files=spec.languages||catalog.languages;
    const en=records.find(r=>r.path==='/'+name+'/'+files.en),zh=records.find(r=>r.path==='/'+name+'/'+files['zh-TW']);
    assert.equal(zh.headings,en.headings,name+' headings');assert.deepEqual(zh.tables,en.tables,name+' complete table rows');assert.equal(zh.code,en.code,name+' complete code samples');
  }
  // Exercise the real relative language links in a representative repository.
  const [representative,spec]=Object.entries(catalog.projects)[0];
  const files=spec.languages||catalog.languages;
  const route='/'+representative+'/'+files.en;
  await call('Page.navigate',{url:base+route});await wait(()=>evaluate('window.ready===true'),'English entry');
  await evaluate(`document.querySelector('#content p a').click()`);await wait(()=>evaluate('window.ready===true&&document.documentElement.lang==="zh-Hant"'),'Chinese switch');
  await evaluate(`document.querySelectorAll('#content p a')[1].click()`);await wait(()=>evaluate('window.ready===true&&document.documentElement.lang==="en"'),'English switch');
  assert.deepEqual(errors,[]);
  await writeFile(join(evidence,'browser_checks.json'),JSON.stringify({outcome:'PASS',pages:records.length,records,languageSwitch:'PASS',errors},null,2));
  await writeFile(join(work,'browser_result.json'),JSON.stringify({outcome:'PASS',pages:records.length}));
  console.log('PASS: '+records.length+' rendered README pages, desktop/narrow, tables/code/diagram parity and reciprocal language clicks');
}catch(error){await writeFile(join(evidence,'browser_failure.json'),JSON.stringify({error:String(error),records,errors},null,2));throw error;}
finally{
  if(socket?.readyState===WebSocket.OPEN){await Promise.race([call('Browser.close'),sleep(2000)]);socket.close();}
  await Promise.race([new Promise(ok=>child.once('exit',ok)),sleep(5000)]);if(child.exitCode===null)child.kill();
  await new Promise(ok=>server.close(ok));
}
