import copy
from pathlib import Path
import re
import struct
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from boot_flash_usage import elf_sections, load, map_sections, model_row, section, summarize, validate
from sync_boot_flash_usage import projections


class BootFlashUsageTests(unittest.TestCase):
    def test_complete_actual_matrix(self):
        data = load()
        self.assertEqual(len(data['rows']), 23)
        self.assertEqual([sum(row['platform'] == platform for row in data['rows']) for platform in ('RL78', 'RH850', 'RA6')], [15, 5, 3])
        self.assertTrue(all(row['contiguous_tail_free_bytes'] >= 512 for row in data['rows']))

    def test_map_range_and_gaps(self):
        text = '''*** Mapping List ***
SECTION START END SIZE ALIGN
.vect
 00000000 0000000f 10 1
.text
 00000100 00000103 4 1
.monitor2
 000f0000 000f00ff 100 1
*** Total Section Size ***'''
        values = summarize(map_sections(text, 8192), 8192)
        self.assertEqual(values, dict(load_section_bytes=20, occupied_address_span_bytes=260, contiguous_tail_free_bytes=7932))
        with self.assertRaises(ValueError):
            map_sections(text.replace('00000103', '00002000'), 8192)
        with self.assertRaises(ValueError):
            summarize([(0, 10), (5, 12)], 8192)
        with self.assertRaises(ValueError):
            map_sections('', 8192)

    def test_elf_ram_initializer_uses_flash_load_address(self):
        data = bytearray(0x220)
        ident = b'\x7fELF\x01\x01\x01' + bytes(9)
        struct.pack_into('<16sHHIIIIIHHHHHH', data, 0, ident, 2, 40, 1, 0, 52, 0x180, 0, 52, 32, 2, 40, 4, 0)
        struct.pack_into('<8I', data, 52, 1, 0x100, 0, 0, 0x40, 0x40, 5, 4)
        struct.pack_into('<8I', data, 84, 1, 0x140, 0x1FFE0000, 0x400, 0x20, 0x120, 6, 4)
        struct.pack_into('<10I', data, 0x180 + 40, 0, 1, 6, 0, 0x100, 0x40, 0, 0, 4, 0)
        struct.pack_into('<10I', data, 0x180 + 80, 0, 1, 3, 0x1FFE0000, 0x140, 0x20, 0, 0, 4, 0)
        struct.pack_into('<10I', data, 0x180 + 120, 0, 8, 3, 0x1FFE0020, 0x160, 0x100, 0, 0, 4, 0)
        self.assertEqual(elf_sections(data, 8192), [(0, 64), (1024, 32)])
        self.assertEqual(summarize(elf_sections(data, 8192), 8192)['occupied_address_span_bytes'], 1056)
        with self.assertRaises(ValueError):
            elf_sections(data[:30], 8192)
        data[5] = 2
        with self.assertRaises(ValueError):
            elf_sections(data, 8192)

    def test_invalid_matrix_and_metadata(self):
        for mutate in (lambda rows: rows.pop(), lambda rows: rows.append(copy.deepcopy(rows[0])),
                       lambda rows: rows[0].update(contiguous_tail_free_bytes=0),
                       lambda rows: rows[0].update(reserved_bytes=True),
                       lambda rows: rows[0].update(model='wrong model'),
                       lambda rows: rows[0]['source'].update(artifact='../private.map')):
            data = copy.deepcopy(load())
            mutate(data['rows'])
            with self.assertRaises(ValueError):
                validate(data)

    def test_language_numbers_and_real_breaks(self):
        for row in load()['rows']:
            zh, en = model_row(row['key']), model_row(row['key'], True)
            self.assertEqual(re.findall(r'`([\d,]+)`', zh), re.findall(r'`([\d,]+)`', en))
            self.assertEqual(zh.count('<br>'), 3)
            self.assertEqual(en.count('<br>'), 3)
        for platform, count in [('RL78', 15), ('RH850', 5), ('RA6', 3)]:
            self.assertEqual(sum(line.startswith('| ') for line in section(platform).splitlines()), count + 2)

    def test_idempotent_canonical_projections(self):
        for path, expected in projections().items():
            self.assertEqual(path.read_text(encoding='utf-8'), expected)


if __name__ == '__main__':
    unittest.main()
