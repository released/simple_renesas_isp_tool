"""First-visit navigation, single content owners and precise legacy destinations."""
import json
import os
from pathlib import Path
import re
import unittest
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
WEB = Path(os.environ['FIRMWARE_WEB_ROOT']) if os.environ.get('FIRMWARE_WEB_ROOT') else None
BUSES = (('CAN', 'can-update', 'can-device'), ('CAN FD', 'can-fd', 'can-fd-device'),
         ('I2C', 'i2c', 'i2c-device'), ('UART', 'uart', 'uart-device'),
         ('Xmodem', 'xmodem', 'xmodem-device'))


@unittest.skipUnless(WEB, 'Set FIRMWARE_WEB_ROOT to the local Web workspace')
class GuideTopicOwnershipTests(unittest.TestCase):
    def read(self, site, page):
        return (WEB/site/(page+'.md')).read_text(encoding='utf-8-sig')

    def test_app_enter_mechanism_is_directly_reachable_for_each_platform(self):
        targets = {'RL78': 'architecture', 'RH850': 'architecture', 'RA6': 'app-development'}
        for platform, page in targets.items():
            site = 'slide_boot_loader_for_' + platform
            if platform != 'RA6':
                routes = json.loads((WEB/site/'guide-map.json').read_text(encoding='utf-8'))
                self.assertEqual(routes['aliases']['app-enter-boot'], {'page': page + '.html', 'anchor': 'app-enter-boot'})
            for suffix in ('', '.en'):
                home = self.read(site, 'index' + suffix)
                detail = self.read(site, page + suffix)
                self.assertIn(page + '.html', home)
                self.assertIn('#app-enter-boot)', home)
                self.assertEqual(detail.count('<a id="app-enter-boot"></a>'), 1)
                self.assertIn('ENTER', detail)
                self.assertIn('STOP', detail)
            for suffix in ('', '.en'):
                tool = self.read('slide_simple_renesas_isp_tool', 'index' + suffix)
                serial = self.read('slide_simple_renesas_isp_tool', 'serial-isp' + suffix)
                link = '../' + site + '/' + page + '.html#app-enter-boot'
                self.assertIn(link, tool)
                self.assertIn(link, serial)

    def test_all_three_entries_offer_each_interface_without_model_benchmarks(self):
        catalog = json.loads((ROOT/'scripts/guide_entry_catalog.json').read_text(encoding='utf-8'))
        sites = ['slide_simple_renesas_isp_tool'] + ['slide_boot_loader_for_' + row['id'] for row in catalog['platforms']]
        for site in sites:
            home = self.read(site, 'index')
            for label, operation, engineering in BUSES:
                page = operation if site.endswith('isp_tool') else engineering
                self.assertRegex(home, rf'\| {label} \|')
                self.assertIn(']('+page+'.html)', home)
            self.assertNotIn('## CAN 範例分類', home)
            self.assertNotIn('_MEASURED_BEGIN', home)
            self.assertLess(len(home.splitlines()), 70)

    def test_tool_owns_operation_and_engineering_owns_measurements(self):
        for bus, title in (('i2c', 'I2C'), ('uart', 'UART'), ('xmodem', 'Xmodem')):
            text = self.read('slide_simple_renesas_isp_tool', bus)
            self.assertEqual(text.count('\n# '+title+' 操作\n'), 1)
            self.assertNotIn('\n## '+title+' 操作\n', text)
            for platform in ('RL78', 'RH850'):
                self.assertIn(f'../slide_boot_loader_for_{platform}/{bus}-device.html)', text)
            self.assertNotRegex(text, r'\]\([^\n)]*#upgrade-')
        for page in (WEB/'slide_simple_renesas_isp_tool').glob('*.md'):
            if page.name in ('AGENTS.md', 'PUBLIC_CONTENT_GUIDELINES_zh-TW.md'):
                continue
            self.assertNotIn('_MEASURED_BEGIN', page.read_text(encoding='utf-8-sig'), page.name)
        owner = self.read('slide_boot_loader_for_RL78', 'experiments')
        self.assertLess(owner.index('id="experiment-i2c"'), owner.index('id="experiment-uart"'))
        self.assertLess(owner.index('id="experiment-uart"'), owner.index('id="experiment-xmodem"'))
        for anchor in ('f13-i2c', 'f13-uart', 'f13-xmodem', 'f24-i2c',
                       'f24-uart', 'f24-xmodem', 'g16-i2c', 'g16-uart', 'g16-xmodem',
                       'g22-i2c', 'g22-uart', 'g22-xmodem'):
            marker = f'id="{anchor}-update-measurements"'
            self.assertEqual(owner.count(marker), 1)
            for page in (WEB/'slide_boot_loader_for_RL78').glob('*.md'):
                if page.stem.removesuffix('.en') != 'experiments':
                    self.assertNotIn(marker, page.read_text(encoding='utf-8-sig'), page.name)

    def test_interface_entry_reaches_each_model_before_implementation_prose(self):
        profiles = json.loads((ROOT/'docs/data/device_upgrade_paths.json').read_text(encoding='utf-8-sig'))
        for profile in profiles:
            text = self.read('slide_boot_loader_for_'+profile['platform'], profile['page'])
            start = text.index(f'id="upgrade-{profile["key"]}"')
            self.assertLess(text.index(f'](#upgrade-{profile["key"]})'), start)
            self.assertIn(profile['part'], text[:start])
            self.assertIn('experiments.html#', text[:start])
        source = (ROOT/'docs/DEVICE_APP_UPGRADE_PATHS_zh-TW.md').read_text(encoding='utf-8-sig')
        self.assertNotIn('```mermaid', source)
        self.assertNotIn('#### Simple Renesas ISP Tool 操作步驟', source)
        self.assertIn('RAM 交接', source)

    def test_old_measurement_links_go_to_the_single_exact_owner(self):
        mapping = json.loads((WEB/'slide_simple_renesas_isp_tool/guide-map.json').read_text(encoding='utf-8'))['aliases']
        for model, bus in (('f13', 'i2c'), ('f24', 'uart'), ('g16', 'i2c')):
            anchor = model+'-'+bus+'-update-measurements'
            self.assertEqual(mapping[anchor], {'guide': 'slide_boot_loader_for_RL78',
                                               'page': 'experiments.html', 'anchor': anchor})
        for platform in ('RL78', 'RH850'):
            owner = self.read('slide_boot_loader_for_'+platform, 'experiments')
            app = self.read('slide_boot_loader_for_'+platform, 'app-development')
            self.assertIn('### App BIN 更新耗時參考', owner)
            self.assertNotIn('### App BIN 更新耗時參考', app)
        rh = self.read('slide_boot_loader_for_RH850', 'experiments')
        fd = self.read('slide_boot_loader_for_RH850', 'can-fd-device')
        self.assertIn('id="rh850-can-fd-update-measurements"', rh)
        self.assertIn('experiments.html#rh850-can-fd-update-measurements', fd)

    def test_shared_wire_has_one_owner_across_platforms(self):
        rl = self.read('slide_boot_loader_for_RL78', 'serial-protocol')
        rh = self.read('slide_boot_loader_for_RH850', 'serial-protocol')
        self.assertIn('| Frame byte |', rl)
        self.assertNotIn('| Frame byte |', rh)
        self.assertIn('/slide_boot_loader_for_RL78/serial-protocol.html#guide-serial-device-5', rh)
        for platform in ('RL78', 'RH850', 'RA6'):
            self.assertNotIn('| Frame byte |', self.read('slide_boot_loader_for_'+platform, 'serial-device'))
            self.assertIn('serial-protocol.html#guide-serial-device-5', self.read('slide_boot_loader_for_'+platform, 'serial-device'))

    def test_measured_interfaces_share_columns_and_each_row_has_two_evidence_links(self):
        header = '| App BIN | Bytes | CRC32 | 寫入（ms） | App 確認（ms） | 總耗時（ms） | 量測摘要 | 來源報告 |'
        for platform, count in (('RL78', 15), ('RH850', 5)):
            site = 'slide_boot_loader_for_'+platform
            text = self.read(site, 'experiments')
            tables = re.findall(re.escape(header)+r'\n\|[^\n]+\n((?:\|[^\n]+\n)+)', text)
            self.assertEqual(len(tables), count, platform)
            self.assertEqual(text.count('\n| App BIN | Bytes |'), count, platform)
            stems = set()
            for row in ''.join(tables).splitlines():
                _, size, crc, write, confirm, elapsed, summary, report = [
                    cell.strip() for cell in row.strip('|').split('|')]
                targets = []
                for cell, suffix in ((summary, '.html'), (report, '.json')):
                    target = urlsplit(re.fullmatch(r'\[[^\]]+\]\(([^)]+)\)', cell).group(1))
                    self.assertIn(target.netloc, ('', 'released.github.io'))
                    path = WEB/target.path.lstrip('/') if target.netloc else WEB/site/target.path
                    self.assertEqual(path.suffix, suffix)
                    self.assertTrue(path.is_file(), path)
                    targets.append(path)
                self.assertEqual(targets[0].with_suffix('.json'), targets[1])
                self.assertNotIn(targets[1], stems)
                stems.add(targets[1])
                record = json.loads(targets[1].read_text(encoding='utf-8-sig'))
                image = record.get('image', {})
                phases = record['phases_ms']
                values = (
                    (size, record.get('input_bytes', image.get('bytes'))),
                    (write, phases.get('transfer', phases.get('3/5 Write'))),
                    (confirm, phases.get('app_confirmation', phases.get('5/5 Confirm App'))),
                    (elapsed, record['elapsed_ms']),
                )
                self.assertEqual(crc, record.get('image_crc32', image.get('crc32')) or '—')
                for label, value in values:
                    self.assertEqual(label, '—' if value is None else f'{value:,}')
            if platform == 'RH850':
                i2c = [path for path in stems if path.stem.startswith('rh850_i2c_')]
                self.assertEqual(len(i2c), 5)
                for path in i2c:
                    record = json.loads(path.read_text(encoding='utf-8'))
                    self.assertEqual(record['installed_metadata_bytes_match'], 256)
                    self.assertRegex(record['source_report_sha256'], r'^[0-9A-F]{64}$')
                xmodem = [path for path in stems if path.stem.startswith('rh850_xmodem_')]
                self.assertEqual(len(xmodem), 5)
                for path in xmodem:
                    record = json.loads(path.read_text(encoding='utf-8'))
                    self.assertEqual(record['result'], 'PASS')
                    self.assertEqual(record['installed_metadata_bytes_match'], 256)
                    self.assertEqual(record['device_program']['last_confirmed'], 'app_confirmed')
                    self.assertEqual(record['bridge_rx_errors'], 0)
                    self.assertEqual(record['bridge_rx_drops'], 0)
                    self.assertEqual(record['host_counter_assessment'], 'UNAVAILABLE')
                self.assertEqual(text.count('id="rh850-xmodem-update-measurements"'), 1)
                for page in ('serial-device', 'uart-device', 'xmodem-device'):
                    self.assertNotIn('id="rh850-xmodem-update-measurements"', self.read(site, page))
                uart = [path for path in stems if path.stem.startswith('rh850_uart_')]
                self.assertEqual(len(uart), 5)
                for path in uart:
                    record = json.loads(path.read_text(encoding='utf-8'))
                    self.assertEqual(record['interface'], 'UART ISP')
                    self.assertEqual(record['result'], 'PASS')
                    self.assertEqual(record['installed_metadata_bytes_match'], 256)
                    self.assertEqual(record['bridge_rx_errors'], 0)
                    self.assertEqual(record['bridge_rx_drops'], 0)
                self.assertEqual(text.count('id="rh850-uart-update-measurements"'), 1)
                transfer = json.loads((WEB/site/'data/rh850_uart_transfer.json').read_text(encoding='utf-8'))
                self.assertEqual(transfer['transfer_test_rounds'], 6)
                self.assertEqual(transfer['trace_rx_tx_pairs'], 5)
                self.assertFalse(transfer['flash_commands'])

    def test_tool_shared_wiring_lists_g22_once(self):
        site = 'slide_simple_renesas_isp_tool'
        header = '| Device board | UART1 TX／RX | UART0 Log TX／RX | IICA0 SCL／SDA |'
        tool = self.read(site, 'serial-isp')
        self.assertEqual(tool.count(header), 1)
        wiring = tool.split('<a id="serial-wiring"></a>', 1)[1].split('### 工程與產物', 1)[0]
        self.assertIn('| G22，R7F102GGE2DFB | P00／P01 | P12／P11 | P60／P61 |', wiring)
        for page in ('i2c', 'uart', 'xmodem'):
            text = self.read(site, page)
            self.assertIn('serial-isp.html#serial-wiring', text)
            self.assertNotIn(header, text)

    def test_rh850_wiring_has_one_owner_and_visible_platform_entries(self):
        rh = 'slide_boot_loader_for_RH850'
        owner = self.read(rh, 'serial-device')
        source = (ROOT/'docs/RH850_ISP_DEVICE_DESIGN_zh-TW.md').read_text(encoding='utf-8-sig')
        block = source.split('<!-- RH850_SERIAL_WIRING_BEGIN -->', 1)[1].split(
            '<!-- RH850_SERIAL_WIRING_END -->', 1)[0].strip()
        self.assertIn(block, owner)
        for anchor in ('rh850-serial-wiring', 'rh850-uart-wiring',
                       'rh850-i2c-wiring', 'rh850-uart0-wiring'):
            self.assertEqual(owner.count(f'id="{anchor}"'), 1)
            for page in (WEB/rh).glob('*.md'):
                if page.stem.removesuffix('.en') not in ('serial-device', 'AGENTS', 'PUBLIC_CONTENT_GUIDELINES_zh-TW'):
                    self.assertNotIn(f'id="{anchor}"', page.read_text(encoding='utf-8-sig'))
        self.assertIn('| UART1 TX `P74` | RLIN31 RX `P0_4` |', owner)
        self.assertIn('| UART1 RX `P75` | RLIN31 TX `P0_5` |', owner)
        self.assertIn('| IICA0 SCL `P62` | RIIC1 SCL `P8_1` |', owner)
        self.assertIn('| IICA0 SDA `P63` | RIIC1 SDA `P8_0` |', owner)
        for site in ('slide_simple_renesas_isp_tool', 'slide_boot_loader_for_RL78', rh):
            home = self.read(site, 'index')
            self.assertLess(home.index('**接線速查：**'), home.index('id="'+(
                'tool-interfaces' if site.endswith('isp_tool') else 'boot-interfaces')+'"'))
            self.assertRegex(home, r'\]\([^\n)]*serial-device.html#rh850-(?:serial|uart)-wiring\)')
        for bus in ('i2c', 'uart', 'xmodem'):
            anchor = 'rh850-'+('i2c' if bus == 'i2c' else 'uart')+'-wiring'
            tool = self.read('slide_simple_renesas_isp_tool', bus)
            self.assertIn('../'+rh+'/serial-device.html#'+anchor, tool)
            device = self.read(rh, bus+'-device')
            self.assertIn('serial-device.html#'+anchor, device)
            self.assertIn('serial-device.html#rh850-uart0-wiring', device)
            first_topic = device.split('### 工程與接線', 1)[1].split('\n### ', 1)[0]
            self.assertNotIn('../slide_boot_loader_for_RL78/', first_topic)
        shared = self.read('slide_simple_renesas_isp_tool', 'serial-isp')
        wiring = shared.split('id="serial-wiring"', 1)[1].split('### 工程與產物', 1)[0]
        for anchor in ('rh850-uart-wiring', 'rh850-i2c-wiring', 'rh850-uart0-wiring'):
            self.assertIn('serial-device.html#'+anchor, wiring)


if __name__ == '__main__':
    unittest.main(verbosity=2)
