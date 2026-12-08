"""Check reviewed MCU README pairs; write only a source-matched translation.

English remains README.md in the existing RL78/RH850 repositories. Translation
entries are reviewed documentation, not an automatic translation service.
"""
import argparse
from collections import Counter
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path, PurePosixPath
import re
from urllib.parse import unquote, urlsplit

from firmware_readme_model import units
from firmware_readme_scfg import check_scfg_transport
from firmware_boot_flows import check_readme_flow
from firmware_doc_policy import check_firmware_build_copy

DEFAULT_CATALOG = Path(__file__).resolve().parents[1] / "docs/i18n/firmware_readme_zh_tw.json"
NAV = "[繁體中文](README.zh-TW.md) | [English](README.md)"


def digest(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def facts(text):
    """Ignore list numbering, retaining literal code, URLs and numeric values."""
    text = re.sub(r"(?m)^\s*\d+\.\s+", "", text)
    literals = re.findall(r"`[^`\n]+`|https?://[^\s)]+", text)
    remainder = re.sub(r"`[^`\n]+`|https?://[^\s)]+", "", text)
    return Counter(literals), Counter(re.findall(r"0x[0-9A-Fa-f]+|\d{1,3}(?:,\d{3})+(?!\d)|\d+(?:\.\d+)*", remainder))


def diagram_edges(text):
    """Labels may be translated; node IDs, edge directions and shapes may not."""
    edges = []
    for line in text.splitlines():
        if "-->" in line:
            clean = re.sub(r"\[[^\]]*\]|\{[^}]*\}|\|[^|]*\|", "", line)
            edges.append(re.sub(r"\s+", "", clean))
    return edges


def check_text(text, label, nav=NAV):
    check_firmware_build_copy(text, label)
    if re.search(r"\?{3,}|\ufffd|[\x00-\x08\x0b\x0c\x0e-\x1f]|\)\s+\?\s+\[", text):
        raise ValueError(label + ": damaged text or control character")
    if nav not in text.split("\n\n", 2)[1:2]:
        raise ValueError(label + ": missing reciprocal language navigation after H1")
    if not text.startswith("# "):
        raise ValueError(label + ": missing H1")


def render_translation(source, catalog):
    translated = []
    for kind, block in units(source):
        if kind == "literal" and not block.startswith("```mermaid"):
            translated.append(block)
            continue
        if block not in catalog["entries"]:
            raise ValueError("Unreviewed English block: " + block[:100])
        target = catalog["entries"][block]
        if block.startswith("```mermaid"):
            if diagram_edges(block) != diagram_edges(target):
                raise ValueError("Translated diagram changes its flow")
            if not all(field in target for field in ("accTitle:", "accDescr:")):
                raise ValueError("Translated diagram lacks accessible description")
        elif facts(block) != facts(target):
            raise ValueError("Translation changes literal code, links or numbers: " + block[:100])
        translated.append(target)
    return "\n\n".join(translated) + "\n"


def check_local_links(root, text):
    for raw in re.findall(r"\]\(([^\s)]+)\)", text):
        url = urlsplit(raw)
        if url.scheme or url.netloc or not url.path:
            continue
        relative = PurePosixPath(unquote(url.path))
        if ".." in relative.parts or relative.is_absolute():
            raise ValueError("Nonlocal relative link: " + raw)
        at = root
        for part in relative.parts:
            names = {entry.name for entry in at.iterdir()} if at.is_dir() else set()
            if part not in names:
                raise ValueError("Missing or wrong-case local link: " + str(root / relative))
            at /= part
        if url.fragment and at.suffix.lower() == ".html":
            class AnchorCollector(HTMLParser):
                def __init__(self):
                    super().__init__()
                    self.ids = set()

                def handle_starttag(self, tag, attrs):
                    self.ids.update(value for key, value in attrs if key == "id")
            collector = AnchorCollector()
            collector.feed(at.read_text(encoding="utf-8-sig"))
            if unquote(url.fragment) not in collector.ids:
                raise ValueError("Missing local HTML anchor: " + raw)


def prepare(device_root, catalog, selected=None, check_current=True):
    if catalog.get("schema") != 1:
        raise ValueError("Unsupported catalog schema")
    selected = sorted(selected or catalog["projects"])
    prepared = []
    for name in selected:
        if name not in catalog["projects"] or Path(name).name != name:
            raise ValueError("Unknown project: " + name)
        root = device_root / name
        if root.resolve() != device_root.resolve() / name:
            raise ValueError("Redirected project directories are not accepted")
        spec = catalog["projects"][name]
        languages = spec.get("languages", catalog.get("languages", {"en": "README.md", "zh-TW": "README.zh-TW.md"}))
        source_file, target_file = languages["en"], languages["zh-TW"]
        if source_file == target_file or any(Path(file).name != file for file in languages.values()):
            raise ValueError("Invalid language filenames")
        nav = "[繁體中文](" + target_file + ") | [English](" + source_file + ")"
        for filename in (source_file, target_file):
            if (root / filename).is_symlink():
                raise ValueError("README symlinks are not accepted")
        source = (root / source_file).read_text(encoding="utf-8-sig")
        if digest(source) != spec["english_sha256"]:
            raise ValueError(name + ": English source changed; review both languages and the catalog")
        target = render_translation(source, catalog)
        if digest(target) != spec["chinese_sha256"]:
            raise ValueError(name + ": catalog output differs from reviewed translation")
        check_text(source, name + "/" + source_file, nav)
        check_text(target, name + "/" + target_file, nav)
        check_scfg_transport(name, source)
        check_scfg_transport(name, target)
        check_readme_flow(name, source)
        check_readme_flow(name, target)
        current_path = root / target_file
        current = current_path.read_text(encoding="utf-8-sig") if current_path.exists() else None
        if check_current and current != target:
            raise ValueError(name + ": Traditional Chinese entry missing or out of sync")
        # A missing counterpart is permitted only while preparing --write.
        for text in (source, target):
            check_local_links(root, text.replace("(" + target_file + ")", "(" + source_file + ")"))
        prepared.append((root, source_file, target_file, source, current, target))
    return prepared


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--device-root", type=Path, required=True)
    parser.add_argument("--catalog", type=Path, default=DEFAULT_CATALOG)
    parser.add_argument("--project", action="append")
    parser.add_argument("--write", action="store_true", help="write reviewed Chinese entries only")
    args = parser.parse_args()
    catalog = json.loads(args.catalog.read_text(encoding="utf-8"))
    prepared = prepare(args.device_root, catalog, args.project, not args.write)
    if args.write:
        # Validate the complete selection before changing any counterpart.
        for root, source_file, target_file, source, current, target in prepared:
            path = root / target_file
            if (root / source_file).read_text(encoding="utf-8-sig") != source:
                raise ValueError(str(root) + ": source changed during preparation")
            actual = path.read_text(encoding="utf-8-sig") if path.exists() else None
            if actual != current:
                raise ValueError(str(path) + ": concurrent edit")
            if actual != target:
                path.write_text(target, encoding="utf-8", newline="\n")
    print("PASS:", len(prepared), "reviewed English/Traditional Chinese README pairs")


if __name__ == "__main__":
    main()
