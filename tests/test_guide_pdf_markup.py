"""Verify authored breaks without interpreting arbitrary HTML or code as markup."""
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('guide_pdf', Path(__file__).parents[1] / 'scripts/generate_f13_guide_pdf.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class GuidePdfMarkupTests(unittest.TestCase):
    def test_authored_breaks(self):
        self.assertEqual(module.inline_markup('前段<br>後段<br />結尾'), '前段<br/>後段<br/>結尾')

    def test_code_and_html_remain_literal(self):
        self.assertEqual(module.inline_markup('`<br>`'), '<font name="GuideMono">&lt;br&gt;</font>')
        self.assertEqual(module.inline_markup('<script>x</script>'), '&lt;script&gt;x&lt;/script&gt;')

    def test_existing_link_and_numeric_text(self):
        self.assertEqual(module.inline_markup('[設定](https://example.test/a#b)<br>0x2000 / 55,296 bytes'),
                         '<link href="https://example.test/a#b" color="#175A9C"><u>設定</u></link><br/>0x2000 / 55,296 bytes')

if __name__ == '__main__':
    unittest.main()
