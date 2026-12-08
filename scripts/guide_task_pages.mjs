// Split source-owned chapters by reading task before locale and route planning.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {taskCatalog} from './guide_task_routes.mjs';
import {prepareLanguageShell} from './guide_localization.mjs';
import {formatGuideCopy} from './guide_copy_format.mjs';
import {chapterPlatformLinks} from './guide_entry_content.mjs';
import {boundary,cutTask,markedTask,serialNavigation,serialTaskParts,reportTaskParts} from './tool_reading_tasks.mjs';
import {publicSerialText} from './rl78_porting_content.mjs';
import {serialEngineeringParts} from './mcu_reading_tasks.mjs';
const top='<a id="article_top"></a>';
const start='<!-- TASK_BODY_BEGIN -->',end='<!-- TASK_BODY_END -->';
const strip=text=>text.replace(/<!-- GUIDE_ENTRY_HINTS_BEGIN -->[^]*?<!-- GUIDE_ENTRY_HINTS_END -->\s*/g,'').replace(/<!-- BOOTLOADER_TOPICS_BEGIN -->[^]*?<!-- BOOTLOADER_TOPICS_END -->\s*/g,'');
const cut=cutTask;
function headings(source){
 const ids=[],counts=new Map();let fence=false;
 for(const line of source.split('\n')){
  if(/^\s*(?:```|~~~)/.test(line)){fence=!fence;continue;}
  if(fence)continue;
  const match=/^#{1,4}\s+(.+)$/.exec(line);if(!match)continue;
  const text=match[1].replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/<[^>]*>/g,'').replace(/[*`]/g,'');
  const base=text.trim().toLowerCase().replace(/[`~!@#$%^&*()+=\[\]{}\\|;:'",.<>/?，。；：「」『』（）]/g,'').replace(/\s+/g,'-');
  const count=(counts.get(base)||0)+1;counts.set(base,count);ids.push(count===1?base:base+'-'+count);
 }
 return ids;
}
export function taskBody(source){return (source.includes(start)?source.split(start)[1].split(end)[0].trim():source).replace(/<!-- TASK_AID_BEGIN -->[^]*?<!-- TASK_AID_END -->\s*/g,'');}
export async function readGuideTask(web,site,page,suffix='.md',reader=path=>readFile(path,'utf8')){
 const layout=JSON.parse(await readFile(new URL('./web_guide_layout.json',import.meta.url),'utf8'))[site];
 const keys=[page,...Object.keys(layout.pages).filter(key=>layout.pages[key].parent===page)].sort((a,b)=>(layout.pages[a].taskOrder??-1)-(layout.pages[b].taskOrder??-1));
 return (await Promise.all(keys.map(key=>reader(join(web,site,key+suffix))))).map(taskBody).join('\n\n');
}
export async function splitGuideTasks(web,io){
 const layouts=JSON.parse(await readFile(new URL('./web_guide_layout.json',import.meta.url),'utf8'));
 const entries=JSON.parse(await readFile(new URL('./guide_entry_catalog.json',import.meta.url),'utf8'));
 const get=async path=>(await io.readFile(path,'utf8')).replace(/\r\n?/g,'\n');
 const documents=new Map(),moved=new Map();
 async function group(site,parent,parts){
  const config=layouts[site],root=join(web,site),template=await get(join(root,'index.html'));
  for(const [key,item] of Object.entries(taskCatalog[site.includes('isp_tool')?'tool':'boot'])){
   for(const field of ['title','description','parent'])assert.equal(config.pages[key]?.[field],item[field],'Declared task metadata '+site+'/'+key+'/'+field);
  }
  const map=JSON.parse(await get(join(root,'guide-map.json')));
  const original=await get(join(root,parent+'.md'));
  const originalIds=headings(original),newIds=new Set(parts.flatMap(part=>headings(part.body)));
  // Keep implicit heading bookmarks as well as explicit authored IDs.
  for(const id of originalIds)if(newIds.has(id)&&!map.aliases[id])map.aliases[id]={page:parent+'.html',anchor:id};
  for(const [order,part] of parts.entries()){
   const item=config.pages[part.key];assert.ok(item,'Declared task page '+site+'/'+part.key);
   const links=part.key===parent?['[指南入口](index.html)']:['[閱讀任務]('+parent+'.html)','[指南入口](index.html)'];
   const body=formatGuideCopy(part.body.trim());
   const peers=site.includes('isp_tool')?'':'<details>\n<summary>MCU 系列同主題</summary>\n\n'+chapterPlatformLinks(part.key)+'\n\n</details>\n\n';
   const content='[知識庫首頁](https://released.github.io/) · ['+(site.includes('isp_tool')?'ISP Tool':site.replace('slide_boot_loader_for_','')+' Bootloader')+'](index.html)'+(part.key===parent?'':' · ['+config.pages[parent].title+']('+parent+'.html)')+'\n\n'+top+'\n\n# '+item.title+'\n\n'+item.description+'\n\n'+peers+start+'\n'+body+'\n'+end+'\n\n---\n\n'+links.join(' · ')+'\n';
   documents.set(join(root,part.key+'.md'),content);
   const html=prepareLanguageShell(template.replace(/<title>[^]*?<\/title>/,'<title>'+item.title+'｜'+(site.includes('isp_tool')?'ISP Tool':site.replace('slide_boot_loader_for_','')+' Bootloader')+'</title>').replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+item.description+'">'),site,part.key+'.md');
   await io.writeFile(join(root,part.key+'.html'),html);
   if(part.key!==parent){
    for(const id of [...headings(body),...[...body.matchAll(/<a id="([^"]+)"><\/a>/g)].map(m=>m[1])]){
     if(id==='article_top')continue;
     const key=site+'/'+parent+'.html#'+id;
     assert.ok(!moved.has(key)||moved.get(key)===part.key+'.html','Unambiguous task bookmark '+key);
     moved.set(key,part.key+'.html');map.aliases[id]={page:part.key+'.html',anchor:id};
    }
   }
  }
  await io.writeFile(join(root,'guide-map.json'),JSON.stringify(map,null,2)+'\n');
  const manifest=JSON.parse(await get(join(root,'web-site.json')));
  manifest.pages=manifest.pages.filter(item=>typeof item==='object');
  for(const part of parts){
   if(!manifest.pages.some(item=>item.html===part.key+'.html'))manifest.pages.push({html:part.key+'.html',source:part.key+'.md'});
   if(!manifest.localizedReaders.some(item=>item.source===part.key+'.md'))manifest.localizedReaders.push({source:part.key+'.md',english:part.key+'.en.md'});
  }
  await io.writeFile(join(root,'web-site.json'),JSON.stringify(manifest,null,2)+'\n');
 }
 for(const family of entries.platforms){
  const site='slide_boot_loader_for_'+family.id;
  let full=strip(await get(join(web,site,'porting.md')));
  const portingStart='<a id="porting-start"></a>';
  full=full.slice(boundary(full,portingStart)+portingStart.length);
  const footer=full.lastIndexOf('\n---\n');
  if(footer>full.indexOf('<!-- FLASH_LIBRARY_WORKSHOP_END -->'))full=full.slice(0,footer);
  // Retain the old start anchor on the short task chooser.
  let [intro,rest]=cut(full,'<!-- PROJECT_INTEGRATION_BEGIN -->');
  let [integration,other]=cut(rest,'<!-- BOOT_PARTITION_RESIZE_BEGIN -->');
  let [partition,tail]=cut(other,'<!-- BOOT_PARTITION_RESIZE_END -->');
  partition+='<!-- BOOT_PARTITION_RESIZE_END -->';tail=tail.slice('<!-- BOOT_PARTITION_RESIZE_END -->'.length);
  let [contract,workshop]=cut(tail,'<!-- FLASH_WORKSHOP_DOWNLOADS_BEGIN -->');
  const wrapper=family.id==='RL78'?'RL78_PORTING':family.id==='RH850'?'RH850_PORTING_CHAPTER':null;
  if(wrapper){const expression=new RegExp('<!-- '+wrapper+'_(?:BEGIN|END) -->','g');intro=intro.replace(expression,'');contract=contract.replace(expression,'');}
  const modelParts=[],models=entries.models.filter(m=>m.platform===family.id);
  const first=workshop.indexOf('<a id="flash-only-');assert.ok(first>=0,'Selected model Flash detail');
  const common=workshop.slice(0,first),details=workshop.slice(first);
  for(const [index,model] of models.entries()){
   const marker='<a id="flash-only-'+model.id+'"></a>',a=details.indexOf(marker);assert.ok(a>=0,'Concrete model '+model.id);
   const next=models[index+1],b=next?details.indexOf('<a id="flash-only-'+next.id+'"></a>'):details.length;
   assert.ok(b>a,'Ordered model source '+model.id);
   modelParts.push({key:'flash-library-'+model.id,body:'<!-- TASK_AID_BEGIN -->\n**共同前置步驟：** [記憶體契約、工程建立與驗收](flash-library.html#flash-library-workshop)\n<!-- TASK_AID_END -->\n\n'+details.slice(a,b)});
  }
  const chooser='| 閱讀目的 | 操作路徑 |\n| --- | --- |\n| 沿用完整範例及 ISP Tool | [配對工程與逐步整合](project-integration.html) |\n| 調整 Boot 保留容量 | [分區修改範例](flash-partition.html) |\n| 已有自訂 Host／協定 | [Flash library 與 IDE 教學](flash-library.html) |\n| 查閱 linker、IRQ 與交接條件 | [工程與交接參考](boot-app-contract.html) |';
  const hub='<a id="porting-start"></a>\n\n'+(wrapper?'<!-- '+wrapper+'_BEGIN -->\n':'')+chooser+'\n\n'+intro.trim()+(wrapper?'\n<!-- '+wrapper+'_END -->':'');
  const modelIndex='\n\n<!-- TASK_AID_BEGIN -->\n### 依型號進入實作\n\n'+models.map(m=>'- ['+m.label+'](flash-library-'+m.id+'.html#flash-only-'+m.id+')').join('\n')+'\n<!-- TASK_AID_END -->';
  await group(site,'porting',[{key:'porting',body:hub},{key:'project-integration',body:integration},{key:'flash-partition',body:partition},{key:'boot-app-contract',body:contract},{key:'flash-library',body:common+modelIndex},...modelParts]);
 }
 for(const family of entries.platforms){
  const site='slide_boot_loader_for_'+family.id;
  await group(site,'serial-device',serialEngineeringParts(family.id,strip(await get(join(web,site,'serial-device.md')))));
 }
 const site='slide_simple_renesas_isp_tool';
 const serialPath=fileURLToPath(new URL('../docs/ISP_UART_TOOL_GUIDE_zh-TW.md',import.meta.url));
 const serialSource=serialNavigation(await get(serialPath),entries);
 await io.writeFile(serialPath,serialSource);
 const profiles=JSON.parse(await readFile(new URL('../docs/data/device_upgrade_paths.json',import.meta.url),'utf8'));
 const serialParts=serialTaskParts(publicSerialText(serialSource,profiles));
 await group(site,'serial-isp',serialParts);
 const source=await get(fileURLToPath(new URL('../docs/UPDATE_VALIDATION_zh-TW.md',import.meta.url)));
 const report=reportTaskParts(source);
 await group(site,'status-and-reports',report.parts);
 async function relocate(name,targetSite,page,body){
  // Preserve old implicit bookmarks independently of the destination heading order.
  const legacyIds=headings(body),explicit=new Set([...body.matchAll(/<a id="([^"]+)"><\/a>/g)].map(m=>m[1]));
  body=legacyIds.filter(id=>!explicit.has(id)).map(id=>'<a id="'+id+'"></a>').join('\n')+'\n\n'+body;
  const path=join(web,targetSite,page+'.md');
  let content=documents.get(path)||await get(path);
  const begin='<!-- '+name+'_BEGIN -->',end='<!-- '+name+'_END -->';
  const block=begin+'\n'+body+'\n'+end;
  if(content.includes(begin))content=content.replace(markedTask(content,name).full,block);
  else{const index=content.lastIndexOf('\n---\n');assert.ok(index>=0,'Existing reader footer '+path);content=content.slice(0,index)+'\n\n'+block+'\n'+content.slice(index);}
  documents.set(path,content);
  const mapPath=join(web,site,'guide-map.json'),map=JSON.parse(await get(mapPath));
  for(const id of [...headings(body),...[...body.matchAll(/<a id="([^"]+)"><\/a>/g)].map(m=>m[1])]){
   for(const old of ['reports-and-recovery','status-and-reports'])moved.set(site+'/'+old+'.html#'+id,{guide:targetSite,page:page+'.html'});
   map.aliases[id]={page:page+'.html',anchor:id,...(targetSite===site?{}:{guide:targetSite})};
  }
  await io.writeFile(mapPath,JSON.stringify(map,null,2)+'\n');
 }
 await relocate('REPORT_PREFLIGHT',site,'operation',report.relocated.REPORT_PREFLIGHT);
 await relocate('REPORT_COM_HINTS',site,'operation',report.relocated.REPORT_COM_HINTS);
 await relocate('REPORT_HOST_REASONS',site,'host-firmware',report.relocated.REPORT_HOST_REASONS);
 await relocate('REPORT_CAN_HEALTH','slide_boot_loader_for_RL78','reference',report.relocated.REPORT_CAN_HEALTH);
 // Legacy bookmarks can cross guide roots as well as move within one guide.
 for(const site of Object.keys(layouts)){
  const path=join(web,site,'guide-map.json'),map=JSON.parse(await get(path));
  for(const target of Object.values(map.aliases)){
   const destination=moved.get((target.guide||site)+'/'+target.page+'#'+target.anchor);
   if(destination){target.page=typeof destination==='string'?destination:destination.page;if(typeof destination==='object'){if(destination.guide!==site)target.guide=destination.guide;else delete target.guide;}}
  }
  await io.writeFile(path,JSON.stringify(map,null,2)+'\n');
 }
 // Update authored links everywhere; old external URLs retain route aliases.
 for(const [site,layout] of Object.entries(layouts))for(const key of Object.keys(layout.pages)){
  const path=join(web,site,key+'.md');let text=documents.get(path)||await get(path);
  text=text.replace(/\]\(([^\s)]+)\)/g,(all,href)=>{
   if(/^(?:mailto:|data:)/.test(href))return all;
   let url;try{url=new URL(href,'https://released.github.io/'+site+'/'+key+'.html');}catch{return all;}
   if(url.origin!=='https://released.github.io'||!url.hash)return all;
   const id=decodeURIComponent(url.hash.slice(1)),target=moved.get(url.pathname.slice(1)+'#'+id);
   if(!target&&href.startsWith('#')){
    const parent=layout.pages[key].parent;if(parent){const dest=moved.get(site+'/'+parent+'.html#'+id);if(dest&&dest!==key+'.html')return ']('+(typeof dest==='string'?dest:'/'+dest.guide+'/'+dest.page)+url.hash+')';}
    return all;
   }
   if(!target)return all;
   const page=typeof target==='string'?target:target.page;
   url.pathname=typeof target==='string'?url.pathname.replace(/[^/]+$/,page):'/'+target.guide+'/'+page;
   return ']('+(url.pathname.startsWith('/'+site+'/')?page:url.pathname)+url.search+url.hash+')';
  });
  await io.writeFile(path,text);
 }
}
