// Source-owned task boundaries; visible headings are free to change.
import assert from 'node:assert/strict';
export function boundary(source,marker){
 const index=source.indexOf(marker);
 assert.ok(index>=0&&source.indexOf(marker,index+marker.length)<0,'One required task boundary '+marker);
 return index;
}
export function cutTask(source,marker){const index=boundary(source,marker);return [source.slice(0,index),source.slice(index)];}
export function markedTask(source,name){
 const begin='<!-- '+name+'_BEGIN -->',end='<!-- '+name+'_END -->';
 const a=boundary(source,begin),b=boundary(source,end);assert.ok(b>a,'Ordered task block '+name);
 return {body:source.slice(a+begin.length,b).trim(),full:source.slice(a,b+end.length)};
}
export function serialNavigation(source,entries){
 const base='https://released.github.io/';
 const wire=entries.platforms.map(p=>'['+p.id+']('+(p.id==='RL78'?'#serial-rl78-wiring':base+'slide_boot_loader_for_'+p.id+'/'+p.wiring)+')').join(' · ');
 const rows=['**接線速查：** '+wire,'','| 介面 | 操作入口 | Bootloader／MCU 工程 |','| --- | --- | --- |'];
 for(const [bus,label] of [['i2c','I2C'],['uart','UART'],['xmodem','Xmodem']]){
  rows.push('| '+label+' | ['+label+' 操作]('+base+'slide_simple_renesas_isp_tool/'+bus+'.html) | '+entries.platforms.map(p=>'['+p.id+']('+base+'slide_boot_loader_for_'+p.id+'/'+bus+'-device.html)').join('／')+' |');
 }
 const projects='工程設定、建置與產物說明集中於 '+entries.platforms.map(p=>'['+p.id+' 工程]('+base+'slide_boot_loader_for_'+p.id+'/serial-device.html#guide-serial-device-2)').join('／')+'。';
 for(const [name,body] of [['SERIAL_PLATFORM_NAV',rows.join('\n')],['SERIAL_PROJECT_NAV',projects],['SERIAL_WIRING_NAV',wire]]){
  const old=markedTask(source,name);source=source.replace(old.full,'<!-- '+name+'_BEGIN -->\n'+body+'\n<!-- '+name+'_END -->');
 }
 return source;
}
export function serialTaskParts(source){
 const blocks=Object.fromEntries(['OVERVIEW','WIRING','UPDATE','TRANSFER','DIAGNOSTICS','RECOVERY','REFERENCE'].map(key=>[key,markedTask(source,'SERIAL_TASK_'+key).body]));
 const routes=[['接線、工程與安裝產物','serial-wiring'],['更新配對 App','serial-app-update'],['獨立 Transfer 通訊測試','serial-transfer'],['Log、RX／TX 與診斷計數','serial-diagnostics'],['G16 Reference 唯讀探索','i2c-reference']];
 const chooser='| 閱讀任務 | 直接入口 |\n| --- | --- |\n'+routes.map(([label,key])=>'| '+label+' | [閱讀]('+key+'.html) |').join('\n');
 return [
  {key:'serial-isp',body:'<!-- UART_TOOL_GUIDE_BEGIN -->\n'+chooser+'\n\n'+blocks.OVERVIEW+'\n<!-- UART_TOOL_GUIDE_END -->'},
  {key:'serial-wiring',body:blocks.WIRING},
  {key:'serial-app-update',body:blocks.UPDATE+'\n\n'+blocks.RECOVERY},
  {key:'serial-transfer',body:blocks.TRANSFER+'\n\n[接線與安裝產物](serial-wiring.html) · [Log 與診斷](serial-diagnostics.html)'},
  {key:'serial-diagnostics',body:blocks.DIAGNOSTICS+'\n\n[更新取消與錯誤判讀](serial-app-update.html#serial-recovery-guidance)'},
  {key:'i2c-reference',body:blocks.REFERENCE}
 ];
}
export function reportTaskParts(source){
 let [core,afterCore]=cutTask(markedTask(source,'UPDATE_EVIDENCE').body,'<!-- GUIDE_TASK_FIELDS -->');
 const [fields,afterFields]=cutTask(afterCore,'<!-- GUIDE_TASK_PROGRESS -->');
 const [policy,reports]=cutTask(afterFields,'<!-- GUIDE_TASK_REPORTS -->');
 const relocated={};let remaining=reports;
 for(const name of ['REPORT_PREFLIGHT','REPORT_COM_HINTS','REPORT_HOST_REASONS','REPORT_CAN_HEALTH']){
  const part=markedTask(remaining,name);relocated[name]=part.body;
  const summary=name==='REPORT_HOST_REASONS'?'[Host Boot 停留原因](host-firmware.html#host-boot-stay-reasons) · [CAN 健康與唯讀驗證格式](../slide_boot_loader_for_RL78/reference.html#can-health-reference)':'';
  remaining=remaining.replace(part.full,summary);
 }
 const hub='<!-- UPDATE_EVIDENCE_BEGIN -->\n<a id="status-and-report-tasks"></a>\n\n| 閱讀目的 | 直接入口 |\n| --- | --- |\n| 查閱畫面與 BIN 欄位 | [欄位參考](field-reference.html) |\n| 判讀完成、Warning 與未確認結果 | [更新結果](update-results.html#update-completion) |\n| 保存報告、檢查錯誤及復原 | [報告與復原](reports-and-recovery.html#tool-error-guidance) |\n<!-- UPDATE_EVIDENCE_END -->';
 return {relocated,parts:[{key:'status-and-reports',body:hub},{key:'field-reference',body:'<a id="tool-ui-fields"></a>\n\n'+fields},{key:'update-results',body:core.replace('<a id="tool-ui-fields"></a>','')+'\n'+policy},{key:'reports-and-recovery',body:remaining}]};
}
