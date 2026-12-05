"""Maintain Boot footprint text/data using the single linker-backed source."""
import argparse
import json
from pathlib import Path
import re

from boot_flash_usage import ROOT, load, model_row
from firmware_boot_flows import section


def projections(web=None):
    pending = {}
    source = ROOT / 'docs/DEVICE_APP_UPGRADE_PATHS_zh-TW.md'
    text = source.read_text(encoding='utf-8')
    for row in load()['rows']:
        if row['platform'] == 'RA6':
            continue
        marker = 'DEVICE_UPGRADE_' + row['key'].upper().replace('-', '_')
        pattern = re.compile('<!-- ' + marker + '_BEGIN -->(.*?)<!-- ' + marker + '_END -->', re.S)
        found = list(pattern.finditer(text))
        if len(found) != 1:
            raise ValueError('Missing or duplicate model source: ' + row['key'])
        body = re.sub(r'(?m)^\| Boot Flash 用量 \|.*\n', '', found[0][1])
        boot = re.compile(r'(?m)^\| Boot 工程 \|[^\n]+\n')
        if len(boot.findall(body)) != 1:
            raise ValueError('Missing model Boot project row: ' + row['key'])
        body = boot.sub(lambda match: match[0] + model_row(row['key']) + '\n', body)
        text = text[:found[0].start(1)] + body + text[found[0].end(1):]
    pending[source] = text
    for platform, filename in [('RL78', 'BOOTLOADER_ARCHITECTURE_zh-TW.md'), ('RH850', 'RH850_BOOTLOADER_ARCHITECTURE_zh-TW.md')]:
        path = ROOT / 'docs' / filename
        text = path.read_text(encoding='utf-8')
        pattern = re.compile(r'<!-- MODEL_BOOT_FLOWS_BEGIN -->.*?<!-- MODEL_BOOT_FLOWS_END -->', re.S)
        if len(pattern.findall(text)) != 1:
            raise ValueError('Missing architecture projection block: ' + filename)
        pending[path] = pattern.sub('<!-- MODEL_BOOT_FLOWS_BEGIN -->\n' + section(platform) + '<!-- MODEL_BOOT_FLOWS_END -->', text)
    if web:
        if web.name != 'released.github.io' or not (web / 'assets/app.js').is_file():
            raise ValueError('Select the consolidated website root')
        for platform in ('RL78', 'RH850', 'RA6'):
            folder = web / ('slide_boot_loader_for_' + platform)
            if not folder.is_dir():
                raise ValueError('Missing platform guide: ' + platform)
            data = dict(schema=1, units='bytes', platform=platform,
                        rows=[row for row in load()['rows'] if row['platform'] == platform])
            pending[folder / 'data/boot_flash_usage.json'] = json.dumps(data, indent=2, ensure_ascii=False) + '\n'
    return pending


def sync(web=None, check=False):
    pending = projections(web)
    for path, expected in pending.items():
        current = path.read_text(encoding='utf-8') if path.is_file() else None
        if check and current != expected:
            raise ValueError('Boot footprint projection differs: ' + str(path))
    if not check:
        for path, expected in pending.items():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(expected, encoding='utf-8')
    return len(pending)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--web-root', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    print('PASS', sync(args.web_root, args.check), 'Boot footprint source/data projections', '(read-only)' if args.check else '')
