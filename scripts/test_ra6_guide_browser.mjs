// Actual shared renderer, private installed Chromium and canonical loopback preview.
import {previewServer} from './serve_web_guides.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const [webRoot,workRoot,evidenceRoot]=process.argv.slice(2);
assert.ok(webRoot&&workRoot&&evidenceRoot,'web/work/evidence roots required');
const web=resolve(webRoot),work=resolve(workRoot),evidence=resolve(evidenceRoot);
const draft=join(web,'slide_boot_loader_for_RA6');
const declaration=JSON.parse(await readFile(join(draft,'web-site.json'),'utf8'));
const manifest={chapters:declaration.pages.map(p=>p.html.replace(/\.html$/,'')).filter(k=>k!=='print')};
const {server,base}=await previewServer(web,0);
const profile=join(work,'ra6_guide_browser_profile_'+process.pid);await mkdir(profile);
const child=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
  '--headless=new','--disable-background-networking','--disable-default-apps','--disable-extensions',
  '--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
],{windowsHide:true,stdio:'ignore'});
await writeFile(join(work,'browser_pid.json'),JSON.stringify({pid:child.pid}));
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
async function wait(action,label){
  for(let i=0;i<250;i++){try{const value=await action();if(value)return value;}catch{}await sleep(100);}
  throw Error('Timeout: '+label);
}
let socket,seq=0;
const pending=new Map(),errors=[],records=[];
const pdfOnly=process.env.RA6_PDF_ONLY==='1';
const selected=process.env.RA6_GUIDE_PAGES?process.env.RA6_GUIDE_PAGES.split(','):manifest.chapters;
let rootLink;
if(pdfOnly||process.env.RA6_GUIDE_PAGES){const previous=JSON.parse(await readFile(join(evidence,'browser_checks.json'),'utf8'));records.push(...previous.records.filter(r=>pdfOnly||!selected.includes(r.key)));rootLink=previous.rootLink;}
function call(method,params={}){return new Promise((ok,no)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);no(Error('CDP timeout: '+method));},15000);pending.set(id,{ok:r=>{clearTimeout(timer);ok(r);},no:e=>{clearTimeout(timer);no(e);}});socket.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression){const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function load(path,graphs=0){
  await call('Page.navigate',{url:base+path});
  await wait(()=>evaluate('document.readyState==="complete"&&!!document.querySelector("#content h1")'),path+' content');
  if(graphs)await wait(()=>evaluate('document.querySelectorAll(".mermaid svg").length==='+graphs),path+' diagrams');
  await wait(()=>evaluate('!document.querySelector(".loading,.render-error,.mermaid-fallback")'),path+' ready');
  await evaluate('document.fonts.ready.then(()=>true)');
  await evaluate('Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>null))).then(()=>true)');
}
async function capture(name){const r=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(work,name+'.png'),Buffer.from(r.data,'base64'));}
try{
  await wait(()=>readFile(join(work,'browser_registered.ok')),'registered browser');
  const pages=await wait(async()=>{const text=await readFile(join(profile,'DevToolsActivePort'),'utf8');return(await fetch('http://127.0.0.1:'+text.split(/\r?\n/)[0]+'/json/list')).json();},'private Chromium endpoint');
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,no)=>{socket.addEventListener('open',ok,{once:true});socket.addEventListener('error',no,{once:true});});
  socket.addEventListener('message',({data})=>{const r=JSON.parse(data),p=pending.get(r.id);if(p){pending.delete(r.id);r.error?p.no(Error(r.error.message)):p.ok(r.result);}if(r.method==='Runtime.exceptionThrown')errors.push(r.params.exceptionDetails.text);});
  await call('Page.enable');await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
  if(!pdfOnly){
  await load('/',1);
  rootLink=await evaluate(`(()=>{const a=[...document.querySelectorAll('#content a')].find(a=>a.textContent==='RA6 Bootloader');return a&&{text:a.textContent,href:a.pathname};})()`);
  assert.deepEqual(rootLink,{text:'RA6 Bootloader',href:'/slide_boot_loader_for_RA6/'});
  await evaluate(`([...document.querySelectorAll('#content a')].find(a=>a.textContent==='RA6 Bootloader')).click()`);
  await wait(()=>evaluate('location.pathname==="/slide_boot_loader_for_RA6/"&&!!document.querySelector(".guide-language-switch")'),'root entry click');
  await capture('ra6_root_entry_destination');
  for(const key of selected){
    const source=await readFile(join(draft,key+'.md'),'utf8');
    const graphs=[...source.matchAll(/^```mermaid/gm)].length;
    for(const lang of ['zh-Hant','en']){
      await call('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
      const route='/slide_boot_loader_for_RA6/'+key+'.html?lang='+lang;
      await load(route,graphs);
      const result=await evaluate(`(()=>{const ids=[...document.querySelectorAll('[id]')].map(n=>n.id);return {
        lang:document.documentElement.lang,title:document.querySelector('#content h1').textContent,
        duplicate:ids.filter((id,i)=>ids.indexOf(id)!==i),
        broken:[...document.querySelectorAll('a[href^="#"]')].filter(a=>!document.getElementById(decodeURIComponent(a.hash.slice(1)))).map(a=>a.hash),
        graphs:[...document.querySelectorAll('.mermaid svg')].map(s=>({title:s.querySelector('title')?.textContent,description:s.querySelector('desc')?.textContent,label:s.getAttribute('aria-labelledby'),described:s.getAttribute('aria-describedby')})),
        switchCount:document.querySelectorAll('.guide-language-switch a').length,
        width:innerWidth,scroll:document.documentElement.scrollWidth,
        englishNavigation:[...document.querySelectorAll('.guide-chapters a')].every(a=>new URL(a.href).searchParams.get('lang')==='en')};})()`);
      assert.equal(result.lang,lang);assert.deepEqual(result.duplicate,[],key);assert.deepEqual(result.broken,[],key);
      assert.equal(result.switchCount,2);assert.ok(result.scroll<=result.width+1,key+' desktop overflow');
      assert.equal(result.graphs.length,graphs);assert.ok(result.graphs.every(g=>g.title&&g.description&&g.label&&g.described),key+' diagram alternatives');
      if(lang==='en')assert.ok(result.englishNavigation,key+' English sidebar links');
      await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
      await evaluate('Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>null))).then(()=>true)');
      const narrow=await evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})');
      assert.ok(narrow.scroll<=narrow.width+1,key+' narrow overflow '+JSON.stringify(narrow));
      if(['index','serial-device','i2c-device'].includes(key))await capture(key+'_'+lang+'_narrow');
      records.push({key,language:lang,result,narrow});console.log('PASS browser '+key+' '+lang);
    }
  }
  await load('/slide_boot_loader_for_RA6/i2c-device.html#i2c-boot-flow',1);
  const switchTarget=await evaluate(`document.querySelector('.guide-language-switch a[lang="en"]').href`);
  assert.equal(new URL(switchTarget).hash,'#i2c-boot-flow');
  await evaluate(`document.querySelector('.guide-language-switch a[lang="en"]').click()`);
  await wait(()=>evaluate('document.documentElement.lang==="en"&&!!document.querySelector("#i2c-boot-flow")'),'language switch preserves topic');
  // Incoming links must preserve the selected language in all guide families.
  for(const site of ['slide_simple_renesas_isp_tool','slide_boot_loader_for_RL78','slide_boot_loader_for_RH850']){
    await load('/'+site+'/index.html?lang=en');
    const target=await evaluate(`(()=>{const a=[...document.querySelectorAll('#content a')].find(a=>a.pathname==='/slide_boot_loader_for_RA6/'||a.pathname==='/slide_boot_loader_for_RA6/index.html');return a&&a.href;})()`);
    assert.ok(target,'RA6 entry '+site);assert.equal(new URL(target).searchParams.get('lang'),'en');
    await call('Page.navigate',{url:target});
    await wait(()=>evaluate('document.documentElement.lang==="en"&&!!document.querySelector("#content h1")'),'English incoming '+site);
  }
  for(const language of ['zh-Hant','en']){
    for(const bus of ['i2c','uart','xmodem']){
      await load('/slide_simple_renesas_isp_tool/'+bus+'.html?lang='+language);
      const linked=await evaluate(`(()=>{const links=[...document.querySelectorAll('#content a')];return ['RL78','RH850','RA6'].map(p=>({p,device:links.some(a=>a.pathname==='/slide_boot_loader_for_'+p+'/${bus}-device.html'),wiring:links.some(a=>a.pathname==='/slide_boot_loader_for_'+p+'/'+(p==='RA6'?'serial-device':'examples')+'.html'&&!!a.hash)}));})()`);
      assert.ok(linked.every(r=>r.device&&r.wiring),'All-family device/wiring entries '+bus+' '+JSON.stringify(linked));
    }
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
    await load('/slide_simple_renesas_isp_tool/device-guides.html?lang='+language);
    const shortcuts=await evaluate(`(()=>{const p=[...document.querySelectorAll('#content p')].find(p=>p.querySelector('strong')&&p.textContent.includes(${JSON.stringify('MCU')}));return p&&[...p.querySelectorAll('a')].map(a=>({text:a.textContent,left:a.getBoundingClientRect().left,right:a.getBoundingClientRect().right,display:getComputedStyle(a).display}));})()`);
    assert.equal(shortcuts?.length,3,'Three visible platform shortcuts');assert.ok(shortcuts.every(a=>a.left>=0&&a.right<=390),'Shortcuts fit narrow screen');
    await capture('tool_shortcuts_'+language+'_narrow');
    await call('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
  }
  }
  const pdf=[];
  const modelFlows=[];
  if(process.env.RA6_CHECK_MODEL_FLOWS==='1'){
    const profiles=JSON.parse(await readFile(new URL('../docs/data/device_upgrade_paths.json',import.meta.url),'utf8'));
    for(const platform of ['RL78','RH850','RA6']){
      for(const lang of ['zh-Hant','en']){
        const route='/slide_boot_loader_for_'+platform+'/architecture.html?lang='+lang;
        await call('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
        await load(route);
        const ids=platform==='RA6'?['ra6m3-i2c','ra6m3-uart','ra6m3-xmodem']:profiles.filter(p=>p.platform===platform).map(p=>p.key);
        for(const id of ids){
          const valid=await evaluate(`(()=>{const a=document.getElementById(${JSON.stringify('boot-flow-')}+${JSON.stringify(id)});if(!a)return false; a.scrollIntoView();return !!a.closest('td')&&a.closest('tr').cells.length===4;})()`);
          assert.ok(valid,'Actual model anchor and four-column row '+id+' '+lang);
        }
        await evaluate('document.getElementById("model-boot-flows").scrollIntoView()');
        await capture(platform+'_model_flows_'+lang);
        await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
        const bounds=await evaluate('({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})');
        assert.ok(bounds.scroll<=bounds.client+1,route+' document overflow');
        modelFlows.push({platform,lang,anchors:ids,bounds});
      }
    }
  }
  for(const lang of process.env.RA6_NO_PDF==='1'?[]:['zh-Hant','en']){
    const markdown=await readFile(join(draft,lang==='en'?'print.en.md':'print.md'),'utf8');
    const count=[...markdown.matchAll(/^```mermaid/gm)].length;
    await call('Emulation.setDeviceMetricsOverride',{width:1100,height:900,deviceScaleFactor:1,mobile:false});
    await load('/slide_boot_loader_for_RA6/print.html?lang='+lang,count);
    // Printed links to existing shared guides use their public owner, not the
    // temporary loopback server. Book-local anchors remain PDF destinations.
    await evaluate(`(()=>{
      const style=document.createElement('style');style.textContent='@media print{.guide-language-switch{display:none!important}}';document.head.appendChild(style);
      for(const a of document.querySelectorAll('#content a[href]')){
        const u=new URL(a.href);
        if(u.origin===location.origin&&(/^\\/(slide_boot_loader_for_RL78|slide_boot_loader_for_RH850|slide_simple_renesas_isp_tool)\\//.test(u.pathname)||u.pathname.startsWith('/slide_boot_loader_for_RA6/data/'))){
          a.href='https://released.github.io'+u.pathname+u.search+u.hash;
        }
      }
      return true;
    })()`);
    await call('Emulation.setEmulatedMedia',{media:'print'});
    const tables=await evaluate('[...document.querySelectorAll("#content table")].map(t=>({width:t.clientWidth,scroll:t.scrollWidth,display:getComputedStyle(t).display}))');
    assert.ok(tables.every(t=>t.display==='table'&&t.scroll<=t.width+1),'Printed tables must expose every column without a scroll viewport');
    const r=await call('Page.printToPDF',{printBackground:true,preferCSSPageSize:true,displayHeaderFooter:false,generateTaggedPDF:true});
    const bytes=Buffer.from(r.data,'base64'),name='RA6_BOOTLOADER_'+lang+'.pdf';
    await writeFile(join(draft,name),bytes);pdf.push({name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
    await call('Emulation.setEmulatedMedia',{media:''});
  }
  assert.deepEqual(errors,[],'browser runtime exceptions');
  await writeFile(join(evidence,'browser_checks.json'),JSON.stringify({outcome:'PASS',rootLink,records,modelFlows,pdf,errors},null,2));
}catch(error){
  await writeFile(join(evidence,'browser_failure.json'),JSON.stringify({error:String(error),records,errors},null,2));
  if(socket?.readyState===WebSocket.OPEN)await capture('ra6_failure');
  throw error;
}finally{
  if(socket?.readyState===WebSocket.OPEN){await Promise.race([call('Browser.close'),sleep(2000)]);socket.close();}
  await Promise.race([new Promise(ok=>child.once('exit',ok)),sleep(5000)]);
  if(child.exitCode===null)child.kill();
  await new Promise(ok=>server.close(ok));
}
