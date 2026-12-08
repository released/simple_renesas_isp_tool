// Content preservation and concrete routes are checked independently of page count.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {readGuideTask,taskBody} from './guide_task_pages.mjs';
import {finderCatalog} from './guide_navigation_profiles.mjs';
const web=resolve(process.argv[2]);
const layout=JSON.parse(await readFile(new URL('./web_guide_layout.json',import.meta.url),'utf8'));
const read=p=>readFile(p,'utf8');
let children=0,paths=0;
const fences=s=>[...s.matchAll(/^```[^\n]*\n([^]*?)^```\s*$/gm)].map(m=>m[1]);
for(const [site,config] of Object.entries(layout)){
 const declared=JSON.parse(await read(join(web,site,'web-site.json')));
 assert.equal(new Set(declared.pages.map(p=>p.html)).size,declared.pages.length,'Unique declared HTML readers');
 for(const [key,item] of Object.entries(config.pages)){
  if(!item.parent)continue;children++;
  for(const suffix of ['.md','.en.md']){
   const body=await read(join(web,site,key+suffix));
   assert.ok(body.includes(']('+item.parent+'.html)'),'Task breadcrumb '+site+'/'+key);
   assert.ok(body.includes('<!-- TASK_BODY_BEGIN -->'),'Source-owned task body '+key);
  }
 }
 const parent=site.includes('isp_tool')?'status-and-reports':'porting';
 const hub=await read(join(web,site,parent+'.md'));
 assert.ok(!hub.includes('<!-- FLASH_LIBRARY_WORKSHOP_BEGIN -->')&&!hub.includes('### Tool 欄位與狀態判讀'),'Hub does not retain unrelated full tasks');
 assert.ok(hub.split('\n').length<90,'Task chooser remains bounded');
 if(!site.includes('isp_tool')){
  const baseline=execFileSync('git',['show','d40a33de58cc2cdac7f4ca3eeb599f1fb73b754a:'+site+'/porting.md'],{cwd:web,encoding:'utf8',windowsHide:true});
  const logical=await readGuideTask(web,site,parent);
  assert.deepEqual(fences(logical),fences(baseline),'Every original code example retained in order '+site);
 }
}
for(const profile of finderCatalog().profiles)for(const suffix of ['.md','.en.md']){
 for(const task of ['porting','partition','flash']){
  const route=new URL(profile.routes[task],'https://released.github.io');
  const body=await read(join(web,route.pathname.slice(1).replace(/\.html$/,suffix)));
  assert.ok(body.includes('id="'+route.hash.slice(1)+'"'),'Concrete selected task '+profile.key+'/'+task);paths++;
 }
}
assert.equal(children,21);assert.equal(paths,138);
console.log('PASS 21 declared task children, six-model/23-profile bilingual task routes, bounded hubs, unique manifests and unchanged ordered code examples');
