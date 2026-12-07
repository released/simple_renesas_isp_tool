// Shared static report shell; source evidence values and JSON remain unchanged.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const escape=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const words={
 'App 確認（ms）':'App confirmation (ms)', 'MCU／介面':'MCU / interface',
 '寫入（ms）':'Write (ms)', '總耗時（ms）':'Total (ms)', '結果':'Result', 'Result / 結果':'Result',
 '來源報告 SHA-256':'Source report SHA-256', '來源報告識別碼':'Source report identifier', '來源範圍':'Source scope',
 '未留存於公開紀錄':'Not retained in the public record', 'JSON 摘要':'JSON summary', 'JSON 摘錄':'JSON excerpt',
 '來源報告 JSON 摘錄':'Source report JSON excerpt', '實板紀錄':'Board record', '實板量測':'Board measurements',
 '實驗條件與限制':'Experiment conditions and limits', '實驗章節 / Experiments':'Experiments',
 '操作、量測與條件':'Operation, measurements and conditions', '操作、量測與限制':'Operation, measurements and limits',
 '更新時間表':'Update timing table', '更新時間表與條件':'Update timings and conditions', '條件與時間表':'Conditions and timings',
 '來源報告的選定欄位；映像與來源報告由 SHA256 識別。':'Selected source report fields. SHA256 identifies the image and source report.',
 '來源報告的選定欄位；映像與報告以 SHA256 識別。':'Selected source report fields. SHA256 identifies the image and report.',
 '來源報告的選定欄位；本機路徑與原始擷取保留於工程紀錄。':'Selected source report fields. Local paths and raw captures are retained in engineering records.',
 '已確認的 G22 實板量測表。原始報告檔、識別碼與雜湊未留存於公開紀錄。':'Confirmed G22 board measurements. Original report files, identifiers and hashes are not retained in the public record.',
 '已確認的歷史實板量測表保留報告識別碼、映像與總耗時。原始報告檔及個別分階段數值未留存於公開紀錄。':'Confirmed historical board measurements retain report identifiers, images and total duration. Original reports and individual phase values are not retained in the public record.',
 '成功測試段與累積計數分別呈現；先前連線錯誤保留，原因未確立。':'Successful test segments and cumulative counters are shown separately. Earlier connection errors are retained; their cause is undetermined.',
 '欄位取自來源 report。映像大小使用本次 input_bytes；診斷與更新完成結果分別保留。來源 report 以檔名與 SHA256 識別。':'Fields come from the source report. Image size uses this operation\'s input_bytes. Diagnostics and update completion remain separate. Filename and SHA256 identify the source report.',
 '選定報告欄位；Device 累積快照、Bridge 觀察與更新結果分別呈現。':'Selected report fields. Device lifetime snapshots, Bridge observations and update results are shown separately.',
 '選定報告欄位；Discover、更新與 UART0 擷取範圍分別呈現。':'Selected report fields. Discovery, update and UART0 capture scopes are shown separately.',
 '選定報告欄位；成功操作與累積錯誤快照分別呈現。':'Selected report fields. Successful operations and cumulative error snapshots are shown separately.'
};
function translate(text){
 if(!/[\u3400-\u9fff]/.test(text))return text;
 if(Object.hasOwn(words,text))return words[text];
 for(const [pattern,replacement] of [
  [/ 更新量測 \/ Update measurement$/,' update measurement'],[/ measurement \/ 更新量測$/,' update measurement'],
  [/ 更新量測報告摘要$/,' update measurement report summary'],[/ 更新量測摘要$/,' update measurement summary'],
  [/ 量測摘要$/,' measurement summary'],[/ Transfer 通訊摘要$/,' Transfer communication summary'],[/ Transfer 摘要$/,' Transfer summary']
 ])if(pattern.test(text))return text.replace(pattern,replacement);
 throw Error('Missing authored report translation: '+text);
}
export function prepareReportShell(original,route,language){
 assert.match(route,/^slide_[A-Za-z0-9_]+\/data\/[A-Za-z0-9_.-]+\.html$/);
 assert.ok(['zh-Hant','en'].includes(language));
 const retained=/<!-- REPORT_BODY_BEGIN -->([^]*?)<!-- REPORT_BODY_END -->/.exec(original);
 let body=retained?retained[1].trim():original.replace(/<!doctype[^>]*>|<\/?(?:html|head|body)\b[^>]*>|<meta\b[^>]*>|<title>[^]*?<\/title>|<style>[^]*?<\/style>/gi,'').trim();
 assert.ok(!/<script\b/i.test(body),'Reports retain static content only');
 const title=/<h1[^>]*>([^]*?)<\/h1>/.exec(body)?.[1];assert.ok(title,'Report title required');
 if(!/href="[^"]+\.html(?:[?#][^"]*)?"/.test(body)){
  assert.match(route,/^slide_simple_renesas_isp_tool\/data\/f24_i2c_\d+b\.html$/,'A report return route is required');
  body=body.replace('</h1>','</h1><p><a href="/slide_boot_loader_for_RL78/experiments.html#f24-i2c-update-measurements">實板量測</a></p>');
 }
 if(language==='en'){
  // Raw source excerpts retain original field names and values.
  const parts=[];
  body=body.replace(/<(pre|code)\b[^>]*>[^]*?<\/\1>/gi,part=>'\u0001'+(parts.push(part)-1)+'\u0002');
  body=body.replace(/>([^<>]+)</g,(_,text)=>{const core=text.trim();return '>'+text.replace(core,translate(core))+'<';})
   .replace(/\u0001(\d+)\u0002/g,(_,index)=>parts[Number(index)]);
 }
 body=body.replace(/href="([^"]+)"/g,(whole,href)=>{
  const url=new URL(href,'https://released.github.io/'+route);
  if(url.origin!=='https://released.github.io'||!url.pathname.endsWith('.html'))return whole;
  url.searchParams.set('lang',language);return 'href="'+escape(url.pathname+url.search+url.hash)+'"';
 });
 const source='/'+route,english=source.replace(/\.html$/,'.en.html');
 const bar='<nav class="guide-language-switch" aria-label="'+(language==='en'?'Page language':'頁面語言')+'">'+
  [['zh-Hant','繁體中文',source],['en','English',english]].map(([lang,label,url])=>'<a lang="'+lang+'" hreflang="'+lang+'" href="'+url+'?lang='+lang+'"'+(lang===language?' aria-current="true"':'')+'>'+label+'</a>').join(' | ')+'</nav>';
 return '<!doctype html>\n<html lang="'+language+'">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+(language==='en'?translate(title):title)+'</title><link rel="stylesheet" href="/assets/style.css"><meta name="site-repository" content="released/released.github.io"></head>\n<body><main class="report-page">'+bar+'\n<!-- REPORT_BODY_BEGIN -->\n'+body+'\n<!-- REPORT_BODY_END -->\n</main></body></html>\n';
}
export async function reportPaths(tool){
 const paths=JSON.parse(await readFile(join(tool,'scripts/guide_report_catalog.json'),'utf8'));
 assert.equal(new Set(paths).size,paths.length,'Unique reviewed report paths');
 for(const path of paths)assert.match(path,/^slide_[A-Za-z0-9_]+\/data\/[A-Za-z0-9_.-]+\.html$/);
 return paths;
}
export async function syncReportLanguages(tool,web,io){
 const paths=await reportPaths(tool);
 for(const route of paths){
  const original=await io.readFile(join(web,route),'utf8');
  await io.writeFile(join(web,route),prepareReportShell(original,route,'zh-Hant'));
  await io.writeFile(join(web,route.replace(/\.html$/,'.en.html')),prepareReportShell(original,route,'en'));
 }
 console.log('PASS '+paths.length+' paired static report summaries');
}
let reviewed;
export function reportOutput(web,sink){
 return async(path,text)=>{
  const route=relative(web,path).replaceAll('\\','/');
  if(/^slide_[^/]+\/data\/[^/]+\.html$/.test(route)&&!route.endsWith('.en.html')){
   reviewed ||= reportPaths(resolve(fileURLToPath(new URL('../',import.meta.url))));
   assert.ok((await reviewed).includes(route),'Reviewed report registration required: '+route);
   const chinese=prepareReportShell(text,route,'zh-Hant'),english=prepareReportShell(text,route,'en');
   await sink(path,chinese);
   await sink(path.replace(/\.html$/,'.en.html'),english);
  }else await sink(path,text);
 };
}
