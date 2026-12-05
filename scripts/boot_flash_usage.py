"""Collect linker-backed Boot Flash footprints and render their guide projections."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import struct

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'docs/data/boot_flash_usage.json'


def profiles():
    rows = json.loads((ROOT / 'docs/data/device_upgrade_paths.json').read_text(encoding='utf-8'))
    for bus in ('I2C', 'UART', 'Xmodem'):
        rows.append(dict(key='ra6m3-' + bus.lower(), platform='RA6', model='RA6M3', bus=bus,
                         boot='Sample_Project_RA6M3_ISP_Boot_loader_' + bus))
    return rows


def map_sections(text, limit):
    part = re.search(r'\*\*\* Mapping List \*\*\*(.*?)\*\*\* Total Section Size \*\*\*', text, re.S)
    if not part:
        raise ValueError('Missing linker mapping list')
    sections = []
    for match in re.finditer(r'(?m)^(\S+)\s*\n +([0-9a-fA-F]{8}) +([0-9a-fA-F]{8}) +([0-9a-fA-F]+) +\d+', part[1]):
        name, start, end, size = match.groups()
        start, end, size = int(start, 16), int(end, 16), int(size, 16)
        if size and start < limit:
            if size != end - start + 1 or end >= limit:
                raise ValueError('Invalid Boot section: ' + name)
            sections.append((start, size))
    return sections


def elf_sections(data, limit):
    if len(data) < 52:
        raise ValueError('Truncated ELF header')
    header = struct.unpack_from('<16sHHIIIIIHHHHHH', data)
    if header[0][:7] != b'\x7fELF\x01\x01\x01' or header[2] != 40:
        raise ValueError('Expected little-endian ELF32 Arm')
    if header[9] < 32 or header[11] < 40 or header[5] + header[9] * header[10] > len(data) or header[6] + header[11] * header[12] > len(data):
        raise ValueError('Truncated ELF tables')
    segments = [struct.unpack_from('<8I', data, header[5] + at * header[9]) for at in range(header[10])]
    sections = []
    for at in range(header[12]):
        section = struct.unpack_from('<10I', data, header[6] + at * header[11])
        if section[1] in (0, 8) or not section[2] & 2 or not section[5]:
            continue
        if section[4] + section[5] > len(data):
            raise ValueError('Truncated initialized section')
        segment = next((row for row in segments if row[0] == 1 and row[1] <= section[4] and
                        section[4] + section[5] <= row[1] + row[4]), None)
        if segment is None:
            raise ValueError('Initialized section lacks a load segment')
        address = segment[3] + section[4] - segment[1]
        if address < limit:
            if address + section[5] > limit:
                raise ValueError('Initialized section crosses Boot boundary')
            sections.append((address, section[5]))
    return sections


def summarize(sections, limit):
    if not sections:
        raise ValueError('No Boot Flash load sections')
    sections = sorted(sections)
    for left, right in zip(sections, sections[1:]):
        if left[0] + left[1] > right[0]:
            raise ValueError('Overlapping Boot sections')
    span = max(address + size for address, size in sections)
    total = sum(size for address, size in sections)
    if not 0 < total <= span <= limit:
        raise ValueError('Invalid Boot Flash accounting')
    return dict(load_section_bytes=total, occupied_address_span_bytes=span,
                contiguous_tail_free_bytes=limit - span)


def collect(device_root):
    rows = []
    for profile in profiles():
        project = device_root / profile['boot']
        limit = 8192 if profile['platform'] == 'RL78' else 65536
        configuration = 'Debug' if profile['platform'] == 'RA6' else 'DefaultBuild'
        source = project / configuration / (project.name + ('.elf' if configuration == 'Debug' else '.map'))
        if not source.is_file():
            raise ValueError('Missing current build source: ' + str(source))
        sections = elf_sections(source.read_bytes(), limit) if configuration == 'Debug' else map_sections(source.read_text(encoding='utf-8', errors='replace'), limit)
        candidates = [project / 'DefaultBuild/boot0000_1FFF.hex', project / 'DefaultBuild/boot0000_FFFF.hex',
                      project / configuration / (project.name + '.hex')]
        image = next((path for path in candidates if path.is_file()), None)
        if image is None:
            raise ValueError('Missing Boot programmer image: ' + str(project))
        rows.append(dict(key=profile['key'], platform=profile['platform'], model=profile['model'],
                         interface=profile['bus'], project=project.name, reserved_bytes=limit,
                         **summarize(sections, limit),
                         source=dict(configuration=configuration, artifact=source.relative_to(project).as_posix(),
                                     sha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                                     programmer_image=image.relative_to(project).as_posix(),
                                     programmer_image_sha256=hashlib.sha256(image.read_bytes()).hexdigest())))
    return validate(dict(schema=1, units='bytes', rows=rows))


def validate(data):
    if data.get('schema') != 1 or data.get('units') != 'bytes':
        raise ValueError('Unsupported Boot footprint schema')
    expected = {row['key']: row for row in profiles()}
    rows = data.get('rows', [])
    if len(rows) != len(expected) or {row['key'] for row in rows} != set(expected):
        raise ValueError('Incomplete or duplicated model/interface footprint matrix')
    for row in rows:
        profile = expected[row['key']]
        if row['project'] != profile['boot'] or row['platform'] != profile['platform'] or row['model'] != profile['model'] or row['interface'] != profile['bus']:
            raise ValueError('Footprint project/platform mismatch')
        limit = 8192 if row['platform'] == 'RL78' else 65536
        values = [row[name] for name in ('reserved_bytes', 'load_section_bytes', 'occupied_address_span_bytes', 'contiguous_tail_free_bytes')]
        if any(type(value) is not int for value in values) or not 0 < values[1] <= values[2] <= limit or values[0] != limit or values[3] != limit - values[2]:
            raise ValueError('Invalid footprint values: ' + row['key'])
        for name in ('artifact', 'programmer_image'):
            path = row['source'][name]
            if Path(path).is_absolute() or ':' in path or '\\' in path or '..' in path.split('/'):
                raise ValueError('Nonportable footprint source')
        for name in ('sha256', 'programmer_image_sha256'):
            if not re.fullmatch('[0-9a-f]{64}', row['source'][name]):
                raise ValueError('Missing build-source identity')
    return data


def load():
    return validate(json.loads(DATA.read_text(encoding='utf-8')))


def model_row(key, english=False):
    row = next(row for row in load()['rows'] if row['key'] == key)
    total, span, reserve, tail = (f"`{row[name]:,}`" for name in ('load_section_bytes', 'occupied_address_span_bytes', 'reserved_bytes', 'contiguous_tail_free_bytes'))
    if english:
        return f'| Boot Flash usage | Allocated sections: {total} bytes<br>Address span: {span} / {reserve} bytes<br>Contiguous tail: {tail} bytes<br>[Calculation basis](architecture.html#boot-flash-usage) |'
    return f'| Boot Flash 用量 | 區段合計：{total} bytes<br>位址占用：{span}／{reserve} bytes<br>尾端連續餘裕：{tail} bytes<br>[計算方式](architecture.html#boot-flash-usage) |'


def section(platform, english=False):
    lines = ['<a id="boot-flash-usage"></a>', '', '## ' + ('Boot Flash usage' if english else 'Boot Flash 保留與實際用量'), '',
             ('- Figures come from each project\'s DefaultBuild linker map or Debug ELF load sections.\n- Address span includes gaps and alignment from Boot start to its final used address.\n- Contiguous tail is reserved space minus address span.\n- Flash initializers for RAM execution are included. BSS and monitor/option regions outside Boot are excluded.\n- HEX text length and partition-filling bytes do not represent code usage.\n- Compiler and build options can change these figures. Existing project budget guards still apply.' if english else
              '- 數值取自各工程的 DefaultBuild linker map 或 Debug ELF 載入區段。\n- 位址占用從 Boot 起點計至最後使用位址，包含間隙與對齊。\n- 尾端連續餘裕為保留空間減去位址占用。\n- RAM 執行程式的 Flash 初始化資料計入用量，BSS 與 Boot 外的 monitor／option 區域不計入。\n- HEX 文字檔長度與補滿分區的填充 bytes 不代表程式用量。\n- 編譯器與建置選項會影響數值，原有工程的容量保護條件仍適用。'), '',
             ('Unit: bytes. [Build-source identities](data/boot_flash_usage.json).' if english else '單位：bytes。[建置來源識別](data/boot_flash_usage.json)。'), '',
             ('| Model / interface | Boot reserve | Allocated sections | Address span | Contiguous tail |' if english else '| 型號／介面 | Boot 保留 | 區段合計 | 位址占用 | 尾端連續餘裕 |'),
             '| --- | ---: | ---: | ---: | ---: |']
    for row in load()['rows']:
        if row['platform'] == platform:
            values = [f"`{row[name]:,}`" for name in ('reserved_bytes', 'load_section_bytes', 'occupied_address_span_bytes', 'contiguous_tail_free_bytes')]
            lines.append('| ' + row['model'] + ' / ' + row['interface'] + ' | ' + ' | '.join(values) + ' |')
    return '\n'.join(lines) + '\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--device-root', type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    if args.device_root:
        result = collect(args.device_root)
        text = json.dumps(result, indent=2, ensure_ascii=False) + '\n'
        if args.write:
            DATA.write_text(text, encoding='utf-8')
        else:
            print(text)
    elif args.write:
        parser.error('--write requires --device-root')
    else:
        print('PASS', len(load()['rows']), 'complete linker-backed Boot footprint profiles')
