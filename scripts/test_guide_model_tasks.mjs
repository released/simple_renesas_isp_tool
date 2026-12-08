// Exercise the actual classic-runtime functions; native rendering is checked separately.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {finderCatalog} from './guide_navigation_profiles.mjs';
const web=resolve(process.argv[2]),work=process.argv[3];
const source=await readFile(join(web,'assets/guide-finder.js'),'utf8');
const catalogue=finderCatalog();
function runtime(code,english=false,reverse=false){
 const data=structuredClone(catalogue);if(reverse)data.profiles.reverse();
 const context=vm.createContext({catalogue:data,english,controls:{model:{value:''},bus:{value:''}},URL,location:{href:'https://released.github.io/slide_simple_renesas_isp_tool/index.html',pathname:'/slide_simple_renesas_isp_tool/index.html'}});
 const functions=['normal','taskName','modelTask','destination','records'].map(name=>code.match(new RegExp('^  function '+name+'\\([^]*?(?=^  function |^\\}\\)\\(\\);)','m'))?.[0]||'').join('\n');
 const aliases=code.match(/^  var aliases = \{[^]*?^  \};/m)?.[0];assert.ok(aliases,'Actual search aliases');
 vm.runInContext(aliases+'\n'+functions,context);return context;
}
function inspect(context,model,bus,task,query=''){
 context.controls.model.value=model;context.controls.bus.value=bus;
 return context.records({model,bus,task,query}).map(row=>({name:row.name,url:new URL(context.destination(row.url,row.profile,row.task),'https://released.github.io')}));
}
let cases=0;
let topicCases=0;
for(const english of [false,true])for(const reverse of [false,true]){
 const context=runtime(source,english,reverse);
 for(const model of catalogue.models)for(const task of ['flash','partition']){
  const title=catalogue.tasks.find(t=>t.id===task)[english?'en':'zh'];
  for(const bus of ['',...catalogue.profiles.filter(p=>p.model===model.id).map(p=>p.bus)]){
   const result=inspect(context,model.id,bus,task);assert.equal(result.length,1);
   assert.equal(result[0].name,model.label+' · '+title,'Model task label must not inherit a transport');
   assert.equal(result[0].url.searchParams.get('bus'),bus||null,'All interfaces must not invent a bus');
   assert.equal(result[0].url.searchParams.get('mcu'),model.id);
   assert.equal(result[0].url.searchParams.get('task'),task);
   cases++;
  }
 }
 for(const profile of catalogue.profiles)for(const task of ['packets','flow']){
  const result=inspect(context,profile.model,profile.bus,task);assert.equal(result.length,1);
  assert.equal(result[0].name,profile.label+' · '+profile.busLabel+' · '+catalogue.tasks.find(t=>t.id===task)[english?'en':'zh']);
  assert.equal(result[0].url.searchParams.get('bus'),profile.bus);cases++;
 }
 assert.equal(inspect(context,'ra6m3','can','flash').length,0,'No unsupported model/interface added');
 assert.equal(inspect(context,'g16','can-fd','partition').length,0);
 const vendor=inspect(context,'','','flash','FSL');assert.equal(vendor.length,1);assert.equal(vendor[0].url.searchParams.get('bus'),null);
 const general=inspect(context,'','','flash');assert.equal(general.length,3,'General family entry scope retained');
 for(const topic of catalogue.topics){
  for(const bus of ['',...catalogue.profiles.filter(p=>p.model===topic.model&&(!topic.buses.length||topic.buses.includes(p.bus))).map(p=>p.bus)]){
   const found=inspect(context,topic.model,bus,topic.task,topic.evidence);
   assert.equal(found.length,1,'Concrete topic under the selected model');
   assert.equal(found[0].name,catalogue.models.find(m=>m.id===topic.model).label+' · '+topic[english?'en':'zh']);
   assert.equal(found[0].url.pathname+found[0].url.hash,topic.url);
   assert.equal(found[0].url.searchParams.get('bus'),bus||null,'Concrete model topic does not invent a bus');topicCases++;
  }
 }
 assert.equal(inspect(context,'f13','','wiring','J16').length,0);
 assert.equal(inspect(context,'rh850','i2c','wiring','J21').length,0);
 assert.equal(inspect(context,'','','flash','R_RFD_Init').length,2,'The shared API keeps both real MCU implementations');
}
let baseline='NOT_REQUESTED';
if(process.env.WEB_FINDER_BASELINE){
 const sha=process.env.WEB_FINDER_BASELINE;assert.match(sha,/^[a-f0-9]{40}$/);
 const old=execFileSync('git',['show',sha+':assets/guide-finder.js'],{cwd:web,encoding:'utf8',windowsHide:true});
 const result=inspect(runtime(old),'f24','','flash')[0];
 assert.ok(result.name.includes(' · CAN · '),'Original misleading label reproduced');
 assert.equal(result.url.searchParams.get('bus'),'can','Original implicit bus reproduced');
 baseline='REPRODUCED_LABEL_AND_IMPLICIT_BUS';
}
const result={models:catalogue.models.length,profiles:catalogue.profiles.length,cases,topicCases,languages:2,reversedProfileOrder:'PASS',unsupported:'REJECTED',neighboringProfileTasks:'PRESERVED',baseline};
if(work)await writeFile(join(work,'model-task-results.json'),JSON.stringify(result,null,2)+'\n');
console.log('PASS actual finder functions: '+cases+' bilingual/order/filter cases, '+topicCases+' concrete-term cases; model labels and explicit-only bus context; '+baseline);
export {runtime,inspect};
