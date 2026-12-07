// Source/data checks; any fixture output belongs to the supplied registered work.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {finderCatalog,repositoryProfiles,navigationEntries,validateFinderRoutes} from './guide_navigation_profiles.mjs';
import {sampleRepositoryCatalog} from './device_upgrade_content.mjs';
const [web,work]=process.argv.slice(2);assert.ok(web&&work,'Supply website and owned work');
const tool=fileURLToPath(new URL('../',import.meta.url));
const legacy=JSON.parse(await readFile(join(tool,'docs/data/device_upgrade_paths.json'),'utf8'));
const footprint=JSON.parse(await readFile(join(tool,'docs/data/boot_flash_usage.json'),'utf8'));
const catalog=finderCatalog();
await validateFinderRoutes(web,{readFile});
const badRoute=structuredClone(catalog);badRoute.profiles[0].routes.flow+='_missing';
await assert.rejects(()=>validateFinderRoutes(web,{readFile},['zh-Hant'],badRoute));
assert.deepEqual(catalog.profiles.map(p=>p.key).sort(),footprint.rows.map(p=>p.key).sort(),'All current profiles');
assert.equal(catalog.models.length,6);assert.equal(catalog.profiles.length,23);
assert.equal(catalog.profiles.reduce((n,p)=>n+Object.keys(p.repositories).length,0),69);
let routes=0;
for(const profile of catalog.profiles)for(const route of Object.values(profile.routes)){
 const url=new URL(route,'https://released.github.io');assert.equal(url.origin,'https://released.github.io');
 assert.ok(!url.pathname.includes('..'));
 for(const language of ['zh-Hant','en']){
  const path=join(web,url.pathname.slice(1).replace(/\.html$/,language==='en'?'.en.md':'.md'));
  const source=await readFile(path,'utf8');
  if(url.hash)assert.ok(source.includes('id="'+url.hash.slice(1)+'"'),profile.key+' '+route+' '+language);
 }
 routes++;
}
const script=await readFile(join(web,'assets/guide-finder-data.js'),'utf8');
assert.equal(script,'window.webGuideFinderCatalog = '+JSON.stringify(catalog)+';\n','Published data view');
for(const change of [p=>delete p.transfer,p=>delete p.github_published,p=>p.boot=p.app,p=>p.key='other-uart',p=>p.page='wrong',p=>delete p.part]){
 const bad=structuredClone(legacy);change(bad[0]);assert.throws(()=>repositoryProfiles(bad));
}
const badEntries=structuredClone(navigationEntries);badEntries.navigation_profiles[0].boot=badEntries.navigation_profiles[0].app;
assert.throws(()=>repositoryProfiles(legacy,badEntries),'RA6 receives the same role guards');
const withheld=structuredClone(legacy);withheld[0].github_published=false;
const view=sampleRepositoryCatalog(withheld);assert.ok(!view.includes('github.com/released/'+withheld[0].boot));
const result={models:6,profiles:23,roleLinks:69,bilingualProfileRoutes:routes*2,invalidInputs:'REJECTED',withheldLink:'ABSENT',dataProjection:'PASS'};
await writeFile(join(work,'findability-results.json'),JSON.stringify(result,null,2)+'\n');
console.log('PASS navigation data:23profiles/69roles/'+routes*2+' bilingual destinations and rejected identity/role/availability inputs');
