// The shared renderer must preserve the existing UART summary byte for byte.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {rh850SerialTransfer} from '../scripts/experiment_measurements.mjs';
const tool=resolve(fileURLToPath(new URL('../',import.meta.url)));
assert.ok(process.argv[2],'Supply the exact existing website checkout');
const web=resolve(process.argv[2]),outputs=new Map();
for(const bus of ['uart','xmodem'])await rh850SerialTransfer(tool,web,(path,text)=>outputs.set(path,text),bus);
for(const extension of ['json','html']){
  const name='slide_boot_loader_for_RH850/data/rh850_uart_transfer.'+extension;
  const old=execFileSync('git',['-C',web,'show','HEAD:'+name],{encoding:'utf8',windowsHide:true});
  assert.equal(outputs.get(join(web,name)),old,'Existing UART output stays byte-identical');
}
const name='slide_boot_loader_for_RH850/data/rh850_xmodem_transfer';
const source=await readFile(join(tool,'docs/data/rh850_xmodem_transfer.json'),'utf8');
assert.equal(outputs.get(join(web,name+'.json')),source);
const record=JSON.parse(source);
assert.equal(record.current_hex_board_confirmed,true);
assert.match(record.current_hex_confirmation_basis,/separate from the historical captures/);
assert.equal(record.recorded_date,'2026-11-27');
assert.equal(record.current_hex_confirmation_recorded,'2026-12-01');
assert.ok(outputs.get(join(web,name+'.html')).includes('rh850-xmodem-update-measurements'));
await assert.rejects(rh850SerialTransfer(tool,web,()=>assert.fail('Must not output an unsupported transport'),'i2c'));
console.log('PASS actual Transfer renderer: unchanged UART output, historical Xmodem provenance and separate current-HEX acceptance');
