import {readGuideTask} from './guide_task_pages.mjs';
import {formatEnglishTaskCopy} from './guide_copy_format.mjs';
// Source-backed documentation checks; no target build or board operation.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {flashWorkshop} from './flash_workshop_content.mjs';
import {finderCatalog} from './guide_navigation_profiles.mjs';
import {transformGuideMarkdown} from './guide_localization.mjs';
const tool=fileURLToPath(new URL('../',import.meta.url)),web=resolve(process.argv[2]);
const translations=JSON.parse(await readFile(join(tool,'docs/i18n/guide_english.json'),'utf8')).templates;
const expectations={
 RL78:['FSL_Init()','R_RFD_Init(40U)','R_RFSP_Init(16U)','R_RFD_Init(32U)','0xFEF10','0xFF710','0x2000 >> 11 = 4','BR !!0x02000','FSL_Close()'],
 RH850:['R_FCL_CopySections()','R_FCL_CMD_PREPARE_ENV','R_FCL_CMD_ERASE','R_FCL_CMD_WRITE','R_FCL_HANDLER_CALL_INTERNAL','0xFEDF8000','0x7000','0x10200','0x10400','Device_ReadPrepare()','Device_FlashRead()'],
 RA6:['configuration.xml','r_flash_hp','g_flash_ctrl','R_FLASH_HP_Open','R_FLASH_HP_Erase','R_FLASH_HP_Write','128U','0x10400','0x10600','0x2007FFE0','SPMON','Ra6m3RequestReset(RA6M3_RESET_ENTER)']
};
let profiles=0;
for(const platform of Object.keys(expectations)){
 const source=await flashWorkshop(tool,platform);
 const english=transformGuideMarkdown(source,u=>{const t=translations[u.id];assert.equal(t?.source,u.template);return t.en;});
 for(const literal of expectations[platform])assert.ok(source.includes(literal)&&english.includes(literal),'Technical binding '+platform+' '+literal);
 assert.match(english,/Metadata, ISP Tool, INFO, ENTER and update packets are not prerequisites/);
 assert.match(source,/APP_LIMIT - 4/);assert.match(source,/0xEDB88320/);assert.match(source,/readback/);
 assert.ok(!/TODO|TBD|\.\.\./.test(source),'No incomplete platform placeholders');
 const prefix='<!-- FLASH_LIBRARY_WORKSHOP_BEGIN -->',suffix='<!-- FLASH_LIBRARY_WORKSHOP_END -->';
 for(const [lang,text] of [['zh-Hant',source],['en',english]]){
  const page=await readGuideTask(web,'slide_boot_loader_for_'+platform,'porting',lang==='en'?'.en.md':'.md');
  const actual=page.split(prefix)[1]?.split(suffix)[0].trim();
  // Existing public-copy projection owns punctuation and rendered breaks.
  const expected=(lang==='en'?formatEnglishTaskCopy(text):text).split(prefix)[1].split(suffix)[0].trim();
  const normalized=s=>s.replace(/\]\((?:[^\s)]*\/)?(?:porting|project-integration|flash-partition|flash-library(?:-[a-z0-9]+)?|boot-app-contract)\.html#/g,'](#').replace(/\n{3,}/g,'\n\n');
  assert.equal(normalized(actual),normalized(expected),'Canonical workshop parity '+platform+' '+lang);
 }
 for(const profile of finderCatalog().profiles.filter(p=>p.platform===platform)){
  assert.ok(source.includes('id="flash-only-'+profile.model+'"'),'Real selected model destination '+profile.key);profiles++;
 }
}
assert.equal(profiles,23);console.log('PASS Flash workshop:6models/23profiles, bilingual source parity, concrete vendor/IDE/RAM/IRQ/handoff bindings; no firmware execution');
