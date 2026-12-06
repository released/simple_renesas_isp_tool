// Shared reading contract; technical details and support stay platform-owned.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
export const entryCatalog=JSON.parse(await readFile(new URL('./guide_entry_catalog.json',import.meta.url),'utf8'));
assert.equal(entryCatalog.schema,1);
export const guidePlatforms=entryCatalog.platforms;
export const guideRoot=id=>'../slide_boot_loader_for_'+id+'/';
export function platformShortcuts(){
 return '**MCU 系列入口：** '+guidePlatforms.map(p=>`[${p.id}](${guideRoot(p.id)})`).join(' · ');
}
export function deviceLinks(bus){
 assert.ok(['i2c','uart','xmodem'].includes(bus));
 return guidePlatforms.map(p=>`[${p.id} ${bus==='i2c'?'I2C':bus==='uart'?'UART':'Xmodem'}](${guideRoot(p.id)+bus}-device.html)`).join('／');
}
export function wiringLinks(){return guidePlatforms.map(p=>`[${p.id}](${guideRoot(p.id)+p.wiring})`).join('／');}
export function taskDestination(task,id){
  const platform=guidePlatforms.find(p=>p.id===id);
  assert.ok(platform,'Known platform '+id);
  return task.page||platform[task.id];
}
export function taskTable(id,language='zh'){
  const tool=id==='Tool',en=language==='en';
  const lines=[en?'| Reading task | Direct entry |':'| 閱讀目的 | 直接入口 |','| --- | --- |'];
  for(const task of entryCatalog.tasks){
    const label=task[language],caption=task[en?'link_en':'link_zh'];
    const link=tool&&task.id!=='operation'
      ?guidePlatforms.map(p=>`[${p.id}](${guideRoot(p.id)+taskDestination(task,p.id)})`).join('／')
      :`[${caption}](${tool?'#tool-interfaces':taskDestination(task,id)})`;
    lines.push(`| ${label} | ${link} |`);
  }
  return lines.join('\n');
}
export function platformMatrix(language='zh'){
  const en=language==='en';
  const rows=[`| ${en?'Reading task':'閱讀目的'} | ${guidePlatforms.map(p=>p.id).join(' | ')} |`,'| --- |'+guidePlatforms.map(()=>' --- |').join('')];
  for(const task of entryCatalog.tasks.filter(t=>t.id!=='operation')){
    rows.push(`| ${task[language]} | `+guidePlatforms.map(p=>`[${task[en?'link_en':'link_zh']}](${guideRoot(p.id)+taskDestination(task,p.id)})`).join(' | ')+' |');
  }
  return rows.join('\n');
}
export function rootPlatformRows(){
  return guidePlatforms.map(p=>{
    const root='https://released.github.io/slide_boot_loader_for_'+p.id+'/';
    const link=(label,page)=>`[${label}](${root+page})`;
    return `| [${p.id} Bootloader](${root} "${p.id} Bootloader") | `+
      link('架構與流程','architecture.html')+'<br>'+link('Metadata／IRQ','app-development.html')+' · '+link('封包格式','protocols.html')+'<br>'+
      link('MCU／EVM 與範例','examples.html')+' · '+link('Flash 移植','porting.html')+'<br>'+link('耗時與來源報告','experiments.html')+' |';
  });
}
export function rootPurposeTable(){
  return ['| 閱讀目的 | 指南入口 |','| --- | --- |',
    '| 連線、各介面更新、通訊測試及結果判讀 | [ISP Tool 操作](https://released.github.io/slide_simple_renesas_isp_tool/) |',
    '| Boot／App 架構、流程、Metadata／IRQ 與封包<br>MCU／EVM 配置、接線與範例<br>Flash 移植、更新耗時與來源報告 | '+guidePlatforms.map(p=>`[${p.id} Bootloader](https://released.github.io/slide_boot_loader_for_${p.id}/)`).join('<br>')+' |'].join('\n');
}
