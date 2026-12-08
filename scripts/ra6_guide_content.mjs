// RA6 chapters use the same Markdown, layout, language and runtime owners.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {taskTable,guideEntryHints,chapterPlatformLinks} from './guide_entry_content.mjs';
import {prepareLanguageShell} from './guide_localization.mjs';
import {ra6EvidenceProjection} from './ra6_guide_measurements.mjs';
import {flashWorkshop} from './flash_workshop_content.mjs';
const read=p=>readFile(p,'utf8').then(s=>s.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n'));
const number=n=>n.toLocaleString('en-US');
export async function projectRa6Guide(tool,web,output){
 const site='slide_boot_loader_for_RA6',root=join(web,site);
 const layout=JSON.parse(await read(join(tool,'scripts/web_guide_layout.json')))[site];
 assert.ok(layout,'Registered RA6 layout');
 const keys=Object.keys(layout.pages).filter(key=>key!=='print'&&!layout.pages[key].parent);
 const evidence=await ra6EvidenceProjection(tool,web,output);
 const footprint=JSON.parse(await read(join(tool,'docs/data/boot_flash_usage.json')));
 const rows=footprint.rows.filter(row=>row.platform==='RA6');
 await output(join(root,'data/boot_flash_usage.json'),JSON.stringify({schema:1,units:'bytes',platform:'RA6',rows},null,2)+'\n');
 const footprintRow=key=>{
  const row=rows.find(row=>row.key===key);assert.ok(row,'Known Boot footprint '+key);
  return '| Boot Flash 用量 | 區段合計：`'+number(row.load_section_bytes)+'` bytes<br>位址占用：`'+number(row.occupied_address_span_bytes)+'`／`'+number(row.reserved_bytes)+'` bytes<br>尾端連續餘裕：`'+number(row.contiguous_tail_free_bytes)+'` bytes<br>[計算方式](architecture.html#boot-flash-usage) |';
 };
 const footprintTable=['| 型號／介面 | Boot 保留 | 區段合計 | 位址占用 | 尾端連續餘裕 |','| --- | ---: | ---: | ---: | ---: |',
  ...rows.map(row=>'| '+row.model+' / '+row.interface+' | '+['reserved_bytes','load_section_bytes','occupied_address_span_bytes','contiguous_tail_free_bytes'].map(key=>'`'+number(row[key])+'`').join(' | ')+' |')].join('\n');
 const template=await read(join(web,'slide_boot_loader_for_RL78/index.html'));
 const bodies=new Map();
 for(const key of keys){
  let body=await read(join(tool,'docs/ra6',key+'.md'));
  if(key==='porting')body+=await flashWorkshop(tool,'RA6');
  if(key!=='index')body=body.replace(/^# [^\n]+\n/m,heading=>heading+'\n<!-- GUIDE_PLATFORM_LINKS_BEGIN -->\n<details>\n<summary>MCU 系列同主題</summary>\n\n'+chapterPlatformLinks(key)+'\n\n</details>\n<!-- GUIDE_PLATFORM_LINKS_END -->\n');
  if(['index','porting','app-development','can-device','can-fd-device','i2c-device','uart-device','xmodem-device'].includes(key))body=body.replace(/^# [^\n]+\n/m,heading=>heading+'\n'+guideEntryHints('RA6')+'\n');
  body=body.replace('<!-- GUIDE_READER_TASKS -->',taskTable('RA6'))
   .replace('<!-- GUIDE_BOOT_FOOTPRINT_TABLE -->',footprintTable)
   .replace(/<!-- GUIDE_BOOT_FOOTPRINT_ROW:([a-z0-9-]+) -->/g,(_,id)=>footprintRow(id))
   .replace(/<!-- GUIDE_MEASUREMENTS:([a-z0-9-]+) -->/g,(_,id)=>{assert.ok(evidence.tables[id],'Known measurement table '+id);return evidence.tables[id];});
  assert.ok(!/<!-- GUIDE_(?:READER|BOOT|MEASURE)/.test(body),'Unresolved chapter projection '+key);
  bodies.set(key,body);
  await output(join(root,key+'.md'),body);
 }
 const print=['<a id="article_top"></a>'];
 for(const [index,key] of keys.entries()){
  let body=bodies.get(key).replace(/<!-- GUIDE_ENTRY_HINTS_BEGIN -->[^]*?<!-- GUIDE_ENTRY_HINTS_END -->\s*/g,'').replace(/<!-- GUIDE_PLATFORM_LINKS_BEGIN -->[^]*?<!-- GUIDE_PLATFORM_LINKS_END -->\s*/g,'').replace(/<!-- FLASH_WORKSHOP_DOWNLOADS_BEGIN -->[^]*?<!-- FLASH_WORKSHOP_DOWNLOADS_END -->\s*/g,'').replace(/<a id="([^"]+)">/g,(_,id)=>'<a id="'+key+'__'+id+'">')
   .replace(/\]\(#([^)]*)\)/g,(_,id)=>'](#'+key+'__'+id+')')
   .replace(/\]\(([a-z0-9-]+)\.html(?:#([^)]*))?\)/g,(_,page,id)=>'](#'+page+'__'+(id||'article_top')+')');
  print.push((index?'<div class="chapter-start"></div>\n\n':'')+body);
 }
 await output(join(root,'print.md'),print.join('\n\n')+'\n\n---\n\n[RA6 Bootloader](index.html)\n');
 await output(join(root,'README.md'),'<!-- GUIDE_LANGUAGE_LINKS_BEGIN -->\n[繁體中文](README.md) | [English](README.en.md)\n<!-- GUIDE_LANGUAGE_LINKS_END -->\n\n'+await read(join(tool,'docs/ra6/README.md')));
 for(const [key,config] of Object.entries(layout.pages)){
  let html=template.replaceAll('RL78 Bootloader','RA6 Bootloader')
   .replace(/<title>[^]*?<\/title>/,'<title>'+config.title+'｜RA6 Bootloader</title>')
   .replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+config.description+'">');
  if(key==='print')html=html.replace('<body ','<body data-guide-print="true" ');
  html=prepareLanguageShell(html,site,key+'.md');
  await output(join(root,key+'.html'),html);
 }
 let map;try{map=await read(join(root,'guide-map.json'));}catch(e){if(e.code!=='ENOENT')throw e;map=JSON.stringify({version:1,pages:layout.pages,aliases:{}},null,2)+'\n';await output(join(root,'guide-map.json'),map);}
 const declaration=JSON.parse(await read(join(root,'web-site.json')));
 await output(join(root,'scripts/check_content.mjs'),await read(join(tool,'scripts/ra6_guide_content_check.mjs')));
 delete declaration.runtimeFiles['ra6-language-links.js'];
 declaration.routeMaps=(declaration.routeMaps||[]).filter(name=>name!=='guide-map.json');
 await output(join(root,'web-site.json'),JSON.stringify(declaration,null,2)+'\n');
}
