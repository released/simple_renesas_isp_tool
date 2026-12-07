"""Import explicitly selected RA6M3 reports into portable guide evidence."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import zlib

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs/data/ra6_guide_measurements.json"
XMODEM_LOG_ON = "faci_atomic1_per_page_log"
XMODEM_LOG_OFF = "faci_atomic1_log_disabled"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def validate(entry):
    assert entry["id"] in ("i2c", "uart", "xmodem")
    assert bool(entry["updates"]) == entry["board_validated"]
    for row in entry["updates"]:
        assert row["interface"] == {"uart": "UART ISP", "xmodem": "XMODEM-CRC128"}[entry["id"]]
        assert row["result"] in ("PASS", "PASS_WITH_WARNINGS")
        assert row["installed_metadata_bytes_match"] == 256 and row["last_confirmed"] == "app_confirmed"
        assert re.fullmatch(r"update_\d{8}(?:_\d+){5}\.json", row["source_report"])
        assert re.fullmatch(r"[a-f0-9]{64}", row["source_report_sha256"])
        assert 0 < row["phases_ms"]["write"] <= row["elapsed_ms"]
        assert (row["bridge_uart_rx_errors"] > 0 or row["bridge_uart_rx_drops"] > 0) == (row["result"] == "PASS_WITH_WARNINGS")
        if entry["id"] == "xmodem":
            profile = entry.get("current_boot_profile", XMODEM_LOG_ON)
            assert profile in (XMODEM_LOG_ON, XMODEM_LOG_OFF)
            assert row["boot_profile"] == profile
        assert not re.search(r"[A-Za-z]:[\\/]|SourceCode|COM\d+", json.dumps(row))
    if entry["id"] == "xmodem" and entry.get("previous_log_enabled_updates"):
        validate({"id": "xmodem", "board_validated": True,
                  "updates": entry["previous_log_enabled_updates"], "current_boot_profile": XMODEM_LOG_ON})
    for additional in entry.get("additional_updates", []):
        assert "boot_profile" not in additional
        checked = dict(additional, boot_profile=XMODEM_LOG_OFF)
        validate({"id": "xmodem", "board_validated": True, "updates": [checked], "current_boot_profile": XMODEM_LOG_OFF})


def xmodem_report(report_path, log_path, image_path, boot_profile=None, allow_link_retries=False):
    """Bind one successful report to its exact Tool operation and App image."""
    from verify_ra6m3_targets import image_valid
    raw = report_path.read_bytes()
    report = json.loads(raw.decode("utf-8-sig"))
    u = report["update"]
    assert u["device_protocol"] == "XMODEM-CRC128" and u["result"] == "PASS"
    assert "RA6M3 / R7FA6M3AH3CFC" in u["target_before"]
    program = u["device_program"]
    assert program["last_confirmed"] == "app_confirmed"
    assert program["start"] == program["end"] == "acknowledged"
    image = image_path.read_bytes()
    assert len(image) == u["input_bytes"] == program["accepted_bytes"]
    image_valid(image, 0x58)
    crc = f"0x{zlib.crc32(image[:-4]):08X}"
    summary = f'XMODEM-CRC; input={len(image)}; CRC32={crc}; END acknowledged; APP_READY and all256 installed metadata bytes match.'
    log_raw = log_path.read_bytes()
    log = log_raw.decode("utf-8-sig")
    position = log.index(report_path.name)
    start = log.rfind("Firmware loaded:", 0, position)
    assert start >= 0 and summary in log[start:position] and summary in u["details"]
    assert str(len(image)) in log[start:position] and crc in log[start:position]
    counters = re.search(r"UART1 counter deltas:.*?RX errors=(\d+); RX drops=(\d+)", u["details"])
    device = re.search(r"Device UART observations: RX errors=(\d+); RX drops=(\d+); TX timeouts=(\d+)", u["details"])
    assert counters and device and all(int(value) == 0 for value in (*counters.groups(), *device.groups()))
    assert isinstance(u["link_retries"], int) and u["link_retries"] >= 0
    if not allow_link_retries:
        assert u["link_retries"] == 0
    phases = u["phases_ms"]
    row = {"model": "RA6M3 / R7FA6M3AH3CFC", "evm": "EK-RA6M3 v1", "interface": "XMODEM-CRC128",
           "device_baud": 115200, "framing": "8-N-1", "tool": report["tool"], "bridge": u["host"],
           "input_bytes": len(image), "image_crc32": crc, "image_sha256": digest(image),
           "result": u["result"], "message": u["message"], "last_confirmed": "app_confirmed",
           "installed_metadata_bytes_match": 256, "elapsed_ms": u["elapsed_ms"],
           "phases_ms": {"metadata": phases["1/5 Metadata"], "start": phases["2/5 Start"], "write": phases["3/5 Write"],
                         "end_crc": phases["4/5 END CRC"], "app_confirmation": phases["5/5 Confirm App"]},
           "bridge_uart_rx_errors": int(counters[1]), "bridge_uart_rx_drops": int(counters[2]),
           "device_uart_rx_errors": int(device[1]), "device_uart_rx_drops": int(device[2]), "device_uart_tx_timeouts": int(device[3]),
           "link_retries": u["link_retries"], "host_counter_assessment": u["host_counter_assessment"],
           "source_report": report_path.name, "source_report_sha256": digest(raw),
           "source_tool_log": log_path.name, "source_tool_log_sha256": digest(log_raw)}
    if boot_profile is not None:
        assert boot_profile in (XMODEM_LOG_ON, XMODEM_LOG_OFF)
        row["boot_profile"] = boot_profile
    return row


def report_name(row, suffix=""):
    slug = "xmodem" if row["interface"] == "XMODEM-CRC128" else "uart"
    if not suffix and row.get("boot_profile") == XMODEM_LOG_OFF:
        suffix = "_log_off"
    return "ra6m3_" + slug + "_" + str(row["input_bytes"]) + "b" + suffix


def import_reports(log_path, report_names, transfer_log):
    from verify_ra6m3_targets import image_valid
    text = log_path.read_text(encoding="utf-8-sig")
    app = Path("D:/SourceCode/_Avery_Renesas/CS+/Sample_Project_RA6M3_ISP_Boot_loader_UART_app")
    images = [app / "Debug" / (app.name + "_update.bin"), *sorted((app / "test_bins/auto").glob("*.bin"))]
    by_size = {p.stat().st_size: p for p in images}
    rows = []
    for name in report_names:
        assert Path(name).name == name
        raw = (ROOT / "build/reports" / name).read_bytes()
        report = json.loads(raw.decode("utf-8-sig"))
        u = report["update"]
        assert "RA6M3 / R7FA6M3AH3CFC" in u["target_before"] and u["device_protocol"] == "UART ISP"
        assert u["device_program"]["last_confirmed"] == "app_confirmed"
        size = u["input_bytes"]
        image = by_size[size].read_bytes()
        image_valid(image, 0x55)
        crc = zlib.crc32(image[:-4])
        assert re.search(r"UART ISP; input=" + str(size) + r"; CRC32=0x" + f"{crc:08X}" +
                         r"; END acknowledged; APP_READY and all256 installed metadata bytes match\.", text)
        assert name in text
        counters = re.search(r"UART1 counter deltas:.*?RX errors=(\d+); RX drops=(\d+)", u["details"])
        assert counters
        phases = u["phases_ms"]
        rows.append({"model": "RA6M3 / R7FA6M3AH3CFC", "evm": "EK-RA6M3 v1", "interface": "UART ISP",
                     "device_baud": 115200, "framing": "8-N-1", "tool": report["tool"], "bridge": u["host"],
                     "input_bytes": size, "image_crc32": f"0x{crc:08X}", "image_sha256": digest(image),
                     "result": u["result"], "message": u["message"], "last_confirmed": "app_confirmed",
                     "installed_metadata_bytes_match": 256, "elapsed_ms": u["elapsed_ms"],
                     "phases_ms": {"metadata": phases["1/5 Metadata"], "start": phases["2/5 Start"],
                                   "write": phases["3/5 Write"], "end_crc": phases["4/5 END CRC"],
                                   "app_confirmation": phases["5/5 Confirm App"]},
                     "bridge_uart_rx_errors": int(counters[1]), "bridge_uart_rx_drops": int(counters[2]),
                     "host_counter_assessment": u["host_counter_assessment"],
                     "source_report": name, "source_report_sha256": digest(raw)})
    assert [r["input_bytes"] for r in rows] == [21508, 65536, 131072, 262144, 524288, 1048576, 1998848]
    data = json.loads(SOURCE.read_text(encoding="utf-8"))
    uart = next(e for e in data["interfaces"] if e["id"] == "uart")
    history = uart.setdefault("previous_warnings", [])
    for previous in uart["updates"]:
        if previous["result"] == "PASS_WITH_WARNINGS" and previous["source_report"] not in {r["source_report"] for r in history}:
            history.append(previous)
    uart.update(board_validated=True, updates=rows)
    if transfer_log:
        raw = transfer_log.read_bytes()
        transfer = raw.decode("utf-8-sig")
        assert "RA6M3 / R7FA6M3AH3CFC | Custom Transfer" in transfer
        passed = re.findall(r"UART PING/ECHO/counters passed\. No Flash commands\.", transfer)
        # Preserve the exact selected source. Transfer acceptance is distinct
        # from the seven Flash-update reports and is not inferred from them.
        assert len(passed) == 3, "Selected Transfer Log must contain three successful transfer cases"
        uart["transfer"] = {"result": "PASS", "source_log": transfer_log.name,
                            "source_log_sha256": digest(raw), "cases": len(passed), "flash_written": False}
    for entry in data["interfaces"]:
        validate(entry)
    SOURCE.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Imported", len(rows), "source-bound UART reports; retained warning outcomes")



if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--log", type=Path, required=True)
    parser.add_argument("--report", action="append", required=True)
    parser.add_argument("--transfer-log", type=Path)
    args = parser.parse_args()
    import_reports(args.log, args.report, args.transfer_log)
