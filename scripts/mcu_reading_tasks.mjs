// Separate engineering settings from the source-owned serial wire reference.
import assert from 'node:assert/strict';
import {markedTask} from './tool_reading_tasks.mjs';

export function serialEngineeringParts(platform,source){
 assert.ok(['RL78','RH850','RA6'].includes(platform),'Declared serial engineering platform');
 const referenceLink='[Frame、命令、INFO 與 Status](serial-protocol.html#guide-serial-device-5)';
 const aid='<!-- TASK_AID_BEGIN -->\n**封包查表：** '+referenceLink+'\n<!-- TASK_AID_END -->\n\n';
 let engineering,reference;
 if(platform==='RL78'||platform==='RH850'){
  const wrapper=platform==='RL78'?'SERIAL_DEVICE_GUIDE':'RH850_SERIAL_CHAPTER';
  engineering=markedTask(source,wrapper).full;
  const wire=markedTask(engineering,platform==='RL78'?'SERIAL_WIRE_REFERENCE':'RH850_SERIAL_WIRE');
  reference=wire.body.replace('契約章節維護。RH850','契約章節維護。\n\n- RH850').replace('本頁平台設定','[平台設定](serial-device.html#guide-serial-device-1)');
  engineering=engineering.replace(wire.full,'');
 }else{
  engineering=source.slice(source.indexOf('\n# ')).replace(/^\n# [^\n]+\n/,'').replace(/<!-- GUIDE_PLATFORM_LINKS_BEGIN -->[^]*?<!-- GUIDE_PLATFORM_LINKS_END -->\s*/,'');
  const footer=engineering.lastIndexOf('\n---\n');
  if(footer>=0)engineering=engineering.slice(0,footer);
  reference='<a id="guide-serial-device-5"></a>\n\n[共用 Frame、命令、INFO 與 Status](../slide_boot_loader_for_RL78/serial-protocol.html#guide-serial-device-5)\n\n- [RA6M3 工程與接線](serial-device.html#guide-serial-device-1)\n- [RA6M3 Metadata 與 IRQ](app-development.html#app-settings)';
 }
 return [{key:'serial-device',body:aid+engineering},{key:'serial-protocol',body:reference}];
}
