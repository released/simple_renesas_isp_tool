import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const [work, manifestPath]=process.argv.slice(2);
const entries=JSON.parse(await readFile(manifestPath,'utf8'));
const profile=join(work,'guide_browser_profile');
await mkdir(profile,{recursive:true});
const child=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
  '--headless=new','--disable-background-networking','--disable-default-apps',
  '--disable-extensions','--no-first-run','--disable-gpu','--remote-debugging-port=0',
  '--user-data-dir='+profile,'about:blank'
],{windowsHide:true,stdio:'ignore'});
await writeFile(join(work,'guide_browser_pid.json'),JSON.stringify({pid:child.pid}));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function wait(action,label){
  for(let index=0;index<300;index++){
    try{const result=await action();if(result)return result;}catch{}
    await sleep(100);
  }
  throw Error('Timeout: '+label);
}
let socket,sequence=0;
const pending=new Map();
function call(method,params={}){
  return new Promise((resolve,reject)=>{
    const id=++sequence;pending.set(id,{resolve,reject});
    socket.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression){
  const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
try{
  await wait(()=>readFile(join(work,'guide_browser_registered.ok')),'browser registration');
  const pages=await wait(async()=>{
    const text=await readFile(join(profile,'DevToolsActivePort'),'utf8');
    const port=text.split(/\r?\n/)[0];
    const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    return pages.some(page=>page.type==='page') ? pages : null;
  },'private Chromium endpoint');
  socket=new WebSocket(pages.find(page=>page.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{
    socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});
  });
  socket.addEventListener('message',({data})=>{
    const result=JSON.parse(data), request=pending.get(result.id);
    if(request){pending.delete(result.id);result.error?request.reject(Error(result.error.message)):request.resolve(result.result);}
  });
  await call('Page.enable');await call('Network.enable');
  await call('Network.setBlockedURLs',{urls:['*']});
  const mermaid=await readFile('D:/SourceCode/python/simple_markdown_mermaid_tool/src/markdown_mermaid_tool/static/vendor/mermaid.min.js','utf8');
  const style=`body{font:16px/1.65 'Microsoft JhengHei',sans-serif;color:#17212b;max-width:960px;margin:28px auto;padding:0 20px}
h1,h2,h3{line-height:1.35}h2{margin-top:1.8em}a{color:#005e99}table{border-collapse:collapse;width:100%;font-size:.95em}
td,th{border:1px solid #ccd1d5;padding:7px 10px;text-align:left;overflow-wrap:anywhere}th{background:#f1f4f7}
code{font-family:Consolas,monospace;font-size:.9em;overflow-wrap:anywhere;word-break:break-word}
pre{background:#f4f5f6;padding:12px;white-space:pre-wrap}svg{max-width:100%;height:auto}.mermaid{background:white;text-align:center}
@media print{@page{size:A4;margin:12mm}body{font-size:10.5pt;max-width:none;margin:0;padding:0}h1{font-size:22pt}
h2{font-size:16pt;break-after:avoid-page}h3{break-after:avoid-page}table,pre,.mermaid,.mermaid svg{break-inside:avoid-page}
.flow-start{break-before:page}.mermaid svg{max-height:200mm}a{text-decoration:none}p,li{orphans:3;widows:3}}`;
  const records=[];
  for(const entry of entries){
    await call('Emulation.setDeviceMetricsOverride',{width:1100,height:850,deviceScaleFactor:1,mobile:false});
    const body=await readFile(entry.body,'utf8');
    const html='<!doctype html><html lang="zh-Hant"><meta charset="UTF-8"><title>'+entry.title+'</title><style>'+style+'</style><body>'+body+'</body></html>';
    const {frameTree}=await call('Page.getFrameTree');
    await call('Page.setDocumentContent',{frameId:frameTree.frame.id,html});
    await evaluate(mermaid+'\n;true');
    const metrics=await evaluate(`(async()=>{
      mermaid.initialize({startOnLoad:false,securityLevel:'strict',theme:'neutral',flowchart:{htmlLabels:false,useMaxWidth:true}});
      for(const code of document.querySelectorAll('code.language-mermaid')){
        const pre=code.parentElement;pre.className='mermaid';pre.textContent=code.textContent;
      }
      await mermaid.run({nodes:document.querySelectorAll('.mermaid')});await document.fonts.ready;
      for(const heading of document.querySelectorAll('h2,h3')){
        heading.id=heading.textContent.trim().replaceAll(' ','-');
        if(heading.nextElementSibling?.classList.contains('mermaid'))heading.classList.add('flow-start');
      }
      return {diagrams:document.querySelectorAll('.mermaid svg').length,
        external:[...document.querySelectorAll('[src],link[href]')].map(node=>node.src||node.href),
        words:document.body.textContent.length,
        svg:[...document.querySelectorAll('.mermaid svg')].map(svg=>({width:svg.viewBox.baseVal.width,height:svg.viewBox.baseVal.height}))};
    })()`);
    assert.equal(metrics.diagrams,entry.diagrams,entry.name+' diagrams');
    assert.equal(metrics.external.length,0,'offline dependencies');
    const standalone=await evaluate('"<!doctype html>\\n"+document.documentElement.outerHTML');
    assert.ok(!/<script\b/i.test(standalone));
    await writeFile(join(entry.project,'docs/PROJECT_GUIDE.html'),standalone);
    const {data}=await call('Page.printToPDF',{printBackground:true,preferCSSPageSize:true,displayHeaderFooter:false,generateTaggedPDF:true});
    const pdf=Buffer.from(data,'base64');await writeFile(join(entry.project,'docs/PROJECT_GUIDE.pdf'),pdf);
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
    const narrow=await evaluate('({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})');
    assert.ok(narrow.scroll<=narrow.width+1,entry.name+' narrow horizontal overflow');
    if(entry.review){
      await call('Emulation.setDeviceMetricsOverride',{width:1100,height:850,deviceScaleFactor:1,mobile:false});
      const screenshot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
      await writeFile(join(work,entry.name+'_html.png'),Buffer.from(screenshot.data,'base64'));
    }
    records.push({name:entry.name,markdownSha256:hash(await readFile(join(entry.project,'docs/PROJECT_GUIDE.md'))),
      htmlSha256:hash(standalone),pdfSha256:hash(pdf),metrics,narrow});
    console.log('PASS offline HTML/PDF '+entry.name+' diagrams='+metrics.diagrams);
  }
  await writeFile(join(work,'guide_exports.json'),JSON.stringify(records,null,2));
}finally{
  if(socket?.readyState===WebSocket.OPEN){await Promise.race([call('Browser.close'),sleep(2000)]);socket.close();}
  await Promise.race([new Promise(resolve=>child.once('exit',resolve)),sleep(5000)]);
  if(child.exitCode===null)child.kill();
}
