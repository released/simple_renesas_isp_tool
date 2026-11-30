// Publication checks are stricter than the full local engineering preview.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {publicUpgradeKeys} from './device_upgrade_content.mjs';
import {verifyDeviceUpgradePaths} from './verify_device_upgrade_paths.mjs';

const tool = resolve(fileURLToPath(new URL('../', import.meta.url)));
assert.ok(process.argv[2], 'supply the exact publication WebRoot');
const profiles = JSON.parse(await readFile(join(tool, 'docs/data/device_upgrade_paths.json'), 'utf8'));
assert.deepEqual(profiles.map(profile => profile.key).sort(), [...publicUpgradeKeys].sort(),
  'Publication requires the exact board-accepted guide subset; keep other engineering paths local.');
await verifyDeviceUpgradePaths(resolve(process.argv[2]));
const web = resolve(process.argv[2]);
for (const platform of ['RL78', 'RH850']) {
  for (const page of ['serial-device', 'uart-device', 'i2c-device', 'xmodem-device']) {
    const text = await readFile(join(web, 'slide_boot_loader_for_' + platform, page + '.md'), 'utf8');
    assert.equal(text.includes('id="upgrade-rh850-uart"'),
      platform === 'RH850' && page === 'uart-device', 'RH850 UART configuration has one owner');
    assert.equal(text.includes('id="upgrade-rh850-i2c"'),
      platform === 'RH850' && page === 'i2c-device', 'RH850 I2C configuration has one owner');
    assert.equal(text.includes('id="upgrade-rh850-xmodem"'),
      platform === 'RH850' && page === 'xmodem-device', 'RH850 Xmodem configuration has one owner');
    for (const bus of ['uart', 'i2c', 'xmodem']) {
      const expected = platform === 'RL78' && page === bus + '-device';
      assert.equal(text.includes('id="upgrade-g22-' + bus + '"'), expected,
        'G22 model configuration owned by its interface ' + platform + '/' + page);
    }
  }
}
const rhRoot = join(web, 'slide_boot_loader_for_RH850');
const measurements = await readFile(join(rhRoot, 'experiments.md'), 'utf8');
assert.equal(measurements.split('id="rh850-i2c-update-measurements"').length, 2);
assert.equal(measurements.split('id="rh850-xmodem-update-measurements"').length, 2);
assert.equal(measurements.split('id="rh850-uart-update-measurements"').length, 2);
assert.match(measurements, /\| 960 KiB \| 983,040 \|/);
for (const page of ['i2c-device', 'serial-device', 'uart-device', 'xmodem-device', 'app-development']) {
  assert.ok(!(await readFile(join(rhRoot, page + '.md'), 'utf8')).includes('id="rh850-i2c-update-measurements"'),
    'only the experiment chapter owns timing');
  assert.ok(!(await readFile(join(rhRoot, page + '.md'), 'utf8')).includes('id="rh850-xmodem-update-measurements"'),
    'only the experiment chapter owns Xmodem timing');
  assert.ok(!(await readFile(join(rhRoot, page + '.md'), 'utf8')).includes('id="rh850-uart-update-measurements"'),
    'only the experiment chapter owns UART timing');
}
console.log('PASS exact accepted guide publication scope; no engineering-only role is included');
