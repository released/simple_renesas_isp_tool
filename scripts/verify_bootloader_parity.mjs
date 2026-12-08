// Verify reader structure and real platform specifications, not only menu labels.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {primaryPages} from './guide_task_routes.mjs';
import {readGuideTask} from './guide_task_pages.mjs';
import {verifyDeviceUpgradePaths} from './verify_device_upgrade_paths.mjs';
import {verifyReaderJourneys} from './verify_guide_reader_journeys.mjs';
import {verifyGuideCopy} from './verify_guide_copy.mjs';
import {verifyBootFlashUsage} from './verify_boot_flash_usage.mjs';
import {verifyGuideEntries} from './verify_guide_entries.mjs';
const tool=resolve(fileURLToPath(new URL('../',import.meta.url)));
const read=p=>readFile(p,'utf8').then(s=>s.replace(/^\uFEFF/,'').replaceAll('\r\n','\n'));
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function withoutCanonicalWiring(text,source){
  const pattern=/<!-- RH850_SERIAL_WIRING_BEGIN -->([^]*?)<!-- RH850_SERIAL_WIRING_END -->/g;
  const canonical=[...source.matchAll(pattern)],published=[...text.matchAll(pattern)];
  assert.equal(canonical.length,1,'one canonical board wiring block');
  assert.equal(published.length,1,'one public board wiring block');
  assert.equal(published[0][1].trim(),canonical[0][1].trim(),'public wiring matches board reference source');
  assert.ok(!/```|Sample_Project_|0x[0-9A-Fa-f]{4,}|Device_RequestReset|IspBus|FCL|INTBP|EBASE/.test(canonical[0][1]),'wiring block excludes firmware implementation/configuration');
  return text.replace(pattern,'');
}
export async function verifyBootloaderParity(web){
  await verifyBootFlashUsage(tool,web);
  await verifyGuideCopy(web);
  await verifyReaderJourneys(web);
  await verifyDeviceUpgradePaths(web);
  const contract=JSON.parse(await read(join(tool,'scripts/bootloader_guide_contract.json')));
  const layout=JSON.parse(await read(join(tool,'scripts/web_guide_layout.json')));
  const sites=['slide_boot_loader_for_RL78','slide_boot_loader_for_RH850'];
  const flowProfiles=JSON.parse(await read(join(tool,'docs/data/device_upgrade_paths.json')));
  for(const profile of flowProfiles){
    for(const suffix of ['.md','.en.md']){
      const architecture=await read(join(web,'slide_boot_loader_for_'+profile.platform,'architecture'+suffix));
      assert.equal(architecture.split('id="boot-flow-'+profile.key+'"').length-1,1,'Selected model Boot-flow entry '+profile.key);
    }
  }
  let topics=0;
  for(const [index,site] of sites.entries()){
    assert.deepEqual(Object.keys(primaryPages(layout[site].pages)),['index',...Object.keys(contract)],'same chapter order');
    const home=await read(join(web,site,'index.md'));
    const timing=index?'rh850-update-timing':'device-update-timing';
    assert.ok(home.includes('experiments.html')&&home.includes('architecture.html'),'architecture and experiment owners '+site);
    assert.ok(!home.includes('| 原始 App'),'one full measured-table owner');
    for(const [page,config] of Object.entries(contract)){
      const actual=await read(join(web,site,page+'.md'));
      const taskParent=page==='porting'||page==='serial-device';
      const md=taskParent?actual.split('<!-- TASK_BODY_BEGIN -->')[0]+await readGuideTask(web,site,page):actual;
      const body=md.replace(/<!-- BOOTLOADER_TOPICS_BEGIN -->[^]*?<!-- BOOTLOADER_TOPICS_END -->/,'');
      const prose=body.replace(/^(`{3,}|~{3,})[^\n]*\n[^]*?^\1\s*$/gm,'');
      assert.equal(layout[site].pages[page].title,config.title);
      assert.ok(body.includes('# '+config.title+'\n'),'equal reader title');
      for(const [label,heading,rl,rh] of config.topics){
        const id=index?rh:rl;
        assert.ok(new RegExp('^#{2,5} '+escape(heading)+'\\s*$','m').test(prose),'real topic body '+site+'/'+page+'/'+label);
        assert.ok(body.includes('id="'+id+'"'),'real topic anchor '+id);
        const peer=sites[1-index],peerId=index?rl:rh;
        if(page==='serial-device'){
          const target=JSON.parse(await read(join(web,peer,'guide-map.json'))).aliases[peerId];
          const owner=target?.page.replace(/\.html$/,'');
          assert.ok(owner===page||layout[peer].pages[owner]?.parent===page,'Declared serial counterpart task owner');
          assert.ok((await read(join(web,peer,owner+'.md'))).includes('id="'+peerId+'"'),'Real serial counterpart anchor');
          assert.ok(md.includes(`../${peer}/${page}.html`),'Counterpart engineering entry');
        }else if(page!=='porting')assert.ok(md.includes(`../${peer}/${page}.html#${peerId}`),'counterpart topic link');
        else assert.ok(layout[peer].pages['boot-app-contract'].parent==='porting','Declared counterpart task owner');
        topics++;
      }
    }
  }
  const htmls=await Promise.all(sites.map(s=>read(join(web,s,'index.html'))));
  // The common topic contract above is equal; platform-specific implementation
  // prose links the shared owner instead of duplicating every free-form heading.
  assert.equal(htmls[0].match(/<style>[^]*?<\/style>/)[0],htmls[1].match(/<style>[^]*?<\/style>/)[0],'same theme');
  const rhApp=await read(join(web,sites[1],'app-development.md'));
  for(const value of ['0x8501','0x10174','0x1045C','512','EIRET','app_image_config.h','app_irq_handlers.h','test_bins/auto','app_build_report.html','image_metadata_profile.c'])assert.ok(rhApp.includes(value),'RH850 spec '+value);
  const rhPort=await readGuideTask(web,sites[1],'porting');
  for(const value of ['0xFEDF4800','0xFEDF8000','R_FCL_CopySections','R_FCL_CMD_PREPARE_ENV','960','Device_Crc32Update'])assert.ok(rhPort.includes(value),'RH850 Flash/RAM spec '+value);
  const rhSerial=await readGuideTask(web,sites[1],'serial-device')+'\n'+(await Promise.all(['uart','i2c','xmodem'].map(page=>read(join(web,sites[1],page+'-device.md'))))).join('\n');
  const profiles=JSON.parse(await read(join(tool,'docs/data/device_upgrade_paths.json')));
  const rhSerialBuses=profiles.filter(profile=>profile.platform==='RH850'&&['UART','I2C','Xmodem'].includes(profile.bus));
  if(rhSerialBuses.length===3){
    for(const value of ['RLIN31','RIIC1','10174','0xFFFFFFFF'])assert.ok(rhSerial.includes(value),'RH850 serial spec '+value);
  }else{
    assert.ok(rhSerial.includes('公開範圍與串列協定參考'),'public-only serial reference');
    const implementation=withoutCanonicalWiring(rhSerial,await read(join(tool,'docs/RH850_ISP_DEVICE_DESIGN_zh-TW.md')));
    assert.ok(!implementation.includes('10174'),'withhold mixed serial runtime details');
    for(const bus of ['UART','I2C','Xmodem']){
      const published=rhSerialBuses.some(profile=>profile.bus===bus);
      assert.equal(implementation.includes('Sample_Project_RH850_S1_ISP_Boot_loader_'+bus),published,
        'exact accepted RH850 serial configuration '+bus);
      assert.equal(rhSerial.includes('id="upgrade-rh850-'+bus.toLowerCase()+'"'),published,
        'exact accepted RH850 serial anchor '+bus);
    }
    const i2cPublished=rhSerialBuses.some(profile=>profile.bus==='I2C');
    assert.equal(rhSerial.includes('id="upgrade-rh850-i2c"'),i2cPublished);
    assert.equal(rhSerial.includes('RIIC1'),i2cPublished);
    if(i2cPublished)for(const pin of ['P8_1','P8_0','P0_2','P0_3','J14']) assert.ok(rhSerial.includes(pin),'RH850 I2C wiring '+pin);
  }
  assert.ok(rhSerial.includes('/slide_boot_loader_for_RL78/serial-protocol.html#guide-serial-device-5'),'shared wire owner');
  await verifyGuideEntries(web);
  console.log(`PASS Bootloader parity:${Object.keys(contract).length} equal chapters /${topics/2} paired topics /${topics} real body anchors /same theme /direct timing and protocol shortcuts and platform specs`);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  assert.ok(process.argv[2],'supply explicit WebRoot');await verifyBootloaderParity(resolve(process.argv[2]));
}
