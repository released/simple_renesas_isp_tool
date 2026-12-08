// Preserve the existing RL78_PORTING public-scope conversion in the common path.
import assert from 'node:assert/strict';
export function rl78PortingContent(source,profiles){
 const blocks=[...source.replace(/\r\n?/g,'\n').matchAll(/<!-- RL78_PORTING_BEGIN -->[^]*?<!-- RL78_PORTING_END -->/g)];
 assert.equal(blocks.length,1,'One complete canonical RL78_PORTING block');
 return publicSerialText(blocks[0][0],profiles);
}
export function publicSerialText(source,profiles){
 const keys=new Set(profiles.map(profile=>profile.key));
 const showG22=['g22-i2c','g22-uart','g22-xmodem'].every(key=>keys.has(key));
 let body=source;
 if(showG22){
  body=body.replaceAll('F13、F24、G16、G22、RH850','F13、F24、G16、G22')
   .replaceAll('F13／F24／G22／RH850','F13／F24／G22');
 }else{
  body=body.replace(/^\| G22[^\n]*\n/gm,'')
   .replaceAll('F13、F24、G16、G22、RH850','F13、F24、G16')
   .replaceAll('F13、F24、G16、G22','F13、F24、G16')
   .replaceAll('F13／F24／G22／RH850','F13／F24')
   .replaceAll('F24、G16、G22','F24、G16').replaceAll('G16／G22','G16');
 }
 return body;
}
