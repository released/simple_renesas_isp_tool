import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sampleRepositoryCatalog, deviceUpgradeContent, publicUpgradeKeys, ra6I2cPublicRepositories, ra6UartPublicRepositories, ra6XmodemPublicRepositories} from '../scripts/device_upgrade_content.mjs';

const tool = resolve(fileURLToPath(new URL('../', import.meta.url)));
const profiles = JSON.parse(await readFile(join(tool, 'docs/data/device_upgrade_paths.json'), 'utf8'));
assert.deepEqual(profiles.map(row => row.key).sort(), [...publicUpgradeKeys].sort());
const catalog = sampleRepositoryCatalog(profiles);
const expected = profiles.filter(row => row.github_published).flatMap(row =>
  ['transfer', 'boot', 'app'].map(role => 'https://github.com/released/' + row[role])).concat(
  Object.values(ra6I2cPublicRepositories).concat(Object.values(ra6UartPublicRepositories),Object.values(ra6XmodemPublicRepositories)).map(name => 'https://github.com/released/' + name));
const actual = [...catalog.matchAll(/\]\((https:\/\/github\.com\/released\/[^)]+)\)/g)].map(match => match[1]);
assert.equal(expected.length, 69, '60 legacy and nine independently published RA6 role repositories');
assert.equal(Object.keys(ra6I2cPublicRepositories).length,3,'I2C Transfer/Boot/App are independent repositories');
for(const bus of ['i2c','uart','xmodem'])assert.ok(catalog.includes('#sample-repositories-ra6')&&catalog.includes('#upgrade-ra6m3-'+bus),'RA6 catalog and engineering routes');
assert.deepEqual(actual.sort(), expected.sort(), 'each published role has exactly one direct repository link');
assert.equal(new Set(actual).size, actual.length, 'no duplicate repository rows');
for (const row of profiles) {
  assert.equal(catalog.split('#upgrade-' + row.key + ')').length - 1, 1, 'all 20 configurations have a direct engineering route');
  if (!row.github_published) {
    for (const role of ['transfer', 'boot', 'app']) assert.ok(!catalog.includes('github.com/released/' + row[role]), 'unavailable repositories never become 404 links');
  }
}
assert.equal(profiles.filter(row => !row.github_published).length, 0, 'all current guide profiles have public repositories');
const withheld = structuredClone(profiles);
withheld[0].github_published = false;
const withheldCatalog = sampleRepositoryCatalog(withheld);
for (const role of ['transfer', 'boot', 'app']) {
  assert.ok(!withheldCatalog.includes('github.com/released/' + withheld[0][role]), 'unpublished-role guard remains active');
}
for (const mutate of [row => delete row.transfer, row => delete row.github_published,
  row => row.boot = row.app, row => row.transfer = '../wrong']) {
  const invalid = structuredClone(profiles);
  mutate(invalid[0]);
  assert.throws(() => sampleRepositoryCatalog(invalid), 'missing/ambiguous role data must stop synchronization');
}
const source = await readFile(join(tool, 'docs/MULTIBUS_TOOL_GUIDE_zh-TW.md'), 'utf8');
assert.ok(source.replace(/\r\n?/g, '\n').includes(catalog), 'canonical publication block is current');
const content = await deviceUpgradeContent(tool);
for (const platform of ['RL78', 'RH850']) {
  assert.ok(content.index(platform).includes('downloads.html#sample-repositories-' + platform.toLowerCase()), 'platform index links the single catalog owner');
}
if (process.argv[2]) {
  const web = resolve(process.argv[2]);
  const published = await readFile(join(web, 'slide_simple_renesas_isp_tool/downloads.md'), 'utf8');
  assert.ok(published.replace(/\r\n?/g, '\n').includes(catalog), 'web catalog matches canonical source');
  for (const platform of ['RL78', 'RH850']) {
    const index = await readFile(join(web, 'slide_boot_loader_for_' + platform + '/examples.md'), 'utf8');
    assert.ok(index.includes('downloads.html#sample-repositories-' + platform.toLowerCase()));
    assert.ok(!index.includes('SAMPLE_REPOSITORIES_BEGIN'), 'engineering index does not duplicate the repository catalog');
  }
}
console.log('PASS: 20 legacy model/interface paths,69 public roles including RA6 I2C/UART/Xmodem, unavailable-link and invalid-data guards, single-owner navigation.');
