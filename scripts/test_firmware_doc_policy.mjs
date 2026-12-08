// Counterexamples exercise public content, including collapsed and linked entries.
import assert from 'node:assert/strict';
import {verifyFirmwareBuildCopy} from './verify_guide_copy.mjs';
const invalid=[
  '```powershell\npowershell -NoProfile -File .\\build.ps1\n```',
  '.\\scripts\\build_f24_bridge.ps1 -Kind app',
  'python tools/build_firmware.py',
  'cmd /c build.bat',
  '[Optional command-line build](app-development.html#build)',
  '[CS+ 建置與選用命令列](app-development.html#build)',
  '<details><summary>Optional command-line build</summary>\n.\\build.ps1\n</details>',
  '[Build helper](build.ps1)',
  '- Optional build.ps1 runs from this project root.',
  'After generation, run Rebuild or the same build.ps1 entry.',
];
const valid=[
  'Open the `.mtpj` in CS+, select `DefaultBuild`, then **Build / Rebuild**.',
  '在 e² studio 匯入工程，選擇 Debug，再執行 Build Project。',
  'Pre-build: `prepare_f24_app_irq.ps1 -AppProject "."` runs automatically in CS+.',
  '| `tools/device_build.ps1` | Metadata generation and linked-image checks |',
  '```powershell\n.\\generate_test_bins.ps1\n```',
  '```sh\ngit clone https://github.com/released/example.git\n```',
  '<a id="rl78-command-build"></a>\n## CS+ build and artifact checks',
];
for(const text of invalid)assert.throws(()=>verifyFirmwareBuildCopy(text,'fixture'),/command-line build/);
for(const text of valid)verifyFirmwareBuildCopy(text,'fixture');
console.log(`PASS public firmware build copy: ${invalid.length} rejected, ${valid.length} legitimate IDE/configuration controls retained`);
