// Accepted R1-R5: semantic task ownership, retained content and actual finder functions.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {serialTaskParts,reportTaskParts,markedTask} from './tool_reading_tasks.mjs';
import {finderCatalog,validateFinderRoutes} from './guide_navigation_profiles.mjs';
import {runtime,inspect} from './test_guide_model_tasks.mjs';
const web=resolve(process.argv[2]),work=process.argv[3],site='slide_simple_renesas_isp_tool';
const read=path=>readFile(path,'utf8');
const catalogue=finderCatalog();
const pages=['serial-isp','serial-wiring','serial-app-update','serial-transfer','serial-diagnostics','i2c-reference'];
const serial=await read(new URL('../docs/ISP_UART_TOOL_GUIDE_zh-TW.md',import.meta.url));
const validation=await read(new URL('../docs/UPDATE_VALIDATION_zh-TW.md',import.meta.url));
assert.equal(serialTaskParts(serial).length,6);
const rename=serial.replace('### App 更新操作','### Renamed update instructions');
assert.ok(serialTaskParts(rename).find(p=>p.key==='serial-app-update').body.includes('Renamed update instructions'));
const renamedReports=validation.replace('### Tool 欄位與狀態判讀','### Renamed field instructions');
assert.ok(reportTaskParts(renamedReports).parts.find(p=>p.key==='field-reference').body.includes('Renamed field instructions'));
const renamedCounters=validation.replace('### Host 計數器與停留原因','### Renamed Host counters');
const counterBody=reportTaskParts(renamedCounters).parts.find(p=>p.key==='reports-and-recovery').body;
assert.ok(counterBody.includes('Renamed Host counters')&&counterBody.includes('host-firmware.html#host-boot-stay-reasons'),'Lookup links do not depend on visible counter wording');
let rejected=0;
for(const name of ['OVERVIEW','WIRING','UPDATE','TRANSFER','DIAGNOSTICS','RECOVERY','REFERENCE']){
 const marker='<!-- SERIAL_TASK_'+name+'_BEGIN -->';
 for(const invalid of [serial.replace(marker,''),serial.replace(marker,marker+'\n'+marker)]){assert.throws(()=>serialTaskParts(invalid),/required task boundary/);rejected++;}
}
for(const marker of ['<!-- GUIDE_TASK_FIELDS -->','<!-- GUIDE_TASK_PROGRESS -->','<!-- GUIDE_TASK_REPORTS -->']){
 for(const invalid of [validation.replace(marker,''),validation.replace(marker,marker+'\n'+marker)]){assert.throws(()=>reportTaskParts(invalid),/required task boundary/);rejected++;}
}
const codes=text=>[...text.matchAll(/`([^`\n]+)`/g)].map(m=>m[1]);
const old=(path)=>execFileSync('git',['show','731ebb4021698ea3e951068339e4dbab5652e777:'+path],{cwd:web,encoding:'utf8',windowsHide:true});
const oldSerial=old(site+'/serial-isp.md');
assert.ok(!oldSerial.slice(0,oldSerial.indexOf('<a id="serial-app-update">')).includes('RA6'),'Baseline shared navigation gap reproduced');
const oldRuntime=old('assets/guide-finder.js');
assert.equal(inspect(runtime(oldRuntime),'ra6m3','','wiring','J16').length,0,'Baseline concrete-term lookup gap reproduced');
let retained=0;
for(const suffix of ['.md','.en.md']){
 const bodies=await Promise.all(pages.map(p=>read(join(web,site,p+suffix))));
 const [hub,wiring,update,transfer,diagnostics,reference]=bodies;
 if(suffix==='.en.md'){
  for(const body of bodies)assert.ok(!body.split('\n')[0].includes(' ? '),'Authored English breadcrumb separator');
  const navigation=markedTask(hub,'SERIAL_PLATFORM_NAV').body;
  assert.ok(!navigation.includes(' ? '),'Authored English family navigation separator');
 }
 assert.ok(hub.split('\n').length<90,'Serial chooser stays short');
 assert.ok(!hub.includes('id="serial-app-update"')&&!hub.includes('id="serial-device-diagnostics"'),'Chooser does not retain detailed tasks');
 for(const p of pages.slice(1))assert.ok(hub.includes(']('+p+'.html)'),'Each actual reading task is reachable');
 for(const model of ['F13','F24','G16','G22'])assert.match(wiring,new RegExp('^\\| '+model+'[,，]','m'),'Actual RL78 wiring retained');
 for(const family of catalogue.models.map(m=>m.platform)){
  assert.ok(hub.includes('slide_boot_loader_for_'+family+'/'),'Shared family entry '+family);
  assert.ok(wiring.includes('slide_boot_loader_for_'+family+'/serial-device.html#guide-serial-device-2'),'Actual IDE/outputs entry '+family);
 }
 for(const id of ['serial-app-update','serial-update-requirements','serial-recovery-guidance'])assert.ok(update.includes('id="'+id+'"'));
 assert.ok(!update.includes('id="serial-device-diagnostics"')&&!update.includes('Probe G16 Reference'));
 assert.ok(transfer.includes('389')&&transfer.includes('CRC32')&&transfer.includes('1A'));
 assert.ok(diagnostics.includes('RX errors')&&diagnostics.includes('TX timeouts')&&diagnostics.includes('z/Z'));
 assert.ok(reference.includes('0x09')&&reference.includes('BLOCKED'));
 const combined=bodies.join('\n');
 for(const code of codes(old(site+'/serial-isp'+suffix))){assert.ok(combined.includes('`'+code+'`'),'Retained serial literal '+code);retained++;}
 const reports=await read(join(web,site,'reports-and-recovery'+suffix));
 assert.ok(!reports.includes('id="tool-preflight"')&&!reports.includes('id="tool-com-hints"')&&!reports.includes('id="can-health-reference"'));
 assert.ok(reports.includes('id="update-html-report"')&&reports.includes('id="tool-error-guidance"'));
 const operation=await read(join(web,site,'operation'+suffix));
 const host=await read(join(web,site,'host-firmware'+suffix));
 const wire=await read(join(web,'slide_boot_loader_for_RL78/reference'+suffix));
 assert.ok(operation.includes('id="tool-preflight"')&&operation.includes('id="tool-com-hints"'));
 assert.ok(host.includes('id="host-boot-stay-reasons"')&&wire.includes('id="can-health-reference"'));
 for(const code of codes(old(site+'/reports-and-recovery'+suffix))){assert.ok([reports,operation,host,wire].some(body=>body.includes('`'+code+'`')),'Retained report literal '+code);retained++;}
}
const map=JSON.parse(await read(join(web,site,'guide-map.json'))).aliases;
for(const [id,page] of [['serial-rl78-wiring','serial-wiring'],['serial-app-update','serial-app-update'],['serial-device-diagnostics','serial-diagnostics'],['4-i2c-master','i2c-reference'],['tool-preflight','operation'],['tool-com-hints','operation']])assert.equal(map[id].page,page+'.html');
assert.equal(map['can-health-reference'].guide,'slide_boot_loader_for_RL78');
await validateFinderRoutes(web,{readFile});
const bad=structuredClone(catalogue);bad.topics[0].evidence='missing-source-backed-term';
await assert.rejects(()=>validateFinderRoutes(web,{readFile},['zh-Hant'],bad),/Missing topic term evidence/);
const badUrl=structuredClone(catalogue);badUrl.topics[0].url='https://outside.invalid/page.html';
await assert.rejects(()=>validateFinderRoutes(web,{readFile},['zh-Hant'],badUrl),/Local guide route/);
assert.throws(()=>markedTask(serial,'MISSING'),/required task boundary/);
const result={models:catalogue.models.length,profiles:catalogue.profiles.length,serialPages:pages.length,languages:2,retainedCodeLiterals:retained,markerRejections:rejected,renamedHeadings:'PASS',baselineNavigationAndSearch:'REPRODUCED',topicEvidenceAndUnsafeRoute:'REJECTED'};
if(work)await writeFile(join(work,'readability-results.json'),JSON.stringify(result,null,2)+'\n');
console.log('PASS R1-R5 task ownership, '+retained+' retained bilingual technical literals, '+rejected+' marker controls, baseline gaps and topic/route rejection');
