// Source-bound acceptance for the accepted navigation and reading-task follow-up.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {finderCatalog} from './guide_navigation_profiles.mjs';
import {runtime,inspect} from './test_guide_model_tasks.mjs';
import {serialEngineeringParts} from './mcu_reading_tasks.mjs';
import {readGuideTask,taskBody} from './guide_task_pages.mjs';
const [webArg,work]=process.argv.slice(2),web=resolve(webArg),catalog=finderCatalog();
const read=path=>readFile(path,'utf8');
const code=await read(join(web,'assets/guide-finder.js'));
let destinations=0,modelResults=0,terms=0,retained=0;
for(const profile of catalog.profiles){
 const path=new URL(profile.routes.metadata,'https://released.github.io');
 const serial=['uart','i2c','xmodem'].includes(profile.bus)&&profile.platform!=='RA6';
 assert.equal(path.pathname,'/slide_boot_loader_for_'+profile.platform+'/'+(serial?'serial-device':'app-development')+'.html',profile.key+' actual transport owner');
 if(serial)assert.equal(path.hash,'#guide-serial-device-3');
 for(const suffix of ['.md','.en.md']){
  const text=await read(join(web,path.pathname.slice(1).replace(/\.html$/,suffix)));
  assert.ok(text.includes(serial?'0x01010055':'Metadata')||text.includes('protocol55h'),'Selected metadata contract '+profile.key);
  if(serial)assert.ok(text.includes('app_irq_handlers.h'),'Serial IRQ configuration retained '+profile.key);
  destinations++;
 }
}
for(const english of [false,true])for(const reverse of [false,true]){
 const context=runtime(code,english,reverse);
 for(const [bus] of catalog.buses)for(const task of ['wiring','metadata','operation']){
  const rows=inspect(context,'',bus,task),models=catalog.profiles.filter(p=>p.bus===bus).map(p=>p.model).sort();
  assert.deepEqual(Array.from(rows,row=>row.url.searchParams.get('mcu')).sort(),models,'A shared destination keeps every applicable model');
  assert.equal(rows.length,models.length);modelResults+=rows.length;
 }
 for(const model of catalog.models){
  for(const query of ['XMODEM-CRC128','XMODEM CRC128','xmodem_crc128','CRC16','EOT']){
   const rows=inspect(context,model.id,'xmodem','packets',query);
   assert.ok(rows.some(row=>row.url.hash==='#xmodem-protocol'&&row.url.pathname==='/slide_boot_loader_for_RL78/xmodem-device.html'),model.id+' '+query);terms++;
  }
  for(const query of ['EBASE','INTBP']){
   const rows=inspect(context,model.id,'','metadata',query);
   assert.equal(rows.length,model.id==='rh850'?1:0,'Vector register belongs only to RH850');terms++;
  }
 }
 assert.equal(inspect(context,'ra6m3','can','metadata').length,0);
 assert.equal(inspect(context,'','','metadata').length,3,'Unfiltered family chooser stays compact');
}
for(const platform of ['RL78','RH850','RA6']){
 const site='slide_boot_loader_for_'+platform;
 for(const suffix of ['.md','.en.md']){
  const settings=await read(join(web,site,'serial-device'+suffix)),reference=await read(join(web,site,'serial-protocol'+suffix));
  assert.ok(settings.includes('serial-protocol.html#guide-serial-device-5'));
  assert.ok(!settings.includes('| Frame byte |'),'Engineering settings do not retain the wire table');
  assert.ok(reference.includes('id="guide-serial-device-5"'));
  assert.ok(reference.includes(platform==='RL78'?'| Frame byte |':'/slide_boot_loader_for_RL78/serial-protocol.html#guide-serial-device-5'));
  if(suffix==='.en.md')assert.ok(!reference.split('\n')[0].includes(' ? '),'Authored breadcrumb keeps the real separator');
  if(platform!=='RA6'){
   const baseline=execFileSync('git',['show','732300466d0417ed967671322150bc8796f95c8e:'+site+'/serial-device'+suffix],{cwd:web,encoding:'utf8',windowsHide:true});
   for(const [,literal] of baseline.matchAll(/`([^`\n]+)`/g)){assert.ok((settings+'\n'+reference).includes('`'+literal+'`'),'Retained technical literal '+literal);retained++;}
  }
  const full=await readGuideTask(web,site,'serial-device',suffix);
  assert.ok(full.includes(taskBody(reference)),'Complete print reader includes the child reference');
 }
 const aliases=JSON.parse(await read(join(web,site,'guide-map.json'))).aliases;
 assert.equal(aliases['guide-serial-device-5'].page,'serial-protocol.html','Legacy packet bookmark '+platform);
}
const canonical=await read(new URL('../docs/ISP_UART_DEVICE_DESIGN_zh-TW.md',import.meta.url));
assert.throws(()=>serialEngineeringParts('unknown',canonical),/Declared serial engineering platform/);
for(const marker of ['SERIAL_DEVICE_GUIDE','SERIAL_WIRE_REFERENCE'])for(const duplicate of [false,true]){
 const start='<!-- '+marker+'_BEGIN -->';
 assert.throws(()=>serialEngineeringParts('RL78',canonical.replace(start,duplicate?start+'\n'+start:'')),/required task boundary/);
}
const result={profiles:23,languages:2,metadataDestinations:destinations,sharedModelResults:modelResults,termCases:terms,retainedCodeLiterals:retained,packetPages:3,legacyPacketBookmarks:'PRESERVED',printContent:'COMPLETE',missingAndDuplicateMarkers:'REJECTED'};
await writeFile(join(work,'navigation-results.json'),JSON.stringify(result,null,2)+'\n');
console.log('PASS navigation semantics: '+destinations+' metadata destinations, '+modelResults+' shared-model results, '+terms+' literal lookups, '+retained+' retained code literals and packet/print/bookmark contracts');
