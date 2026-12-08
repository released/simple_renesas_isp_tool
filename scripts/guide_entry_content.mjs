// Shared reading contract; technical details and support stay platform-owned.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
export const entryCatalog=JSON.parse(await readFile(new URL('./guide_entry_catalog.json',import.meta.url),'utf8'));
assert.equal(entryCatalog.schema,1);
export const guidePlatforms=entryCatalog.platforms;
export const guideRoot=id=>'../slide_boot_loader_for_'+id+'/';
export function enterMechanismLinks(){return guidePlatforms.map(p=>`[${p.id}](${guideRoot(p.id)+p.enter})`).join('／');}
export function integrationLinks(){return guidePlatforms.map(p=>`[${p.id}](${guideRoot(p.id)}project-integration.html#project-integration-walkthrough)`).join('／');}
export function guideEntryHints(id){
 const tool=id==='Tool',p=guidePlatforms.find(p=>p.id===id);assert.ok(tool||p,'Registered reading hints');
 const enter=tool?enterMechanismLinks():`[Enter Boot 為何有效、App 要保留哪些程式](${p.enter})`;
 const porting=tool?integrationLinks():'[從選工程到首次更新的移植步驟](project-integration.html#project-integration-walkthrough)';
 const models=(tool?entryCatalog.models:entryCatalog.models.filter(m=>m.platform===id)).map(m=>`[${m.label}](${tool?guideRoot(m.platform):''}flash-partition.html#${m.partition})`).join('<br>');
 const flash=(tool?entryCatalog.models:entryCatalog.models.filter(m=>m.platform===id)).map(m=>`[${m.label}](${tool?guideRoot(m.platform):''}flash-library-${m.id}.html#flash-only-${m.id})`).join('<br>');
 return '<!-- GUIDE_ENTRY_HINTS_BEGIN -->\n**App 已在執行時：** '+enter+'\n\n<details>\n<summary>移植、分區與結果查找</summary>\n\n| 閱讀目的 | 直接入口 |\n| --- | --- |\n| 導入自己的應用 | '+porting+' |\n| 修改 Boot 分區 | '+models+' |\n| 自訂協定的 Flash／IDE | '+flash+' |\n\n'+problemLinks()+'\n\n</details>\n<!-- GUIDE_ENTRY_HINTS_END -->';
}
export function problemLinks(){
 const root='../slide_simple_renesas_isp_tool/';
 return '**依現象查找：**\n\n- [連線／交易錯誤]('+root+'reports-and-recovery.html#tool-error-guidance)\n- [Enter Boot 未確認]('+root+'serial-app-update.html#serial-app-update)\n- [更新後 Warning]('+root+'update-results.html#update-completion)';
}
export function chapterPlatformLinks(page){
 assert.match(page,/^[a-z0-9-]+$/);
 const model=entryCatalog.models.find(m=>page==='flash-library-'+m.id);
 return '**同主題指南：** '+guidePlatforms.map(p=>`[${p.id}${p.id==='RA6'&&['can-device','can-fd-device'].includes(page)?'（範圍與共用協定）':''}](${guideRoot(p.id)+(model&&model.platform!==p.id?'flash-library':page)}.html)`).join(' · ');
}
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
      link('架構與流程','architecture.html')+' · '+link('App 返回 Boot',p.enter)+'<br>'+link('Metadata／IRQ','app-development.html')+' · '+link('封包格式','protocols.html')+'<br>'+
      link('MCU／EVM 與範例','examples.html')+' · '+link('逐步移植','porting.html#project-integration-walkthrough')+' · '+link('Flash 分區範例','porting.html#boot-partition-resize')+'<br>'+link('耗時與來源報告','experiments.html')+' |';
  });
}
export function rootPurposeTable(){
  return ['| 閱讀目的 | 指南入口 |','| --- | --- |',
    '| 連線、各介面更新、通訊測試及結果判讀 | [ISP Tool 操作](https://released.github.io/slide_simple_renesas_isp_tool/) |',
    '| Boot／App 架構、流程、Metadata／IRQ 與封包<br>MCU／EVM 配置、接線與範例<br>Flash 移植、更新耗時與來源報告 | '+guidePlatforms.map(p=>`[${p.id} Bootloader](https://released.github.io/slide_boot_loader_for_${p.id}/)`).join('<br>')+' |'].join('\n');
}
