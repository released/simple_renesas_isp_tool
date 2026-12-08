import {readGuideTask} from './guide_task_pages.mjs';
// Document arithmetic and paired-language controls, not a firmware geometry model.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const read=async p=>(await readFile(p,'utf8')).replace(/\r\n/g,'\n');
const hexes=text=>[...text.matchAll(/0x([0-9a-f]+)/gi)].map(m=>parseInt(m[1],16));
function examples(body){
 const section=body.split(/^### (?:兩種分區範例|Two partition examples)\s*$/m)[1];assert.ok(section,'Two examples heading');
 const table=section.match(/(?:^\|[^\n]*\n)+/m)?.[0];assert.ok(table,'Example parameter table');
 return table.trim().split('\n').slice(2).map(line=>line.split('|').slice(1,-1).map(cell=>cell.trim()));
}
export function validatePartitionChapter(family,body){
 assert.equal((body.match(/id="boot-partition-resize"/g)||[]).length,1,'Stable partition topic');
 assert.ok(body.includes('](flash-partition.html#boot-partition-resize)'),'Visible starting-point entry');
 assert.match(body,/尚未代表|do not establish/i,'Examples do not claim board acceptance');
 const rows=examples(body),starts=family==='RL78'?[0x4000,0x8000]:[0x8000,0x20000];
 const limit={RL78:0xF800,RH850:0x100000,RA6:0x1F8000}[family];
 assert.equal(rows.length,{RL78:6,RH850:7,RA6:9}[family]);
 for(let column=1;column<=2;column++){
  const start=starts[column-1],capacity=limit-start;
  assert.deepEqual(hexes(rows[0][column]),[0,start-1],'Boot range');
  assert.deepEqual(hexes(rows[1][column]),[start],'App/Boot start');
  assert.deepEqual(hexes(rows[2][column]),[capacity],'Exact App capacity');
  assert.ok(rows[2][column].includes(capacity.toLocaleString('en-US')),'Decimal byte value');
  assert.ok(rows[2][column].includes(String(capacity/1024)),'KiB value');
  if(family==='RA6'){
   assert.deepEqual(hexes(rows[3][column]),[start+0x100,start+0x200]);
   assert.deepEqual(hexes(rows[4][column]),[start+0x400,start+0x600]);
   assert.deepEqual(hexes(rows[5][column]),[start-0x440]);
   assert.deepEqual(hexes(rows[6][column]),[start+0x600,limit-start-0x600]);
   assert.deepEqual(hexes(rows[7][column]),[start+0x400,0x200]);
   assert.deepEqual(hexes(rows[8][column]),[start,0x400]);
  }else if(family==='RH850'){
   assert.deepEqual(hexes(rows[3][column]),[start+0x100,start+0x200]);
   assert.deepEqual(hexes(rows[4][column]),[start+0x400,start+0x1000]);
   assert.deepEqual(hexes(rows[5][column]),[start-512]);
  }else{
   assert.deepEqual(hexes(rows[3][column]),[start+0x100,start+0x200]);
   assert.deepEqual(hexes(rows[4][column]),[start-512]);
  }
 }
 for(const path of {
  RA6:['ra6m3_image_layout.h','image_metadata_profile.c','prepare_linker.ps1','package_image.ps1','verify_boot_startup.ps1','ra6m3_flash.c','src/core/image_vectors.h'],
  RH850:['image_metadata_config.h','LinkOptionStart-0','device_cpu.asm','device_build.ps1','flash_geometry.c','device_flash.c'],
  RL78:['image_metadata_config.h','generate_irq_contract.ps1','LinkOptionStart-0','generate_update_image.ps1','verify_boot_budget.ps1','package_images.ps1']
 }[family])assert.ok(body.includes(path),'Actual editable owner '+path);
 if(family==='RA6')assert.ok(body.includes('R_FLASH_HP_Erase(..., 1U)')&&body.includes('PC')&&body.includes('64 KiB'),'Fixed PC geometry and physical erase count explained');
 if(family==='RH850'){
  assert.ok(body.includes('38')&&body.includes('Device_FlashInit')&&body.includes('Device_FlashBlockAllowed'),'Whole-device geometry guards');
  assert.ok(body.includes('33,592')&&body.includes('32,256'),'Known current UART Boot does not fit 32KiB/spare');
 }
 if(family==='RL78')assert.ok(body.includes('G16')&&body.includes('15 KiB')&&body.includes('0x4C00')&&/無有效 App 空間|No valid App space/.test(body),'Small G16 cannot take 32-KiB Boot');
 return 2;
}
export async function verifyBootPartitionGuides(web){
 let count=0;
 for(const family of ['RL78','RH850','RA6']){
  const root=join(web,'slide_boot_loader_for_'+family),zh=await readGuideTask(web,'slide_boot_loader_for_'+family,'porting'),en=await readGuideTask(web,'slide_boot_loader_for_'+family,'porting','.en.md');
  count+=validatePartitionChapter(family,zh);validatePartitionChapter(family,en);
  if(family==='RH850'){
   const usage=JSON.parse(await read(join(root,'data/boot_flash_usage.json'))).rows.find(row=>row.interface==='UART');
   assert.ok(usage&&zh.includes(usage.occupied_address_span_bytes.toLocaleString('en-US'))&&en.includes(usage.occupied_address_span_bytes.toLocaleString('en-US')),'Current Boot fit statement matches footprint owner');
  }
  const blocks=s=>[...s.matchAll(/```c\n([^]*?)```/g)].map(m=>m[1]);assert.deepEqual(blocks(zh),blocks(en),'Same header examples in both languages');
  const wrong=zh.replace(family==='RA6'?'`0x1F0000`':family==='RH850'?'`0xF8000`':'`0xB800`','`0x1234`');
  assert.throws(()=>validatePartitionChapter(family,wrong),/Exact App capacity/,'Independent arithmetic control rejects a wrong value');
 }
 console.log('PASS '+count+' partition designs, paired literals/header examples, actual owner paths and three wrong-capacity controls; firmware/board validation remains separate');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await verifyBootPartitionGuides(resolve(process.argv[2]));
