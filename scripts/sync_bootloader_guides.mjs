// Common Markdown/JavaScript authoring and check entry for every MCU guide.
// The former RH850 entry remains compatible and owns the shared orchestration.
import './sync_rh850_guides.mjs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
const web=resolve(process.argv[2]);
for(const script of ['sync_web_runtime.mjs','deploy_web_contracts.mjs']){
 const result=spawnSync(process.execPath,[join(web,'scripts',script),...(process.argv.includes('--check')?['--check']:[])],{encoding:'utf8',windowsHide:true});
 assert.equal(result.status,0,result.stdout+result.stderr);
 process.stdout.write(result.stdout);
}
