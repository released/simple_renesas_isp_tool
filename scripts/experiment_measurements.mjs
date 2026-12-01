// Shared table for measured update cases. Published JSON contains the permitted
// evidence fields; the original Tool report may contain local paths.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

const read = path => readFile(path, 'utf8').then(text => text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'));
const formatted = n => n == null ? '—' : n.toLocaleString('en-US');
const url = (site, basename) => 'https://released.github.io/' + site + '/data/' + basename;
const escaped = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export const measurementHeader = '| App BIN | Bytes | CRC32 | 寫入（ms） | App 確認（ms） | 總耗時（ms） | 量測摘要 | 來源報告 |';

export function measurementTable(rows) {
  assert.ok(rows.length);
  return [measurementHeader, '| --- | ---: | --- | ---: | ---: | ---: | --- | --- |',
    ...rows.map(row => {
      const {label, bytes, crc, write, confirm, elapsed, base} = row;
      assert.ok(Number.isSafeInteger(bytes) && bytes > 0 && Number.isSafeInteger(elapsed) && elapsed > 0);
      assert.ok(crc == null || /^0x[0-9A-F]{8}$/i.test(crc), 'recorded CRC32');
      for (const phase of [write, confirm]) assert.ok(phase == null || (Number.isSafeInteger(phase) && phase >= 0 && phase <= elapsed));
      assert.match(base, /^https:\/\/released\.github\.io\/slide_[A-Za-z0-9_]+\/data\/[A-Za-z0-9_]+$/);
      return '| ' + [label, formatted(bytes), crc ?? '—', formatted(write), formatted(confirm), formatted(elapsed),
        '[摘要](' + base + '.html)', '[JSON](' + base + '.json)'].join(' | ') + ' |';
    })].join('\n');
}

async function reportFiles(web, site, output, name, anchor, record) {
  const base = join(web, site, 'data', name);
  const source = JSON.stringify(record, null, 2) + '\n';
  assert.ok(!/[A-Za-z]:[\\/]|_Avery|SourceCode|COM\d+/.test(source), 'portable public evidence');
  await output(base + '.json', source);
  const fields = [
    ['MCU／介面', record.model + '／' + record.interface],
    ['App BIN（bytes）', formatted(record.input_bytes)], ['CRC32', record.image_crc32],
    ['Metadata（ms）', formatted(record.phases_ms.metadata)], ['START（ms）', formatted(record.phases_ms.start)],
    ['寫入（ms）', formatted(record.phases_ms.transfer)], ['END／EOT（ms）', formatted(record.phases_ms.end_crc)],
    ['App 確認（ms）', formatted(record.phases_ms.app_confirmation)], ['總耗時（ms）', formatted(record.elapsed_ms)],
    ['結果', record.result], ['來源報告識別碼', record.source_report ?? '未留存於公開紀錄'],
    ['來源報告 SHA-256', record.source_report_sha256 ?? '未留存於公開紀錄'],
    ['來源範圍', record.source_basis],
  ];
  const body = fields.map(([key, value]) => '<tr><th scope="row">' + escaped(key) + '</th><td>' + escaped(value ?? '—') + '</td></tr>').join('\n');
  await output(base + '.html', '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escaped(record.model + ' ' + record.interface) + ' 更新量測摘要</title>' +
    '<style>body{margin:2rem auto;padding:0 1rem;max-width:56rem;font:16px/1.55 system-ui;color:#202124}table{border-collapse:collapse;width:100%}th,td{border:1px solid #aab4bd;padding:.55rem;text-align:left;overflow-wrap:anywhere}th{background:#eef2f5;width:34%}a{color:#05628d}</style>' +
    '<h1>' + escaped(record.model + ' ' + record.interface) + ' 更新量測摘要</h1>' +
    '<p><a href="../experiments.html#' + anchor + '">實板量測</a> · <a href="' + name + '.json">來源報告 JSON 摘錄</a></p>' +
    '<table><tbody>\n' + body + '\n</tbody></table></html>\n');
  return url(site, name);
}

export async function rh850I2cTable(tool, web, output) {
  const site = 'slide_boot_loader_for_RH850', anchor = 'rh850-i2c-update-measurements';
  const samples = JSON.parse(await read(join(tool, 'docs/data/rh850_i2c_update_timing.json')));
  const rows = [];
  for (const record of samples) {
    const bytes = record.input_bytes;
    assert.match(record.source_report, /^update_\d{8}(?:_\d+){5}\.json$/);
    assert.match(record.source_report_sha256, /^[A-F0-9]{64}$/);
    assert.equal(record.installed_metadata_bytes_match, 256);
    const base = await reportFiles(web, site, output, 'rh850_i2c_' + bytes + 'b', anchor, record);
    rows.push({label: bytes === 26380 ? '正式 App' : bytes / 1024 + ' KiB', bytes,
      crc: record.image_crc32, write: record.phases_ms.transfer,
      confirm: record.phases_ms.app_confirmation, elapsed: record.elapsed_ms, base});
  }
  assert.deepEqual(rows.map(row => row.bytes), [26380, 65536, 196608, 458752, 983040]);
  return measurementTable(rows);
}

export async function rh850SerialTable(tool, web, output, bus) {
  assert.ok(['uart', 'xmodem'].includes(bus));
  const site = 'slide_boot_loader_for_RH850', anchor = 'rh850-' + bus + '-update-measurements';
  const originalBytes = bus === 'uart' ? 24936 : 26108;
  const samples = JSON.parse(await read(join(tool, 'docs/data/rh850_' + bus + '_update_timing.json')));
  assert.deepEqual(samples.map(record => record.input_bytes), [originalBytes, 65536, 196608, 458752, 983040]);
  const rows = [];
  for (const record of samples) {
    assert.equal(record.result, 'PASS');
    assert.equal(record.interface, bus === 'uart' ? 'UART ISP' : 'XMODEM-CRC128');
    assert.match(record.source_report, /^update_\d{8}(?:_\d+){5}\.json$/);
    assert.match(record.source_report_sha256, /^[A-F0-9]{64}$/);
    assert.match(record.image_sha256, /^[A-F0-9]{64}$/);
    assert.equal(record.installed_metadata_bytes_match, 256);
    assert.equal(record.device_program.last_confirmed, 'app_confirmed');
    assert.equal(record.device_program.start, 'acknowledged');
    assert.equal(record.device_program.end, 'acknowledged');
    assert.equal(record.device_program.accepted_bytes, record.input_bytes);
    for (const field of ['bridge_rx_errors', 'bridge_rx_drops', 'device_uart_errors',
      'device_uart_drops', 'device_uart_tx_timeouts', 'link_retries']) assert.equal(record[field], 0);
    assert.equal(record.host_counter_assessment, 'UNAVAILABLE');
    const base = await reportFiles(web, site, output, 'rh850_' + bus + '_' + record.input_bytes + 'b', anchor, record);
    rows.push({label: record.input_bytes === originalBytes ? '正式 App' : record.input_bytes / 1024 + ' KiB',
      bytes: record.input_bytes, crc: record.image_crc32, write: record.phases_ms.transfer,
      confirm: record.phases_ms.app_confirmation, elapsed: record.elapsed_ms, base});
  }
  return measurementTable(rows);
}

export async function rh850UartTransfer(tool, web, output) {
  return rh850SerialTransfer(tool,web,output,'uart');
}

export async function rh850SerialTransfer(tool, web, output, bus) {
  assert.ok(['uart','xmodem'].includes(bus));
  const name='rh850_'+bus+'_transfer';
  const label=bus==='uart'?'UART':'Xmodem';
  const text = await read(join(tool, 'docs/data/'+name+'.json'));
  const record = JSON.parse(text);
  assert.equal(record.result, 'PASS');
  assert.equal(record.transfer_test_rounds, bus==='uart'?6:3);
  assert.equal(record.trace_rx_tx_pairs, bus==='uart'?5:23);
  if(bus==='xmodem'){
    assert.equal(record.stream_bytes_per_round,389);
    assert.equal(record.stream_crc32,'0x815B903C');
    assert.deepEqual(record.stream_bytes_cumulative,[389,778,1167]);
    assert.equal(record.current_hex_board_confirmed,true);
    assert.match(record.current_hex_sha256,/^[A-F0-9]{64}$/);
    assert.match(record.current_hex_confirmation_recorded,/^\d{4}-\d{2}-\d{2}$/);
  }
  assert.equal(record.flash_commands, false);
  assert.equal(record.payload_bytes_per_row, 8);
  for (const key of ['source_tool_log_sha256', 'source_uart_log_sha256']) assert.match(record[key], /^[A-F0-9]{64}$/);
  assert.ok(!/[A-Za-z]:[\\/]|_Avery|SourceCode|COM\d+/.test(text));
  const base = join(web, 'slide_boot_loader_for_RH850/data/'+name);
  await output(base + '.json', text);
  const rows = Object.entries(record).map(([key, value]) => '<tr><th>' + escaped(key) + '</th><td>' + escaped(value) + '</td></tr>').join('\n');
  await output(base + '.html', '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RH850 '+label+' Transfer 通訊摘要</title><style>body{font:16px/1.55 system-ui;margin:2rem auto;padding:0 1rem;max-width:56rem}table{border-collapse:collapse;width:100%}th,td{border:1px solid #aaa;padding:.55rem;text-align:left;overflow-wrap:anywhere}th{background:#eee;width:35%}</style><h1>RH850 '+label+' Transfer 通訊摘要</h1><p><a href="../experiments.html#rh850-'+bus+'-update-measurements">實板紀錄</a> · <a href="'+name+'.json">JSON 摘錄</a></p><table>' + rows + '</table></html>\n');
}

async function replaceTables(source, pattern, project) {
  let cursor = 0, body = '';
  for (const match of source.matchAll(pattern)) {
    body += source.slice(cursor, match.index) + await project(match[0], source.slice(0, match.index));
    cursor = match.index + match[0].length;
  }
  return body + source.slice(cursor);
}

const tableRows = table => table.trimEnd().split('\n').slice(2).map(line =>
  line.slice(1, -1).split('|').map(cell => cell.trim()));
const bytesIn = value => Number(value.replaceAll(',', ''));
const milliseconds = value => Math.round(Number(value) * 1000);
const crcIn = value => value.replaceAll(String.fromCharCode(96), '');

export async function rl78ExperimentTables(tool, web, output, canSource, serialSource) {
  const site = 'slide_boot_loader_for_RL78';
  const legacyGroups = [
    ['F13', 'Classical CAN', 'rl78-f13-can-update-measurements'],
    ['F24', 'Classical CAN', 'rl78-f24-can-update-measurements'],
    ['F24', 'CAN FD', 'rl78-f24-can-fd-update-measurements'],
  ];
  let count = 0;
  const can = await replaceTables(canSource.replace(
    '以下為單次實板更新的粗略等待時間參考，以 Tool 報告的 `elapsed_ms` 換算為秒，顯示至小數一位。',
    '各筆量測以 Tool 報告的 `elapsed_ms` 為總耗時，單位為毫秒。').replace(
    /^\| App BIN \| F13 device：[^\n]+\n(?:\|[^\n]*\n)+\n(?:- )?「—」[^\n]+\n(?:- 原始 App[^\n]+\n)?(?:- )?「不適用」[^\n]+\n/m,
    '').replace(/^(?:- )?來源為 Tool 的 JSON／HTML 更新報告[^\n]*\n(?:(?:- )?下表(?:識別碼|報告識別)[^\n]*\n)?/gm,
    '原更新報告的檔名保留在逐筆摘要與 JSON 摘錄。\n'),
    /^\| 報告識別 \| App BIN \| elapsed_ms \| Image CRC32 \|\n(?:\|[^\n]*\n)+/gm,
  async table => {
    assert.ok(count < legacyGroups.length, 'expected three archived RL78 CAN source tables');
    const [model, iface, anchor] = legacyGroups[count++];
    const rows = [];
    for (const [id, image, elapsed, crc] of tableRows(table)) {
      assert.match(id, /^\x60\d{6}(?:_\d+){4}\x60$/);
      const match = /^原始 App，([\d,]+) bytes$|^(\d+) KiB$/.exec(image);
      assert.ok(match, image);
      const bytes = match[1] ? bytesIn(match[1]) : Number(match[2]) * 1024;
      const name = 'rl78_' + model.toLowerCase() + '_' + (iface === 'CAN FD' ? 'can_fd' : 'can') + '_' + bytes + 'b';
      const record = {model, interface: iface, input_bytes: bytes, image_crc32: crcIn(crc), elapsed_ms: Number(elapsed),
        result: 'PASS', phases_ms: {}, source_report: 'update_20261102_' + id.slice(1, -1) + '.json',
        source_basis: '已確認的歷史實板量測表保留報告識別碼、映像與總耗時。原始報告檔及個別分階段數值未留存於公開紀錄。'};
      rows.push({label: match[1] ? '正式 App' : image, bytes, crc: record.image_crc32,
        elapsed: record.elapsed_ms, base: await reportFiles(web, site, output, name, anchor, record)});
    }
    return '<a id="' + anchor + '"></a>\n\n' + measurementTable(rows) + '\n';
  });
  assert.equal(count, legacyGroups.length, 'all RL78 CAN source tables covered');

  const seen = new Set();
  const serial = await replaceTables(serialSource.replaceAll('時間單位為秒。', '時間單位為毫秒。'),
    /^\| (?:App BIN \| bytes|映像 \| Bytes|App BIN（bytes） \| CRC32)[^\n]*\n(?:\|[^\n]*\n)+/gm,
  async (table, prefix) => {
    const anchor = [...prefix.matchAll(/<a id="([a-z0-9-]+-update-measurements)"><\/a>/g)].at(-1)?.[1];
    const group = /^(f13|f24|g16|g22)-(i2c|uart|xmodem)-update-measurements$/.exec(anchor);
    assert.ok(group && !seen.has(anchor), anchor);
    seen.add(anchor);
    const [, model, iface] = group;
    const rows = [];
    for (const cells of tableRows(table)) {
      if (model === 'g22') {
        const [size, crc, write, end, confirm, elapsed] = cells;
        const bytes = bytesIn(size);
        const record = {model: 'G22', interface: iface.toUpperCase(), input_bytes: bytes, image_crc32: crcIn(crc),
          elapsed_ms: milliseconds(elapsed), result: 'PASS',
          phases_ms: {transfer: milliseconds(write), end_crc: milliseconds(end), app_confirmation: milliseconds(confirm)},
          source_basis: '已確認的 G22 實板量測表。原始報告檔、識別碼與雜湊未留存於公開紀錄。'};
        const file = model + '_' + iface + '_' + bytes + 'b';
        rows.push({label: bytes % 1024 ? '正式 App' : bytes / 1024 + ' KiB', bytes, crc: record.image_crc32,
          write: record.phases_ms.transfer, confirm: record.phases_ms.app_confirmation,
          elapsed: record.elapsed_ms, base: await reportFiles(web, site, output, file, anchor, record)});
      } else {
        const [label, size, , , , , ref] = cells;
        const existing = /\]\((https:\/\/released\.github\.io\/slide_[A-Za-z0-9_]+\/data\/([a-z0-9_]+))\.html\)/.exec(ref);
        assert.ok(existing, ref);
        const stem = model + '_' + iface;
        const data = JSON.parse(await read(join(tool, 'docs/data', stem + '_update_timing', existing[2] + '.json')));
        assert.equal(data.image.bytes, bytesIn(size));
        assert.match(data.source_report_sha256, /^[A-F0-9]{64}$/);
        rows.push({label, bytes: data.image.bytes, crc: data.image.crc32, write: data.phases_ms['3/5 Write'],
          confirm: data.phases_ms['5/5 Confirm App'], elapsed: data.elapsed_ms, base: existing[1]});
      }
    }
    return measurementTable(rows) + '\n';
  });
  assert.equal(seen.size, 12, 'four models across all three RL78 serial interfaces');
  return can + '\n\n' + serial;
}
