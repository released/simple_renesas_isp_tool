import assert from 'node:assert/strict';
import {formatGuideCopy} from '../scripts/guide_copy_format.mjs';

const source = '# Heading\n\n<a id="stable"></a>\n\n設定完成；執行建置。結果另行核對。\n\n| 內容 | 說明 |\n| --- | --- |\n| A | 先核對；再執行 `x；y` |\n\n1. 選擇工程；使用 [CS+](https://example.test/a;b)。\n\n```c\na(); b(); /* ； */\n\n\n\n```\n';
const result = formatGuideCopy(source);
assert.ok(result.includes('- 設定完成。\n- 執行建置。\n- 結果另行核對。'));
assert.ok(result.includes('| A | 先核對<br>再執行 `x；y` |'));
assert.ok(result.includes('1. 選擇工程<br>使用 [CS+](https://example.test/a;b)。'));
assert.equal(result.match(/```c[^]*?```/)[0],source.match(/```c[^]*?```/)[0]);
assert.equal(formatGuideCopy(result),result,'copy formatting is idempotent');
assert.ok(result.includes('<a id="stable"></a>'));
assert.equal(formatGuideCopy('精簡的單一主題。\n'), '精簡的單一主題。\n');
console.log('PASS copy layout: prose, lists, tables, literal code/links/anchors and idempotence');
