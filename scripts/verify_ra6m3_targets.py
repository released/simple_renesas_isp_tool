"""Read-only ELF/HEX/configuration audit of the nine actual FSP target outputs."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
import subprocess
import xml.etree.ElementTree as ET
import zlib

from prepare_ra6m3_samples import PROJECTS


class Elf:
    def __init__(self, path):
        self.path = path
        self.data = path.read_bytes()
        header = struct.unpack_from("<16sHHIIIIIHHHHHH", self.data)
        assert header[0][:7] == b"\x7fELF\x01\x01\x01" and header[2] == 40, "Expected ELF32 little-endian Arm"
        offset, size, count, names = header[6], header[11], header[12], header[13]
        raw = [struct.unpack_from("<10I", self.data, offset + i * size) for i in range(count)]
        strings = self.data[raw[names][4]:raw[names][4] + raw[names][5]]
        self.sections = []
        self.symbols = {}
        for fields in raw:
            name = strings[fields[0]:].split(b"\0", 1)[0].decode()
            self.sections.append({"name": name, "type": fields[1], "flags": fields[2],
                                  "address": fields[3], "offset": fields[4], "size": fields[5]})
            if fields[1] == 2:
                table = raw[fields[6]]
                symbol_names = self.data[table[4]:table[4] + table[5]]
                for at in range(fields[4], fields[4] + fields[5], fields[9]):
                    name_at, value, length, info, _, section = struct.unpack_from("<IIIBBH", self.data, at)
                    symbol = symbol_names[name_at:].split(b"\0", 1)[0].decode()
                    if symbol:
                        self.symbols[symbol] = {"address": value, "size": length, "type": info & 15, "section": section}

    def read(self, address, size):
        for section in self.sections:
            if section["type"] != 8 and section["address"] <= address and address + size <= section["address"] + section["size"]:
                offset = section["offset"] + address - section["address"]
                return self.data[offset:offset + size]
        raise AssertionError(f"ELF address unavailable: {address:#x}+{size}")


def ihex(path):
    data = {}
    base = 0
    eof = False
    for line in path.read_text(encoding="ascii").splitlines():
        row = bytes.fromhex(line[1:])
        assert line.startswith(":") and not sum(row) & 255 and len(row) == row[0] + 5, "Malformed HEX"
        size, address, kind = row[0], int.from_bytes(row[1:3], "big"), row[3]
        if kind == 4:
            base = int.from_bytes(row[4:6], "big") << 16
        elif kind == 2:
            base = int.from_bytes(row[4:6], "big") << 4
        elif kind == 0:
            for at, value in enumerate(row[4:4 + size]):
                key = base + address + at
                assert key not in data, "Overlapping HEX records"
                data[key] = value
        elif kind == 1:
            eof = True
    assert eof and data, "Missing HEX records/EOF"
    return data


def image_valid(bytes_, protocol):
    word = lambda at: struct.unpack_from("<I", bytes_, at)[0]
    size = len(bytes_)
    assert 0x608 <= size <= 0x1E8000 and not size & 3
    assert word(0x100) == 0x505349 and word(0x108) == protocol | 0x01010000
    assert word(0x10C) == 0xA603 and word(0x118) == size
    assert [word(0x11C + i * 4) for i in range(5)] == [0x10000, 0x1E8000, 0x200000, 0x10000, 0x8000]
    assert [word(0x200 + i * 4) for i in range(8)] == [0x31563341, 0x400, 112, 0x600, 0x1FFE0000, 0x2007FFE0, 0, 0]
    assert bytes_[:8] == bytes_[0x400:0x408]
    assert not word(0) & 7 and 0x1FFE0000 < word(0) <= 0x2007FFE0
    for first, end in [(8, 0x100), (0x180, 0x200), (0x220, 0x400), (0x5C0, 0x600)]:
        assert all(value == 255 for value in bytes_[first:end]), "Required FF padding"
    for index in range(1, 112):
        handler = word(0x400 + index * 4)
        if index in [8, 9, 10, 13]:
            assert handler == 0
        elif handler:
            address = handler & ~1
            assert handler & 1 and 0x10600 <= address <= 0x10000 + size - 6
            assert bytes_[address - 0x10000:address - 0x10000 + 2] != b"\xff\xff"
        else:
            assert index == 7 or index >= 16
    assert word(size - 4) == zlib.crc32(bytes_[:-4]), "Full image CRC mismatch"


def irq_closure(elf, objdump, root):
    disassembly = subprocess.check_output([str(objdump), "-d", "--no-show-raw-insn", str(elf.path)], text=True, encoding="utf-8")
    functions = {}
    current = None
    for line in disassembly.splitlines():
        match = re.match(r"^([0-9a-f]+) <([^>]+)>:", line)
        if match:
            current = int(match[1], 16)
            functions[current] = {"name": match[2], "targets": set(), "indirect": []}
        elif current is not None:
            target = re.search(r"\b(?:b(?:l|lx|\.w|eq|ne|cs|cc|mi|pl|vs|vc|hi|ls|ge|lt|gt|le)?)(?:\.w)?\s+0x([0-9a-f]+)", line)
            if target:
                functions[current]["targets"].add(int(target[1], 16) & ~1)
            if re.search(r"\bblx\s+r\d+", line):
                functions[current]["indirect"].append(line.strip())
    symbols = elf.symbols
    for function in functions.values():
        if function["name"].startswith("__Thumbv7ABSLongThunk_"):
            name = function["name"].split("__Thumbv7ABSLongThunk_", 1)[1]
            assert name in symbols, "Unknown long thunk target"
            function["targets"].add(symbols[name]["address"] & ~1)
    roots = ["sci_uart_rxi_isr", "sci_uart_txi_isr", "sci_uart_tei_isr", "sci_uart_eri_isr",
             "gpt_counter_overflow_isr", "ra6m3_uart_log_callback", "ra6m3_timer_tick_callback", "tmr_1ms_IRQ"]
    if "ra6m3_i2c_data_callback" in symbols:
        roots += ["__wrap_iic_slave_eri_isr", "iic_slave_rxi_isr", "iic_slave_txi_isr", "iic_slave_tei_isr",
                  "ra6m3_i2c_data_callback"]
    else:
        roots += ["ra6m3_uart_data_callback"]
    # The vendor CF entry points return only after PE mode is released.
    roots += ["flash_hp_cf_write", "flash_hp_cf_erase"]
    queue = [symbols[name]["address"] & ~1 for name in roots]
    visited = set()
    indirect = []
    while queue:
        address = queue.pop()
        if address in visited:
            continue
        assert 0x1FFE0000 <= address < 0x2007FFE0, f"Busy IRQ closure enters Flash: {address:#x}"
        assert address in functions, f"Unknown IRQ call target {address:#x}"
        visited.add(address)
        function = functions[address]
        queue.extend(target for target in function["targets"] if target in functions and target != address)
        indirect += [(function["name"], instruction) for instruction in function["indirect"]]
    allowed = {"gpt_counter_overflow_isr", "r_sci_uart_call_callback",
               "iic_slave_callback_request", "iic_slave_notify"}
    assert all(name in allowed for name, _ in indirect), "Unreviewed indirect busy-chain call"
    bindings = set(re.findall(r"\.p_callback\s*=\s*(\w+)",
                              (root / "ra_gen/hal_data.c").read_text(encoding="utf-8"))) - {"NULL"}
    expected = {"ra6m3_uart_log_callback", "ra6m3_timer_tick_callback",
                "ra6m3_i2c_data_callback" if "ra6m3_i2c_data_callback" in symbols else "ra6m3_uart_data_callback"}
    assert bindings == expected, "Generated callback binding changed"
    for source in (root / "src").rglob("*.c"):
        assert "CallbackSet(" not in source.read_text(encoding="utf-8"), "Runtime callback rebinding requires a new closure audit"
    ram = next(section for section in elf.sections if section["name"] == "__ram_from_flash$$")
    end = ram["address"] + ram["size"]
    code_end = max((value["address"] & ~1) + value["size"] for value in symbols.values()
                   if value["type"] == 2 and ram["address"] <= (value["address"] & ~1) < end)
    assert end - code_end >= 12, "Missing initialized prefetch tail"
    assert elf.read((code_end + 3) & ~3, 12) == b"\x00\xbf" * 6, "Prefetch tail is not initialized Thumb NOPs"
    return {"functions": sorted(functions[address]["name"] for address in visited),
            "reviewed_indirect_callback_sites": indirect, "generated_callback_bindings": sorted(bindings),
            "initialized_bytes_after_last_ram_function": end - code_end}


def verify(parent, output):
    sdk = Path("C:/Renesas/e2_studio")
    objdump = sdk / "toolchains/llvm_arm/ATfE-22.1.0-Windows-x86_64/bin/llvm-objdump.exe"
    base = parent / "Sample_Project_RA6M3_UART_printf"
    base_elf = Elf(base / "Debug" / (base.name + ".elf"))
    base_hex = ihex(base / "Debug" / (base.name + ".hex"))
    header = struct.unpack_from("<16sHHIIIIIHHHHHH", base_elf.data)
    segments = [struct.unpack_from("<8I", base_elf.data, header[5] + at * header[9])
                for at in range(header[10])]
    expected = {}
    for section in base_elf.sections:
        if section["type"] == 1 and section["flags"] & 2 and section["size"]:
            segment = next(row for row in segments if row[0] == 1 and
                           row[1] <= section["offset"] and
                           section["offset"] + section["size"] <= row[1] + row[4])
            load = segment[3] + section["offset"] - segment[1]
            for at in range(section["size"]):
                expected[load + at] = base_elf.data[section["offset"] + at]
    assert base_hex == expected, "Base programmer HEX is stale or differs from ELF load sections"
    assert "secondary-outputs: ra6m3-programmer-hex" in (base / "makefile.targets").read_text()
    records = []
    ids = set()
    for bus, role, name in PROJECTS:
        root = parent / name
        project = ET.parse(root / ".project").getroot()
        assert project.findtext("name") == name
        config_ids = {node.get("id") for node in ET.parse(root / ".cproject").getroot().iter("cconfiguration")}
        assert not ids & config_ids, "Shared CDT configuration ID across independent projects"
        ids |= config_ids
        pins = (root / "ra_gen/pin_data.c").read_text(encoding="utf-8")
        assert "BSP_IO_PORT_02_PIN_01" not in pins, "MD/boot strap configured as GPIO"
        for pin in ["06_PIN_13", "06_PIN_14", "04_PIN_03"] + (["05_PIN_11", "05_PIN_12"] if bus == "I2C" else ["01_PIN_04", "01_PIN_05"]):
            assert "BSP_IO_PORT_" + pin in pins, "Missing generated pin: " + pin
        bsp = (root / "ra_cfg/fsp_cfg/bsp/bsp_cfg.h").read_text(encoding="utf-8")
        assert "BSP_CFG_STARTUP_CLOCK_REG_NOT_RESET ((1))" in bsp, "Warm clock initialization not enabled"
        elf = Elf(root / "Debug" / (name + ".elf"))
        console_symbols = ["UARTx_Process", "RA6M3_software_reset", "Ra6m3BoardLogGet",
                           "Ra6m3BoardSoftwareReset", "IspProjectConsoleIdle", "g_u32_counter"]
        if role == "Boot":
            assert not any(symbol in elf.symbols for symbol in console_symbols), "Boot linked terminal commands"
            assert not any(symbol in elf.symbols for symbol in ["IspConsoleTrace", "IspConsolePoll", "g_console_records"]), "Boot linked packet trace"
        else:
            # UARTx_Process can be inlined by the selected optimizing compiler.
            assert "void UARTx_Process(" in (root / "src/custom_func.c").read_text(encoding="utf-8")
            assert all(symbol in elf.symbols for symbol in console_symbols[1:]), "Missing linked foreground console"
            assert elf.symbols["g_u32_counter"]["size"] == 4, "ALIVE counter is not uint32"
            runtime = (root / "src/hal/isp/ra6m3_isp_runtime.c").read_text(encoding="utf-8")
            for binding in ["IspConsoleTrace(&g_request);", "IspConsoleTrace(&g_reply);", "IspConsolePoll(0U);"]:
                assert binding in runtime, "Missing App/Transfer trace workflow: " + binding
            assert "g_console_records" in elf.symbols, "Packet trace storage is absent from the linked target"
            for leaf in ["isp_console.h", "isp_console.inc"]:
                assert (root / "src/hal/isp" / leaf).read_bytes() == (Path(__file__).resolve().parents[1] / "firmware/common/isp_device" / leaf).read_bytes(), "Shared trace mirror drift"
        hex_path = root / "Debug" / (name + ".hex")
        programmed = ihex(hex_path)
        record = {"name": name, "bus": bus, "role": role, "elf_sha256": hashlib.sha256(elf.data).hexdigest(),
                  "hex_sha256": hashlib.sha256(hex_path.read_bytes()).hexdigest()}
        if role == "App":
            assert all(0x10000 <= address < 0x1F8000 for address in programmed), "App HEX contains Boot/options/reserved bytes"
            bin_path = root / "Debug" / (name + "_update.bin")
            bytes_ = bin_path.read_bytes()
            protocol = {"UART": 0x55, "Xmodem": 0x58, "I2C": 0x49}[bus]
            image_valid(bytes_, protocol)
            assert bytes(programmed[0x10000 + at] for at in range(len(bytes_))) == bytes_, "HEX/BIN mismatch"
            vectors = elf.symbols.get("__VECTOR_TABLE", elf.symbols.get("__Vectors"))
            assert vectors and vectors["address"] == 0x10400, "FSP/CMSIS VTOR symbol moved"
            tests = sorted((root / "test_bins/auto").glob("*.bin"))
            assert len(tests) == 6, "Missing actual App timing BINs"
            for test in tests:
                image_valid(test.read_bytes(), protocol)
            record.update(bytes=len(bytes_), tests=[file.name for file in tests])
        else:
            allowed_end = 0x10000 if role == "Boot" else 0x200000
            assert all(address < allowed_end or 0x100A150 <= address < 0x100A160 for address in programmed), "Programmer image outside role"
            if role == "Transfer":
                for forbidden in ["R_FLASH_HP_Write", "R_FLASH_HP_Erase", "Ra6m3RequestReset", "Ra6m3ImageVerify"]:
                    assert forbidden not in elf.symbols, "Standalone linked forbidden Flash/reset service"
            else:
                record["irq_closure"] = irq_closure(elf, objdump, root)
                for symbol in ["g_uart_log_cfg", "g_timer_tick_cfg"] + (["g_i2c_data_cfg"] if bus == "I2C" else ["g_uart_data_cfg"]):
                    assert 0x1FFE0000 <= elf.symbols[symbol]["address"] < 0x2007FFE0, "ISR configuration remains in Flash: " + symbol
                ram = next(section for section in elf.sections if section["name"] == "__ram_from_flash$$")
                assert ram["address"] + ram["size"] <= 0x2007FFE0
        for section in elf.sections:
            if section["flags"] & 2 and 0x1FFE0000 <= section["address"] < 0x20080000:
                assert section["address"] + section["size"] <= 0x2007FFE0, "Handoff reservation allocated"
        if role == "Boot":
            from verify_ra6m3_boot_startup import audit as audit_boot_startup
            record["startup"] = audit_boot_startup(root, objdump)
        records.append(record)
        print("PASS " + name)
    output.write_text(json.dumps({"outcome": "PASS", "projects": records,
                                 "base_hex": "PASS exact ELF load-section equality and normal IDE output hook",
                                 "boundary": "Static target outputs and source bindings; physical board and timing remain unverified."}, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parent", required=True, type=Path)
    parser.add_argument("--evidence", required=True, type=Path)
    args = parser.parse_args()
    verify(args.parent.resolve(), args.evidence.resolve())
