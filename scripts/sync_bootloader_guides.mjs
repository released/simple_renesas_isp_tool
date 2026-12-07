// Common Markdown/JavaScript authoring and check entry for every MCU guide.
// The former RH850 entry remains compatible and owns the shared orchestration.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
assert.ok(process.argv[2],'Supply the explicit WebRoot');
const web=resolve(process.argv[2]);
// Static imports would execute guide writes before this prerequisite check.
const {preflightWebInputs}=await import(pathToFileURL(join(web,'scripts/web_input_preflight.mjs')).href);
const layout=JSON.parse(await readFile(new URL('./web_guide_layout.json',import.meta.url),'utf8'));
const inputs=await preflightWebInputs(web,{jsonInputs:Object.keys(layout).map(site=>site+'/guide-map.json')});
console.log('PASS website inputs before guide writes: '+inputs.declarations+' declarations, '+inputs.files+' files');
await import('./sync_rh850_guides.mjs');
for(const script of ['sync_web_runtime.mjs','deploy_web_contracts.mjs']){
 const result=spawnSync(process.execPath,[join(web,'scripts',script),...(process.argv.includes('--check')?['--check']:[])],{encoding:'utf8',windowsHide:true});
 assert.equal(result.status,0,result.stdout+result.stderr);
 process.stdout.write(result.stdout);
}
