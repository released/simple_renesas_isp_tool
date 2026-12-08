// Real installed Chromium, private profile and loopback-only preview. No dependencies.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {existsSync} from 'node:fs';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {resolve,join,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readerJourneys,readerSupportJourneys} from './guide_reader_journeys.mjs';
const tool=resolve(fileURLToPath(new URL('../',import.meta.url)));
const candidate=resolve(process.argv[2]||'');
const web=existsSync(join(candidate,'released.github.io/web-site.json'))?join(candidate,'released.github.io'):candidate;
assert.ok(process.argv[2],'supply explicit local web root');
const out=process.env.FIRMWARE_BROWSER_WORK
  ?join(resolve(process.env.FIRMWARE_BROWSER_WORK),'browser')
  :join(tool,'tmp/internal/tests/web_browser_'+Date.now());
await mkdir(out,{recursive:true});
const mime={'.html':'text/html','.md':'text/plain','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'};
let missingEnglishRoute=null;
const server=createServer(async(req,res)=>{try{
  let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(path===missingEnglishRoute){res.writeHead(404).end('Controlled missing English source fixture');return;}
  if(path==='/favicon.ico'){res.writeHead(204).end();return;}
  const preview=/^\/__rh850_(serial|can)__\/(.*)$/.exec(path);
  if(preview){
    const name=preview[1]==='serial'?'RH850_ISP_DEVICE_DESIGN_zh-TW.md':'RH850_CAN_DEVICE_GUIDE_zh-TW.md';
    if(!preview[2]||preview[2]==='index.html'){
      const html=await readFile(join(web,'slide_boot_loader_for_RL78/index.html'),'utf8');
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html
        .replace('  <script src="guide-routes.js"></script>','')
        .replaceAll('RL78 Bootloader','RH850 '+(preview[1]==='serial'?'Serial ISP':'CAN Device')));return;
    }
    const doc=preview[2]==='index.md'?name:preview[2];
    assert.ok(!doc.includes('/')&&!doc.includes('\\')&&/\.(md|pdf)$/.test(doc),'only named document preview');
    res.writeHead(200,{'Content-Type':doc.endsWith('.pdf')?'application/pdf':'text/plain; charset=utf-8'}).end(await readFile(join(tool,'docs',doc)));return;
  }
  if(path==='/')path='/index.html';
  if(path.endsWith('/'))path+='index.html';
  const target=resolve(web,'.'+path);
  assert.ok(target.startsWith(web+sep),'path outside preview root');
  assert.ok((await stat(target)).isFile(),'not a file');
  res.writeHead(200,{'Content-Type':(mime[extname(target)]||'application/octet-stream')+'; charset=utf-8','Cache-Control':'no-store'}).end(await readFile(target));
}catch(e){console.error('Preview 404:',req.url,String(e));res.writeHead(404).end(String(e));}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const chrome=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
assert.ok(chrome,'installed browser required');
const profile=join(out,'profile');await mkdir(profile);
const child=spawn(chrome,['--headless=new','--disable-default-apps','--disable-background-networking','--disable-gpu','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(test,label,timeout=45000){const end=Date.now()+timeout;while(Date.now()<end){try{if(await test())return;}catch(error){if(!/Inspected target navigated or closed|Execution context was destroyed|Cannot find context/.test(String(error)))throw error;}await pause(100);}throw Error('Timeout: '+label);}
let socket;let next=0;const pending=new Map();const errors=[];const results=[];const navigation=[];
async function call(method,params={}){const id=++next;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression){const value=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(value.exceptionDetails)throw Error(JSON.stringify(value.exceptionDetails));return value.result.value;}
async function capture(name){const {data}=await call('Page.captureScreenshot',{format:'png'});await writeFile(join(out,name+'.png'),Buffer.from(data,'base64'));}
try{
  const portFile=join(profile,'DevToolsActivePort');let port;
  await wait(async()=>{try{const data=await readFile(portFile,'utf8');port=data.split(/\r?\n/)[0];return /^\d+\r?\n\/devtools\/browser\//.test(data);}catch(e){if(['ENOENT','EBUSY'].includes(e.code))return false;throw e;}},'private browser startup');
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true});});
  socket.addEventListener('message',({data})=>{
    const message=JSON.parse(data);
    if(message.id&&pending.has(message.id)){const p=pending.get(message.id);pending.delete(message.id);if(message.error)p.reject(Error(message.error.message));else p.resolve(message.result);}
    if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.text);
    if(message.method==='Log.entryAdded'&&message.params.entry.level==='error')errors.push(message.params.entry.text+' '+(message.params.entry.url||''));
  });
  await call('Page.enable');await call('Runtime.enable');await call('Log.enable');
  const paths=process.argv.slice(3);
  for(const path of paths.length?paths:['/','/slide_boot_loader_for_RL78/','/slide_simple_renesas_isp_tool/','/__rh850_serial__/','/__rh850_can__/']){
    const requested=new URL(path,base);let expected=new URL(requested);
    const legacy=/^\/(slide_(?:boot_loader_for_(?:RL78|RH850)|simple_renesas_isp_tool))\/(?:[a-z-]+\.html)?$/.exec(requested.pathname);
    if(legacy&&requested.hash){
      const map=JSON.parse(await readFile(join(web,legacy[1],'guide-map.json'),'utf8'));
      const item=map.aliases[decodeURIComponent(requested.hash.slice(1))];
      const name=requested.pathname.split('/').at(-1)||'index.html';
      const current=await readFile(join(web,legacy[1],name.replace(/\.html$/,'.md')),'utf8');
      if(item&&!current.includes('id="'+decodeURIComponent(requested.hash.slice(1))+'"')){
        expected=new URL(item.guide?'../'+item.guide+'/'+item.page:item.page,requested);expected.hash=item.anchor;
      }
    }
    await call('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
    await call('Page.navigate',{url:base+path});
    await wait(()=>evaluate('location.pathname==='+JSON.stringify(expected.pathname)),'destination route '+path);
    if(!expected.pathname.startsWith('/__')){
      let htmlPath=expected.pathname==='/'?'/index.html':expected.pathname;
      if(htmlPath.endsWith('/'))htmlPath+='index.html';
      const html=await readFile(join(web,htmlPath.slice(1)),'utf8');
      const title=/<title>([^]*?)<\/title>/.exec(html)?.[1];
      if(new URL(path,base).searchParams.get('lang')==='en'){
        const englishSource=htmlPath.split('/').at(-1).replace(/\.html$/,'.en.md');
        await wait(()=>evaluate('document.documentElement.lang==="en" && document.body.getAttribute("data-markdown")==='+JSON.stringify(englishSource)+' && document.title===window.webGuideLocales?.pages[document.body.getAttribute("data-language-page")]?.title'),'English document commit '+path);
      }else if(title)await wait(()=>evaluate('document.title==='+JSON.stringify(title)),'new document commit '+path);
    }
    const experimentSummary=/\/data\/(?:rh850_(?:uart|i2c|xmodem)|rl78_f(?:13|24)_can(?:_fd)?|g22_(?:i2c|uart|xmodem))_\d+b\.html$/.test(path);
    if(experimentSummary||/\/data\/(?:rh850_(?:uart|xmodem)_transfer|update_[A-Za-z0-9_]+|(?:f(?:13|24)|g16)_(?:i2c|uart|xmodem)_(?:\d+b|transfer))\.html$/.test(path)){
      await wait(()=>evaluate("!!document.querySelector('h1') && !!document.querySelector('table')"),'report summary '+path);
      const report=await evaluate("({title:document.title,pathname:location.pathname,width:innerWidth,scroll:document.documentElement.scrollWidth,rows:document.querySelectorAll('tr').length,text:document.body.innerText})");
      const serialSummary=/\/(?:f(?:13|24)|g16)_(?:i2c|uart|xmodem)_(?:\d+b|transfer)\.html$/.test(path);
      if(experimentSummary){
        assert.ok(report.rows>10&&report.text.includes('App BIN')&&report.text.includes('SHA-256'),'portable measurement fields');
        assert.ok(await evaluate("!!document.querySelector('a[href^=\"../experiments.html#\"]') && !!document.querySelector('a[href$=\".json\"]')"),'experiment and JSON links');
      }else{
        assert.ok(report.rows>10&&report.text.includes(path.includes('_transfer.html')?'trace_rx_tx_pairs':serialSummary?'accepted_bytes':'input_bytes')&&
          report.text.includes(path.includes('_transfer.html')?'source_tool_log_sha256':serialSummary?'source_report_sha256':'source_sha256'),'portable report fields');
      }
      assert.ok(!/(?<![A-Za-z])[A-Za-z]:[\\/]|_Avery|SourceCode/.test(report.text),'no private report paths');
      assert.ok(report.scroll<=report.width+1,'report desktop width');
      const reportName=expected.pathname.split('/').at(-1).replace(/\.html$/,'');
      await capture(reportName+'_report_desktop');
      await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
      const narrow=await evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})');
      assert.ok(narrow.scroll<=narrow.width+1,'report narrow width');await capture(reportName+'_report_narrow');
      delete report.text;results.push({path,...report,narrow});console.log('PASS browser report',path);continue;
    }
    await wait(()=>evaluate("!!document.querySelector('#content h1') && !document.querySelector('.loading,.render-error')"),'render '+path);
    await wait(()=>evaluate("!document.querySelector('.render-warning') && [...document.querySelectorAll('.mermaid')].every(n=>!!n.querySelector('svg'))"),'all Mermaid '+path);
    await evaluate('document.fonts.ready.then(()=>true)');
    if(!path.includes('__')&&!path.includes('/basic_uart_i2c/')){
      const chapters=await evaluate(`(()=>{const page=location.pathname.split('/').pop().replace(/\\.html$/,'')||'index';const pages=window.webGuideNavigation;return {count:document.querySelectorAll('.guide-chapters').length,links:[...document.querySelectorAll('.guide-chapters a')].map(a=>new URL(a.href).pathname.split('/').pop()),expected:Object.keys(pages).filter(k=>!pages[k].parent).map(k=>k+'.html'),current:[...document.querySelectorAll('.guide-chapters a[aria-current]')].map(a=>new URL(a.href).pathname.split('/').pop()),owner:(pages[page].parent||page)+'.html'};})()`);
      assert.equal(chapters.count,1,'one chapter directory on the published runtime');
      assert.deepEqual(chapters.links,chapters.expected,'Exact primary chapter destinations');
      assert.deepEqual(chapters.current,[chapters.owner],'Actual page or task parent remains current');
    }

    if(path.includes('slide_boot_loader_for_RL78/architecture.html')){
      const diagrams=await evaluate('[...document.querySelectorAll(".mermaid svg")].map(svg=>({title:svg.querySelector("title")?.textContent,description:svg.querySelector("desc")?.textContent}))');
      assert.equal(diagrams.length,1,'one shared lifecycle diagram');
      assert.ok(diagrams[0].title&&diagrams[0].description,'diagram has accessible title and description');
      const ax=await call('Accessibility.getFullAXTree');
      assert.ok(ax.nodes.some(node=>!node.ignored&&node.name?.value===diagrams[0].title),'lifecycle title exposed in accessibility tree');
    }
    if(path.includes('#upgrade-g16-i2c')){
      const accessible=await evaluate(`Array.from(document.querySelectorAll('.mermaid svg')).filter(svg=>svg.querySelector('title')?.textContent.startsWith('G16 I2C')).map(svg=>({title:svg.querySelector('title')?.textContent,description:svg.querySelector('desc')?.textContent,labelled:!!svg.getAttribute('aria-labelledby')&&svg.getAttribute('aria-labelledby').split(' ').filter(Boolean).every(id=>!!document.getElementById(id)),described:!!svg.getAttribute('aria-describedby')&&svg.getAttribute('aria-describedby').split(' ').every(id=>!!document.getElementById(id))}))`);
      const ax=await call('Accessibility.getFullAXTree');
      const diagramNodes=ax.nodes.filter(node=>node.name?.value?.startsWith('G16 I2C')).map(node=>({role:node.role?.value,name:node.name?.value,description:node.description?.value,ignored:node.ignored}));
      console.log('G16 SVG accessibility tree:',JSON.stringify(diagramNodes));
      assert.equal(accessible.length,2,'two G16 I2C accessible Boot/App diagrams');
      const computed=diagramNodes.filter(node=>['graphics-document','image','img'].includes(node.role)&&!node.ignored);
      assert.equal(computed.length,2,'two exposed G16 I2C diagram accessibility nodes');
      assert.ok(accessible.every(svg=>svg.description?.length>30&&computed.some(node=>node.name===svg.title&&node.description===svg.description)),'G16 I2C computed accessible names/descriptions: '+JSON.stringify({accessible,computed}));
    }
    // Asset verification also covers offscreen images without waiting on lazy loading.
    await evaluate("document.querySelectorAll('#content img').forEach(i=>i.loading='eager')");
    await wait(()=>evaluate("[...document.querySelectorAll('#content img')].every(i=>i.complete)"),'all images '+path);
    // Short overviews finish before the existing200ms sidebar width transition.
    // Flush layout and await real CSS animations instead of sampling mid-transition.
    await evaluate('(()=>{document.querySelector("#content").getBoundingClientRect();return Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>null))).then(()=>true);})()');
    const data=await evaluate(`(()=>{const ids=[...document.querySelectorAll('[id]')].map(n=>n.id);return {
      title:document.title,pathname:location.pathname,hash:location.hash,
      contentIds:[...document.querySelectorAll('#content a[id],#content h1[id],#content h2[id],#content h3[id]')].map(n=>n.id),
      headings:[...document.querySelectorAll('#content h1,#content h2,#content h3')].map(n=>({id:n.id,text:n.textContent,tag:n.tagName})),
      diagrams:document.querySelectorAll('.mermaid').length,tables:document.querySelectorAll('#content table').length,
      duplicateIds:ids.filter((id,i)=>ids.indexOf(id)!==i),brokenAnchors:[...document.querySelectorAll('a[href^="#"]')].filter(a=>a.hash&&!document.getElementById(decodeURIComponent(a.hash.slice(1)))) .map(a=>a.hash),
      width:innerWidth,scroll:document.documentElement.scrollWidth,images:[...document.querySelectorAll('#content img')].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src)};})()`);
    assert.deepEqual(data.duplicateIds,[],'unique DOM IDs '+path);
    assert.deepEqual(data.brokenAnchors,[],'all in-page anchors '+path);
    assert.deepEqual(data.images,[],'all loaded images '+path);
    if(path.startsWith('/slide_simple_renesas_isp_tool/downloads.html')){
      const names=['Sample_Project_RA6M3_I2C_Slave_Transfer','Sample_Project_RA6M3_ISP_Boot_loader_I2C','Sample_Project_RA6M3_ISP_Boot_loader_I2C_app'];
      const links=await evaluate(`(()=>{const names=${JSON.stringify(names)};return names.map(name=>{
        const matches=[...document.querySelectorAll('#content a[href]')].filter(a=>a.href==='https://github.com/released/'+name);
        return {name,count:matches.length,row:matches[0]?.closest('tr')?.textContent,
          wiring:matches[0]?.closest('tr')?.querySelector('a[href*="i2c-device.html"]')?.getAttribute('href')};
      });})()`);
      assert.ok(links.every(link=>link.count===1&&link.row.includes('I2C')&&link.wiring?.includes('#upgrade-ra6m3-i2c')),'Three rendered I2C role links and actual wiring route');
      navigation.push({kind:'ra6-i2c-repositories',from:path,links});
    }
    const name=path==='/'?'home':path.replace(/[^A-Za-z0-9_-]+/g,'_');
    await capture(name+'_desktop');
    assert.ok(data.scroll<=data.width+1,'desktop document width '+path+' '+data.scroll+'/'+data.width+' evidence='+out);
    const anchor=path.includes('#')?decodeURIComponent(expected.hash.slice(1)):
      await evaluate('decodeURIComponent(document.querySelector("#toc a")?.hash.slice(1)||"")||null');
    if(anchor){
      const clicked=await evaluate(`(()=>{const a=document.querySelector('a[href="#${anchor}"]');if(!a)return false;a.click();return true;})()`);
      if(!clicked)await evaluate(`document.getElementById(${JSON.stringify(anchor)}).scrollIntoView({block:'start',behavior:'instant'})`);
      await pause(500);
      assert.equal(await evaluate('decodeURIComponent(location.hash.slice(1))'),anchor,clicked?'actual anchor click':'actual deep-link target');
      await capture(name+'_anchor');
    }
    if(path.includes('__rh850_')){
      const count=await evaluate('document.querySelectorAll(".mermaid").length');
      for(let i=0;i<count;i++){
        await evaluate(`document.querySelectorAll('.mermaid')[${i}].scrollIntoView({block:'center',behavior:'instant'})`);
        await capture(name+'_diagram_'+(i+1));
      }
    }
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await evaluate('scrollTo(0,0)');await pause(300);
    // Resize retains an explicitly opened desktop sidebar; verify the actual toggle.
    if(await evaluate('document.body.hasAttribute("html-show-sidebar-toc")'))await evaluate('document.querySelector("#sidebar-toc-btn").click()');
    await pause(250);
    if(anchor)await evaluate(`document.getElementById(${JSON.stringify(anchor)}).scrollIntoView({block:'start',behavior:'instant'})`);
    const narrow=await evaluate(`({width:innerWidth,scroll:document.documentElement.scrollWidth,containers:[...document.querySelectorAll('table,pre,.mermaid')].filter(n=>n.scrollWidth>n.clientWidth+1).length})`);
    assert.ok(narrow.scroll<=narrow.width+1,'narrow document width '+path);
    await capture(name+'_narrow');
    await evaluate('document.querySelector("#sidebar-toc-btn").click()');
    assert.equal(await evaluate('document.querySelector("#sidebar-toc-btn").getAttribute("aria-expanded")'),'true');
    await capture(name+'_toc');
    await evaluate('document.querySelector("#sidebar-toc-btn").click()');
    results.push({path,...data,narrow});console.log('PASS browser',path,data.diagrams,'Mermaid',data.tables,'tables');
    if(/^\/slide_boot_loader_for_(?:RL78|RH850)\/$/.test(path)){
      assert.ok(await evaluate('!!document.querySelector("#content a[href=\\"experiments.html\\"]")'),'direct experiments owner');
    } else if(/^\/slide_boot_loader_for_(?:RL78|RH850)\/[a-z-]+\.html$/.test(new URL(path,base).pathname)){
      const peerPath=path.includes('for_RH850')?'slide_boot_loader_for_RL78':'slide_boot_loader_for_RH850';
      const peerLink=await evaluate('[...document.querySelectorAll("#content a")].find(a=>a.getAttribute("href")?.startsWith('+JSON.stringify('../'+peerPath+'/')+') && a.hash)?.getAttribute("href")');
      if(peerLink){
        await evaluate('[...document.querySelectorAll("#content a")].find(a=>a.getAttribute("href")==='+JSON.stringify(peerLink)+').click()');
        const target=new URL(peerLink,base+path);
        const brand=peerPath.includes('RH850')?'RH850 Bootloader':'RL78 Bootloader';
        await wait(()=>evaluate('location.pathname==='+JSON.stringify(target.pathname)+' && !!document.getElementById('+JSON.stringify(target.hash.slice(1))+') && document.querySelector(".sidebar-brand strong")?.textContent.includes('+JSON.stringify(brand)+')'),'actual matching-platform topic');
        navigation.push({kind:'platform-topic',from:path,to:target.pathname+target.hash});
      }
    }
    if(/^\/slide_(?:boot_loader_for_(?:RL78|RH850)|simple_renesas_isp_tool)\/$/.test(path)){
      const chapter=path.includes('isp_tool')?'i2c.html':'i2c-device.html';
      const selector='#content a[href="'+chapter+'"]';
      const link=await evaluate('document.querySelector('+JSON.stringify(selector)+')?.getAttribute("href")');
      assert.ok(link,'first-visit I2C chapter link '+path);
      await evaluate('document.querySelector('+JSON.stringify(selector)+').focus()');
      assert.equal(await evaluate('document.activeElement?.getAttribute("href")'),link,'keyboard focus on interface entry');
      await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
      await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
      const target=new URL(link,base+path);
      const markdown=target.pathname.split('/').at(-1).replace(/\.html$/,'.md');
      await wait(()=>evaluate('location.pathname==='+JSON.stringify(target.pathname)+' && document.body.getAttribute("data-markdown")==='+JSON.stringify(markdown)+' && !!document.querySelector("#content h1")'),'actual overview chapter click '+path);
      navigation.push({kind:'keyboard-interface-entry',from:path,to:target.pathname});
    }
  }
  if(process.env.FIRMWARE_BROWSER_WIRING==='1'){
    const entries=[
      ['slide_simple_renesas_isp_tool/','rh850-serial-wiring'],
      ['slide_boot_loader_for_RL78/','rh850-serial-wiring'],
      ['slide_boot_loader_for_RH850/','rh850-uart-wiring'],
      ['slide_simple_renesas_isp_tool/serial-isp.html','rh850-serial-wiring'],
      ...['i2c','uart','xmodem'].flatMap(bus=>[
        ['slide_simple_renesas_isp_tool/'+bus+'.html','rh850-'+(bus==='i2c'?'i2c':'uart')+'-wiring'],
        ['slide_boot_loader_for_RH850/'+bus+'-device.html','rh850-'+(bus==='i2c'?'i2c':'uart')+'-wiring']])];
    for(const width of [1366,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:900,deviceScaleFactor:1,mobile:width===390});
      for(const [entry,anchor] of entries){
        const md=entry.endsWith('/')?entry+'index.md':entry.replace(/\.html$/,'.md');
        const heading=/^# (.+)$/m.exec(await readFile(join(web,md),'utf8'))[1];
        await call('Page.navigate',{url:base+'/'+entry});
        await wait(()=>evaluate('location.pathname==='+JSON.stringify('/'+entry)+' && document.querySelector("#content h1")?.textContent==='+JSON.stringify(heading)),'fresh wiring entry '+entry);
        await evaluate('document.fonts.ready.then(()=>true)');
        const selector='#content a[href$="serial-device.html#'+anchor+'"]';
        const link=await evaluate(`(()=>{const a=document.querySelector(${JSON.stringify(selector)});if(!a)return null;const r=a.getBoundingClientRect();return {href:a.getAttribute('href'),text:a.textContent,top:r.top,bottom:r.bottom,viewport:innerHeight};})()`);
        assert.ok(link&&link.top>=0&&link.bottom<=link.viewport,'visible first-visit wiring link '+entry+' '+width+' '+JSON.stringify(link));
        if(entry==='slide_simple_renesas_isp_tool/'||entry==='slide_boot_loader_for_RH850/')await capture('wiring_entry_'+entry.split('/')[0]+'_'+width);
        const target=new URL(link.href,base+'/'+entry);
        // Keep canonical absolute links inside this private loopback fixture.
        await evaluate(`(()=>{const a=document.querySelector(${JSON.stringify(selector)});a.href=${JSON.stringify(base+target.pathname+target.hash)};a.focus();})()`);
        assert.ok(await evaluate('document.activeElement===document.querySelector('+JSON.stringify(selector)+')'),'wiring link keyboard focus');
        await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
        await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
        await wait(()=>evaluate('location.pathname==='+JSON.stringify(target.pathname)+' && location.hash==='+JSON.stringify(target.hash)+' && !!document.getElementById('+JSON.stringify(anchor)+')'),'RH850 wiring keyboard destination');
        const content=await evaluate('document.querySelector("#content").textContent');
        assert.ok(content.includes('P74')&&content.includes('P0_4')&&content.includes('P8_1')&&content.includes('J14'),'actual platform wiring tables');
        const position=await evaluate('document.getElementById('+JSON.stringify(anchor)+').getBoundingClientRect().top');
        assert.ok(position>=-1&&position<innerViewport(width),'destination anchor near viewport top '+position);
        if(entry==='slide_simple_renesas_isp_tool/')await capture('rh850_wiring_destination_'+width);
        navigation.push({kind:'keyboard-wiring-entry',from:entry,width,link,target:target.pathname+target.hash,anchorTop:position});
      }
    }
  }
  if(process.env.FIRMWARE_BROWSER_JOURNEYS==='1'){
    const profiles=JSON.parse(await readFile(join(tool,'docs/data/device_upgrade_paths.json'),'utf8'));
    let journeys=[...readerJourneys(profiles),...readerSupportJourneys()];
    if(process.env.FIRMWARE_BROWSER_READER_CASES){
      const selected=process.env.FIRMWARE_BROWSER_READER_CASES.split(',');
      assert.equal(new Set(selected).size,selected.length,'unique selected reader cases');
      assert.ok(selected.every(id=>journeys.some(item=>item.id===id)),'all selected reader cases exist');
      journeys=journeys.filter(item=>selected.includes(item.id));
    }
    await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__readerReady=false;addEventListener("guide:content-ready",()=>{window.__readerReady=true;});'});
    for(const width of [1366,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:innerViewport(width),deviceScaleFactor:1,mobile:width===390});
      for(const item of journeys){
        await call('Page.navigate',{url:base+item.steps[0]});
        await wait(()=>evaluate('window.__readerReady===true && location.pathname==='+JSON.stringify(item.steps[0])),'fresh reader entry '+item.id);
        const clicks=[];
        for(const step of item.steps.slice(1)){
          const target=new URL(step,base);
          const link=await evaluate(`(()=>{const target=new URL(${JSON.stringify(target.href)});const a=[...document.querySelectorAll('#content a')].find(a=>a.pathname===target.pathname&&a.hash===target.hash&&a.checkVisibility());if(!a)return null;a.href=${JSON.stringify(target.href)};a.focus();a.scrollIntoView({block:'center',inline:'center'});const r=a.getBoundingClientRect();return {text:a.textContent,focused:document.activeElement===a,left:r.left,right:r.right,top:r.top,bottom:r.bottom};})()`);
          if(!link||!link.focused){
            const diagnosis=await evaluate(`({href:location.href,active:document.activeElement?.outerHTML,links:[...document.querySelectorAll('#content a')].filter(a=>a.pathname===${JSON.stringify(target.pathname)}).map(a=>({href:a.href,visible:a.checkVisibility(),text:a.textContent,rect:a.getBoundingClientRect().toJSON()}))})`);
            await writeFile(join(out,'reader-failure.json'),JSON.stringify({id:item.id,width,link,diagnosis},null,2));
            await capture('reader-failure');
            assert.fail('reader keyboard link '+item.id+' '+step+' '+JSON.stringify(diagnosis));
          }
          assert.ok(link.left>=-1&&link.right<=width+1&&link.top>=-1&&link.bottom<=innerViewport(width)+1,'visible reader target '+item.id+' '+JSON.stringify(link));
          await evaluate('window.__readerReady=false');
          await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
          await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
          await wait(()=>evaluate('window.__readerReady===true && location.pathname==='+JSON.stringify(target.pathname)+' && location.hash==='+JSON.stringify(target.hash)),'reader destination '+item.id+' '+step);
          clicks.push({target:step,link});
          if(item.intermediate&&clicks.length===1){
            const text=await evaluate('document.querySelector("#content").textContent');
            for(const term of item.intermediate)assert.ok(text.includes(term),'RH850 intermediate context '+term);
          }
        }
        const target=new URL(item.steps.at(-1),base);
        const data=await evaluate(`(()=>{const root=document.querySelector('#content');const anchor=${JSON.stringify(target.hash)}?document.getElementById(decodeURIComponent(${JSON.stringify(target.hash.slice(1))})):null;let text=root.textContent;if(anchor){let n=anchor.closest('p')||anchor;const parts=[];let level=0;while(n){const m=/^H([1-4])$/.exec(n.tagName);if(m){if(level&&Number(m[1])<=level)break;if(!level)level=Number(m[1]);}parts.push(n.textContent);n=n.nextElementSibling;}text=parts.join(' ');}return {text,anchorFound:!${JSON.stringify(target.hash)}||!!anchor,anchorTop:anchor?.getBoundingClientRect().top,scroll:document.documentElement.scrollWidth};})()`);
        assert.ok(data.anchorFound,'reader subject anchor '+item.id);
        for(const term of item.terms)assert.ok(data.text.toLowerCase().includes(term.toLowerCase()),'actual reader content '+item.id+' '+term);
        if(item.wiringModel){
          const row=await evaluate(`[...document.querySelectorAll('#content tr')].find(row=>row.cells[0]?.textContent.startsWith(${JSON.stringify(item.wiringModel+'，')}))?.textContent`);
          for(const term of item.terms)assert.ok(row?.includes(term),'actual selected MCU wiring '+item.id+' '+term);
        }
        if(item.diagram)await wait(()=>evaluate('!!document.querySelector(".mermaid svg")'),'reader lifecycle diagram '+item.id);
        assert.ok(data.scroll<=width+1,'reader narrow page width '+item.id);
        if(target.hash)assert.ok(data.anchorTop>=-1&&data.anchorTop<innerViewport(width),'reader anchor offset '+item.id+' '+data.anchorTop);
        if(['F03','P05','M14','S02','W05'].includes(item.id))await capture('reader_'+item.id+'_'+width);
        navigation.push({kind:'reader-journey',id:item.id,goal:item.goal,width,clicks,subjectFound:true});
        console.log('PASS reader',item.id,width,item.goal);
      }
    }
    console.log('PASS '+journeys.length+' reader journeys at desktop/narrow widths with real keyboard links and subject content');
  }
  if(process.env.FIRMWARE_BROWSER_LANGUAGES==='1'){
    const cases={rl78:'/slide_boot_loader_for_RL78/architecture.html',
      rh850:'/slide_boot_loader_for_RH850/architecture.html',
      tool:'/slide_simple_renesas_isp_tool/status-and-reports.html'};
    const selected=(process.env.FIRMWARE_BROWSER_LANGUAGE_GUIDES||'rl78,rh850,tool').split(',');
    assert.ok(selected.length&&new Set(selected).size===selected.length&&selected.every(key=>cases[key]),'known unique language guide cases');
    for(const width of [1366,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:innerViewport(width),deviceScaleFactor:1,mobile:width===390});
      for(const key of selected){
        const route=cases[key],md=route.split('/').at(-1).replace(/\.html$/,'.md');
        const englishMd=md.replace(/\.md$/,'.en.md');
        const ready=(language,source)=>wait(()=>evaluate('document.documentElement.lang==='+JSON.stringify(language)+' && document.body.getAttribute("data-markdown")==='+JSON.stringify(source)+' && !!document.querySelector("#content h1") && !document.querySelector(".loading,.render-error")'),'language render '+key+'/'+language);
        await call('Page.navigate',{url:base+route});
        await ready('zh-Hant',md);
        const headings=await evaluate('[...document.querySelectorAll("#content h1,#content h2,#content h3,#content h4")].map(n=>n.id)');
        const anchor=headings[1]||headings[0];
        await evaluate('location.hash='+JSON.stringify(anchor));
        async function choose(language){
          const selector='.guide-language-switch a[lang="'+language+'"]';
          const link=await evaluate('(()=>{const a=document.querySelector('+JSON.stringify(selector)+');if(!a)return null;a.focus();return {href:a.href,focused:document.activeElement===a};})()');
          assert.ok(link?.focused,'keyboard language link '+language);
          const target=new URL(link.href);
          assert.equal(target.searchParams.get('lang'),language);
          assert.equal(target.hash,'#'+anchor,'same chapter anchor in language link');
          await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
          await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
          await wait(()=>evaluate('location.search==='+JSON.stringify(target.search)+' && location.hash==='+JSON.stringify(target.hash)),'chosen language URL');
        }
        await choose('en');
        await ready('en',englishMd);
        assert.deepEqual(await evaluate('[...document.querySelectorAll("#content h1,#content h2,#content h3,#content h4")].map(n=>n.id)'),headings,'Chinese and English heading IDs');
        assert.equal(await evaluate('document.querySelector(".guide-language-switch a[lang=en]").getAttribute("aria-current")'),'true');
        assert.equal(await evaluate('document.querySelector("#sidebar-toc-btn").getAttribute("aria-label")'),'Toggle contents');
        const links=await evaluate('[...document.querySelectorAll("#content a[href],#sidebar a[href]")].filter(a=>!a.closest(".guide-language-switch")&&!a.hasAttribute("download")&&a.getAttribute("href")[0]!=="#"&&(a.origin===location.origin||a.origin==="https://released.github.io")&&/^\\/(slide_boot_loader_for_RL78|slide_boot_loader_for_RH850|slide_simple_renesas_isp_tool)\\//.test(a.pathname)&&!a.pathname.includes("/data/")&&/(?:\\/|\\.html)$/.test(a.pathname)).map(a=>({href:a.href,language:new URL(a.href).searchParams.get("lang")}))');
        assert.ok(links.length&&links.every(link=>link.language==='en'),'chosen language retained in chapter/cross-guide links');
        await capture('language_'+key+'_english_'+width);
        await choose('zh-Hant');
        await ready('zh-Hant',md);
        assert.deepEqual(await evaluate('[...document.querySelectorAll("#content h1,#content h2,#content h3,#content h4")].map(n=>n.id)'),headings,'same IDs after switching back');
        await call('Page.navigate',{url:base+route+'?lang=invalid#'+anchor});
        await ready('zh-Hant',md);
        const beforeErrors=errors.length;
        missingEnglishRoute=route.replace(/\.html$/,'.en.md');
        await call('Page.navigate',{url:base+route+'?lang=en#'+anchor});
        await wait(()=>evaluate('document.documentElement.lang==="en" && !!document.querySelector(".render-error") && !!document.querySelector(".guide-language-switch")'),'missing translation recovery');
        const message=await evaluate('document.querySelector(".render-error").textContent');
        assert.ok(message.includes('The guide could not be loaded')&&message.includes('HTTP 404')&&message.includes('Reload'),'English error preserves failure and recovery');
        missingEnglishRoute=null;
        await choose('zh-Hant');
        await ready('zh-Hant',md);
        const expectedErrors=errors.splice(beforeErrors);
        assert.ok(expectedErrors.length&&expectedErrors.every(error=>error.includes('404')&&error.includes(englishMd)),'only the deliberate missing-source HTTP error is expected');
        navigation.push({kind:'language-switch-recovery',guide:key,width,anchor,headingIds:headings,englishLinks:links.length,invalidLanguage:'zh-Hant',missingSource:'English error and Chinese recovery'});
        console.log('PASS language keyboard switch/anchor parity/link persistence/invalid language/missing-source recovery',key,width);
      }
    }
  }
  assert.deepEqual(errors,[],'browser console exceptions/errors');
  await writeFile(join(out,'results.json'),JSON.stringify({results,navigation,errors},null,2));
  console.log('PASS actual browser render/anchors/DOM/tables/narrow/TOC. Evidence:',out);
}catch(error){
  if(socket){
    try{
      await capture('failure');
      await writeFile(join(out,'failure.json'),JSON.stringify({error:String(error),results,navigation,errors,
        page:await evaluate('({url:location.href,warnings:[...document.querySelectorAll(".render-warning")].map(n=>n.textContent),diagrams:[...document.querySelectorAll(".mermaid")].map(n=>({rendered:!!n.querySelector("svg"),text:n.textContent}))})')},null,2));
    }catch{}
  }
  throw error;
}finally{
  if(socket){try{await Promise.race([call('Browser.close'),pause(3000)]);}catch{}socket.close();}
  if(child.exitCode===null)await Promise.race([new Promise(r=>child.once('exit',r)),pause(3000)]);
  // Only the private child created by this fixture,never another browser session.
  if(child.exitCode===null)child.kill();
  server.close();
}
function innerViewport(width){return width===390?844:900;}
