"""Initialize independent RA6M3 projects from the inspected local FSP baseline.

This explicit preparation entry never overwrites an existing project, builds,
programs a board, or creates a Git repository.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path
import shutil


PROJECTS = [
    (bus, role, "Sample_Project_RA6M3_" + suffix)
    for bus, transfer in (("UART", "UART_Transfer"),
                          ("Xmodem", "Xmodem_Transfer"),
                          ("I2C", "I2C_Slave_Transfer"))
    for role, suffix in (("Transfer", transfer),
                         ("Boot", "ISP_Boot_loader_" + bus),
                         ("App", "ISP_Boot_loader_" + bus + "_app"))
]


def unique_configuration_ids(target: Path) -> None:
    """CDT's cross-project configuration selection requires distinct IDs."""
    path = target / ".cproject"
    text = path.read_text(encoding="utf-8")
    numbers = set(re.findall(r"\.(\d{6,})(?!\d)", text))
    mapping = {value: str(int(hashlib.sha256((target.name + value).encode()).hexdigest()[:7], 16))
               for value in numbers}
    for item in [path, *target.glob("*.launch"), *target.glob(".settings/*")]:
        if item.is_file():
            content = item.read_text(encoding="utf-8")
            content = re.sub(r"\.(\d{6,})(?!\d)",
                             lambda match: "." + mapping.get(match[1], match[1]), content)
            item.write_text(content, encoding="utf-8")


def initialize(parent: Path, evidence: Path) -> None:
    source = parent / "Sample_Project_RA6M3_UART_printf"
    required = (".project", ".cproject", "configuration.xml", "src/custom_func.c",
                "src/misc_config.c", "src/retarget.c", "src/hal/device/ra6m3_board.c")
    if not all((source / name).is_file() for name in required):
        raise SystemExit("The verified local baseline is incomplete.")
    if any((parent / name).exists() for _, _, name in PROJECTS):
        raise SystemExit("A destination already exists; inspect it instead of overwriting.")
    manifest = {"baseline": str(source), "projects": [], "reference_hashes": {}}
    for name in required:
        manifest["reference_hashes"][name] = hashlib.sha256((source / name).read_bytes()).hexdigest()
    for bus, role, name in PROJECTS:
        target = parent / name
        target.mkdir()
        for item in source.iterdir():
            if item.name in ("Debug", "Release", "tmp", "docs", "MANUAL_CLEANUP.md",
                             "README.md", "README.en.md") or item.name.startswith(".e2"):
                continue
            destination = target / item.name.replace(source.name, name)
            if item.is_dir():
                shutil.copytree(item, destination)
            else:
                shutil.copy2(item, destination)
        for item in (target / ".project", target / ".cproject",
                     *target.glob("*.launch"), target / ".clangd"):
            if item.is_file():
                item.write_text(item.read_text(encoding="utf-8").replace(source.name, name), encoding="utf-8")
        unique_configuration_ids(target)
        (target / "docs/internal").mkdir(parents=True)
        (target / "docs/internal/PROJECT_SETUP.md").write_text(
            "# Local project setup\n\n"
            f"- Baseline: {source.name}; reference hashes are in the Tool engineering record.\n"
            f"- Interface: {bus}; role: {role}.\n"
            "- FSP 6.7.0 / LLVM22.1.0 / C11 / e2 studio / onboard J-Link SWD.\n"
            "- Preparation is in progress. No board or publication acceptance.\n"
            "- Existing baseline outputs and denied-cleanup paths were not copied.\n",
            encoding="utf-8")
        manifest["projects"].append({"name": name, "bus": bus, "role": role, "path": str(target)})
    evidence.mkdir(parents=True, exist_ok=True)
    (evidence / "initialization.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Initialized {len(PROJECTS)} independent projects from {source.name}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parent", required=True, type=Path)
    parser.add_argument("--evidence", required=True, type=Path)
    args = parser.parse_args()
    initialize(args.parent.resolve(), args.evidence.resolve())
