// Model/transport paths are authored once, then embedded in existing chapters.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import {formatGuideCopy} from './guide_copy_format.mjs';

// Physical acceptance selects this complete public subset; the full local
// engineering matrix remains independently checked and is never inferred live.
const scope = JSON.parse(readFileSync(new URL('./guide_public_scope.json', import.meta.url), 'utf8'));
assert.equal(scope.schema, 1, 'known public guide scope schema');
assert.equal(new Set(scope.keys).size, scope.keys.length, 'unique explicitly accepted guide keys');
export const publicUpgradeKeys = Object.freeze(scope.keys);

export async function deviceUpgradeContent(tool) {
  const read = path => readFile(path, 'utf8').then(text =>
    text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
  const profiles = JSON.parse(await read(join(tool, 'docs/data/device_upgrade_paths.json')));
  const source = await read(join(tool, 'docs/DEVICE_APP_UPGRADE_PATHS_zh-TW.md'));
  if (profiles.length === publicUpgradeKeys.length) {
    assert.deepEqual(profiles.map(profile => profile.key).sort(), [...publicUpgradeKeys].sort(),
      'exact board-accepted public guide subset');
  } else {
    assert.equal(profiles.length, 20, 'complete current engineering model/transport scope');
  }
  const keys = new Set();
  for (const profile of profiles) {
    assert.ok(!keys.has(profile.key), 'unique upgrade path');
    keys.add(profile.key);
    const marker = 'DEVICE_UPGRADE_' + profile.key.toUpperCase().replaceAll('-', '_');
    const matches = [...source.matchAll(new RegExp(
      '<!-- ' + marker + '_BEGIN -->([^]*?)<!-- ' + marker + '_END -->', 'g'))];
    assert.equal(matches.length, 1, 'one authored path ' + profile.key);
    profile.body = matches[0][1].trim();
    assert.ok(profile.body.includes('id="upgrade-' + profile.key + '"'), 'stable path anchor');
    assert.ok(profile.body.includes('`' + profile.boot + '`'), 'exact Boot project');
    assert.ok(profile.body.includes('`' + profile.app + '`'), 'exact App project');
    assert.equal((profile.body.match(/```mermaid/g) || []).length, 0,
      'model configuration links the shared mechanism instead of copying diagrams ' + profile.key);
  }
  const index = platform => {
    const rows = ['<a id="device-upgrade-paths"></a>', '', '## 依型號與周邊更新 App', '',
      '各入口包含接線、配對映像、Tool 操作、Boot 接收驗證及 App 返回 Boot 流程。', '',
      '| 型號 | Classical CAN | CAN FD | UART ISP | I2C ISP | Xmodem |',
      '| --- | --- | --- | --- | --- | --- |'];
    const selected = profiles.filter(profile => profile.platform === platform);
    for (const model of new Set(selected.map(profile => profile.model))) {
      const cells = ['CAN', 'CAN FD', 'UART', 'I2C', 'Xmodem'].map(bus => {
        const profile = selected.find(item => item.model === model && item.bus === bus);
        return profile ? `[操作與機制](${profile.page}.html#upgrade-${profile.key})` : '—';
      });
      rows.push(`| ${model} | ${cells.join(' | ')} |`);
    }
    rows.push('', '「—」表示本指南沒有該型號與介面的配對工程。');
    return rows.join('\n');
  };
  const chapter = (platform, page, placement='full') => {
    const selected = profiles.filter(profile => profile.platform === platform && profile.page === page);
    if (!selected.length) {
      if(!['can-device','can-fd-device','uart-device','i2c-device','xmodem-device'].includes(page))return '';
      return `<!-- DEVICE_UPGRADE_PATHS_BEGIN -->\n## 公開範圍與協定參考\n\n目前公開範圍未包含此平台與介面的配對工程、配置及更新映像。通訊概念見 [共用機制與格式](../slide_boot_loader_for_RL78/${page}.html)；實板資料見 [驗證範圍](experiments.html#experiment-scope)。\n<!-- DEVICE_UPGRADE_PATHS_END -->`;
    }
    const rows = ['<!-- DEVICE_UPGRADE_PATHS_BEGIN -->', '## MCU 工程與實驗索引', '',
      '工程設定與實板紀錄分開列出；每個入口直接到達對應主題。', '',
      '| MCU／料號 | 工程設定 | 實驗資料 |', '| --- | --- | --- |'];
    for (const profile of selected) {
      const measured = publicUpgradeKeys.includes(profile.key);
      const anchor = !measured ? 'experiment-scope' : profile.bus.startsWith('CAN')
        ? (platform === 'RL78' ? 'device-update-timing' : 'rh850-'+(profile.bus==='CAN'?'can':'can-fd')+'-update-measurements')
        : profile.key + '-update-measurements';
      rows.push(`| ${profile.model}／${profile.part} | [配對工程與配置](#upgrade-${profile.key}) | [${measured ? '實板紀錄與限制' : '工程資料；未列實板更新紀錄'}](experiments.html#${anchor}) |`);
    }
    return formatGuideCopy(rows.join('\n') + '\n\n' + (placement==='index'?'':selected.map(profile => profile.body).join('\n\n')) +
      '\n<!-- DEVICE_UPGRADE_PATHS_END -->');
  };
  const measuredAssets = async (web, output) => {
    const profile = profiles.find(item => item.key === 'f13-i2c');
    assert.equal(profile.measurements.length, 4, 'four explicitly reviewed F13 I2C reports');
    const escape = value => String(value).replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    for (const name of profile.measurements) {
      assert.match(name, /^f13_i2c_\d+b\.json$/);
      const source = await read(join(tool, 'docs/data/f13_i2c_update_timing', name));
      const summary = JSON.parse(source);
      assert.equal(summary.result, 'PASS');
      assert.equal(summary.image.target, 'R5F10BMG');
      assert.equal(summary.program.last_confirmed, 'app_confirmed');
      assert.equal(summary.program.start, 'acknowledged');
      assert.equal(summary.program.end, 'acknowledged');
      assert.equal(summary.program.accepted_bytes, summary.image.bytes);
      assert.equal(summary.installed_metadata_bytes_match, 256);
      assert.equal(summary.mcu_app_boot_validated, true);
      assert.equal(summary.cold_start_verified, false);
      assert.equal(summary.interface.address_7bit, 32);
      assert.equal(summary.interface.rate_hz, 100000);
      assert.equal(summary.host_counter_assessment, 'UNAVAILABLE');
      assert.match(summary.source_report_sha256, /^[0-9A-F]{64}$/);
      assert.match(summary.image.sha256, /^[0-9A-F]{64}$/);
      assert.ok(!/[A-Za-z]:[\\/]|SourceCode|_Avery|COM\d+/.test(source), 'portable selected evidence');
      const root = join(web, 'slide_boot_loader_for_RL78/data');
      await output(join(root, name), source);
      const rows = Object.entries(summary).map(([key, value]) =>
        `<tr><th>${escape(key)}</th><td><pre>${escape(typeof value === 'object' ? JSON.stringify(value, null, 2) : value)}</pre></td></tr>`).join('\n');
      await output(join(root, name.replace('.json', '.html')),
        `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>F13 I2C 更新量測摘要</title><style>body{font:16px system-ui;margin:2rem;max-width:70rem}table{border-collapse:collapse;width:100%}th,td{border:1px solid #aaa;padding:.6rem;text-align:left;vertical-align:top}pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:0}th{width:15rem;background:#eee}@media(max-width:600px){body{margin:1rem}table,tbody,tr,th,td{display:block;width:auto}tr{margin:.8rem 0}th{border-bottom:0}}</style><h1>F13 I2C 更新量測摘要</h1><p><a href="../experiments.html#f13-i2c-update-measurements">更新時間表與條件</a></p><p>來源報告的選定欄位；映像與來源報告由 SHA256 識別。</p><table>${rows}</table></html>\n`);
    }
  };
  return {profiles, index, chapter, measuredAssets};
}
