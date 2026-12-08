// English is authored in a checked template catalog; no network translation runs.
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve,join,relative,dirname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {transformGuideMarkdown,prepareLanguageShell,labelChinesePdfDownloads} from './guide_localization.mjs';
import {guidePlatforms} from './guide_entry_content.mjs';
import {reportPaths} from './guide_report_shell.mjs';
import {formatEnglishTaskCopy} from './guide_copy_format.mjs';

export const guideSites=[...guidePlatforms.map(p=>'slide_boot_loader_for_'+p.id),'slide_simple_renesas_isp_tool'];
const excluded=new Set(['AGENTS.md','SCREENSHOT_CHECKLIST.md','PUBLIC_CONTENT_GUIDELINES_zh-TW.md']);
const tool=resolve(fileURLToPath(new URL('../',import.meta.url)));
const read=path=>readFile(path,'utf8').then(text=>text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'));
const digest=text=>createHash('sha256').update(text).digest('hex');
const languageBlock=/<!-- GUIDE_LANGUAGE_LINKS_BEGIN -->[^]*?<!-- GUIDE_LANGUAGE_LINKS_END -->\s*/g;
const stripLinks=text=>text.replace(languageBlock,'');
function headings(source){
  let fence=false;const rows=[];
  for(const line of source.split('\n')){
    if(/^\s*(?:```|~~~)/.test(line)){fence=!fence;continue;}
    const match=!fence&&/^(#{1,4})\s+(.+?)\s*$/.exec(line);
    if(match)rows.push({level:match[1].length,text:match[2]});
  }
  return rows.filter(row=>row.level<4).concat(rows.filter(row=>row.level===4)).map(row=>row.text);
}
export async function readerFiles(web,io={}){
  const files=[];
  async function walk(folder){for(const entry of await readdir(folder,{withFileTypes:true})){
    const path=join(folder,entry.name);
    if(entry.isDirectory())await walk(path);
    else if(entry.name.endsWith('.md')&&!entry.name.endsWith('.en.md')&&!excluded.has(entry.name))files.push(path);
  }}
  for(const site of guideSites)await walk(join(web,site));
  if(io.readFile)for(const site of guideSites){
    const declaration=JSON.parse(await io.readFile(join(web,site,'web-site.json'),'utf8'));
    for(const reader of declaration.localizedReaders)files.push(join(web,site,reader.source));
  }
  return [...new Set(files)].sort();
}
export async function syncGuideLanguages(web,{check=false,selected=null,io={}}={}){
  const read=path=>(io.readFile||readFile)(path,'utf8').then(text=>text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'));
  const write=io.writeFile||writeFile;
  web=resolve(web);
  const catalog=JSON.parse(await read(join(tool,'docs/i18n/guide_english.json')));
  assert.equal(catalog.schema,1);assert.equal(catalog.language,'en');
  const pending=new Map(),missing=new Map(),maps={};
  const reports=(await reportPaths(tool)).map(path=>'/'+path);
  const files=await readerFiles(web,io);
  if(selected){
    assert.ok(Array.isArray(selected)&&selected.length,'An explicit private selection cannot be empty');
    assert.equal(new Set(selected).size,selected.length,'Private selection must be unique');
    const routes=new Set(files.map(path=>relative(web,path).replaceAll('\\','/')));
    assert.ok(selected.every(path=>routes.has(path)),'Private selection must contain existing readers');
  }
  for(const site of guideSites)maps[site]={schema:1,title:site==='slide_simple_renesas_isp_tool'?'Simple Renesas ISP Tool':site.replace('slide_boot_loader_for_','')+' Bootloader',guideRoots:guideSites.map(s=>'/'+s+'/'),navigation:{},pages:{}};
  for(const map of Object.values(maps))map.reportPages=reports;
  for(const path of files){
    const route=relative(web,path).replaceAll('\\','/');
    if(selected&&!selected.includes(route))continue;
    const site=route.split('/')[0],key=route.slice(site.length+1);
    const source=stripLinks(await read(path));
    let english=labelChinesePdfDownloads(transformGuideMarkdown(source,unit=>{
      if(!Object.hasOwn(catalog.templates,unit.id)){
        missing.set(unit.id,{id:unit.id,template:unit.template,source:unit.source,file:route});
        // Collection only: nothing is written if a translation is missing.
        return 'Translation pending '+unit.values.map((_,i)=>'@@'+i+'@@').join(' ');
      }
      const entry=catalog.templates[unit.id];
      assert.equal(entry.source,unit.template,'Translation source binding changed: '+unit.id);
      return entry.en;
    }));
    if(source.includes('<!-- TASK_BODY_BEGIN -->'))english=formatEnglishTaskCopy(english);
    const englishName=basename(path).replace(/\.md$/,'.en.md');
    const englishPath=path.replace(/\.md$/,'.en.md');
    const title=/^#\s+(.+)$/m.exec(english)?.[1];assert.ok(title,'A translated reader title is required: '+route);
    const item={english:englishName,title,description:title,headings:headings(source),source_sha256:digest(source),english_sha256:digest(english),
      ...(key.startsWith('basic_uart_i2c/')?{brand:'RL78 Basic UART / I2C'}:{})};
    maps[site].pages[key]=item;
    if(!key.includes('/'))maps[site].navigation[key.replace(/\.md$/,'')]=title;
    const links='<!-- GUIDE_LANGUAGE_LINKS_BEGIN -->\n[繁體中文]('+basename(path)+') | [English]('+englishName+')\n<!-- GUIDE_LANGUAGE_LINKS_END -->\n\n';
    pending.set(englishPath,(basename(path)==='README.md'?links:'')+english);
    if(basename(path)==='README.md')pending.set(path,links+source);
    const htmlPath=path.replace(/\.md$/,'.html');
    let html;try{html=await read(htmlPath);}catch(error){if(error.code!=='ENOENT')throw error;continue;}
    pending.set(htmlPath,prepareLanguageShell(html,site,key));
  }
  if(missing.size){
    const sample=[...missing.values()].slice(0,8);
    const error=Error('Missing '+missing.size+' authored English templates; no output written.\n'+JSON.stringify(sample,null,2));
    Object.defineProperty(error,'missingUnits',{value:[...missing.values()]});
    throw error;
  }
  if(!selected){
    const expected=[];
    for(const site of guideSites){const declared=JSON.parse(await read(join(web,site,'web-site.json')));for(const reader of declared.localizedReaders)expected.push(site+'/'+reader.source);}
    assert.deepEqual(files.map(p=>relative(web,p).replaceAll('\\','/')).sort(),expected.sort(),'Complete declared bilingual reader scope');
    const runtime=await read(join(web,'assets/guide-language.js'));
    for(const [site,map] of Object.entries(maps)){
      const path=join(web,site,'web-site.json');
      const declaration=JSON.parse(await read(path));
      declaration.localizedReaders=Object.entries(map.pages).map(([source,item])=>({
        source,english:source.replace(/\.md$/,'.en.md'),source_sha256:item.source_sha256
      }));
      declaration.dependencies=(declaration.dependencies||[]).filter(item=>item.path!=='assets/guide-language.js');
      declaration.dependencies.push({path:'assets/guide-language.js',sha256:digest(runtime)});
      const metadata='// Generated from the authored guide language catalog.\nwindow.webGuideLocales='+JSON.stringify(map).replaceAll('<','\\u003c')+';\n';
      const ownedRuntime={};
      for(const name of Object.keys(declaration.runtimeFiles||{}))ownedRuntime[name]=digest(await read(join(web,site,name)));
      declaration.runtimeFiles={...ownedRuntime,'guide-languages.js':digest(metadata)};
      pending.set(path,JSON.stringify(declaration,null,2)+'\n');
    }
  }
  for(const [site,map] of Object.entries(maps)){
    pending.set(join(web,site,'guide-languages.js'),'// Generated from the authored guide language catalog.\nwindow.webGuideLocales='+JSON.stringify(map).replaceAll('<','\\u003c')+';\n');
  }
  for(const [path,expected] of pending){
    let current=null;try{current=await read(path);}catch(error){if(error.code!=='ENOENT')throw error;}
    if(check)assert.equal(current,expected,'Bilingual source/projection differs: '+path);
    else if(current!==expected)await write(path,expected);
  }
  console.log('PASS '+Object.values(maps).reduce((n,map)=>n+Object.keys(map.pages).length,0)+' paired reader sources'+(check?' (read-only)':''));
  return {maps,pending};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  assert.ok(process.argv[2],'Supply the exact existing WebRoot');
  await syncGuideLanguages(process.argv[2],{check:process.argv.includes('--check')});
}
