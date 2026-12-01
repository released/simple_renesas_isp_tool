// Verify the actual complete generator and its no-partial-output failure path.
import assert from 'node:assert/strict';
import {readFile,mkdir,readdir,writeFile} from 'node:fs/promises';
import {resolve,join,relative} from 'node:path';
import {syncGuideLanguages,readerFiles,guideSites} from '../scripts/sync_guide_languages.mjs';
import {transformGuideMarkdown} from '../scripts/guide_localization.mjs';
assert.ok(process.argv[2]&&process.argv[3],'Supply WebRoot and a fresh registered WorkRoot');
const web=resolve(process.argv[2]),work=resolve(process.argv[3]);
await syncGuideLanguages(web,{check:true});
const strip=text=>text.replace(/<!-- GUIDE_LANGUAGE_LINKS_BEGIN -->[^]*?<!-- GUIDE_LANGUAGE_LINKS_END -->\s*/g,'');
let count=0;
for(const path of await readerFiles(web)){
  const zh=strip(await readFile(path,'utf8')).replace(/\r\n?/g,'\n');
  const en=strip(await readFile(path.replace(/\.md$/,'.en.md'),'utf8')).replace(/\r\n?/g,'\n');
  const blocks=text=>[...text.matchAll(/^(`{3,}|~{3,})([^\n]*)\n([^]*?)^\1\s*$/gm)].filter(match=>match[2].trim()!=='mermaid').map(match=>match[0]);
  assert.deepEqual(blocks(en),blocks(zh),'Code examples stay literal: '+relative(web,path));
  const anchors=text=>[...text.matchAll(/<a id="([^"]+)"/g)].map(match=>match[1]);
  assert.deepEqual(anchors(en),anchors(zh),'Stable explicit anchors');
  const urls=text=>[...text.matchAll(/\]\(([^\n)]*)\)/g)].map(match=>match[1]).sort();
  assert.deepEqual(urls(en),urls(zh),'Original links and downloads stay literal');
  transformGuideMarkdown(en,unit=>assert.fail('Untranslated reader prose: '+unit.source));
  count++;
}
assert.equal(count,59);
const fixture=join(work,'missing-translation');
await mkdir(fixture);
for(const site of guideSites)await mkdir(join(fixture,site));
const source=join(fixture,guideSites[0],'index.md');
const text='# 未收錄的專用缺字案例\n\n此內容不可在缺少英文時被當成完成。\n';
await writeFile(source,text);
await assert.rejects(syncGuideLanguages(fixture,{selected:[guideSites[0]+'/index.md']}),/Missing .* authored English templates; no output written/);
assert.equal(await readFile(source,'utf8'),text);
assert.deepEqual(await readdir(join(fixture,guideSites[0])),['index.md'],'No partial English, shell or metadata output');
await assert.rejects(syncGuideLanguages(fixture,{selected:[]}),/cannot be empty/);
await assert.rejects(syncGuideLanguages(fixture,{selected:['unknown.md']}),/existing readers/);
await assert.rejects(syncGuideLanguages(fixture,{selected:[guideSites[0]+'/index.md',guideSites[0]+'/index.md']}),/unique/);
console.log('PASS all 59 source-bound readers, code/link/anchor preservation, complete English and actual generator fail-closed/no-partial-output cases');
