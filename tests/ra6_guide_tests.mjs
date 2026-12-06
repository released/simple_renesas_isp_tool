// Migrated evidence/source controls run against the actual shared JS projector.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,cp,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {validateRa6Entry,reportName} from '../scripts/ra6_guide_measurements.mjs';
import {projectRa6Guide} from '../scripts/ra6_guide_content.mjs';
const tool=resolve(fileURLToPath(new URL('../',import.meta.url))),web=resolve(process.argv[2]),work=resolve(process.argv[3]);
assert.ok(process.argv[2]&&process.argv[3],'Supply canonical web and owned test work');
const data=JSON.parse(await readFile(join(tool,'docs/data/ra6_guide_measurements.json'),'utf8'));
for(const entry of data.interfaces)validateRa6Entry(entry);
const x=data.interfaces.find(e=>e.id==='xmodem'),uart=data.interfaces.find(e=>e.id==='uart');
assert.equal(x.updates.length,7);assert.equal(x.updates.at(-1).elapsed_ms,1592083);assert.ok(x.updates.every(r=>r.link_retries===0));
assert.equal(reportName(x.updates.at(-1)),'ra6m3_xmodem_1998848b_log_off');
assert.equal(x.previous_log_enabled_updates.length,6);assert.equal(reportName(x.previous_log_enabled_updates.at(-1)),'ra6m3_xmodem_1998848b');
assert.equal(x.additional_updates[0].elapsed_ms,3238491);assert.equal(x.additional_updates[0].link_retries,1);assert.ok(!Object.hasOwn(x.additional_updates[0],'boot_profile'));
assert.equal(uart.previous_warnings[0].bridge_uart_rx_errors,26);
let changed=structuredClone(x);changed.updates[0].boot_profile='wrong';assert.throws(()=>validateRa6Entry(changed));
changed=structuredClone(x);changed.current_boot_profile='wrong';for(const row of changed.updates)row.boot_profile='wrong';assert.throws(()=>validateRa6Entry(changed),/Known observed Boot profile/);
changed=structuredClone(x);changed.updates[0].installed_metadata_bytes_match=128;assert.throws(()=>validateRa6Entry(changed));
changed=structuredClone(x);changed.previous_log_enabled_updates[0].boot_profile='faci_atomic1_log_disabled';assert.throws(()=>validateRa6Entry(changed));
changed=structuredClone(x);changed.additional_updates[0].boot_profile='unobserved';assert.throws(()=>validateRa6Entry(changed));
const before=join(work,'before-ra6'),site=join(web,'slide_boot_loader_for_RA6');let preservedData=0,anchors=0,graphs=0;
for(const name of await readdir(join(before,'data'))){
 const a=await readFile(join(before,'data',name)),b=await readFile(join(site,'data',name));
 assert.equal(createHash('sha256').update(a).digest('hex'),createHash('sha256').update(b).digest('hex'),'Frozen public data bytes '+name);preservedData++;
}
for(const name of await readdir(join(tool,'docs/ra6'))){
 if(name==='README.md')continue;
 const a=await readFile(join(before,name),'utf8'),b=await readFile(join(site,name),'utf8');
 const ids=s=>[...s.matchAll(/<a id="([^"]+)">/g)].map(m=>m[1]);
 assert.deepEqual(ids(a),ids(b),'Stable existing page anchors '+name);anchors+=ids(a).length;
 const diagrams=s=>[...s.matchAll(/```mermaid\r?\n([^]*?)```/g)].map(m=>m[1].replace(/\r\n/g,'\n'));
 assert.deepEqual(diagrams(a),diagrams(b),'Unchanged diagrams '+name);graphs+=diagrams(a).length;
}
const fixture=join(work,'source-control');await mkdir(join(fixture,'scripts'),{recursive:true});await mkdir(join(fixture,'docs/data'),{recursive:true});
await cp(join(tool,'docs/ra6'),join(fixture,'docs/ra6'),{recursive:true});
for(const path of ['scripts/web_guide_layout.json','scripts/ra6_guide_content_check.mjs','docs/data/ra6_guide_measurements.json','docs/data/boot_flash_usage.json'])await cp(join(tool,path),join(fixture,path));
const collect=async root=>{const out=new Map();await projectRa6Guide(root,web,async(p,s)=>out.set(p,s));return out;};
const expected=await collect(tool),control=await collect(fixture);assert.deepEqual(control,expected);
const file=join(fixture,'docs/ra6/porting.md');await writeFile(file,(await readFile(file,'utf8'))+'\n<!-- unsynchronized canonical source -->\n');
const stale=await collect(fixture);assert.notEqual(stale.get(join(site,'porting.md')),expected.get(join(site,'porting.md')),'Canonical mutation detected by actual output comparison');
const check=async(p,s)=>assert.equal(s,expected.get(p),'Canonical guide differs: '+p);
await assert.rejects(()=>projectRa6Guide(fixture,web,check),/Canonical guide differs/);
const routeFixture=join(work,'route-controls'),routeWeb=join(routeFixture,'web');
await mkdir(join(routeFixture,'scripts'),{recursive:true});
for(const name of ['split_web_guides.mjs','web_guide_layout.json','bootloader_guide_contract.json'])await cp(join(tool,'scripts',name),join(routeFixture,'scripts',name));
const layout=JSON.parse(await readFile(join(tool,'scripts/web_guide_layout.json'),'utf8'));
for(const family of ['RA6','RL78']){
 const siteName='slide_boot_loader_for_'+family,siteRoot=join(routeWeb,siteName),pages=layout[siteName].pages;
 await mkdir(siteRoot,{recursive:true});
 for(const [i,page] of Object.keys(pages).entries())await writeFile(join(siteRoot,page+'.md'),'<a id="article_top"></a>\n'+(i<2?'<a id="shared-local-anchor"></a>\n':''));
 await writeFile(join(siteRoot,'guide-map.json'),JSON.stringify({version:1,pages,aliases:{}}));
 const actual=spawnSync(process.execPath,[join(routeFixture,'scripts/split_web_guides.mjs'),routeWeb,'--refresh','--fixture',siteName],{encoding:'utf8',windowsHide:true});
 if(family==='RA6'){
  assert.equal(actual.status,0,actual.stderr);
  assert.ok(!Object.hasOwn(JSON.parse(await readFile(join(siteRoot,'guide-map.json'),'utf8')).aliases,'shared-local-anchor'),'No ambiguous home redirect');
 }else{
  assert.notEqual(actual.status,0);assert.match(actual.stderr,/duplicate stable anchor/,'Existing global anchor guard retained');
 }
}
await writeFile(join(work,'ra6_source_checks.json'),JSON.stringify({result:'PASS',preservedData,anchors,graphs,sourceMismatchRejected:true,evidenceNegativeControls:5,actualRouteScopeControls:2},null,2));
console.log('PASS JS evidence/current/history/negative controls; '+preservedData+' exact data assets, '+anchors+' anchors, '+graphs+' diagrams; actual canonical-source mismatch and global/page anchor controls');
