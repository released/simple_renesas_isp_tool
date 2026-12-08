import {readGuideTask} from './guide_task_pages.mjs';
// Check reader tasks per model, not merely the presence of a family chapter.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {entryCatalog,guidePlatforms,guideEntryHints} from './guide_entry_content.mjs';
const read=async path=>(await readFile(path,'utf8')).replace(/\r\n/g,'\n');
const hexes=text=>[...text.matchAll(/0x([0-9a-f]+)/gi)].map(m=>parseInt(m[1],16));
export function checkModelExamples(id,body){
 const model=entryCatalog.models.find(m=>m.id===id),anchor='<a id="'+model.partition+'"></a>';
 assert.equal(body.split(anchor).length,2,'Unique model partition anchor '+id);
 const section=body.split(anchor)[1].split(/<a id="boot-partition-/)[0];
 const rows=section.match(/(?:^\|[^\n]*\n)+/m)?.[0].trim().split('\n').slice(2).map(line=>line.split('|').slice(1,-1).map(s=>s.trim()));
 const [limit,starts,irq]={f13:[0x1FC00,[0x4000,0x8000],0x80],f24:[0x3FC00,[0x4000,0x8000],0x80],g16:[0x7C00,[0x3000,0x4000],0x40]}[id];
 assert.equal(rows?.length,8,'Complete model parameter table '+id);
 for(let i=0;i<2;i++){
  const start=starts[i],c=i+1;
  assert.deepEqual(hexes(rows[0][c]),[0,start-1]);
  assert.deepEqual(hexes(rows[1][c]),[start]);
  assert.deepEqual(hexes(rows[2][c]),[limit-start],'Model App capacity '+id);
  assert.ok(rows[2][c].includes((limit-start).toLocaleString('en-US')));
  assert.deepEqual(hexes(rows[3][c]),[start+0x100,start+0x200]);
  assert.deepEqual(hexes(rows[4][c]),[start+irq]);
  assert.deepEqual(hexes(rows[5][c]),[start-512]);
  assert.deepEqual(hexes(rows[7][c]),[start,limit-1]);
 }
 assert.equal((section.match(/^```c$/gm)||[]).length,2,'Two editable header examples '+id);
 for(const file of ['image_metadata_config.h','LinkOptionStart-0',id==='f24'?'tools/package_images.ps1':'generate_irq_contract.ps1'])assert.ok(section.includes(file),'Actual model edit owner '+file);
 assert.equal((section.match(/^\d\. /gm)||[]).length,6,'Numbered IDE and acceptance steps '+id);
 return section;
}
export function checkWalkthrough(family,body){
 const section=body.match(/<!-- PROJECT_INTEGRATION_BEGIN -->([^]*?)<!-- PROJECT_INTEGRATION_END -->/)?.[1];assert.ok(section,'Integration walkthrough '+family);
 for(let i=1;i<=8;i++)assert.match(section,new RegExp('^\\| '+i+'[.．]' ,'m'),'Checkpoint '+i+' '+family);
 assert.ok(section.includes('](#profile-porting-paths)'),'Selected-interface API owner '+family);
 assert.ok(!/IspRuntimePoll\(\)|RuntimePoll\(\)|IspProjectPoll\(\)/.test(section),'No transport-specific service in common checkpoints '+family);
 for(const name of ['custom_func.c','hal/isp','hal/image','hal/device','metadata','linker','startup','APP_READY'])assert.ok(section.includes(name),'Integration ownership '+name);
 assert.ok(section.includes(']('+guidePlatforms.find(p=>p.id===family).enter+')'),'Direct App return explanation '+family);
 for(const model of entryCatalog.models.filter(m=>m.platform===family))assert.ok(section.includes('#porting-profile-'+model.id+'-'),'Selected MCU interface entry '+model.id);
 return section;
}
export async function verifyGuideIntegration(web){
 assert.deepEqual(entryCatalog.models.map(m=>m.id),['f13','f24','g16','g22','rh850','ra6m3']);
 let cases=0;
 for(const family of guidePlatforms.map(p=>p.id)){
  const root=join(web,'slide_boot_loader_for_'+family);
  for(const suffix of ['.md','.en.md']){
   const body=await readGuideTask(web,'slide_boot_loader_for_'+family,'porting',suffix);checkWalkthrough(family,body);
   assert.throws(()=>checkWalkthrough(family,body.replaceAll('](#profile-porting-paths)','](#missing-profile)')),/Selected-interface API owner/,'Missing selected-profile owner control');
   if(family==='RL78')for(const id of ['f13','f24','g16']){
    const section=checkModelExamples(id,body);cases+=suffix==='.md'?2:0;
    assert.throws(()=>checkModelExamples(id,body.replace(section,section.replace(/\| (?:App 完整容量|Complete App capacity)[^\n]*/i,'| App capacity | `0x1234` | `0x1234` |'))),/Model App capacity/,'Wrong per-model capacity control');
   }
  }
  for(const page of ['index','app-development','can-device','can-fd-device','i2c-device','uart-device','xmodem-device']){
   const body=await read(join(root,page+'.md'));assert.equal(body.split('<!-- GUIDE_ENTRY_HINTS_BEGIN -->').length,2,'Single visible entry block '+family+'/'+page);assert.ok(body.includes(guideEntryHints(family)),'Complete entry block '+family+'/'+page);
  }
 }
 for(const model of entryCatalog.models){
  const body=await readGuideTask(web,'slide_boot_loader_for_'+model.platform,'porting');assert.ok(body.includes('id="'+model.partition+'"'),'Resolvable direct model entry '+model.id);
 }
 for(const page of ['index','can-update','can-fd','i2c','uart','xmodem'])assert.ok((await read(join(web,'slide_simple_renesas_isp_tool',page+'.md'))).includes(guideEntryHints('Tool')),'Tool mechanism/model entries '+page);
 const rh=await read(join(web,'slide_boot_loader_for_RH850/architecture.md'));assert.ok(rh.includes('RuntimeStart()')&&rh.includes('RuntimePoll()'));assert.ok(!rh.includes('IspProjectPoll()'),'No obsolete RH850 call');
 console.log('PASS six model destinations, '+cases+' additional partition designs, three eight-step integration paths, actual API retention, visible return entries and missing-service/wrong-capacity controls');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await verifyGuideIntegration(resolve(process.argv[2]));
