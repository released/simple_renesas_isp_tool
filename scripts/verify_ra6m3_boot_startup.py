"""Read-only audit of the actual pre-runtime RAM bootstrap and Flash image."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
import subprocess

from verify_ra6m3_targets import Elf, ihex, irq_closure


def monitor_handoff(functions):
    """Track constant halfword MMIO writes in the actual linked handoff.

    This is a bounded straight-line inventory, not a CPU/peripheral simulator.
    Unknown register values stay unknown; calls invalidate caller-saved values.
    """
    known = {}
    writes = []
    launch = functions["Ra6m3LaunchApp"]
    for line in launch:
        if "<JumpToReset>" in line:
            break
        move = re.search(r"\b(movw|movt|movs|mov(?:\.w)?)\s+(r\d+), #(-?0x[0-9a-f]+|\d+)", line)
        if move:
            op, register, literal = move.groups()
            value = int(literal, 0)
            if op == "movt":
                if register in known:
                    known[register] = (known[register] & 0xFFFF) | (value << 16)
            else:
                known[register] = value
            continue
        store = re.search(r"\bstrh(?:\.w)?\s+(r\d+), \[(r\d+)(?:, #(-?0x[0-9a-f]+|\d+))?\]", line)
        if store:
            value, base, offset = store.groups()
            if value in known and base in known:
                address = known[base] + int(offset or "0", 0)
                if 0x40000D00 <= address < 0x40000D20:
                    writes.append((address, known[value] & 0xFFFF))
        if re.search(r"\bbl(?:x)?\b", line):
            for register in ("r0", "r1", "r2", "r3", "r12"):
                known.pop(register, None)
        elif (destination := re.search(r":\s+((?:ldr|add|sub|mov|lsl|lsr|pop)[\w.]*)\s+(r\d+)", line)):
            known.pop(destination[2], None)
    expected = [(0x40000D06, 0xA500), (0x40000D16, 0xA500), (0x40000D04, 0), (0x40000D14, 0)]
    assert writes == expected, "Boot must unlock/disable both stack monitors before changing App MSP"
    jump = functions["JumpToReset"]
    assert re.search(r"\bmsr\s+msp, r0", jump[0]), "Unexpected App stack-switch entry"
    assert any(re.search(r"\bbx\s+r1", line) for line in jump), "Missing App Reset branch"
    assert not any(re.search(r"\b(?:push|pop|ldr\w*|str\w*|bl|blx)\b", line) for line in jump), "Stack switch uses old C stack/runtime"
    return {"monitor_halfword_writes": writes, "launch": launch, "stack_switch": jump}


def audit(root, objdump):
    elf = Elf(root / "Debug" / (root.name + ".elf"))
    symbols = elf.symbols
    required = ("Reset_Handler", "__wrap_SystemInit", "SystemInit", "SystemRuntimeInit",
                "Ra6m3BootCopyWords", "__ram_from_flash$$Base", "__ram_from_flash$$Limit", "__ram_from_flash$$Load")
    for name in required:
        assert name in symbols, "Missing pre-runtime bootstrap: " + name
    disassembly = subprocess.check_output([str(objdump), "-d", "--no-show-raw-insn", str(elf.path)], text=True, encoding="utf-8")
    functions = {}
    current = None
    for line in disassembly.splitlines():
        match = re.match(r"^[0-9a-f]+ <([^>]+)>:", line)
        if match:
            current = match[1]
            functions[current] = []
        elif current and re.match(r"^\s*[0-9a-f]+:", line):
            functions[current].append(line.strip())
    address = lambda name: symbols[name]["address"] & ~1
    for name in ("Reset_Handler", "__wrap_SystemInit", "Ra6m3BootCopyWords", "SystemInit", "SystemRuntimeInit"):
        assert address(name) < 0x10000, "Pre-runtime function is not in Boot Flash: " + name
    reset = "\n".join(functions["Reset_Handler"])
    assert re.search(r"\bbl\s+0x" + format(address("__wrap_SystemInit"), "x") + r"\b", reset), "Reset bypasses bootstrap"
    wrapper = functions["__wrap_SystemInit"]
    targets = [int(match[1], 16) for line in wrapper if (match := re.search(r"\b(?:bl|b\.w)\s+0x([0-9a-f]+)", line))]
    assert targets == [address("Ra6m3BootCopyWords"), address("SystemInit")], "Bootstrap copy must precede FSP SystemInit"
    copy = functions["Ra6m3BootCopyWords"]
    assert not any(re.search(r"\bbl(?:x)?\b", line) for line in copy), "Bootstrap copy calls uninitialized runtime"
    assert all(int(match[1], 16) < 0x10000 for line in wrapper + copy
               if (match := re.search(r"\bb\w*(?:\.w)?\s+0x([0-9a-f]+)", line))), "Bootstrap branch enters RAM"
    assert any("dsb" in line for line in wrapper) and any("isb" in line for line in wrapper), "Missing executable-RAM barriers"
    base, limit, load = [symbols["__ram_from_flash$$" + key]["address"] for key in ("Base", "Limit", "Load")]
    assert 0x1FFE0000 <= base < limit <= 0x2007FFE0 and not ((base | limit | load) & 3)
    assert load + limit - base <= 0x10000, "Bootstrap source exceeds Boot image"
    payload = elf.read(base, limit - base)
    image = ihex(root / "Debug" / (root.name + ".hex"))
    assert bytes(image[load + at] for at in range(len(payload))) == payload, "Programmer image lacks RAM bootstrap bytes"
    table = symbols["copy_list"]
    raw = elf.read(table["address"], table["size"])
    rows = [struct.unpack_from("<4I", raw, at) for at in range(0, len(raw), 16)]
    assert any(row[:3] == (base, limit, load) and not ((row[3] >> 8) & 0xFF) for row in rows), "Bootstrap differs from FSP copy table"
    busy = irq_closure(elf, objdump, root)
    return {"project": root.name, "outcome": "PASS", "elf_sha256": hashlib.sha256(elf.data).hexdigest(),
            "hex_sha256": hashlib.sha256((root / "Debug" / (root.name + ".hex")).read_bytes()).hexdigest(),
            "bootstrap": {"ram_base": base, "ram_limit": limit, "flash_load": load, "bytes": len(payload)},
            "reset": reset, "wrapper": wrapper, "copy": copy,
            "fsp_runtime": functions["SystemRuntimeInit"],
            "runtime_memory_helpers": {name: symbols[name]["address"]
                                       for name in ("memcpy", "memset", "__aeabi_memcpy", "__aeabi_memclr4")
                                       if name in symbols},
            "busy_irq_functions": busy["functions"], "handoff": monitor_handoff(functions)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--objdump", type=Path, default=Path("C:/Renesas/e2_studio/toolchains/llvm_arm/ATfE-22.1.0-Windows-x86_64/bin/llvm-objdump.exe"))
    args = parser.parse_args()
    result = audit(args.project, args.objdump)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print("PASS actual reset/bootstrap/FSP-copy/HEX and busy-IRQ closure:", args.project.name)
