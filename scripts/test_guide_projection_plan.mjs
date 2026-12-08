// Exercise the production coordinator with isolated authored inputs and outputs.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,readdir,cp} from 'node:fs/promises';
import {join,resolve,extname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const tool=resolve(fileURLToPath(new URL('../',import.meta.url)));
const [web,work]=process.argv.slice(2);assert.ok(web&&work,'Explicit website and owned work directory required');
const toolCopy=join(work,'tool'),webCopy=join(work,'released.github.io');
const keep=new Set(['.mjs','.json','.md','.html','.js','.css']);
async function copyTree(from,to){
 await mkdir(to,{recursive:true});
 for(const item of await readdir(from,{withFileTypes:true})){
  if(item.isSymbolicLink())throw Error('Fixture source must not contain links');
  if(['internal','.git','node_modules'].includes(item.name))continue;
  const source=join(from,item.name),target=join(to,item.name);
  if(item.isDirectory())await copyTree(source,target);
  else if(keep.has(extname(item.name)))await cp(source,target);
 }
}
await copyTree(join(tool,'scripts'),join(toolCopy,'scripts'));
await copyTree(join(tool,'docs'),join(toolCopy,'docs'));
for(const site of ['slide_boot_loader_for_RL78','slide_boot_loader_for_RH850','slide_boot_loader_for_RA6','slide_simple_renesas_isp_tool','assets'])await copyTree(join(web,site),join(webCopy,site));
for(const name of ['README.md','README.html'])await cp(join(web,name),join(webCopy,name));
const run=()=>spawnSync(process.execPath,[join(toolCopy,'scripts/sync_rh850_guides.mjs'),webCopy],{encoding:'utf8',timeout:60000,windowsHide:true,maxBuffer:2*1024*1024});
async function snapshot(folder){
 const rows={};async function walk(path){for(const item of await readdir(path,{withFileTypes:true})){const file=join(path,item.name);if(item.isDirectory())await walk(file);else rows[relative(folder,file)]=createHash('sha256').update(await readFile(file)).digest('hex');}}await walk(folder);return rows;
}
const control=run();assert.equal(control.status,0,control.stdout+control.stderr);
const stable=await snapshot(webCopy),second=run();assert.equal(second.status,0,second.stdout+second.stderr);assert.deepEqual(await snapshot(webCopy),stable,'Normal sync is idempotent');
for(const [file,marker,duplicate] of [['ISP_UART_TOOL_GUIDE_zh-TW.md','<!-- SERIAL_TASK_WIRING_BEGIN -->',false],['UPDATE_VALIDATION_zh-TW.md','<!-- GUIDE_TASK_FIELDS -->',true],['ISP_UART_DEVICE_DESIGN_zh-TW.md','<!-- SERIAL_WIRE_REFERENCE_BEGIN -->',false],['ISP_UART_DEVICE_DESIGN_zh-TW.md','<!-- SERIAL_WIRE_REFERENCE_BEGIN -->',true]]){
 const path=join(toolCopy,'docs',file),original=await readFile(path,'utf8');
 await writeFile(path,original.replace(marker,duplicate?marker+'\n'+marker:''));
 const beforeMarker=await snapshot(webCopy),invalid=run();
 assert.notEqual(invalid.status,0);assert.match(invalid.stderr,/required task boundary/);
 assert.deepEqual(await snapshot(webCopy),beforeMarker,'Invalid task markers must not flush planned output');
 await writeFile(path,original);
}
const catalogPath=join(toolCopy,'docs/i18n/guide_english.json'),catalogText=await readFile(catalogPath,'utf8');
const catalog=JSON.parse(catalogText);delete catalog.templates['414006a39b1fa28e'];await writeFile(catalogPath,JSON.stringify(catalog));
// Force an earlier valid planned change as well as the late translation failure.
const stalePath=join(webCopy,'slide_boot_loader_for_RL78/project-integration.md');await writeFile(stalePath,(await readFile(stalePath,'utf8')).replace('## 從配對範例導入自己的應用','## Stale planned content'));
const before=await snapshot(webCopy),missing=run();assert.notEqual(missing.status,0);assert.match(missing.stderr,/authored English templates/);assert.deepEqual(await snapshot(webCopy),before,'Missing translation must not write earlier projections');
await writeFile(catalogPath,catalogText);
const mapPath=join(webCopy,'slide_boot_loader_for_RA6/guide-map.json'),mapText=await readFile(mapPath,'utf8');await writeFile(mapPath,'{invalid');
const badBefore=await snapshot(webCopy),badRoute=run();assert.notEqual(badRoute.status,0);assert.match(badRoute.stderr,/JSON|SyntaxError/);assert.deepEqual(await snapshot(webCopy),badBefore,'Invalid route must not write earlier projections');
await writeFile(mapPath,mapText);
const entryPath=join(webCopy,'README.html'),entryText=await readFile(entryPath,'utf8');await writeFile(entryPath,entryText.replace('>RA6 Bootloader</a>','>Missing entry</a>'));
const entryBefore=await snapshot(webCopy),badEntry=run();assert.notEqual(badEntry.status,0);assert.match(badEntry.stderr,/standalone HTML row RA6/);assert.deepEqual(await snapshot(webCopy),entryBefore,'Invalid entry must not write earlier projections');
await writeFile(entryPath,entryText);
const finderPath=join(toolCopy,'scripts/guide_navigation_profiles.mjs'),finderText=await readFile(finderPath,'utf8');
await writeFile(finderPath,finderText.replace("flow:root+'architecture.html#boot-flow-'+profile.key", "flow:root+'architecture.html#missing-finder-'+profile.key"));
const finderBefore=await snapshot(webCopy),badFinder=run();assert.notEqual(badFinder.status,0);assert.match(badFinder.stderr,/Missing finder anchor/);assert.deepEqual(await snapshot(webCopy),finderBefore,'Invalid finder destination must not flush planned output');
await writeFile(finderPath,finderText);
const recovered=run();assert.equal(recovered.status,0,recovered.stdout+recovered.stderr);
const final=await snapshot(webCopy);assert.deepEqual(Object.keys(final).filter(path=>final[path]!==stable[path]),[],'Corrected inputs recover the normal exact projection');
const records={control:'PASS',idempotence:'PASS',missingTaskMarker:'REJECTED_UNCHANGED',duplicateTaskMarker:'REJECTED_UNCHANGED',missingMcuWireMarker:'REJECTED_UNCHANGED',duplicateMcuWireMarker:'REJECTED_UNCHANGED',missingTranslation:'REJECTED_UNCHANGED',invalidRoute:'REJECTED_UNCHANGED',invalidEntry:'REJECTED_UNCHANGED',invalidFinder:'REJECTED_UNCHANGED',recovery:'PASS'};
await writeFile(join(work,'projection-results.json'),JSON.stringify(records,null,2)+'\n');console.log('PASS planned projection: normal, idempotent, eight unchanged rejection paths and recovery');
