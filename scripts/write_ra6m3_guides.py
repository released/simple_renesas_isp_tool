"""Maintain first-use documents for the nine independent RA6M3 examples."""
import argparse
import json
from pathlib import Path
from prepare_ra6m3_samples import PROJECTS
from firmware_boot_flows import readme_entry


BOOT_START = """flowchart TD
    P[Flash wrapper copies executable RAM] --> A[FSP startup and hardware_init]
    A --> B[Consume software-reset request once]
    B --> C{Installed App passes metadata, vectors and full CRC?}
    C -->|No| E[Initialize resident Boot and data link]
    C -->|Yes| D{ENTER request?}
    D -->|Yes| E
    D -->|No| F[Stop peripherals and clear pending IRQs]
    F --> M[Unlock and disable Boot MSP/PSP monitors]
    M --> G[Set App VTOR and MSP; branch to Thumb reset]
    G --> N[App FSP installs its own stack monitor]
    E --> H[Foreground IspProjectPoll]
"""
BOOT_UPDATE = """flowchart TD
    A[Complete request] --> B{Frame CRC and command valid?}
    B -->|No| X[Reject; preserve confirmed state]
    B -->|Yes| C[Validate staged metadata and START]
    C --> D[First data write in block: erase 32 KiB]
    D --> E[Ordered writes become 128-byte pages]
    E --> F{END or EOT: full image valid?}
    F -->|No| X
    F -->|Yes| G[Send complete reply]
    G --> H{Physical reply completion confirmed?}
    H -->|No| Y[Cancel pending reset; no automatic rewrite]
    H -->|Yes| I[Software reset; Boot validates and starts App]
"""
APP_FLOW = """flowchart TD
    A[Boot validates image and supplies entry marker] --> B[App startup and hardware_init]
    B --> C[Validate installed image; initialize data link]
    C --> D[Foreground IspProjectPoll]
    D --> E{CRC-valid command}
    E -->|INFO or read-only diagnostics| F[Reply with live state]
    E -->|ENTER| G[Prepare acknowledgement]
    G --> H{Complete physical reply confirmed?}
    H -->|No| X[Cancel pending reset]
    H -->|Yes| I[One-shot ENTER cookie and software reset]
    I --> J[Resident Boot waits for update]
"""
TRANSFER_FLOW = """flowchart TD
    subgraph IRQ[Interrupt context]
      A[SCI8 RX or IIC2 events] --> B[Bounded RAM queue or mailbox]
      T[GPT0 every 1 ms] --> U[Count and set timer flags]
    end
    subgraph MAIN[Foreground loop]
      B --> C[Validate complete frame and CRC]
      C --> D[PING, ECHO and counters]
      D --> E[Complete binary reply]
      U -.-> F[Consume flags; LED and diagnostic Log]
    end
"""


def boot_start_flow(bus):
    if bus == "I2C":
        return BOOT_START
    return BOOT_START.replace("    A --> B", "    A --> U[Open SCI8 and establish idle-high before image CRC]\n    U --> B").replace(
        "Initialize resident Boot and data link", "Initialize resident Boot protocol")


def app_start_flow(bus):
    if bus == "I2C":
        return APP_FLOW
    return APP_FLOW.replace(
        "    B --> C[Validate installed image; initialize data link]\n    C --> D[Foreground IspProjectPoll]",
        "    B --> U[Open SCI8 and establish idle-high]\n    U --> C[Validate installed image]\n"
        "    C --> V[Initialize protocol]\n    V --> D[Foreground IspProjectPoll]")


def uart_startup_readme(english=False):
    if english:
        return """## Data UART startup

- `IspProjectInit()` opens SCI8 through `Ra6m3BusInit()` before the installed-image CRC check.
- FSP establishes the TX idle-high state before the size-dependent validation. RX interrupts only queue bytes until protocol initialization is complete.
- A failed UART initialization leaves ISP unavailable and returns before image validation, Flash operations or a reset request.
- The complete-reply reset gate, image validation and App-ready criteria remain unchanged.
"""
    return """## 資料 UART 啟動

- `IspProjectInit()` 在 installed-image CRC 檢查前，先透過 `Ra6m3BusInit()` 開啟 SCI8。
- FSP 在依映像大小耗時的驗證前，先建立 TX idle-high 狀態。協定初始化完成前，RX 中斷僅將資料排入佇列。
- UART 初始化失敗時，ISP 維持不可用，並在映像驗證、Flash 操作或 reset 要求前返回。
- 完整回覆後才重置、映像驗證及 App-ready 的判定條件維持原樣。
"""


