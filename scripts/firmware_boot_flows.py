"""Reviewed role/Boot-flow links and platform-specific documentation profiles."""
import json
from pathlib import Path
from boot_flash_usage import section as boot_flash_section

ROOT = Path(__file__).resolve().parents[1]


def profiles():
    rows = json.loads((ROOT / "docs/data/device_upgrade_paths.json").read_text(encoding="utf-8"))
    for bus in ("I2C", "UART", "Xmodem"):
        suffix = "I2C_Slave_Transfer" if bus == "I2C" else bus + "_Transfer"
        rows.append({"key": "ra6m3-" + bus.lower(), "platform": "RA6", "model": "RA6M3", "bus": bus,
                     "boot": "Sample_Project_RA6M3_ISP_Boot_loader_" + bus,
                     "app": "Sample_Project_RA6M3_ISP_Boot_loader_" + bus + "_app",
                     "transfer": "Sample_Project_RA6M3_" + suffix})
    assert len(rows) == 23
    return rows


def details(row):
    platform, model, bus = row["platform"], row["model"], row["bus"]
    if platform == "RA6":
        return (("先載入 RAM 執行區，再執行 FSP 初始化與映像檢查。", "Load executable RAM before FSP initialization and image validation."),
                ("有效映像且沒有 ENTER 要求時進入 App。<br>未開始寫入且有效的 App 可在閒置 30 秒後恢復。", "Start a valid App when no ENTER request is present.<br>An intact idle App can resume after 30 seconds before writing starts."),
                ("停止周邊與 IRQ，解除 MSP/PSP 監控，再交接 VTOR/MSP。<br>App 的 FSP 重新啟用自己的 stack monitor。", "Stop peripherals and IRQs, release MSP/PSP monitors, then hand off VTOR/MSP.<br>App FSP reenables its own stack monitor."))
    if platform == "RH850":
        can = bus in ("CAN", "CAN FD")
        return (("ECC/RAM 初始化避開交接區。<br>讀取 cookie，初始化周邊後驗證映像。", "Keep the handoff area outside ECC/RAM initialization.<br>Read the cookie, initialize peripherals and validate the image."),
                (("有效 App 且非 ENTER 要求時啟動。<br>ENTER 的閒置退出受尚未開始更新條件限制。", "Start a valid App unless ENTER was requested.<br>Idle exit after ENTER is limited to sessions that have not started updating.") if can else
                 ("有效 App 且非 ENTER 要求時啟動。<br>閒置退出還須映像有效、未 dirty、未 active。", "Start a valid App unless ENTER was requested.<br>Idle exit additionally requires a valid image, not dirty and not active.")),
                ("停止 CAN／RLIN31／RIIC1 等本工程周邊，設定 App owner。<br>依 R8V1 交接 EBASE/INTBP 與 App entry。", "Stop this project's CAN/RLIN31/RIIC1 peripherals and set the App owner.<br>Hand off EBASE/INTBP and App entry under R8V1."))
    if bus in ("CAN", "CAN FD"):
        if model == "F13":
            return (("初始化時脈與 CAN 周邊，讀取並消費返回要求。<br>啟動判斷使用 Metadata 與映像 CRC。", "Initialize clocks and CAN peripherals; read and consume the return request.<br>Startup checks Metadata and image CRC."),
                    ("返回要求或無效 App 會停留 Boot。<br>有效舊 App 的更新等待才啟用 timeout。", "A return request or invalid App keeps Boot resident.<br>Update waiting enables timeout only with a valid installed App."),
                    ("必要時關閉 FSL，經既有 Boot adapter 交接 App table。<br>IRQ owner 與 no-init RAM 契約保持配對。", "Close FSL when needed and hand off the App table through the existing Boot adapter.<br>Keep IRQ owner and no-init RAM contracts paired."))
        return (("初始化 Device board，再檢查 Metadata、CRC 與 App table。", "Initialize the Device board, then check Metadata, CRC and the App table."),
                ("有效 App、沒有返回要求，且 P137 為高時才直接啟動。<br>更新要求與硬體停留條件分開判讀。", "Start directly only with a valid App, no return request and P137 high.<br>Distinguish update requests from hardware stay conditions."),
                ("由 Device_Jump 交接。<br>END 成功後先 reset 再重新驗證。<br>失敗或無效映像保持復原狀態。", "Device_Jump performs handoff.<br>Successful END resets before revalidation.<br>Failure or an invalid image retains recovery state."))
    jump = ("F24 直接使用 Device_Jump。" if model == "F24" else "清除 boot-running 狀態，返回啟動 adapter 的 App branch。")
    jump_en = ("F24 uses Device_Jump directly." if model == "F24" else "Clear boot-running state and return to the startup adapter's App branch.")
    return (("先消費返回 marker，再初始化 board，檢查 Metadata、CRC 與 App table。", "Consume the return marker, initialize the board, then check Metadata, CRC and the App table."),
            ("有效 App 且沒有返回要求時啟動。<br>ENTER 後僅在未 active、閒置達 timeout 且 App 有效時退出。", "Start a valid App when no return request is present.<br>After ENTER, exit only when not active, the idle timeout expires and the App is valid."),
            ("先停止資料介面與 timer，再切換 IRQ owner。<br>" + jump,
             "Stop the data interface and timer before switching the IRQ owner.<br>" + jump_en))


