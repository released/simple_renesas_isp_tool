"""Focused regression checks for incomplete/corrupted MCU README pairs."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from sync_firmware_readmes import NAV, check_local_links, check_text, digest, prepare, render_translation
from firmware_readme_scfg import check_scfg_transport, scfg_paragraph
from firmware_boot_flows import check_readme_flow, profiles, readme_entry
from firmware_doc_policy import check_firmware_build_copy


class ReadmeTests(unittest.TestCase):
    def test_public_build_workflow_is_ide_only(self):
        for text in ('powershell -File .\\build.ps1', '[Build](build.ps1)',
                     '<summary>Optional command-line build</summary>',
                     '- 下列命令列建置為選用入口。',
                     'After generation, run Rebuild or the same build.ps1 entry.'):
            with self.subTest(text=text), self.assertRaisesRegex(ValueError, 'command-line build'):
                check_firmware_build_copy(text, 'fixture')
        for text in ('Open `.mtpj` in CS+, then **Rebuild**.',
                     'Pre-build runs `prepare_f24_app_irq.ps1 -AppProject "."` automatically.',
                     '| `tools/device_build.ps1` | Image checks |',
                     '.\\generate_test_bins.ps1'):
            check_firmware_build_copy(text, 'fixture')

    def test_model_specific_flow_links(self):
        for row in profiles():
            for name in (row["boot"], row["app"], row["transfer"]):
                for english in (False, True):
                    text = readme_entry(name, english)
                    check_readme_flow(name, text)
                    with self.assertRaisesRegex(ValueError, "flow link"):
                        check_readme_flow(name, text.replace("#boot-flow-", "#wrong-model-"))
                    with self.assertRaisesRegex(ValueError, "flow link"):
                        check_readme_flow(name, text + text)

    def test_transport_copy_uses_selected_interface(self):
        for family, transport, channel in (("F24", "I2C", "IICA0"), ("G16", "I2C", "IICA0"),
                                           ("G22", "I2C", "IICA0"), ("G16", "UART", "UART1"), ("G22", "UART", "UART1")):
            for role in ("Transfer", "Boot", "App"):
                name = "RL78_" + family + "_" + transport + "_" + role
                for language in ("en", "zh-TW"):
                    text = scfg_paragraph(name, language)
                    self.assertIn(channel, text)
                    self.assertIn("UART0", text)
                    self.assertNotIn("Xmodem", text)
                    check_scfg_transport(name, "## Smart Configurator\n\n" + text)
                with self.assertRaisesRegex(ValueError, "wrong transport"):
                    check_scfg_transport(name, "## Smart Configurator\n\nXmodem uses UART peripherals.\n")
                wrong = "UART1" if transport == "I2C" else "IICA0"
                with self.assertRaisesRegex(ValueError, "wrong data peripheral"):
                    check_scfg_transport(name, "## Smart Configurator\n\nUpdates use " + wrong + ".\n")
        valid = "RL78_G22_Xmodem_Transfer"
        self.assertIn("Xmodem uses UART1", scfg_paragraph(valid, "en"))
        check_scfg_transport(valid, "## Smart Configurator\n\nXmodem uses UART peripherals.\n")

    def test_literal_values_must_match(self):
        with self.assertRaisesRegex(ValueError, "literal code, links or numbers"):
            render_translation("Size 55296 bytes.\n", {"entries": {"Size 55296 bytes.": "大小 56320 bytes。"}})

    def test_source_code_stays_literal(self):
        text = '```c\ntiny_printf("count=%lu\\r\\n", count);\n```\n'
        self.assertEqual(render_translation(text, {"entries": {}}), text)

    def test_unknown_prose_is_not_summarized(self):
        with self.assertRaisesRegex(ValueError, "Unreviewed English block"):
            render_translation("New operating condition.\n", {"entries": {}})

    def test_encoding_damage_is_rejected(self):
        for broken in ("????", "\ufffd", ".\x08uild.ps1", "[x](a) ? [y](b)"):
            with self.subTest(broken=repr(broken)), self.assertRaises(ValueError):
                check_text("# Example\n\n" + NAV + "\n\n" + broken, "fixture")

    def test_language_navigation_is_required(self):
        with self.assertRaisesRegex(ValueError, "navigation"):
            check_text("# Example\n\nTranslated prose.", "fixture")

    def test_numbered_steps_do_not_change_hardware_numbers(self):
        en = "Use 115200,8-N-1; size 55,296 bytes."
        zh = "1. 使用 115200、8-N-1，大小 55,296 bytes。"
        self.assertEqual(render_translation(en, {"entries": {en: zh}}), zh + "\n")

    def test_changed_diagram_branch_is_rejected(self):
        en = "```mermaid\nflowchart TD\naccTitle: Flow\naccDescr: A to B\nA[Start] --> B[End]\n```"
        zh = en.replace("B[End]", "C[結束]")
        with self.assertRaisesRegex(ValueError, "changes its flow"):
            render_translation(en, {"entries": {en: zh}})

    def test_whole_selection_is_checked_before_write(self):
        with tempfile.TemporaryDirectory(prefix="readme-", dir=WORK) as temporary:
            root = Path(temporary).resolve()
            self.assertTrue(root.is_relative_to(WORK))
            en = "# Example\n\n" + NAV + "\n\nSize 256 bytes.\n"
            zh = en.replace("Size 256 bytes.", "大小 256 bytes。")
            catalog = {"schema": 1, "projects": {}, "entries": {
                "# Example": "# Example", NAV: NAV, "Size 256 bytes.": "大小 256 bytes。"}}
            for name in ("A", "B"):
                project = root / name
                project.mkdir()
                (project / "README.md").write_text(en, encoding="utf-8")
                catalog["projects"][name] = {"english_sha256": digest(en), "chinese_sha256": digest(zh)}
            self.assertEqual(len(prepare(root, catalog, check_current=False)), 2)
            (root / "B/README.md").write_text(en + "Changed\n", encoding="utf-8")
            path = root / "catalog.json"
            path.write_text(json.dumps(catalog), encoding="utf-8")
            result = subprocess.run([sys.executable, "-B", str(Path(__file__).with_name("sync_firmware_readmes.py")),
                                     "--device-root", str(root), "--catalog", str(path), "--write"], capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse((root / "A/README.zh-TW.md").exists())
            with self.assertRaisesRegex(ValueError, "wrong-case"):
                check_local_links(root / "A", "[English](readme.md)")

    def test_existing_language_filenames_are_preserved(self):
        with tempfile.TemporaryDirectory(prefix="readme-language-", dir=WORK) as temporary:
            root = Path(temporary).resolve()
            project = root / "RA"
            project.mkdir()
            nav = NAV.replace("(README.md)", "(README.en.md)").replace("(README.zh-TW.md)", "(README.md)")
            en = "# Example\n\n" + nav + "\n\nSize 256 bytes.\n"
            zh = en.replace("Size 256 bytes.", "大小 256 bytes。")
            (project / "README.en.md").write_text(en, encoding="utf-8")
            (project / "README.md").write_text(zh, encoding="utf-8")
            (project / "guide.html").write_text('<h2 id="wiring">Wiring</h2>', encoding="utf-8")
            catalog = {"schema": 1, "projects": {"RA": {
                "languages": {"en": "README.en.md", "zh-TW": "README.md"},
                "english_sha256": digest(en), "chinese_sha256": digest(zh)}},
                "entries": {"# Example": "# Example", nav: nav, "Size 256 bytes.": "大小 256 bytes。"}}
            row = prepare(root, catalog)[0]
            self.assertEqual(row[1:3], ("README.en.md", "README.md"))
            check_local_links(project, "[Wiring](guide.html#wiring)")
            with self.assertRaisesRegex(ValueError, "HTML anchor"):
                check_local_links(project, "[Wiring](guide.html#missing)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workspace", type=Path, required=True)
    args = parser.parse_args()
    WORK = args.workspace.resolve(strict=True)
    unittest.main(argv=[sys.argv[0]])