def text(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(value, encoding="utf-8")


def boot_startup_readme(english=False):
    if english:
        return """## Boot startup and RAM execution

- Reset first executes `__wrap_SystemInit()` from Boot Flash.
- `Ra6m3BootCopyWords()` loads the FSP RAM-code section before `SystemInit()` initializes C data. This copy uses no uninitialized state or libc helpers.
- FSP then continues its normal startup. Flash-busy IRQ handlers and their complete execution chain remain in RAM. App and Transfer keep their normal FSP startup.
- The normal Boot build audits the linked startup order. Boot remains silent.
- Boot releases its MSP/PSP stack monitors before switching to the App stack.
- The App's FSP `SystemInit()` installs and enables its own stack-monitor bounds.
"""
    return """## Boot 啟動與 RAM 執行

- Reset 先執行位於 Boot Flash 的 `__wrap_SystemInit()`。
- `Ra6m3BootCopyWords()` 在 `SystemInit()` 初始化 C 資料前，先載入 FSP 的 RAM-code section。此複製不使用未初始化的狀態或 libc helpers。
- 接著由 FSP 繼續正常啟動。Flash busy 期間的 IRQ handlers 與完整執行鏈維持在 RAM，App 與 Transfer 保留正常 FSP startup。
- 一般 Boot 建置會檢查實際 linked startup 順序。Boot 保持靜默。
- Boot 切換至 App stack 前，先解除自己的 MSP/PSP stack monitor。
- App 的 FSP `SystemInit()` 會設定並啟用自己的 stack-monitor 範圍。
"""


def xmodem_boot_log_readme(english=False):
    if english:
        return """## Boot diagnostic Log

- Build and download this project's `Debug/Sample_Project_RA6M3_ISP_Boot_loader_Xmodem.elf` in e² studio.
- `RA6M3_BOOT_LOG_ENABLE` in `src/isp_project_config.h` defaults to `0`: Boot startup, START, page and failure text are disabled. Set it to `1` and rebuild this project to enable diagnostics.
- With Boot Log enabled, SCI7 prints `RA6 XBOOT | Xmodem Boot` before ISP initialization and `XSTART` after START acknowledgement.
- With Boot Log enabled, each successful 128-byte Flash program prints `RA6 PAGE`, its number, address, duration and Device UART counters before its block ACK.
- Abort and Flash failures retain their first diagnostic context. Log failure does not retry Flash or change the protocol result.
- The enabled startup marker includes `faci=atomic1`. The Log switch leaves FACI protection, CRC, protocol replies and reset gates unchanged.
- Code Flash command issuance saves the interrupt state and restores it after D0, before the completion wait.
- `FLASH_CMD` records the first observed error stage: 0 before the command, 1 E8, 2 word count, 3 data, 4 D0, or 5 completion. It includes FCMDR and FSADDR; `FLASH_CURSOR` records the driver's source, destination and remaining words.
- Stage 255 means only the final error checker captured the fault; no earlier command stage was observed.
- Per-page text increases update time. Periodic ALIVE and terminal reset commands remain disabled in Boot.
"""
    return """## Boot 診斷 Log

- 在 e² studio 建置並下載本工程的 `Debug/Sample_Project_RA6M3_ISP_Boot_loader_Xmodem.elf`。
- `src/isp_project_config.h` 的 `RA6M3_BOOT_LOG_ENABLE` 預設為 `0`，關閉 Boot 開機、START、逐頁與錯誤文字。設為 `1` 並重新建置此工程即可啟用診斷。
- 啟用 Boot Log 時，SCI7 在 ISP 初始化前輸出 `RA6 XBOOT | Xmodem Boot`，並在 START 回覆完成後輸出 `XSTART`。
- 啟用 Boot Log 時，每次 128-byte Flash program 成功後輸出 `RA6 PAGE`、頁號、地址、耗時與 Device UART 計數，然後才回覆該區塊 ACK。
- 串流中止與 Flash 失敗保留首次診斷內容。Log 失敗不會重試 Flash 或改變協定結果。
- 啟用時的開機標記包含 `faci=atomic1`。Log 開關保留 FACI 對策、CRC、協定回覆與重置條件。
- Code Flash 指令送出期間保存中斷狀態，在 D0 之後、等待完成之前還原。
- `FLASH_CMD` 記錄首次觀察到錯誤的階段：0 指令前、1 E8、2 字數、3 資料、4 D0、5 等待完成。內容包含 FCMDR 與 FSADDR。`FLASH_CURSOR` 記錄驅動程式的來源、目的地址與剩餘字數。
- 階段 255 表示只有最後的錯誤檢查捕捉到異常，未觀察到較早的指令階段。
- 逐頁文字會增加更新時間。Boot 的週期 ALIVE 與 terminal reset 指令維持關閉。
"""


def terminal_readme(role, english=False):
    if english:
        result = """## UART terminal and ALIVE

- SCI7 Log uses 115200 baud, 8-N-1, independently of the ISP data interface.
- MCU Log TX: P613/J23-2. MCU Log RX: P614/J23-1. USB-UART and EVB share a ground and use 3.3 V compatible signals.
- Terminal commands `Z`, `z`, `X` and `x` request a normal MCU software reset, without Enter.
- Foreground `UARTx_Process()` owns these keys. An active ISP stream, incomplete packet or outstanding reply defers reset until idle.
- The reset message completes before reset. This does not send Tool Enter Boot or set an ENTER cookie.
- Each ALIVE line increments an independent `uint32_t g_u32_counter` by 1: `count=1, 2, 3...`. Startup initializes it to 0.
- `get_tick()` remains the 1 ms timer and timeout source. Boot has no terminal command handler.
"""
        trace = """
## Packet trace

- Custom Transfer and App use the same framed RX/TX trace format as RL78/RH850: sequence, command, length and complete payload.
- Payload bytes use uppercase hexadecimal, 8 bytes per CRLF row. A final row with fewer than 8 bytes also ends with CRLF. Empty payloads use `data=[]`.
- The foreground handles formatting through the complete `tiny_printf()` formatter. Interrupt callbacks only queue data.
- A bounded 4-record queue keeps protocol handling active when Log output cannot keep up. Overflow is reported as `TRACE ISP LOG_DROP=0xNNNN`.
- I2C TX is logged after physical reply completion. An abandoned reply is not logged as delivered.
- ALIVE waits for a packet trace to finish, preserving the pending timer event.
- Xmodem framed commands use the UART trace label. CRC128 streaming remains serviced without logging every raw block.
- `RA6M3_LOG_ENABLE` in `src/isp_project_config.h` controls diagnostic trace and periodic Log. Boot excludes packet trace.
"""
    else:
        result = """## UART terminal 與 ALIVE

- SCI7 Log 使用 115200 baud、8-N-1，與 ISP 資料介面分開。
- MCU Log TX：P613／J23-2。MCU Log RX：P614／J23-1。USB-UART 與 EVB 共地，使用 3.3 V 相容訊號。
- Terminal 傳送 `Z`、`z`、`X` 或 `x` 會要求一般 MCU 軟體重置，不必按 Enter。
- 按鍵由前景 `UARTx_Process()` 處理。ISP 串流、未完成的封包或回覆仍占用資料介面時，重置延後至閒置。
- 重置訊息完成傳送後才重置。此操作不發送 Tool Enter Boot，也不設定 ENTER cookie。
- 每筆 ALIVE 使用獨立的 `uint32_t g_u32_counter` 加 1，顯示 `count=1, 2, 3...`。開機時初始化為 0。
- `get_tick()` 保留給 1 ms 計時與 timeout。Boot 不提供 terminal 按鍵功能。
"""
        trace = """
## 封包 trace

- Custom Transfer 與 App 沿用 RL78／RH850 的 framed RX／TX 格式，包含 sequence、command、length 與完整 payload。
- Payload 使用大寫十六進位，每行 8 bytes。最後不足 8 bytes 的資料也完整換行，空 payload 顯示 `data=[]`。
- 格式化由前景透過完整 `tiny_printf()` 處理。中斷 callback 僅排入資料。
- 4 筆有界佇列讓資料協定在 Log 輸出跟不上時仍可繼續處理。佇列滿時顯示 `TRACE ISP LOG_DROP=0xNNNN`。
- I2C TX 於實體回覆完成後才列印。放棄的回覆不列為已送達。
- 每秒 ALIVE 等待封包 trace 結束後再輸出，期間保留 timer 事件。
- Xmodem 的 framed command 沿用 UART trace 標籤。CRC128 串流持續服務，不逐一列印所有 raw block。
- `src/isp_project_config.h` 的 `RA6M3_LOG_ENABLE` 控制診斷 trace 與週期 Log。Boot 不加入封包 trace。
"""
    return result + (trace if role != "Base" else "")


def xmodem_workflow_readme(english=False):
    if english:
        return """## XMODEM workflow

- EK-RA6M3 v1 uses SCI8 for XMODEM-CRC128 data and independent SCI7 for Log.
- Standalone Transfer uses command `0x24` with a RAM sink for PING/ECHO/counters and CRC128 streaming. It requires no App BIN and writes no Flash.
- The paired Boot/App supports the formal App and 64, 128, 256, 512, 1024 and 1952 KiB update images.
- Completion requires END/EOT acknowledgement, full-image CRC, APP_READY and all 256 installed metadata bytes.
- `RA6M3_BOOT_LOG_ENABLE` controls Boot text and defaults to `0`. Current measurements use Boot Log disabled. Measurements with per-page Log enabled remain separately identified.
- Host counter assessment remains `UNAVAILABLE`; Bridge UART counters and Device lifetime snapshots retain their separate scope.
- [Update timings and source reports](https://released.github.io/slide_boot_loader_for_RA6/experiments.html#ra6m3-xmodem-update-measurements).
- Source repositories: [Transfer](https://github.com/released/Sample_Project_RA6M3_Xmodem_Transfer) / [Boot](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_Xmodem) / [App](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_Xmodem_app).
"""
    return """## XMODEM 流程

- EK-RA6M3 v1 使用 SCI8 傳送 XMODEM-CRC128 資料，SCI7 獨立輸出 Log。
- Standalone Transfer 以 command `0x24` 與 RAM sink 執行 PING／ECHO／counters 及 CRC128 串流。不需要 App BIN，也不擦寫 Flash。
- 配對 Boot／App 支援正式 App，以及 64、128、256、512、1024、1952 KiB 更新映像。
- 完成條件包含 END／EOT 回覆、完整映像 CRC、APP_READY 與全部 256-byte installed metadata。
- `RA6M3_BOOT_LOG_ENABLE` 控制 Boot 文字，預設為 `0`。目前耗時表使用關閉 Boot Log 的設定，逐頁 Log 開啟的量測另外保留。
- Host counter assessment 維持 `UNAVAILABLE`。Bridge UART counters 與 Device lifetime snapshot 保留各自的計數範圍。
- [更新耗時與來源報告](https://released.github.io/slide_boot_loader_for_RA6/experiments.html#ra6m3-xmodem-update-measurements)。
- 來源碼：[Transfer](https://github.com/released/Sample_Project_RA6M3_Xmodem_Transfer)／[Boot](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_Xmodem)／[App](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_Xmodem_app)。
"""


def uart_validation_readme(role, english=False):
    data = json.loads((Path(__file__).resolve().parents[1] / "docs/internal/ra6m3_guide/measurements.json").read_text(encoding="utf-8"))
    uart = next(entry for entry in data["interfaces"] if entry["id"] == "uart")
    if len(uart["updates"]) != 7 or not all(row["result"] == "PASS" and not row["bridge_uart_rx_errors"] and not row["bridge_uart_rx_drops"] for row in uart["updates"]):
        return ""
    if english:
        return """## Validated UART workflow

- EK-RA6M3 v1: standalone PING, 96-byte ECHO and counter reads passed.
- The paired Boot/App supports the formal App and 64, 128, 256, 512, 1024 and 1952 KiB update images.
- The measured updates confirm END CRC, APP_READY and all 256 installed metadata bytes, with zero Bridge UART RX errors and drops.
- Host counter assessment remains `UNAVAILABLE`. Diagnostic `LOG_DROP` reports omitted text records separately from binary UART RX drops.
- Transfer uses its own programmer image and requires no App BIN. Boot stays silent and has no terminal reset commands.
- [Update timings, report summaries and result limits](https://released.github.io/slide_boot_loader_for_RA6/experiments.html#ra6m3-uart-update-measurements).
- Source repositories: [Transfer](https://github.com/released/Sample_Project_RA6M3_UART_Transfer) / [Boot](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_UART) / [App](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_UART_app).
"""
    return """## 已驗證的 UART 流程

- EK-RA6M3 v1：獨立 PING、96-byte ECHO 與 counter read 測試通過。
- 配對 Boot／App 支援正式 App，以及 64、128、256、512、1024、1952 KiB 更新映像。
- 量測更新皆確認 END CRC、APP_READY 與完整 256-byte installed metadata，Bridge UART RX errors／drops 均為零。
- Host counter assessment 維持 `UNAVAILABLE`。診斷 `LOG_DROP` 表示省略的文字紀錄，與二進位 UART RX drops 分開判讀。
- Transfer 使用自己的 programmer 映像，不需要 App BIN。Boot 保持靜默，沒有 terminal reset 指令。
- [更新耗時、報告摘要與結果限制](https://released.github.io/slide_boot_loader_for_RA6/experiments.html#ra6m3-uart-update-measurements)。
- 來源碼：[Transfer](https://github.com/released/Sample_Project_RA6M3_UART_Transfer)／[Boot](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_UART)／[App](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_UART_app)。
"""


def generate(parent, selected=None):
    if selected:
        assert len(set(selected)) == len(selected) and set(selected) <= {name for _, _, name in PROJECTS}, "Unknown or duplicate project selection"
    for bus, role, name in PROJECTS:
        if selected and name not in selected:
            continue
        root = parent / name
        transfer = "Sample_Project_RA6M3_" + ("I2C_Slave_Transfer" if bus == "I2C" else bus + "_Transfer")
        boot = "Sample_Project_RA6M3_ISP_Boot_loader_" + bus
        app = boot + "_app"
        kind = {"Transfer": "獨立傳輸測試", "Boot": "ISP Boot", "App": "ISP App"}[role]
        workflow = "I2C ISP" if bus == "I2C" else "XMODEM-CRC" if bus == "Xmodem" else "UART ISP"
        diagnostic_workflow = "Xmodem Transfer" if bus == "Xmodem" else "Custom Transfer"
        rate = "100 kHz，7-bit Slave `0x20`" if bus == "I2C" else "115200 baud，8-N-1"
        if role == "Transfer":
            purpose = f"EK-RA6M3 的 {bus} {kind}範例，提供 PING、ECHO 與計數器。"
            steps = f"""1. 在 e² studio 匯入此工程，確認 FSP 6.7.0，執行 **Project → Build Project**。
2. 以版載 J-Link／SWD 下載 `Debug/{name}.elf`，結束除錯後重置。
3. 完成資料線與獨立 Log 接線，開啟 Tool 並執行 **Open + Probe Host**。
4. 選擇 **{diagnostic_workflow} → Discover Test Target → Transfer Test**。
"""
            extra = "XMODEM-CRC128 串流由 command `0x24` 啟動，寫入診斷 RAM sink 並核對 CRC32。\n" if bus == "Xmodem" else ""
            operations = f"{steps}\n{extra}\nTransfer 使用自己的 programmer HEX／ELF。測試不需要 App BIN，且未連結 Flash erase／program 服務。\n"
            english_purpose = f"Standalone {bus} transfer example for EK-RA6M3, with PING, ECHO and counters."
            english_steps = f"""1. Import this project in e² studio, select FSP 6.7.0 and use **Project → Build Project**.
2. Download `Debug/{name}.elf` through the onboard J-Link/SWD, leave the debugger and reset.
3. Connect the data interface and separate diagnostic Log. Use **Open + Probe Host** in the Tool.
4. Select **{diagnostic_workflow} → Discover Test Target → Transfer Test**.

The standalone programmer HEX/ELF is the input. Transfer tests require no App BIN and link no Flash erase/program services.
"""
            if bus == "Xmodem":
                english_steps = english_steps.replace('The standalone programmer HEX/ELF is the input.', 'Command `0x24` starts the XMODEM-CRC128 stream, writes to the diagnostic RAM sink and checks CRC32.\n\nThe standalone programmer HEX/ELF is the input.')
        else:
            purpose = f"EK-RA6M3 的 {bus} {kind} 範例，使用配對的 A3V1 映像與既有 ISP 封包。"
            steps = f"""1. 在 e² studio 匯入此工程，確認 FSP 6.7.0，執行 **Project → Build Project**。
2. 初次安裝使用版載 J-Link／SWD 下載配對 Boot 的 ELF／HEX。
3. 開啟 Tool，執行 **Open + Probe Host**，再選 **{workflow} → Discover Target**。
4. 已在 App 時，執行一次 **Enter Boot**，再確認 live 狀態為 Boot。
5. 載入配對 App 的 `Debug/{app}_update.bin`，確認識別與連線條件，再執行 **Start Device Update**。
6. 以 END／EOT、APP_READY 與完整 256-byte installed metadata 確認結果。
"""
            operations = steps + "\nApp 由配對 Boot 啟動。App 的 HEX／BIN 僅涵蓋 App 區域，Boot 使用自己的 programmer 映像。\n"
            english_purpose = f"{bus} ISP {role} example for EK-RA6M3, using the paired A3V1 image and existing ISP packets."
            english_steps = f"""1. Import this project in e² studio, select FSP 6.7.0 and use **Project → Build Project**.
2. Install the paired Boot ELF/HEX through the onboard J-Link/SWD.
3. Use **Open + Probe Host**, then **{workflow} → Discover Target** in the Tool.
4. For a discovered App, send **Enter Boot** once and confirm the live Boot state.
5. Load `Debug/{app}_update.bin`, check identity/link compatibility and run **Start Device Update**.
6. Confirm END/EOT, APP_READY and all 256 installed metadata bytes.

The paired Boot starts the App. App HEX/BIN files contain only the App area. Boot has its own programmer image.
"""
        readme = f"""# {name}

[繁體中文](README.md) | [English](README.en.md)

{purpose}

- MCU／EVB：R7FA6M3AH3CFC／EK-RA6M3 v1。
- IDE／SDK：e² studio、FSP 6.7.0、LLVM Embedded Toolchain for Arm 22.1.0。
- 預設連線：{rate}。PC 透過 MCU Host Bridge 與裝置通訊。
- Log：獨立 SCI7。1 ms GPT0 中斷計數與舉旗標，`loop()` 處理 LED／Log。

## 建置與操作

{operations}
## 完整指南

[Markdown](docs/PROJECT_GUIDE.md) · [離線 HTML](docs/PROJECT_GUIDE.html) · [PDF](docs/PROJECT_GUIDE.pdf)

- [接線與供電](docs/PROJECT_GUIDE.html#接線與供電)
- [Boot mode 與版載 J-Link](docs/PROJECT_GUIDE.html#Boot-mode-與版載-J-Link)
- [機制與原始碼](docs/PROJECT_GUIDE.html#機制與原始碼)

配對工程：`{boot}`、`{app}`。獨立傳輸工程：`{transfer}`。

J16 保持開路以執行使用者 Flash。J10 DEBUG USB 提供版載 J-Link／SWD 燒錄。
SCI7 Log 使用 J23 上的獨立 3.3 V 相容 USB-UART，與除錯連線分開。
"""
        english = f"""# {name}

[繁體中文](README.md) | [English](README.en.md)

{english_purpose}

- Board/MCU: EK-RA6M3 v1 / R7FA6M3AH3CFC.
- IDE/SDK: e² studio, FSP 6.7.0, LLVM Embedded Toolchain for Arm 22.1.0.
- Default data link: {('100 kHz, 7-bit address 0x20' if bus == 'I2C' else '115200 baud, 8-N-1')}.
- The PC communicates through an MCU Host Bridge. SCI7 carries separate diagnostic text.
- The 1 ms GPT0 ISR counts and sets flags. `loop()` consumes flags for LED/Log work.

## Build and operation

{english_steps}
## Detailed guide

The detailed guide is in Traditional Chinese: [Markdown](docs/PROJECT_GUIDE.md), [offline HTML](docs/PROJECT_GUIDE.html), [PDF](docs/PROJECT_GUIDE.pdf).

- [Wiring and power](docs/PROJECT_GUIDE.html#接線與供電)
- [Boot mode and onboard J-Link](docs/PROJECT_GUIDE.html#Boot-mode-與版載-J-Link)
- [Mechanisms and source](docs/PROJECT_GUIDE.html#機制與原始碼)

Paired projects: `{boot}` and `{app}`. Standalone example: `{transfer}`.

Keep J16 open for normal Flash execution. J10 DEBUG USB provides onboard J-Link/SWD programming.
SCI7 Log uses a separate 3.3-V-compatible USB-UART adapter on J23; it is independent of the debug connection.
"""
        if role == "Boot":
            mechanisms = f"""## 啟動與 Boot／App 交接

```mermaid
{boot_start_flow(bus)}```

- 冷啟動或外部重置不採信舊 RAM request。
- 軟體重置只消費一次具簽章與反碼的 ENTER request。
- 有效且未開始寫入的 App，在 Boot 閒置 30 秒後恢復執行。
- 第一個實際 WRITE 開始擦除後，Boot 保持更新／復原狀態。

## 接收、驗證與更新

```mermaid
{BOOT_UPDATE}```

- START 核對完整 metadata、版本政策與映像範圍，保留既有逐區塊擦除機制。
- 每個 32 KiB 區塊在第一個 WRITE 時擦除。
- ordered 4-byte writes 聚合為 128-byte 實體 program page。
- 最後不足一頁的部分以 FF 補齊，隨後檢查 trailer CRC、metadata 與全部向量。
- Flash PE 期間，作用中的 ISR、callback、常數與所需函式位於 RAM。
- RAM 執行區保留至少 12 bytes 的已初始化預取尾端。
"""
        elif role == "App":
            mechanisms = f"""## App 命令與返回 Boot

```mermaid
{app_start_flow(bus)}```

- App 啟動核對 Boot 交接標記及 installed image。
- INFO、metadata readback 與診斷回覆來自目前裝置。
- ENTER 的重置動作只允許在完整實體回覆完成後執行一次。
- 回覆失敗、逾時或放棄時取消 pending reset。
- `app_image_config.h` 管理 App version、build 與版本順序政策。
"""
        else:
            selected_flow = TRANSFER_FLOW.replace("SCI8 RX or IIC2 events", "IIC2 events" if bus == "I2C" else "SCI8 RX")
            selected_flow = selected_flow.replace("Bounded RAM queue or mailbox", "STOP mailbox" if bus == "I2C" else "Bounded RAM RX ring")
            mechanisms = f"""## 傳輸與前景排程

```mermaid
{selected_flow}```

- ISR 僅收資料、更新有界狀態或設定 timer 旗標。
- 封包驗證、回覆、LED 與文字輸出在前景處理。
- {('I2C 使用 STOP 分隔的 mailbox。' if bus == 'I2C' else '資料介面使用 SCI8 RAM ring。')}
- PING／ECHO 與串流測試使用診斷資料，不安裝 App。
"""
        data_wiring = ("| I2C SCL | IIC2 / P512 | J24-10 |\n| I2C SDA | IIC2 / P511 | J24-9 |" if bus == "I2C" else
                       "| Device data TX | SCI8 / P105 | PMOD2 J25-2 |\n| Device data RX | SCI8 / P104 | PMOD2 J25-3 |")
        artifact = f"""- `Debug/{name}.elf`：e² studio／J-Link 使用。
- `Debug/{name}.hex`：目前角色的 programmer 映像。
- `Debug/{name}.srec` 與 `.map`：相同建置的映像／連結資料。
"""
        if role == "App":
            artifact += f"""- `Debug/{name}_update.bin`：Tool 的 App 更新檔。
- `test_bins/auto/`：保留相同可執行 App，延伸 FF 尾端並重算 metadata size／CRC。
- 測試尺寸：64、128、256、512、1024、1952 KiB。
"""
        packet_notes = ("""- command `0x24` 進入診斷 CRC128 串流。
- Boot 以 START 進入更新串流，SOH block 為 128 bytes。
- block 使用 CRC16/XMODEM，最後一個傳輸 block 以 `0x1A` 補齊。
- 更新資料使用 SOH／EOT 串流，framed WRITE／END 適用於 UART ISP／I2C ISP。
- EOT 完成後才回 ACK，App／Transfer 的串流 sink 僅核對資料 CRC32。
""" if bus == "Xmodem" else "")
        if bus == "I2C":
            packet_notes += """- 每個 request 由 STOP 分隔，整個候選 frame 一起驗證。
- 固定 111-byte read window 以 BUSY `0x00` 或 READY `0xA5` 開頭。
- TX buffer 預載不代表完成，必須確認實際 byte count、master NACK 與 STOP。
- ERI wrapper 在 FSP 清除狀態前擷取 STOP／NACK。
- Driver TX buffer 保留兩個 FF look-ahead bytes，處理預載計數邊界。Host 仍只讀 111 bytes。
"""
        guide = f"""# EK-RA6M3 {bus} {kind}指南

[繁體中文 README](../README.md) · [English README](../README.en.md)

{purpose}

PC／MCU Host Bridge／RA6M3 Device 為三個角色。此工程執行 Device 端功能。
資料介面與 Log 使用不同接線。

## 快速目錄

- [接線與供電](#接線與供電)
- [Boot mode 與版載 J-Link](#Boot-mode-與版載-J-Link)
- [e² studio 建置與輸出](#e²-studio-建置與輸出)
- [Tool 操作](#Tool-操作)
- [封包格式](#封包格式)
- [機制與原始碼](#機制與原始碼)

## 接線與供電

| 用途 | MCU 訊號 | EVB 接點 |
| --- | --- | --- |
{data_wiring}
| Log TX | SCI7 / P613 | J23-2 |
| Log RX | SCI7 / P614 | J23-1 |
| LED1 | P403，active-high | 板載藍色 LED，E27 保持連通 |
| 共地 | GND | 例如 PMOD2 J25-5 |

- UART TX 交叉接至對端 RX，所有裝置共地。
- 本板 I/O 使用相容的 3.3 V 訊號。Host 電壓不相容時，使用合適的位準轉換。
- PMOD／mikroBUS／shield 保持與上述訊號相容，避免額外模組共用相同腳位。
- IIC2 板上 R11／R41 提供 1.5 kΩ 上拉至 3.3 V。
- Device 的 SCI8 通道號不是 Tool 的 Bridge port 編號。Bridge port 依 Host 實際接線選擇。
- Tool 共用文件的 Device Log／UART0 Log 用語，在本範例對應獨立 SCI7。

## Boot mode 與版載 J-Link

- J10 DEBUG USB：版載 SEGGER J-Link，介面選 SWD。
- J8：1–2。J9：開路。J29：四組短路帽保持接上。
- J16：開路，從使用者 Flash 啟動。
- J16 短路後重置會選擇 MCU ROM SCI／USB loader。
- P201／MD 保留給硬體啟動模式，不設定為 GPIO 輸出。
- J15 預設 1–2，用於 USB FS 電源路徑。
- 本範例 Log 從 J23 另接 USB-UART。J-Link 連線與 Log 分開。

## e² studio 建置與輸出

1. 以 **Existing Projects into Workspace** 匯入目前工程。
2. 確認 FSP 6.7.0、R7FA6M3AH3CFC、EK-RA6M3 與 LLVM22.1.0。
3. 開啟 `configuration.xml` 檢視 Stack、Pins 與 Clock。
4. 修改 FSP 設定後，明確執行 **Generate Project Content**。
5. 執行 **Project → Build Project**。

建置會檢查既有設定並產生目前角色的映像。正常建置保留可編輯 FSP 設定。
`build.bat` 為可選的自動化入口。IDE 建置是主要操作方式。

{artifact}
預設時鐘為 24 MHz 晶體、PLL240 MHz、CPU/PCLKA/PCLKD120 MHz、PCLKB/FCLK60 MHz。
GPT0 每 1 ms 進入 `tmr_1ms_IRQ()`，每 500 ms／1000 ms 設定旗標。
`loop()` 在短臨界區取走旗標，再執行 LED／Log。

## Tool 操作

Tool 需具備 A3V1／RA6M3 映像識別支援。Host Link 仍使用已支援的 MCU Host Bridge。
Device 介面的預設值為 {rate}。

{operations}
Boot 預設靜默。App／Transfer 每秒輸出 ALIVE，並於啟動時列出 Log 接腳。
Log 或 LED 失敗各自保留錯誤狀態。
初始化失敗不會顯示 ISP ready。

未知結果先保留 Tool Log 與 JSON／HTML report，再以唯讀 Discover／metadata readback 確認狀態。
未確認的 END／EOT 不會授權自動重寫。

## 封包格式

- Framed control：`IS`、version、type、LE16 sequence、command、status、LE16 length、payload、LE32 CRC32。
- header 為 10 bytes，payload 上限 96 bytes，完整 frame 上限 110 bytes。
- CRC32/ISO-HDLC 涵蓋 header 與 payload。
- metadata 為 256 bytes，使用四個 64-byte 片段 staging／readback。
- 共用 INFO：`01`。App ENTER：`02`。App／Boot READ_METADATA：`08`。
- Boot 更新 command：METADATA `03`、START `04`、WRITE `05`、END `06`、ABORT `07`。
- PING `20`、ECHO `21` 與診斷計數器由 App／Transfer 提供。
{packet_notes}
## A3V1 映像配置

| 區域 | 位址或大小 |
| --- | --- |
| Boot | `0x00000000`–`0x0000FFFF`，64 KiB |
| App 更新區 | `0x00010000`–`0x001F7FFF`，1952 KiB |
| 保留最後區塊 | `0x001F8000`–`0x001FFFFF`，32 KiB |
| Entry prefix | App + `0x000`，SP／Thumb reset |
| Metadata | App + `0x100`，256 bytes |
| A3V1 descriptor | App + `0x200`，32 bytes |
| 完整向量表 | App + `0x400`，112 entries |
| 可執行碼起點 | App + `0x600` |
| CRC32 | BIN 最後 4 bytes，little-endian |
| RAM 交接保留 | `0x2007FFE0`–`0x2007FFFF`，32 bytes |

standalone Transfer 僅使用自己的 programmer 映像。

{mechanisms}
## 機制與原始碼

| 原始碼 | 責任 |
| --- | --- |
| `src/custom_func.c/.h` | `hardware_init()`、`loop()`、timer 旗標、LED 與 `SendChar()` |
| `src/misc_config.c/.h` | 旗標與 buffer 操作、dump helpers |
| `src/retarget.c/.h`、`retarget_full.inc` | 完整 `tiny_printf()` 格式器與獨立 Log |
| `src/hal/device/` | FSP board adapter、資料通道{('與 reset／handoff' if role != 'Transfer' else '')} |
| `src/hal/isp/` | frame、role command、CRC128 與前景 orchestration |
| `src/hal/image/` | metadata、A3V1 layout 與 installed-image gate |

配對 Boot 工程的 `src/hal/flash/` 另管理 HP Flash API 與 128-byte page writer。
App／Transfer 不注入 erase／program callback。
每個工程保有自己的 source、FSP configuration 與建置工具。

配對工程：`{boot}`、`{app}`。
相同介面的 standalone 工程：`{transfer}`。

## 參考資料

- [EK-RA6M3 v1 使用手冊](https://www.renesas.com/en/document/mat/ek-ra6m3-v1-users-manual)
- [Renesas FSP](https://github.com/renesas/fsp)，此工程選用 6.7.0。
- [Tool 操作指南](https://released.github.io/slide_simple_renesas_isp_tool/)

實板驗證需涵蓋 standalone 執行、資料傳輸、default／大尺寸 App 更新與重啟。
建置及記憶體模型不代表電氣條件與實際 Flash／開機時序已驗證。
"""
        if role != "Boot":
            readme += "\n" + terminal_readme(role)
            english += "\n" + terminal_readme(role, True)
        if role == "Boot":
            readme = readme.replace('- Log：獨立 SCI7。1 ms GPT0 中斷計數與舉旗標，`loop()` 處理 LED／Log。\n', '')
            english = english.replace('- The PC communicates through an MCU Host Bridge. SCI7 carries separate diagnostic text.\n', '')
            english = english.replace('- The 1 ms GPT0 ISR counts and sets flags. `loop()` consumes flags for LED/Log work.\n', '')
            readme += "\n" + boot_startup_readme()
            english += "\n" + boot_startup_readme(True)
            if bus == "Xmodem" and 'RA6 XBOOT | Xmodem Boot' in (root / 'src/custom_func.c').read_text(encoding='utf-8-sig'):
                readme = readme.replace('一般 Boot 建置會檢查實際 linked startup 順序。Boot 保持靜默。',
                                        '一般 Boot 建置會檢查實際 linked startup 順序。SCI7 開機與逐頁診斷文字由 `RA6M3_BOOT_LOG_ENABLE` 控制。')
                english = english.replace('The normal Boot build audits the linked startup order. Boot remains silent.',
                                          'The normal Boot build audits the linked startup order. `RA6M3_BOOT_LOG_ENABLE` controls SCI7 startup and per-page diagnostic text.')
                readme += '\n' + xmodem_boot_log_readme()
                english += '\n' + xmodem_boot_log_readme(True)
                guide = guide.replace('Boot 預設靜默。App／Transfer 每秒輸出 ALIVE，並於啟動時列出 Log 接腳。',
                                      xmodem_boot_log_readme().strip())
        if bus != "I2C" and role != "Transfer":
            readme += "\n" + uart_startup_readme()
            english += "\n" + uart_startup_readme(True)
        readme += "\n" + readme_entry(name)
        english += "\n" + readme_entry(name, True)
        if bus == "UART":
            readme += "\n" + uart_validation_readme(role)
            english += "\n" + uart_validation_readme(role, True)
        if bus == "Xmodem":
            readme += "\n" + xmodem_workflow_readme()
            english += "\n" + xmodem_workflow_readme(True)
            guide += "\n" + xmodem_workflow_readme()
        text(root / "README.md", readme)
        text(root / "README.en.md", english)
        text(root / "docs/PROJECT_GUIDE.md", guide)
        agents = (root / "AGENTS.md").read_text(encoding="utf-8")
        if "## Independent ISP derivative" not in agents:
            agents += f"\n## Independent ISP derivative\n\nCurrent role: {role}; interface: {bus}.\n"
            agents += "Preserve project-local hardware_init/loop and ISR-owned flags. Normal builds validate existing FSP output; configuration generation is explicit.\n"
            agents += "Boot owns Flash erase/program. App-only builds preserve the paired Boot and exclude option/ID regions. Transfer has no Flash callbacks.\n"
            agents += "Keep full retarget sources and the independent SCI7 Log. Data uses SCI8 or IIC2. Do not program a board or publish without the separate acceptance gate.\n"
            text(root / "AGENTS.md", agents)
        print("GUIDE=" + name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parent", required=True, type=Path)
    parser.add_argument("--project", action="append")
    args = parser.parse_args()
    generate(args.parent.resolve(), args.project)
