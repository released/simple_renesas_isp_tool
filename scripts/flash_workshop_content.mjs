// Canonical Markdown joins the existing porting chapter for every MCU family.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
export function workshopDownloads(platform){
 const name='FLASH_LIBRARY_WORKSHOP_'+platform+'_';
 return '[PDF（繁體中文）]('+name+'zh-Hant.pdf) · [PDF（English）]('+name+'en.pdf)';
}
export async function flashWorkshop(tool,platform){
 assert.ok(['RL78','RH850','RA6'].includes(platform),'Known Flash workshop family');
 const source=(await readFile(join(tool,'docs/FLASH_LIBRARY_WORKSHOP_zh-TW.md'),'utf8')).replace(/\r\n/g,'\n');
 function block(name){
  const start='<!-- FLASH_WORKSHOP_'+name+'_BEGIN -->',end='<!-- FLASH_WORKSHOP_'+name+'_END -->';
  assert.equal(source.split(start).length,2,'One workshop block '+name);
  assert.equal(source.split(end).length,2,'One workshop end '+name);
  return source.split(start)[1].split(end)[0].trim();
 }
 return '\n\n<!-- FLASH_WORKSHOP_DOWNLOADS_BEGIN -->\n'+workshopDownloads(platform)+'\n<!-- FLASH_WORKSHOP_DOWNLOADS_END -->\n\n<!-- FLASH_LIBRARY_WORKSHOP_BEGIN -->\n'+block('COMMON')+'\n\n'+block(platform)+'\n<!-- FLASH_LIBRARY_WORKSHOP_END -->\n';
}
