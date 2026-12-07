// Production common-entry checks in a fresh registered fixture; no real input edits.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,readdir,copyFile,unlink} from 'node:fs/promises';
import {resolve,join,relative,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const tool=resolve(fileURLToPath(new URL('../',import.meta.url)));
const [web,work]=process.argv.slice(2);assert.ok(web&&work,'Explicit canonical site and fresh registered work required');
const toolCopy=join(work,'tool'),webCopy=join(work,'released.github.io');
await mkdir(toolCopy);await mkdir(webCopy);
async function copyTextTree(source,target){
 await mkdir(target,{recursive:true});
 for(const entry of await readdir(source,{withFileTypes:true})){
  if(entry.name==='internal')continue;
  assert.ok(!entry.isSymbolicLink(),'No linked fixture source');
  const from=join(source,entry.name),to=join(target,entry.name);
  if(entry.isDirectory())await copyTextTree(from,to);
  else if(['.mjs','.json','.md'].includes(extname(entry.name)))await copyFile(from,to);
 }
}
await copyTextTree(join(tool,'scripts'),join(toolCopy,'scripts'));
await copyTextTree(join(tool,'docs'),join(toolCopy,'docs'));
await copyTextTree(join(web,'scripts'),join(webCopy,'scripts'));
const files=new Set(['site-catalog.json','web-site.json','README.md','README.html','assets/app.js','assets/style.css','assets/guide-language.js']);
for(const report of JSON.parse(await readFile(join(tool,'scripts/guide_report_catalog.json'),'utf8'))){files.add(report);files.add(report.replace(/\.html$/,'.en.html'));}
const catalog=JSON.parse(await readFile(join(web,'site-catalog.json'),'utf8'));
for(const topic of catalog.topics)await mkdir(join(webCopy,topic,'scripts'),{recursive:true});
for(const topic of ['',...catalog.topics]){
 const name=topic?topic+'/web-site.json':'web-site.json';files.add(name);
 const manifest=JSON.parse(await readFile(join(web,name),'utf8'));
 const local=p=>topic?topic+'/'+p:p;
 for(const page of manifest.pages){files.add(local(page.html));if(page.source)files.add(local(page.source));}
 for(const p of Object.keys(manifest.runtimeFiles||{}))files.add(local(p));
 for(const d of manifest.dependencies||[])files.add(d.path);
 for(const p of manifest.routeMaps||[])files.add(local(p));
 for(const r of manifest.localizedReaders||[]){files.add(local(r.source));files.add(local(r.english));}
 for(const s of manifest.sections||[])if(s.source)files.add(local(s.source));
}
const layout=JSON.parse(await readFile(join(tool,'scripts/web_guide_layout.json'),'utf8'));
for(const site of Object.keys(layout))files.add(site+'/guide-map.json');
// The normal declaration generator reads image dimensions for these source owners.
for(const p of [...files].filter(p=>/^(slide_boot_loader_for_(RL78|RH850)|slide_simple_renesas_isp_tool)\/.*\.md$/.test(p))){
 const source=(await readFile(join(web,p),'utf8')).replace(/^```[^]*?^```\s*$/gm,'');
 const urls=[...source.matchAll(/!\[[^\]]*\]\(<?([^\s)>]+)>?(?:\s+"[^"]*")?\)/g)].map(m=>m[1]);
 urls.push(...[...source.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/g)].map(m=>m[1]));
 for(const url of urls){if(/^(?:[a-z]+:|\/\/)/i.test(url))continue;const path=resolve(url.startsWith('/')?web:dirname(join(web,p)),decodeURIComponent(url.split(/[?#]/)[0]).replace(/^\//,''));files.add(relative(web,path));}
}
for(const p of files){const target=join(webCopy,p);await mkdir(dirname(target),{recursive:true});await copyFile(join(web,p),target);}
const run=()=>spawnSync(process.execPath,[join(toolCopy,'scripts/sync_bootloader_guides.mjs'),webCopy],{encoding:'utf8',timeout:90000,windowsHide:true,maxBuffer:2*1024*1024});
async function snapshot(){const rows={};async function walk(path){for(const item of await readdir(path,{withFileTypes:true})){const p=join(path,item.name);if(item.isDirectory())await walk(p);else rows[relative(webCopy,p)]=createHash('sha256').update(await readFile(p)).digest('hex');}}await walk(webCopy);return rows;}
const changes=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(p=>a[p]!==b[p]).sort();
const first=run();assert.equal(first.status,0,first.stdout+first.stderr);const stable=await snapshot();
const again=run();assert.equal(again.status,0,again.stdout+again.stderr);assert.deepEqual(changes(stable,await snapshot()),[],'Full common entry idempotence');
const canonical=join(toolCopy,'docs/RL78_BOOT_APP_PORTING_GUIDE_zh-TW.md'),original=await readFile(canonical,'utf8');
const marker='R6_CANONICAL_ONLY_SENTINEL';await writeFile(canonical,original.replace('<!-- BOOT_PARTITION_RESIZE_BEGIN -->','<!-- BOOT_PARTITION_RESIZE_BEGIN -->\n\n'+marker+'\n'));
const updated=run();assert.equal(updated.status,0,updated.stdout+updated.stderr);
for(const suffix of ['.md','.en.md'])assert.ok((await readFile(join(webCopy,'slide_boot_loader_for_RL78/porting'+suffix),'utf8')).includes(marker),'Complete canonical block reaches '+suffix);
await writeFile(canonical,original);const restored=run();assert.equal(restored.status,0,restored.stdout+restored.stderr);assert.deepEqual(changes(stable,await snapshot()),[],'Canonical correction recovers exact normal output');
const declaration=join(webCopy,'faq_keil/web-site.json'),validDeclaration=await readFile(declaration,'utf8');
// A planned canonical correction makes an incorrectly ordered guard observable.
await writeFile(canonical,original.replace('<!-- BOOT_PARTITION_RESIZE_BEGIN -->','<!-- BOOT_PARTITION_RESIZE_BEGIN -->\n\n'+marker+'\n'));
await writeFile(declaration,'{invalid');let before=await snapshot();const invalid=run();assert.notEqual(invalid.status,0);assert.match(invalid.stderr,/JSON|SyntaxError/);assert.deepEqual(changes(before,await snapshot()),[],'Malformed topic stops before guide writes');
await writeFile(declaration,validDeclaration);
const required=join(webCopy,'faq_keil/index.html'),validPage=await readFile(required);await unlink(required);before=await snapshot();const missing=run();assert.notEqual(missing.status,0);assert.match(missing.stderr,/ENOENT/);assert.deepEqual(changes(before,await snapshot()),[],'Missing required page stops before guide writes');await writeFile(required,validPage);
const catalogPath=join(webCopy,'site-catalog.json'),validCatalog=await readFile(catalogPath,'utf8'),duplicate=JSON.parse(validCatalog);duplicate.topics.push(duplicate.topics[0]);await writeFile(catalogPath,JSON.stringify(duplicate));before=await snapshot();const repeated=run();assert.notEqual(repeated.status,0);assert.match(repeated.stderr,/Unique topics/);assert.deepEqual(changes(before,await snapshot()),[],'Invalid catalog stops before guide writes');await writeFile(catalogPath,validCatalog);
// Bounded countercheck: remove only the prerequisite call in the isolated copy.
const entry=join(toolCopy,'scripts/sync_bootloader_guides.mjs'),validEntry=await readFile(entry,'utf8');
assert.ok(validEntry.includes('const inputs=await preflightWebInputs(web,'),'Bound countercheck target exists');
await writeFile(entry,validEntry.replace(/^const inputs=await preflightWebInputs\(web,[^\n]+$/m,'const inputs={declarations:0,files:0};'));
await writeFile(declaration,'{invalid');before=await snapshot();const late=run();assert.notEqual(late.status,0);assert.match(late.stderr,/JSON|SyntaxError/);assert.ok(changes(before,await snapshot()).some(p=>p.endsWith('porting.md')),'Countercheck detects writes when the prerequisite is removed');
await writeFile(entry,validEntry);await writeFile(declaration,validDeclaration);await writeFile(canonical,original);const recovery=run();assert.equal(recovery.status,0,recovery.stdout+recovery.stderr);assert.deepEqual(changes(stable,await snapshot()),[],'Full-entry recovery restores exact normal output');
const {rl78PortingContent}=await import(pathToFileURL(join(tool,'scripts/rl78_porting_content.mjs')).href);
const fixture='<!-- RL78_PORTING_BEGIN -->\nF13、F24、G16、G22、RH850\nF13／F24／G22／RH850\n| G22 | hidden |\nF24、G16、G22 / G16／G22\n<!-- RL78_PORTING_END -->';
assert.ok(!rl78PortingContent(fixture,[]).includes('G22'),'Existing filtered branch retained');
const all=rl78PortingContent(fixture,['g22-i2c','g22-uart','g22-xmodem'].map(key=>({key})));assert.ok(all.includes('G22')&&!all.includes('RH850'),'Existing complete G22 branch retained');
const legacy=spawnSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',join(tool,'scripts/sync_rl78_porting_guide.ps1'),'-WebRoot',webCopy,'-CheckOnly'],{encoding:'utf8',timeout:90000,windowsHide:true,maxBuffer:2*1024*1024});
assert.equal(legacy.status,0,legacy.stdout+legacy.stderr);assert.deepEqual(changes(stable,await snapshot()),[],'Legacy check entry stays read-only');
const record={commonEntry:'PASS',idempotence:'PASS',completeRl78BothLanguages:'PASS',scopeBranches:'PASS',legacyCheck:'PASS_READ_ONLY',invalidDeclaration:'REJECTED_UNCHANGED',missingPage:'REJECTED_UNCHANGED',invalidCatalog:'REJECTED_UNCHANGED',countercheck:'REMOVED_PREFLIGHT_DETECTED',recovery:'PASS'};
await writeFile(join(work,'maintenance-results.json'),JSON.stringify(record,null,2)+'\n');console.log('PASS production common entry: complete RL78 projection, public filtering, three unchanged rejections, countercheck and recovery');
