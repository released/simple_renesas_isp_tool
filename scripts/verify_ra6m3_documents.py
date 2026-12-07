"""Read-only local RA guide links/hashes and template formatter parity audit."""
import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import unquote

from prepare_ra6m3_samples import PROJECTS


class Html(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.links = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.add(attrs["id"])
        if tag == "a" and "href" in attrs:
            self.links.append(attrs["href"])


def verify(parent, case):
    exports = {entry["name"]: entry for entry in json.loads((case / "guide_exports.json").read_text())}
    reference = parent / "Sample_Project_RH850_S1_UART_printf"
    retarget = ["retarget.c", "retarget.h", "retarget_full.inc", "retarget_config.h"]
    records = []
    for _, _, name in PROJECTS:
        root = parent / name
        for file in retarget:
            assert (root / "src" / file).read_bytes() == (reference / file).read_bytes(), (name, file)
        for suffix, key in [("md", "markdownSha256"), ("html", "htmlSha256"), ("pdf", "pdfSha256")]:
            actual = hashlib.sha256((root / "docs" / ("PROJECT_GUIDE." + suffix)).read_bytes()).hexdigest()
            assert actual == exports[name][key], (name, suffix)
        html = Html()
        html.feed((root / "docs/PROJECT_GUIDE.html").read_text(encoding="utf-8"))
        for link in html.links:
            link = unquote(link)
            if link.startswith("#"):
                assert link[1:] in html.ids, (name, link)
            elif not re.match(r"[a-zA-Z]+:", link):
                assert (root / "docs" / link.split("#")[0]).exists(), (name, link)
        for file in ["README.md", "README.en.md"]:
            for link in re.findall(r"\]\(([^)]+)\)", (root / file).read_text(encoding="utf-8")):
                link = unquote(link)
                if re.match(r"[a-zA-Z]+:", link):
                    continue
                path, _, anchor = link.partition("#")
                assert (root / path).exists(), (name, link)
                if path.endswith(".html") and anchor:
                    assert anchor in html.ids, (name, link)
        records.append({"name": name, "retarget": "Four reference files byte-identical",
                        "guide_hashes": "PASS", "local_links": "PASS"})
    for file in retarget:
        assert (parent / "Sample_Project_RA6M3_UART_printf/src" / file).read_bytes() == (reference / file).read_bytes()
    (case / "final_source_document_audit.json").write_text(
        json.dumps({"outcome": "PASS", "projects": records, "physical": "NOT RUN"}, indent=2), encoding="utf-8")
    print("PASS all ten full retarget mirrors; nine guide hash/link/anchor audits")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parent", required=True, type=Path)
    parser.add_argument("--case", required=True, type=Path)
    args = parser.parse_args()
    verify(args.parent.resolve(), args.case.resolve())
