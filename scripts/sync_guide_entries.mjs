// Explicit authoring/check entry for the common MCU guide navigation.
import assert from 'node:assert/strict';
import {readFile as fsReadFile,writeFile as fsWriteFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {guidePlatforms,rootPlatformRows,rootPurposeTable} from './guide_entry_content.mjs';
export async function syncGuideEntries(web,{check=false,io={}}={}){
web=resolve(web);
const readFile=io.readFile||fsReadFile,writeFile=io.writeFile||fsWriteFile;
assert.equal(web.split(/[\\/]/).at(-1),'released.github.io');
const path=join(web,'README.md');
const before=(await readFile(path,'utf8')).replace(/\r\n/g,'\n');
let after=before;
for(const [index,p] of guidePlatforms.entries()){
  const expression=new RegExp('^\\| \\['+p.id+' Bootloader\\][^\\n]*$','m');
  assert.match(after,expression,'Existing platform entry '+p.id);
  after=after.replace(expression,rootPlatformRows()[index]);
}
const block=/<!-- RL78_CAN_ENTRY_BEGIN -->[^]*?<!-- RL78_CAN_ENTRY_END -->/;
assert.match(after,block);
after=after.replace(block,['<!-- RL78_CAN_ENTRY_BEGIN -->','<a id="rl78-can-examples"></a>','','### ISP 與 Bootloader 指南','',
  '各系列指南使用相同的閱讀主題。MCU、EVM、交接方式與介面支援範圍見各系列的配置說明。','',rootPurposeTable(),'<!-- RL78_CAN_ENTRY_END -->'].join('\n'));
if(check)assert.equal(before,after,'Common platform entry projection is stale');
else if(before!==after)await writeFile(path,after);
// Project only the maintained entry blocks in the existing standalone HTML.
const inline=text=>text.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)(?: "([^"]+)")?\)/g,
 (_,label,url,title)=>'<a href="'+url+'"'+(title?' title="'+title+'"':'')+'>'+label+'</a>');
const htmlPath=join(web,'README.html'),htmlBefore=await readFile(htmlPath,'utf8');
let htmlAfter=htmlBefore;
for(const [index,p] of guidePlatforms.entries()){
 const row=new RegExp('<tr>\\s*<td><a href="https://released.github.io/slide_boot_loader_for_'+p.id+'/"[^>]*>'+p.id+' Bootloader</a></td>\\s*<td>[^]*?</td>\\s*</tr>');
 assert.match(htmlAfter,row,'Existing standalone HTML row '+p.id);
 const cells=rootPlatformRows()[index].split('|').slice(1,-1).map(s=>inline(s.trim()));
 htmlAfter=htmlAfter.replace(row,'<tr>\n'+cells.map(c=>'<td>'+c+'</td>').join('\n')+'\n</tr>');
}
const rows=rootPurposeTable().split('\n').filter((_,i)=>i!==1).map(line=>line.split('|').slice(1,-1).map(s=>inline(s.trim())));
const table='<table><thead><tr>'+rows[0].map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>\n'+rows.slice(1).map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('\n')+'\n</tbody></table>';
assert.match(htmlAfter,block);
htmlAfter=htmlAfter.replace(block,['<!-- RL78_CAN_ENTRY_BEGIN -->','<p><a id="rl78-can-examples"></a></p>','<h3 id="rl78-can-範例分類">ISP 與 Bootloader 指南</h3>',
 '<p>各系列指南使用相同的閱讀主題。MCU、EVM、交接方式與介面支援範圍見各系列的配置說明。</p>',table,'<!-- RL78_CAN_ENTRY_END -->'].join('\n'));
if(check)assert.equal(htmlBefore,htmlAfter,'Standalone HTML platform entries are stale');
else if(htmlBefore!==htmlAfter)await writeFile(htmlPath,htmlAfter);
console.log('PASS common platform entry descriptions: '+guidePlatforms.map(p=>p.id).join(', ')+(check?' (read-only)':''));

}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.ok(process.argv[2],'Supply the canonical website root');
 await syncGuideEntries(process.argv[2],{check:process.argv.includes('--check')});
}
