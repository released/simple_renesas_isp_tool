// Portable public evidence is data; raw logs and report import remain separate.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
const OFF='faci_atomic1_log_disabled',ON='faci_atomic1_per_page_log';
const escaped=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#x27;');
const number=n=>n.toLocaleString('en-US');
export function reportName(row,suffix=''){
 const bus={'XMODEM-CRC128':'xmodem','UART ISP':'uart','I2C ISP':'i2c'}[row.interface];
 assert.ok(bus,'Known measured interface');
 return 'ra6m3_'+bus+'_'+row.input_bytes+'b'+(suffix|| (row.boot_profile===OFF?'_log_off':''));
}
export function validateRa6Entry(entry){
 assert.ok(['i2c','uart','xmodem'].includes(entry.id));
 assert.equal(!!entry.updates.length,entry.board_validated);
 for(const row of entry.updates){
  assert.equal(row.interface,{uart:'UART ISP',xmodem:'XMODEM-CRC128',i2c:'I2C ISP'}[entry.id]);
  assert.ok(['PASS','PASS_WITH_WARNINGS'].includes(row.result));
  assert.equal(row.installed_metadata_bytes_match,256);assert.equal(row.last_confirmed,'app_confirmed');
  assert.match(row.source_report,/^update_\d{8}(?:_\d+){5}\.json$/);assert.match(row.source_report_sha256,/^[a-f0-9]{64}$/);
  assert.ok(Number.isSafeInteger(row.elapsed_ms)&&row.elapsed_ms>0&&row.phases_ms.write>0&&row.phases_ms.write<=row.elapsed_ms);
  if(entry.id==='i2c'){
   assert.equal(row.i2c_speed_hz,100000);assert.equal(row.i2c_address_7bit,'0x20');
   assert.equal(row.result,'PASS');assert.equal(row.link_retries,0);
   assert.ok(!Object.hasOwn(row,'bridge_uart_rx_errors')&&!Object.hasOwn(row,'bridge_uart_rx_drops'),'No inferred UART observations for I2C');
  }else assert.equal(row.bridge_uart_rx_errors>0||row.bridge_uart_rx_drops>0,row.result==='PASS_WITH_WARNINGS');
  if(entry.id==='xmodem'){
   const profile=entry.current_boot_profile||ON;assert.ok([ON,OFF].includes(profile),'Known observed Boot profile');
   assert.equal(row.boot_profile,profile);
  }
  assert.ok(!/[A-Za-z]:[\\/]|SourceCode|COM\d+/.test(JSON.stringify(row)),'No private paths');
 }
 if(entry.previous_log_enabled_updates)validateRa6Entry({id:'xmodem',board_validated:true,updates:entry.previous_log_enabled_updates,current_boot_profile:ON});
 for(const row of entry.additional_updates||[]){assert.ok(!Object.hasOwn(row,'boot_profile'));validateRa6Entry({id:'xmodem',board_validated:true,updates:[{...row,boot_profile:OFF}],current_boot_profile:OFF});}
}
async function reportAssets(root,output,row,suffix=''){
 const name=reportName(row,suffix),bus={'XMODEM-CRC128':'xmodem','UART ISP':'uart','I2C ISP':'i2c'}[row.interface],label={xmodem:'XMODEM',uart:'UART',i2c:'I2C'}[bus];
 const fields=[['EVM / MCU',row.evm+' / '+row.model],
 [bus==='i2c'?'Interface / clock / 7-bit address':'Interface / baud',bus==='i2c'?row.interface+' / '+row.i2c_speed_hz+' Hz / '+row.i2c_address_7bit:row.interface+' / 115200 / 8-N-1'],['App BIN bytes / CRC32',row.input_bytes+' / '+row.image_crc32],
 ['Write / App confirmation / Total (ms)',[row.phases_ms.write,row.phases_ms.app_confirmation,row.elapsed_ms].join(' / ')],['Result / 結果',row.result],
 ...(bus==='i2c'?[]:[['Bridge RX errors / drops',row.bridge_uart_rx_errors+' / '+row.bridge_uart_rx_drops]]),['Host counter assessment',row.host_counter_assessment],['Report',row.source_report],['Report SHA256',row.source_report_sha256]];
 for(const [key,label] of [['boot_profile','Boot measurement profile'],['link_retries','Tool reported link_retries'],['boot_log_observation','Boot Log observation']])if(Object.hasOwn(row,key))fields.push([label,row[key]]);
 const body=fields.map(([k,v])=>'<tr><th>'+escaped(k)+'</th><td>'+escaped(v)+'</td></tr>').join('\n');
 const html='<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RA6M3 '+label+' measurement / 更新量測</title><style>body{max-width:64rem;margin:2rem auto;padding:0 1rem;font:16px/1.6 system-ui}table{border-collapse:collapse;width:100%}th,td{border:1px solid #aaa;padding:.6rem;text-align:left;overflow-wrap:anywhere}</style><h1>RA6M3 '+label+' 更新量測 / Update measurement</h1><p><a href="../experiments.html#ra6m3-'+bus+'-update-measurements">實驗章節 / Experiments</a> · <a href="'+name+'.json">JSON</a></p><table>'+body+'</table><p>APP_READY and all 256 metadata bytes confirmed. Host counter assessment remains UNAVAILABLE; this does not establish a clean bus. Diagnostic LOG_DROP is separate from binary '+(bus==='i2c'?'I2C packet loss':'UART RX drops')+'.</p></html>\n';
 await output(join(root,'data',name+'.json'),JSON.stringify(row,null,2)+'\n');await output(join(root,'data',name+'.html'),html);
}
function table(rows){
 return ['| App BIN | Bytes | CRC32 | 寫入（ms） | App 確認（ms） | 總耗時（ms） | 量測摘要 | 來源報告 |','| --- | --- | --- | --- | --- | --- | --- | --- |',
 ...rows.map(({row,suffix=''})=>{
  const name=reportName(row,suffix),label=[21508,22532,23044].includes(row.input_bytes)?'正式 App':row.input_bytes/1024+' KiB';
  let summary='[摘要](data/'+name+'.html)<br>'+row.result;if(row.bridge_uart_rx_errors)summary+='<br>Bridge RX errors +'+row.bridge_uart_rx_errors;
  return '| '+[label,number(row.input_bytes),row.image_crc32,number(row.phases_ms.write),number(row.phases_ms.app_confirmation),number(row.elapsed_ms),summary,'[JSON](data/'+name+'.json)'].join(' | ')+' |';
 })].join('\n');
}
export async function ra6EvidenceProjection(tool,web,output){
 const data=JSON.parse(await readFile(join(tool,'docs/data/ra6_guide_measurements.json'),'utf8'));
 assert.equal(data.evm,'EK-RA6M3 v1');assert.equal(data.mcu,'R7FA6M3AH3CFC');
 const root=join(web,'slide_boot_loader_for_RA6'),tables={};
 for(const entry of data.interfaces){
  validateRa6Entry(entry);const current=entry.updates.map(row=>({row}));
  tables[entry.id+'-current']=entry.updates.length?table(current):table([])+'\n| 尚無實板紀錄 | — | — | — | — | — | 尚無量測摘要 | 尚無來源報告 |';
  const history=(entry.previous_log_enabled_updates||[]).map(row=>({row}));
  const additional=(entry.additional_updates||[]).map(row=>({row,suffix:'_additional_'+row.source_report_sha256.slice(0,8)}));
  if(history.length)tables['xmodem-log-on']=table(history);
  if(additional.length)tables['xmodem-additional']=table(additional);
  const previous=[...(entry.previous_warnings||[]).map(row=>({row,suffix:'_previous_warning_'+row.source_report_sha256.slice(0,8)})),
   ...(entry.previous_baselines||[]).map(row=>({row,suffix:'_previous_default_'+row.source_report_sha256.slice(0,8)}))];
  for(const item of [...current,...history,...additional,...previous])await reportAssets(root,output,item.row,item.suffix);
  if(entry.transfer)await output(join(root,'data','ra6m3_'+entry.id+'_transfer.json'),JSON.stringify(entry.transfer,null,2)+'\n');
 }
 await output(join(root,'data/evidence-status.json'),JSON.stringify(data,null,2)+'\n');
 return {tables,data};
}
