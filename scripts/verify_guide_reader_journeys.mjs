// Verify real reader destinations and subject matter, not just link counts.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readerJourneys,readerSupportJourneys} from './guide_reader_journeys.mjs';
import {entryCatalog} from './guide_entry_content.mjs';
const tool=resolve(fileURLToPath(new URL('../',import.meta.url)));
const origin='https://released.github.io';
const read=path=>readFile(path,'utf8').then(text=>text.replace(/^\uFEFF/,'').replaceAll('\r\n','\n'));
function section(source,hash){
  if(!hash)return source;
  const id=decodeURIComponent(hash.slice(1));
  const at=source.indexOf('id="'+id+'"');
  assert.ok(at>=0,'explicit subject anchor '+id);
  const tail=source.slice(at);
  const headings=[...tail.matchAll(/^(#{1,4}) .+$/gm)];
  if(!headings.length)return tail;
  const level=headings[0][1].length;
  const next=headings.slice(1).find(match=>match[1].length<=level);
  return tail.slice(0,next?.index);
}
export async function verifyReaderJourneys(web){
  const profiles=JSON.parse(await read(join(tool,'docs/data/device_upgrade_paths.json')));
  const cases=readerJourneys(profiles);
  assert.equal(cases.length,33,'3 flows, 5 packet formats, 5 operations, 20 model combinations');
  assert.equal(new Set(cases.map(item=>item.id)).size,33,'unique reader cases');
  cases.push(...readerSupportJourneys());
  const source=async route=>{
    const url=new URL(route,origin);
    const path=url.pathname.endsWith('/')?url.pathname+'index.md':url.pathname.replace(/\.html$/,'.md');
    return read(join(web,path.slice(1)));
  };
  for(const item of cases){
    assert.ok(item.steps.length<=3,'at most two navigation clicks '+item.id);
    for(let i=0;i<item.steps.length-1;i++){
      const current=await source(item.steps[i]);
      const target=new URL(item.steps[i+1],origin);
      const links=[...current.matchAll(/\]\(([^\s)]+)\)/g)].map(match=>new URL(match[1],origin+item.steps[i]));
      assert.ok(links.some(url=>url.pathname===target.pathname&&url.hash===target.hash),'actual next link '+item.id+' '+target.href);
      if(i===1&&item.intermediate)for(const term of item.intermediate)assert.ok(current.includes(term),'platform differences '+term);
    }
    const destination=await source(item.steps.at(-1));
    const body=section(destination,new URL(item.steps.at(-1),origin).hash);
    for(const term of item.terms)assert.ok(body.toLowerCase().includes(term.toLowerCase()),'subject content '+item.id+' '+term);
    if(item.wiringModel){
      const row=body.split('\n').find(line=>line.startsWith('| '+item.wiringModel+'，'));
      assert.ok(row,'selected MCU wiring row '+item.id);
      for(const term of item.terms)assert.ok(row.includes(term),'selected MCU pins '+item.id+' '+term);
    }
    if(item.diagram)assert.ok(body.includes('```mermaid'),'actual lifecycle diagram '+item.id);
    if(item.model){
      assert.ok(body.includes('experiments.html#'),'model evidence route '+item.id);
      assert.ok(body.includes('RAM'),'model handoff configuration '+item.id);
    }
  }
  for(const site of ['slide_boot_loader_for_RL78','slide_boot_loader_for_RH850','slide_simple_renesas_isp_tool']){
    const home=await read(join(web,site,'index.md'));
    assert.ok(home.indexOf('id="reader-tasks"')<home.indexOf('MODE_NAV_BEGIN'),'task choices precede interface categories');
    for(const task of entryCatalog.tasks)assert.ok(home.includes('| '+task.zh+' |'),'common reader goal '+site+' '+task.id);
  }
  const rl=await read(join(web,'slide_boot_loader_for_RL78/serial-device.md'));
  for(const fact of ['| G22 | 32MHz','| G22 | 0x26','F24、G16、G22'])assert.ok(rl.includes(fact),'G22 shared platform configuration '+fact);
  const rh=await read(join(web,'slide_boot_loader_for_RH850/architecture.md'));
  assert.ok(!rh.includes('[啟動與更新流程圖](can-device.html'),'generic lifecycle is not CAN-only');
  const fd=await read(join(web,'slide_boot_loader_for_RL78/can-fd-device.md'));
  assert.equal(fd.split('id="can-fd-wire-format"').length,2,'one FD wire owner');
  assert.ok(!(await read(join(web,'slide_simple_renesas_isp_tool/can-fd.md'))).includes('| 0x700 BEGIN'),'operation page links wire instead of copying it');
  console.log('PASS 33 core + '+(cases.length-33)+' support journeys, nine common goals, 20 model destinations, precise CAN FD flows, G22 completeness and single packet owners');
  return cases;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  assert.ok(process.argv[2],'supply exact WebRoot');await verifyReaderJourneys(resolve(process.argv[2]));
}
