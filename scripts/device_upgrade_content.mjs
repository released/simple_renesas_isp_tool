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

// Independently published RA6 projects retain one repository per role.
export const ra6I2cPublicRepositories = Object.freeze({
  transfer: 'Sample_Project_RA6M3_I2C_Slave_Transfer',
  boot: 'Sample_Project_RA6M3_ISP_Boot_loader_I2C',
  app: 'Sample_Project_RA6M3_ISP_Boot_loader_I2C_app',
});
export const ra6UartPublicRepositories = Object.freeze({
  transfer: 'Sample_Project_RA6M3_UART_Transfer',
  boot: 'Sample_Project_RA6M3_ISP_Boot_loader_UART',
  app: 'Sample_Project_RA6M3_ISP_Boot_loader_UART_app',
});
export const ra6XmodemPublicRepositories = Object.freeze({
  transfer: 'Sample_Project_RA6M3_Xmodem_Transfer',
  boot: 'Sample_Project_RA6M3_ISP_Boot_loader_Xmodem',
  app: 'Sample_Project_RA6M3_ISP_Boot_loader_Xmodem_app',
});

// Guide acceptance and GitHub availability are separate, explicit facts.
export function sampleRepositoryCatalog(profiles) {
  const names = new Set();
  for (const profile of profiles) {
    assert.equal(typeof profile.github_published, 'boolean', 'explicit repository availability ' + profile.key);
    for (const role of ['transfer', 'boot', 'app']) {
      const name = profile[role];
      assert.match(name || '', /^[A-Za-z0-9_]+$/, 'exact repository name ' + profile.key + '/' + role);
      assert.ok(!names.has(name), 'independent repository per role: ' + name);
      names.add(name);
    }
  }
  const rows = ['<!-- SAMPLE_REPOSITORIES_BEGIN -->', '<a id="sample-repositories"></a>', '',
    '### MCU 範例 GitHub 入口', '',
    '依 MCU 與介面選擇獨立的 Custom Transfer、Boot 或 App repository。', '',
    '- [RL78](#sample-repositories-rl78)：[F13](#sample-repositories-f13)／[F24](#sample-repositories-f24)／[G16](#sample-repositories-g16)／[G22](#sample-repositories-g22)',
    '- [RH850](#sample-repositories-rh850)',
    '- [RA6M3](#sample-repositories-ra6)', '',
    '- Custom Transfer 使用自己的燒錄器映像，執行通訊測試。',
    '- Boot 使用燒錄器初次安裝。',
    '- App repository 提供來源碼與配對的更新 BIN。',
    '- 工程與接線連結包含 MCU 設定、映像契約及實板紀錄。', ''];
  for (const platform of ['RL78', 'RH850']) {
    rows.push(`<a id="sample-repositories-${platform.toLowerCase()}"></a>`, '');
    const selected = profiles.filter(profile => profile.platform === platform);
    for (const model of new Set(selected.map(profile => profile.model))) {
      if (platform === 'RL78') rows.push(`<a id="sample-repositories-${model.toLowerCase()}"></a>`, '');
      rows.push(`#### ${platform === 'RL78' ? 'RL78/' + model : 'RH850/F1KM'}`, '',
        '| 介面 | Custom Transfer | Boot | App | 工程與接線 |', '| --- | --- | --- | --- | --- |');
      for (const profile of selected.filter(item => item.model === model)) {
        const cells = ['transfer', 'boot', 'app'].map(role => profile.github_published
          ? `[${role === 'transfer' ? 'Transfer' : role === 'boot' ? 'Boot' : 'App'}](https://github.com/released/${profile[role]})`
          : '未提供');
        const guide = platform === 'RL78' ? 'RL78' : 'RH850';
        rows.push(`| ${profile.bus} | ${cells.join(' | ')} | [設定與接線](https://released.github.io/slide_boot_loader_for_${guide}/${profile.page}.html#upgrade-${profile.key}) |`);
      }
      if (selected.some(profile => profile.model === model && !profile.github_published)) {
        rows.push('', '「未提供」表示此組合目前沒有公開 GitHub repository。工程與接線仍可由對應連結查閱。');
      }
      rows.push('');
    }
  }
  rows.push('<a id="sample-repositories-ra6"></a>', '', '#### RA6M3', '',
    '| 介面 | Custom Transfer | Boot | App | 工程與接線 |', '| --- | --- | --- | --- | --- |',
    '| I2C | ' + ['transfer', 'boot', 'app'].map(role =>
      `[${role === 'transfer' ? 'Transfer' : role === 'boot' ? 'Boot' : 'App'}](https://github.com/released/${ra6I2cPublicRepositories[role]})`).join(' | ') +
    ' | [設定與接線](https://released.github.io/slide_boot_loader_for_RA6/i2c-device.html#upgrade-ra6m3-i2c) |',
    '| UART | ' + ['transfer', 'boot', 'app'].map(role =>
      `[${role === 'transfer' ? 'Transfer' : role === 'boot' ? 'Boot' : 'App'}](https://github.com/released/${ra6UartPublicRepositories[role]})`).join(' | ') +
    ' | [設定與接線](https://released.github.io/slide_boot_loader_for_RA6/uart-device.html#upgrade-ra6m3-uart) |',
    '| Xmodem | ' + ['transfer', 'boot', 'app'].map(role =>
      `[${role === 'transfer' ? 'Transfer' : role === 'boot' ? 'Boot' : 'App'}](https://github.com/released/${ra6XmodemPublicRepositories[role]})`).join(' | ') +
    ' | [設定與接線](https://released.github.io/slide_boot_loader_for_RA6/xmodem-device.html#upgrade-ra6m3-xmodem) |', '',
    '<!-- SAMPLE_REPOSITORIES_END -->');
  return rows.join('\n');
}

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
    rows.push('', '「—」表示本指南沒有該型號與介面的配對工程。', '',
      `[完整 GitHub 範例入口：Custom Transfer／Boot／App](https://released.github.io/slide_simple_renesas_isp_tool/downloads.html#sample-repositories-${platform.toLowerCase()})`);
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
