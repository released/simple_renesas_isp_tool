// A read-only navigation view; engineering geometry and release gates keep their owners.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
export const navigationEntries=JSON.parse(readFileSync(new URL('./guide_entry_catalog.json',import.meta.url),'utf8'));
const legacy=JSON.parse(readFileSync(new URL('../docs/data/device_upgrade_paths.json',import.meta.url),'utf8'));
const topicTerms=JSON.parse(readFileSync(new URL('./guide_topic_terms.json',import.meta.url),'utf8'));
const taskPages=JSON.parse(readFileSync(new URL('./guide_task_pages.json',import.meta.url),'utf8'));
assert.equal(topicTerms.schema,1);
export const busId=bus=>bus.toLowerCase().replaceAll(' ','-');
export const platformPath=platform=>'/slide_boot_loader_for_'+platform+'/';
export function repositoryProfiles(profiles=legacy,entries=navigationEntries){
 const keys=new Set(),names=new Set();
 return [...profiles,...entries.navigation_profiles].map(profile=>{
  assert.match(profile.key||'',/^[a-z0-9]+-(?:can|can-fd|i2c|uart|xmodem)$/,'Explicit navigation profile');
  assert.ok(!keys.has(profile.key),'Unique navigation profile');keys.add(profile.key);
  const model=entries.models.find(m=>m.id===(profile.platform==='RL78'?profile.model.toLowerCase():profile.platform==='RA6'?'ra6m3':'rh850'));
  assert.ok(model&&model.platform===profile.platform,'Known navigation model');
  assert.match(model.flash_library||'',/^(?:FSL Type01|RFD Type0[12]|RFSP Type01|FCL Type T01|FSP Flash HP)$/,'Explicit vendor Flash library');
  assert.ok(['CAN','CAN FD','I2C','UART','Xmodem'].includes(profile.bus),'Known interface');
  assert.equal(profile.key,model.id+'-'+busId(profile.bus),'Model/interface identity');
  assert.match(profile.part||'',/^[A-Za-z0-9_]+$/,'Explicit MCU part');
  assert.equal(profile.page,busId(profile.bus)+'-device','Selected interface owner');
  assert.equal(typeof profile.github_published,'boolean','Explicit public availability');
  for(const role of ['transfer','boot','app']){
   assert.match(profile[role]||'',/^[A-Za-z0-9_]+$/,'Exact role repository');
   assert.ok(!names.has(profile[role]),'Independent repository per role');names.add(profile[role]);
  }
  return {...profile,model_id:model.id,label:model.label};
 });
}
const packetTargets={CAN:'reference.html#guide-reference-10','CAN FD':'can-fd-device.html#can-fd-wire-format',I2C:'i2c-device.html#i2c-protocol',UART:'serial-protocol.html#guide-serial-device-5',Xmodem:'xmodem-device.html#xmodem-protocol'};
export function profileRoutes(profile){
 const root=platformPath(profile.platform),id=busId(profile.bus),can=id.startsWith('can');
 const wiring=profile.platform==='RA6'?root+'serial-device.html#ra6m3-evm-wiring':profile.platform==='RH850'?root+(can?'can-device.html#rh850-evm-can-ports':'serial-device.html#rh850-'+(id==='i2c'?'i2c':'uart')+'-wiring'):can?root+profile.page+'.html#upgrade-'+profile.key:'/slide_simple_renesas_isp_tool/serial-wiring.html#serial-rl78-wiring';
 const model=navigationEntries.models.find(m=>m.id===profile.model_id);
 return {
  flow:root+'architecture.html#boot-flow-'+profile.key,
  enter:root+(profile.platform==='RA6'?'app-development':'architecture')+'.html#enter-profile-'+profile.key,
  metadata:root+(!can&&profile.platform!=='RA6'?'serial-device.html#guide-serial-device-3':'app-development.html'),
  packets:platformPath('RL78')+packetTargets[profile.bus],
  operation:'/slide_simple_renesas_isp_tool/'+(id==='can'?'can-update':id)+'.html',
  porting:root+'project-integration.html#porting-profile-'+profile.key,
  partition:root+'flash-partition.html#'+model.partition,
  flash:root+'flash-library-'+model.id+'.html#flash-only-'+model.id,
  examples:root+profile.page+'.html#upgrade-'+profile.key,
  wiring,
  experiments:root+'experiments.html#'+(profile.platform==='RL78'&&can?'rl78-':'')+profile.key+'-update-measurements',
  errors:'/slide_simple_renesas_isp_tool/reports-and-recovery.html#tool-error-guidance'
 };
}
export function finderCatalog(){
 const profiles=repositoryProfiles().map(p=>({key:p.key,platform:p.platform,model:p.model_id,label:p.label,bus:busId(p.bus),busLabel:p.bus,part:p.part,flashLibrary:navigationEntries.models.find(m=>m.id===p.model_id).flash_library,routes:profileRoutes(p),repositories:p.github_published?Object.fromEntries(['transfer','boot','app'].map(role=>[role,'https://github.com/released/'+p[role]])):{}}));
 const tasks=[...navigationEntries.tasks.map(t=>({id:t.id,zh:t.zh,en:t.en})),{id:'partition',zh:'Flash 分區修改範例',en:'Flash partition examples'},{id:'flash',zh:'自訂協定的 Flash library／IDE 教學',en:'Flash library/IDE with a custom protocol'},{id:'errors',zh:'錯誤、Warning 與未確認結果',en:'Errors, warnings and unconfirmed results'}];
 const general=navigationEntries.platforms.flatMap(platform=>navigationEntries.tasks.filter(t=>t.id!=='operation').map(t=>{
  const url=new URL(t.page||platform[t.id],'https://released.github.io'+platformPath(platform.id));
  return {platform:platform.id,task:t.id,url:url.pathname+url.hash};
 }));
 general.push({platform:'Tool',task:'operation',url:'/slide_simple_renesas_isp_tool/index.html#tool-interfaces'},{platform:'Tool',task:'errors',url:'/slide_simple_renesas_isp_tool/reports-and-recovery.html#tool-error-guidance'});
 for(const platform of navigationEntries.platforms)general.push({platform:platform.id,task:'flash',url:platformPath(platform.id)+'flash-library.html#flash-library-workshop'});
 const topicIds=new Set();
 const topics=topicTerms.topics.map(topic=>{
  assert.match(topic.id,/^[a-z0-9-]+$/);assert.ok(!topicIds.has(topic.id),'Unique topic term');topicIds.add(topic.id);
  assert.ok(navigationEntries.models.some(m=>m.id===topic.model),'Known topic model');
  assert.ok(tasks.some(t=>t.id===topic.task),'Known topic task');
  assert.ok(topic.terms.length&&topic.terms.every(term=>typeof term==='string'&&term.length>0&&term.length<=80),'Bounded topic terms');
  assert.ok(topic.zh&&topic.en&&topic.evidence,'Authored topic text and evidence');
  assert.ok(Array.isArray(topic.buses)&&topic.buses.every(bus=>profiles.some(p=>p.model===topic.model&&p.bus===bus)),'Applicable topic interfaces');
  return {...topic};
 });
 const serialReaders=Object.entries(taskPages.tool).filter(([key,item])=>item.parent==='serial-isp'&&key!=='i2c-reference').map(([key])=>'/slide_simple_renesas_isp_tool/'+key+'.html');
 const data={schema:1,models:navigationEntries.models.map(m=>({id:m.id,label:m.label,platform:m.platform})),buses:[['can','CAN'],['can-fd','CAN FD'],['i2c','I2C'],['uart','UART'],['xmodem','Xmodem']],tasks,profiles,general,topics,serialReaders};
 return {...data,revision:createHash('sha256').update(JSON.stringify(data)).digest('hex')};
}
export const finderRevision=finderCatalog().revision;
// Run against planned Markdown before any output is flushed to disk.
export async function validateFinderRoutes(web,io,languages=['zh-Hant','en'],catalog=finderCatalog()){
 const routes=new Set([...catalog.profiles.flatMap(p=>Object.values(p.routes)),...catalog.general.map(r=>r.url),...catalog.topics.map(t=>t.url)]);
 for(const route of routes){
  assert.match(route,/^\/slide_(?:boot_loader_for_(?:RL78|RH850|RA6)|simple_renesas_isp_tool)\/[a-z0-9-]+\.html(?:#[a-z0-9-]+)?$/,'Local guide route');
  const url=new URL(route,'https://released.github.io');
  for(const language of languages){
   const path=join(web,url.pathname.slice(1).replace(/\.html$/,language==='en'?'.en.md':'.md'));
   const source=await io.readFile(path,'utf8');
   if(url.hash)assert.ok(source.includes('id="'+url.hash.slice(1)+'"'),'Missing finder anchor: '+route+' '+language);
   for(const topic of catalog.topics.filter(t=>t.url===route))assert.ok(source.includes(topic.evidence),'Missing topic term evidence: '+topic.id+' '+language);
  }
 }
}
