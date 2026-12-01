// Maintain the single public repository catalog from the accepted guide profiles.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {sampleRepositoryCatalog, publicUpgradeKeys} from './device_upgrade_content.mjs';

const root = resolve(process.argv[2]);
const profiles = JSON.parse(await readFile(join(root, 'docs/data/device_upgrade_paths.json'), 'utf8'));
assert.deepEqual(profiles.map(profile => profile.key).sort(), [...publicUpgradeKeys].sort(),
  'repository navigation never expands the accepted guide scope');
const path = join(root, 'docs/MULTIBUS_TOOL_GUIDE_zh-TW.md');
const source = (await readFile(path, 'utf8')).replace(/\r\n?/g, '\n');
const pattern = /<!-- SAMPLE_REPOSITORIES_BEGIN -->[^]*?<!-- SAMPLE_REPOSITORIES_END -->/g;
assert.equal([...source.matchAll(pattern)].length, 1, 'one canonical repository catalog');
const expected = source.replace(pattern, () => sampleRepositoryCatalog(profiles));
if (process.argv.includes('--check')) assert.equal(source, expected, 'repository catalog matches profiles');
else if (source !== expected) await writeFile(path, expected, 'utf8');
console.log('PASS: complete, single-owner MCU repository catalog.');
