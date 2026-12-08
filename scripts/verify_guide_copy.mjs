// Reader-copy checks complement semantic review and actual browser/PDF observation.
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {formatGuideCopy} from './guide_copy_format.mjs';
import {guidePlatforms} from './guide_entry_content.mjs';
const policy=JSON.parse(await readFile(new URL('./firmware_doc_policy.json',import.meta.url),'utf8'));
const buildPatterns=policy.patterns.map(pattern=>new RegExp(pattern,'i'));

export function verifyFirmwareBuildCopy(text,label){
  for(const [index,line] of text.split(/\r?\n/).entries()){
    assert.ok(!buildPatterns.some(pattern=>pattern.test(line)),
      'Public firmware command-line build instruction: '+label+':'+(index+1));
  }
}

export async function verifyGuideCopy(web){
const sites=[...guidePlatforms.map(p=>'slide_boot_loader_for_'+p.id),'slide_simple_renesas_isp_tool'];
const excluded=new Set(['AGENTS.md','PUBLIC_CONTENT_GUIDELINES_zh-TW.md','SCREENSHOT_CHECKLIST.md']);
let pages=0;
async function inspect(root){
  for(const item of await readdir(root,{withFileTypes:true})){
    const path=join(root,item.name);
    if(item.isDirectory()){await inspect(path);continue;}
    if(!item.name.endsWith('.md')||excluded.has(item.name))continue;
    const text=(await readFile(path,'utf8')).replace(/\r\n?/g,'\n');
    if(!item.name.endsWith('.en.md'))assert.equal(formatGuideCopy(text),text,'Unsplit multi-point reader copy: '+path);
    verifyFirmwareBuildCopy(text,path);
    pages++;
  }
}
for(const site of sites)await inspect(join(web,site));
for(const [site,file,anchor] of [
  [sites[0],'serial-device.md','guide-serial-device-2'],
  [sites[1],'serial-device.md','guide-serial-device-2'],
  [sites[0],'app-development.md','device-app-build'],
  [sites[1],'app-development.md','rh850-build-products'],
]){
  const text=await readFile(join(web,site,file),'utf8');
  const section=text.split('id="'+anchor+'"')[1].slice(0,1800);
  assert.ok(section.includes('CS+')&&section.includes('.mtpj')&&section.includes('Build／Rebuild'),
    'IDE build must be the primary workflow: '+site+'/'+file);
}
console.log(`PASS ${pages} bilingual reader pages: rendered breaks and IDE build workflows without compiler commands or CLI build links`);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  assert.ok(process.argv[2],'Supply the existing WebRoot');
  await verifyGuideCopy(resolve(process.argv[2]));
}
