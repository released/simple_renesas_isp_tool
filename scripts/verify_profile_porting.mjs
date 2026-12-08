import {readGuideTask} from './guide_task_pages.mjs';
// All current Boot profiles must have usable interface-specific reading paths.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const read=async p=>(await readFile(p,'utf8')).replace(/\r\n/g,'\n');
const catalog=JSON.parse(await read(new URL('../docs/data/boot_flash_usage.json',import.meta.url)));
const upgrades=JSON.parse(await read(new URL('../docs/data/device_upgrade_paths.json',import.meta.url)));
const hex=n=>'0x'+n.toString(16).toUpperCase();
function section(body,prefix,key){
 const marker='<a id="'+prefix+key+'"></a>';assert.equal(body.split(marker).length,2,'Unique profile '+prefix+key);
 return body.split(marker)[1].split(new RegExp('<a id="'+prefix+'|<!-- PROFILE_(?:PORTING|ENTER)_PATHS_END -->'))[0];
}
export function profileRoles(row){
 const known=upgrades.find(p=>p.key===row.key);
 if(known)return {boot:known.boot,app:known.app,transfer:known.transfer};
 assert.equal(row.model,'RA6M3','Review new profile role paths');
 return {boot:row.project,app:row.project+'_app',transfer:'Sample_Project_RA6M3_'+(row.interface==='I2C'?'I2C_Slave':row.interface)+'_Transfer'};
}
export function validateProfilePath(row,porting,mechanism){
 const body=section(porting,'porting-profile-',row.key),entry=section(mechanism,'enter-profile-',row.key),roles=profileRoles(row);
 for(const name of Object.values(roles))assert.ok(body.includes('`'+name+'`'),'Selected role project '+row.key+' '+name);
 assert.ok(entry.includes('`'+roles.app+'`'),'Actual App owner '+row.key);
 const limit={F13:0x1FC00,F24:0x3FC00,G16:0x7C00,G22:0xF800,RH850:0x100000,RA6M3:0x1F8000}[row.model];assert.ok(limit,'Reviewed current model layout');
 for(const value of [row.reserved_bytes,limit-row.reserved_bytes,limit])assert.ok(body.includes('`'+hex(value)+'`'),'Current profile geometry '+row.key+' '+hex(value));
 const target=row.platform==='RL78'?'boot-partition-'+row.model.toLowerCase():'boot-partition-resize';
 assert.ok(body.includes('](flash-partition.html#'+target+')'),'Concrete model layout owner '+row.key);
 for(const suffix of ['#project-integration-walkthrough','#enter-profile-'+row.key])assert.ok(body.includes(suffix),'Usable common/actual path '+row.key);
 assert.ok(entry.includes('project-integration.html#porting-profile-'+row.key),'Return to actual integration path '+row.key);
 const bus=row.interface,can=bus==='CAN'||bus==='CAN FD';
 if(row.platform==='RL78'){
  const generator=row.model==='F24'?'tools/prepare_projects.ps1':'generate_irq_contract.ps1';
  assert.ok(body.includes(generator),'Actual generator '+row.key);
  if(row.model!=='G16'){
   const offset=can?(bus==='CAN FD'?0x98:row.model==='F13'?0x3C:0x5C):
    bus==='I2C'?({F13:0x50,F24:0x50,G22:0x54}[row.model]):row.model==='G22'?0x4C:0x80;
   for(const base of [0x4000,0x8000])assert.ok(body.includes('`'+hex(base+offset)+'`'),'Interface IRQ comparison '+row.key);
  }
 }
 const tokens=row.platform==='RL78'?(can?(row.model==='F13'?['CAN_AppInit()','CAN_BootRequestProcess()','CAN_AppTransmit()','request_bootloader_update()','condition_check()']:['Device_BoardInit()','Device_CanInit()','process_control()','Device_CanSend()','Device_RequestBoot()']):['IspRuntimeInit(ISP_MODE_APP)','IspRuntimePoll()','IspBoardReset()',bus==='I2C'?'IspI2cReplyComplete()':'IspUartSend()']):
  row.platform==='RH850'?(can?['RuntimeStart()','Device_CanRead()','Device_CanSend()','Device_RequestReset(BOOT_APP_ENTER_REQUEST)']:['RuntimeStart()','RuntimePoll()','IspBusReplyComplete()','Action()','Device_RequestReset(BOOT_APP_ENTER_REQUEST)']):['IspProjectPoll()','Ra6m3BusReplyComplete()','PerformAction()','Ra6m3RequestReset(RA6M3_RESET_ENTER)','Ra6m3TakeBootRequest()'];
 for(const token of tokens)assert.ok(entry.includes('`'+token+'`'),'Actual profile service '+row.key+' '+token);
 if(row.key==='f13-can')assert.match(entry,/忽略傳送回傳值|ignores the transmission result/,'F13 CAN current reset limitation');
 if(row.platform==='RH850'&&can)assert.ok(!entry.includes('`RuntimePoll()`'),'CAN does not use serial RuntimePoll');
 return {body,entry};
}
export async function verifyProfilePorting(web){
 let paths=0;
 for(const row of catalog.rows)for(const suffix of ['.md','.en.md']){
  const root=join(web,'slide_boot_loader_for_'+row.platform),porting=await readGuideTask(web,'slide_boot_loader_for_'+row.platform,'porting',suffix),mechanism=await read(join(root,(row.platform==='RA6'?'app-development':'architecture')+suffix));
  assert.match(porting,/後續步驟的工程名稱換成|replace project names in subsequent steps/,'Reference names use the selected interface pair');
  const {body,entry}=validateProfilePath(row,porting,mechanism);
  const page={'CAN':'can-device','CAN FD':'can-fd-device','I2C':'i2c-device','UART':'uart-device','Xmodem':'xmodem-device'}[row.interface];
  const interfaceBody=await read(join(root,page+suffix));
  assert.ok(interfaceBody.includes('project-integration.html#porting-profile-'+row.key),'Direct interface integration entry '+row.key);
  assert.ok(interfaceBody.includes('#enter-profile-'+row.key),'Direct interface return entry '+row.key);
  assert.throws(()=>validateProfilePath(row,porting.replace('id="porting-profile-'+row.key+'"','id="removed-profile"'),mechanism),/Unique profile/,'Omitted profile control');
  if(row.key==='g22-i2c')assert.throws(()=>validateProfilePath(row,porting.replace(body,body.replace('0x4054','0x4080')),mechanism),/Interface IRQ/,'UART IRQ substituted for I2C control');
  if(row.key==='rh850-can')assert.throws(()=>validateProfilePath(row,porting,mechanism.replace(entry,entry.replace('Device_CanRead()','RuntimePoll()'))),/Actual profile service/,'Serial API substituted for CAN control');
  if(row.key==='f13-can')assert.throws(()=>validateProfilePath(row,porting,mechanism.replace(entry,entry.replace(/忽略傳送回傳值|ignores the transmission result/,'success gate'))),/F13 CAN current reset limitation/,'Removed current limitation control');
  paths++;
 }
 const tool=join(web,'slide_simple_renesas_isp_tool');
 for(const bus of ['can-update','can-fd','i2c','uart','xmodem'])for(const suffix of ['.md','.en.md']){
  const body=await read(join(tool,bus+suffix));
  for(const family of ['RL78','RH850','RA6'])assert.ok(body.includes('../slide_boot_loader_for_'+family+'/'),'All-family Tool entry '+bus);
 }
 console.log('PASS '+catalog.rows.length+' actual profiles / '+paths+' bilingual selected-interface porting and App return paths, role identity/default geometry/IRQ/API checks and omitted-profile/wrong-IRQ/wrong-service/omitted-limitation controls; no hardware acceptance');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await verifyProfilePorting(resolve(process.argv[2]));