def section(platform, english=False):
    language = int(english)
    lines = ['<a id="model-boot-flows"></a>', "", "## " + ("Model-specific Boot flows" if english else "依型號與介面確認 Boot 流程"), "",
             ("- The lifecycle is shared.\n- Startup order, stay conditions and the CPU handoff remain project-specific." if english else "- 更新生命週期相同。\n- 初始化順序、停留條件與 CPU 交接仍以所選工程為準。"), "",
             ("| Model / interface | Startup | Stay / return | App handoff |" if english else "| 型號／介面 | 啟動順序 | 停留／退出條件 | App 交接 |"),
             "| --- | --- | --- | --- |"]
    for row in profiles():
        if row["platform"] != platform:
            continue
        values = details(row)
        lines.append('| <a id="boot-flow-' + row["key"] + '"></a>' + row["model"] + " / " + row["bus"] + " | " +
                     " | ".join(pair[language] for pair in values) + " |")
    lines += ["", ("Source entry: each project's `custom_func.c` (`src/custom_func.c` on RA6M3), startup adapter and local handoff/Flash modules. Transfer never enters this Boot/App path." if english else
                  "原始碼入口為各工程的 `custom_func.c`（RA6M3 為 `src/custom_func.c`）、啟動 adapter 與本機 handoff／Flash 模組。Transfer 不進入這條 Boot／App 交接路徑。"), ""]
    return "\n".join(lines) + "\n" + boot_flash_section(platform, english)


def readme_entry(name, english=False):
    row = next(row for row in profiles() if name in (row["boot"], row["app"], row["transfer"]))
    site = "https://released.github.io/slide_boot_loader_for_" + row["platform"] + "/"
    url = site + "architecture.html#boot-flow-" + row["key"]
    role = "Boot" if name == row["boot"] else "App" if name == row["app"] else "Transfer"
    evidence = ""
    if row["platform"] == "RA6":
        anchor = "transfer" if row["bus"] == "UART" and role == "Transfer" else "update"
        target = site + "experiments.html#ra6m3-" + row["bus"].lower() + "-" + anchor + "-measurements"
        evidence = "- [" + ("Board-evidence scope, timings and result limits" if english else "實板驗證範圍、耗時與結果限制") + "](" + target + ").\n"
    if english:
        return "## Role and startup flow\n\n- Role: " + role + ".\n- [" + row["model"] + " / " + row["bus"] + " Boot/App flow and platform differences](" + url + ").\n- Transfer uses its own programmer HEX and has no Flash-update path.\n- Boot and App must retain matching image and IRQ contracts.\n" + evidence
    return "## 角色與啟動流程\n\n- 角色：" + role + "。\n- [" + row["model"] + "／" + row["bus"] + " Boot／App 流程與平台差異](" + url + ")。\n- Transfer 使用自己的 programmer HEX，不進入 Flash 更新路徑。\n- Boot 與 App 維持配對的映像及 IRQ 契約。\n" + evidence


def check_readme_flow(name, source):
    row = next((row for row in profiles() if name in (row["boot"], row["app"], row["transfer"])), None)
    if row:
        url = "https://released.github.io/slide_boot_loader_for_" + row["platform"] + "/architecture.html#boot-flow-" + row["key"]
        if source.count(url) != 1:
            raise ValueError(name + ": missing or duplicated model-specific flow link")
