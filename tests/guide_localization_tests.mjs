// Source-bound translation must preserve technical literals and Markdown structure.
import assert from 'node:assert/strict';
import {hasCjk,templateFor,transformGuideMarkdown,prepareLanguageShell,labelChinesePdfDownloads} from '../scripts/guide_localization.mjs';

const catalog=new Map();
const add=(source,english)=>{
  const unit=templateFor(source);
  catalog.set(unit.id,english);
  return unit;
};
const translate=unit=>{
  assert.ok(catalog.has(unit.id),'Missing fixture translation: '+unit.source);
  return catalog.get(unit.id);
};
add('更新流程','Update workflow');
add('驗證 `0x10000` 與 `CRC32`','Validate @@0@@ and @@1@@');
add('參考 [接線](wiring.html#pins)','See [wiring@@0@@');
add('名稱','Name');
add('範圍','Scope');
add('資料 `A|B`','Data @@0@@');
add('等待 ACK','Wait for @@0@@');
add('接收封包','Receive the packet');
add('成功','Success');
add('狀態','Status');
add('重試 `INFO`','Retry @@0@@');
const source=['# 更新流程','','- 驗證 `0x10000` 與 `CRC32`',
  '1. 參考 [接線](wiring.html#pins)','','| 名稱 | 範圍 |','| --- | --- |',
  '| 資料 `A|B` | `0x100..0x1FF` |','','```c',
  '/* 保留來源註解和技術值。 */','const char *label = "CAN";','```','',
  '<a id="pins"></a>','<img src="board.png" alt="狀態" title="狀態">','',
  '```mermaid','flowchart TD','A["接收封包"] -->|成功| B["等待 ACK"]','```','',
  '<!-- 中文維護標記保留 -->'].join('\n');
const result=transformGuideMarkdown(source,translate);
assert.match(result,/^# Update workflow/m);
assert.ok(result.includes('- Validate `0x10000` and `CRC32`'));
assert.ok(result.includes('1. See [wiring](wiring.html#pins)'));
assert.ok(result.includes('| Data `A|B` | `0x100..0x1FF` |'));
assert.ok(result.includes('/* 保留來源註解和技術值。 */'));
assert.ok(result.includes('<a id="pins"></a>'));
assert.ok(result.includes('alt="Status" title="Status"'));
assert.ok(result.includes('A["Receive the packet"] -->|Success| B["Wait for ACK"]'));
assert.ok(result.includes('<!-- 中文維護標記保留 -->'));
assert.equal(transformGuideMarkdown('Already English: `0x10000`',()=>assert.fail('No translation needed')),
  'Already English: `0x10000`');
assert.equal(transformGuideMarkdown('重試 `INFO`',translate),'Retry `INFO`');
assert.throws(()=>transformGuideMarkdown('驗證 `0x10000` 與 `CRC32`',()=> 'Missing @@0@@'),
  /preserve every technical literal/);
assert.throws(()=>transformGuideMarkdown('驗證 `0x10000` 與 `CRC32`',()=> '@@0@@ @@0@@ @@1@@'),
  /preserve every technical literal/);
assert.throws(()=>transformGuideMarkdown('名稱',()=> '中文'),/untranslated text/);
assert.throws(()=>transformGuideMarkdown('```mermaid\n未知語法 中文\n```',translate),
  /Unsupported diagram label/);
assert.ok(hasCjk('中文'));
assert.ok(!hasCjk('English 0x10000'));
const shell='<body data-guide-runtime="2.0">\n<noscript>Old fallback</noscript>\n  <script src="/notices_can/assets/app.js"></script>\n</body>';
const prepared=prepareLanguageShell(shell,'slide_boot_loader_for_RL78','basic_uart_i2c/app.md');
assert.equal(prepareLanguageShell(prepared,'slide_boot_loader_for_RL78','basic_uart_i2c/app.md'),prepared,
  'Language script insertion must be idempotent on first and subsequent runs');
assert.ok(prepareLanguageShell(prepared,'slide_boot_loader_for_RL78','uart-device.md')
  .includes('data-markdown="uart-device.md"'),'A reused home shell must select the current chapter source');
assert.throws(()=>transformGuideMarkdown('```mermaid\nsequenceDiagram\nA->>B: 狀態\n```',()=> 'Status; next'),
  /must not introduce semicolon separators/);
assert.equal((prepared.match(/GUIDE_LANGUAGE_SCRIPTS_BEGIN/g)||[]).length,1);
assert.ok(prepared.includes('href="app.en.md" lang="en"'));
assert.ok(prepared.includes('data-language-page="basic_uart_i2c/app.md"'));
assert.equal(prepareLanguageShell('<body>Other topic</body>','slide_boot_loader_for_RL78','index.md'),'<body>Other topic</body>');
const pdf='[PDF](https://github.com/released/tool/blob/main/docs/Guide_zh-TW.pdf)\n[Specification](https://example.test/manual.pdf)\n```md\n[PDF](Guide_zh-TW.pdf)\n```';
const labelled=labelChinesePdfDownloads(pdf);
assert.ok(labelled.startsWith('[PDF (Traditional Chinese)]('));
assert.ok(labelled.includes('[Specification](https://example.test/manual.pdf)'));
assert.ok(labelled.endsWith('```md\n[PDF](Guide_zh-TW.pdf)\n```'));
assert.equal(labelChinesePdfDownloads(labelled),labelled);
console.log('PASS language transformer: literals, code, links, anchors, tables, diagrams, HTML labels and fail-closed translations');
