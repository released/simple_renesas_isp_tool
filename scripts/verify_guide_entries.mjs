// Verify equal entry coverage against real platform chapters and stable targets.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {entryCatalog,guidePlatforms,rootPlatformRows,rootPurposeTable,taskTable,taskDestination,platformMatrix,platformShortcuts,deviceLinks,wiringLinks} from './guide_entry_content.mjs';
import {verifyBootPartitionGuides} from './verify_boot_partition_guide.mjs';
import {verifyGuideIntegration} from './verify_guide_integration.mjs';
import {verifyProfilePorting} from './verify_profile_porting.mjs';
const read=path=>readFile(path,'utf8').then(s=>s.replace(/\r\n/g,'\n'));
export function checkRootEntries(source){
  for(const row of rootPlatformRows())assert.ok(source.includes(row),'Equal platform coverage in the root entry');
  assert.ok(source.includes(rootPurposeTable()),'Shared purpose row includes every platform');
}
export async function verifyGuideEntries(web){
  checkRootEntries(await read(join(web,'README.md')));
  assert.deepEqual(entryCatalog.tasks.map(t=>t.id),['flow','enter','metadata','packets','operation','porting','examples','wiring','experiments']);
  let targets=0;
  for(const p of guidePlatforms){
    const root=join(web,'slide_boot_loader_for_'+p.id);
    const home=await read(join(root,'index.md'));
    assert.ok(home.includes(taskTable(p.id)),'Same ordered reading topics '+p.id);
    assert.ok(home.includes(entryCatalog.introduction.zh),'Same common scope '+p.id);
    const english=await read(join(root,'index.en.md'));
    for(const task of entryCatalog.tasks){
      assert.ok(english.includes('| '+task.en+' |'),'English reading coverage '+p.id+' '+task.id);
      const destination=new URL(taskDestination(task,p.id),'https://local/slide_boot_loader_for_'+p.id+'/');
      const path=join(web,decodeURIComponent(destination.pathname).replace(/^\//,'').replace(/\.html$/,'.md'));
      const body=await read(path);
      assert.ok(body.length>150,'Substantive topic '+path);
      if(destination.hash)assert.ok(body.includes('id="'+destination.hash.slice(1)+'"'),'Actual topic anchor '+destination);
      targets++;
    }
    for(const chapter of ['architecture','app-development','protocols','examples','porting','experiments','tool-guides']){
      for(const suffix of ['.md','.en.md'])assert.ok((await read(join(root,chapter+suffix))).length>150,'Common chapter '+p.id+'/'+chapter+suffix);
    }
  }
  const tool=join(web,'slide_simple_renesas_isp_tool');
  assert.ok((await read(join(tool,'index.md'))).includes(taskTable('Tool')),'Tool routes include all platforms');
  assert.ok((await read(join(tool,'device-guides.md'))).includes(platformMatrix()),'Tool matrix covers all platforms');
  assert.ok((await read(join(tool,'device-guides.md'))).includes(platformShortcuts()),'Visible narrow platform shortcuts');
  for(const bus of ['i2c','uart','xmodem']){const page=await read(join(tool,bus+'.md'));assert.ok(page.includes(deviceLinks(bus))&&page.includes(wiringLinks()),'Complete operation entries '+bus);}
  const ra=await read(join(web,'slide_boot_loader_for_RA6/index.md'));
  assert.match(ra,/\| CAN \| 此套 RA6M3 工程未提供/);
  assert.match(ra,/\| CAN FD \| 此套 RA6M3 工程未提供/);
  await verifyBootPartitionGuides(web);
  await verifyGuideIntegration(web);
  await verifyProfilePorting(web);
  console.log('PASS equal MCU guide coverage, '+targets+' real topic destinations, bilingual chapters and RA6 support limits');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await verifyGuideEntries(resolve(process.argv[2]));
