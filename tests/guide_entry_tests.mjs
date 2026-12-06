import assert from 'node:assert/strict';
import {rootPlatformRows,rootPurposeTable,taskTable} from '../scripts/guide_entry_content.mjs';
import {checkRootEntries} from '../scripts/verify_guide_entries.mjs';
const valid=rootPlatformRows().join('\n')+'\n'+rootPurposeTable();
checkRootEntries(valid);
assert.throws(()=>checkRootEntries(valid.replace(rootPlatformRows()[2],'')),/Equal platform/);
assert.throws(()=>checkRootEntries(valid.replace(rootPlatformRows()[2],rootPlatformRows()[2].split(' | ')[0]+' | ISP 架構／EVM 接線 |')),/Equal platform/);
assert.throws(()=>checkRootEntries(valid.replace('[RA6 Bootloader](https://released.github.io/slide_boot_loader_for_RA6/)','')),/Shared purpose/);
for(const id of ['RL78','RH850','RA6']){
  const rows=taskTable(id).split('\n').slice(2);
  assert.equal(rows.length,9);
  assert.ok(rows[2].startsWith('| App Metadata 與 IRQ |'));
  assert.ok(rows[8].includes('experiments.html#experiment-scope'));
}
console.log('PASS shared-entry positive control, three missing/asymmetric-entry rejection cases and ordered topic coverage');
