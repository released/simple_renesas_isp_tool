# FirmwareUpgradeTool 多匯流排設計與操作

本文件整理 CAN／CAN FD、UART／Xmodem／I2C device 更新與通訊驗證，以及 Host App 自身更新。
Tool 以 live 裝置資訊及 BIN metadata 核對更新目的地。

<!-- PUBLIC_RESOURCES_BEGIN -->
<a id="downloads"></a>

## 下載與操作總覽

[MCU 範例 GitHub 入口：依型號與介面選擇 Transfer／Boot／App](#sample-repositories)

- Host 透過 Host Link 連接 PC，再經選定的 CAN、UART 或 I2C 連接 device。
- F13／F24 (MCU CAN device) 與 RH850 各自具有獨立的 Transfer／Boot／App 工程。
- F24 (MCU CAN host) 使用獨立的 Bridge Boot／App，透過 Misc／UART 更新自身 App。


- 以下連結提供 Tool、MCU host 與 MCU device 的下載及工程說明。
- 首次安裝Boot使用燒錄器，之後更新App才使用對應的Tool流程。
- 不可把Host與Device映像互換。


| 項目 | 下載／原始碼／說明 | 適用方式 |
| --- | --- | --- |
| PC Tool | [Windows EXE](https://raw.githubusercontent.com/released/simple_renesas_isp_tool/main/build/FirmwareUpgradeTool.exe)／[完整原始碼](https://github.com/released/simple_renesas_isp_tool) | Windows x64<br>先安裝實際VCOM所需driver，再選COM並Probe Host |
| F24 (MCU CAN host) Boot | [Boot專案](https://github.com/released/simple_renesas_isp_tool/tree/main/firmware/RL78_F24_Bridge_boot)／[Boot MOT](https://raw.githubusercontent.com/released/simple_renesas_isp_tool/main/firmware/RL78_F24_Bridge_boot/DefaultBuild/RL78_F24_Bridge_boot.mot) | 首次以燒錄器安裝<br>Misc不更新Boot |
| F24 (MCU CAN host) App | [App專案](https://github.com/released/simple_renesas_isp_tool/tree/main/firmware/RL78_F24_Bridge_app)／[Misc 更新 BIN](https://raw.githubusercontent.com/released/simple_renesas_isp_tool/main/firmware/RL78_F24_Bridge_app/DefaultBuild/RL78_F24_Bridge_app_bridge_update.bin)／[燒錄器初裝 App MOT](https://raw.githubusercontent.com/released/simple_renesas_isp_tool/main/firmware/RL78_F24_Bridge_app/DefaultBuild/RL78_F24_Bridge_app_flash.mot) | Misc 載入 `_bridge_update.bin`，使用 UART115200<br>`_flash.mot` 搭配 Boot MOT 供燒錄器初裝 |

<!-- SAMPLE_REPOSITORIES_BEGIN -->
<a id="sample-repositories"></a>

### MCU 範例 GitHub 入口

依 MCU 與介面選擇獨立的 Custom Transfer、Boot 或 App repository。

- [RL78](#sample-repositories-rl78)：[F13](#sample-repositories-f13)／[F24](#sample-repositories-f24)／[G16](#sample-repositories-g16)／[G22](#sample-repositories-g22)
- [RH850](#sample-repositories-rh850)
- [RA6M3](#sample-repositories-ra6)

- Custom Transfer 使用自己的燒錄器映像，執行通訊測試。
- Boot 使用燒錄器初次安裝。
- App repository 提供來源碼與配對的更新 BIN。
- 工程與接線連結包含 MCU 設定、映像契約及實板紀錄。

<a id="sample-repositories-rl78"></a>

<a id="sample-repositories-f13"></a>

#### RL78/F13

| 介面 | Custom Transfer | Boot | App | 工程與接線 |
| --- | --- | --- | --- | --- |
| CAN | [Transfer](https://github.com/released/RL78_F13_CAN_Transfer) | [Boot](https://github.com/released/RL78_F13_Boot_loader_CAN) | [App](https://github.com/released/RL78_F13_Boot_loader_CAN_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/can-device.html#upgrade-f13-can) |
| UART | [Transfer](https://github.com/released/RL78_F13_UART_Transfer) | [Boot](https://github.com/released/RL78_F13_ISP_Boot_loader_UART) | [App](https://github.com/released/RL78_F13_ISP_Boot_loader_UART_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/uart-device.html#upgrade-f13-uart) |
| I2C | [Transfer](https://github.com/released/RL78_F13_I2C_Slave_Transfer) | [Boot](https://github.com/released/RL78_F13_ISP_Boot_loader_I2C) | [App](https://github.com/released/RL78_F13_ISP_Boot_loader_I2C_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/i2c-device.html#upgrade-f13-i2c) |
| Xmodem | [Transfer](https://github.com/released/RL78_F13_Xmodem_Transfer) | [Boot](https://github.com/released/RL78_F13_ISP_Boot_loader_Xmodem) | [App](https://github.com/released/RL78_F13_ISP_Boot_loader_Xmodem_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/xmodem-device.html#upgrade-f13-xmodem) |

<a id="sample-repositories-f24"></a>

#### RL78/F24

| 介面 | Custom Transfer | Boot | App | 工程與接線 |
| --- | --- | --- | --- | --- |
| CAN | [Transfer](https://github.com/released/RL78_F24_CAN_Transfer) | [Boot](https://github.com/released/RL78_F24_Boot_loader_CAN) | [App](https://github.com/released/RL78_F24_Boot_loader_CAN_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/can-device.html#upgrade-f24-can) |
| CAN FD | [Transfer](https://github.com/released/RL78_F24_CAN_FD_Transfer) | [Boot](https://github.com/released/RL78_F24_Boot_loader_CAN_FD) | [App](https://github.com/released/RL78_F24_Boot_loader_CAN_FD_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/can-fd-device.html#upgrade-f24-can-fd) |
| UART | [Transfer](https://github.com/released/RL78_F24_UART_Transfer) | [Boot](https://github.com/released/RL78_F24_ISP_Boot_loader_UART) | [App](https://github.com/released/RL78_F24_ISP_Boot_loader_UART_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/uart-device.html#upgrade-f24-uart) |
| I2C | [Transfer](https://github.com/released/RL78_F24_I2C_Slave_Transfer) | [Boot](https://github.com/released/RL78_F24_ISP_Boot_loader_I2C) | [App](https://github.com/released/RL78_F24_ISP_Boot_loader_I2C_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/i2c-device.html#upgrade-f24-i2c) |
| Xmodem | [Transfer](https://github.com/released/RL78_F24_Xmodem_Transfer) | [Boot](https://github.com/released/RL78_F24_ISP_Boot_loader_Xmodem) | [App](https://github.com/released/RL78_F24_ISP_Boot_loader_Xmodem_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/xmodem-device.html#upgrade-f24-xmodem) |

<a id="sample-repositories-g16"></a>

#### RL78/G16

| 介面 | Custom Transfer | Boot | App | 工程與接線 |
| --- | --- | --- | --- | --- |
| UART | [Transfer](https://github.com/released/RL78_G16_UART_Transfer) | [Boot](https://github.com/released/RL78_G16_ISP_Boot_loader_UART) | [App](https://github.com/released/RL78_G16_ISP_Boot_loader_UART_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/uart-device.html#upgrade-g16-uart) |
| I2C | [Transfer](https://github.com/released/RL78_G16_I2C_Slave_Transfer) | [Boot](https://github.com/released/RL78_G16_ISP_Boot_loader_I2C) | [App](https://github.com/released/RL78_G16_ISP_Boot_loader_I2C_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/i2c-device.html#upgrade-g16-i2c) |
| Xmodem | [Transfer](https://github.com/released/RL78_G16_Xmodem_Transfer) | [Boot](https://github.com/released/RL78_G16_ISP_Boot_loader_Xmodem) | [App](https://github.com/released/RL78_G16_ISP_Boot_loader_Xmodem_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/xmodem-device.html#upgrade-g16-xmodem) |

<a id="sample-repositories-g22"></a>

#### RL78/G22

| 介面 | Custom Transfer | Boot | App | 工程與接線 |
| --- | --- | --- | --- | --- |
| UART | [Transfer](https://github.com/released/RL78_G22_UART_Transfer) | [Boot](https://github.com/released/RL78_G22_ISP_Boot_loader_UART) | [App](https://github.com/released/RL78_G22_ISP_Boot_loader_UART_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/uart-device.html#upgrade-g22-uart) |
| I2C | [Transfer](https://github.com/released/RL78_G22_I2C_Slave_Transfer) | [Boot](https://github.com/released/RL78_G22_ISP_Boot_loader_I2C) | [App](https://github.com/released/RL78_G22_ISP_Boot_loader_I2C_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/i2c-device.html#upgrade-g22-i2c) |
| Xmodem | [Transfer](https://github.com/released/RL78_G22_Xmodem_Transfer) | [Boot](https://github.com/released/RL78_G22_ISP_Boot_loader_Xmodem) | [App](https://github.com/released/RL78_G22_ISP_Boot_loader_Xmodem_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RL78/xmodem-device.html#upgrade-g22-xmodem) |

<a id="sample-repositories-rh850"></a>

#### RH850/F1KM

| 介面 | Custom Transfer | Boot | App | 工程與接線 |
| --- | --- | --- | --- | --- |
| CAN | [Transfer](https://github.com/released/Sample_Project_RH850_S1_CAN_Transfer) | [Boot](https://github.com/released/Sample_Project_RH850_S1_Boot_loader_CAN) | [App](https://github.com/released/Sample_Project_RH850_S1_Boot_loader_CAN_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RH850/can-device.html#upgrade-rh850-can) |
| CAN FD | [Transfer](https://github.com/released/Sample_Project_RH850_S1_CAN_FD_Transfer) | [Boot](https://github.com/released/Sample_Project_RH850_S1_Boot_loader_CAN_FD) | [App](https://github.com/released/Sample_Project_RH850_S1_Boot_loader_CAN_FD_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RH850/can-fd-device.html#upgrade-rh850-can-fd) |
| UART | [Transfer](https://github.com/released/Sample_Project_RH850_S1_UART_Transfer) | [Boot](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_UART) | [App](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_UART_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RH850/uart-device.html#upgrade-rh850-uart) |
| I2C | [Transfer](https://github.com/released/Sample_Project_RH850_S1_I2C_Slave_Transfer) | [Boot](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_I2C) | [App](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_I2C_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RH850/i2c-device.html#upgrade-rh850-i2c) |
| Xmodem | [Transfer](https://github.com/released/Sample_Project_RH850_S1_Xmodem_Transfer) | [Boot](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem) | [App](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RH850/xmodem-device.html#upgrade-rh850-xmodem) |

<a id="sample-repositories-ra6"></a>

#### RA6M3

| 介面 | Custom Transfer | Boot | App | 工程與接線 |
| --- | --- | --- | --- | --- |
| I2C | [Transfer](https://github.com/released/Sample_Project_RA6M3_I2C_Slave_Transfer) | [Boot](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_I2C) | [App](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_I2C_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RA6/i2c-device.html#upgrade-ra6m3-i2c) |
| UART | [Transfer](https://github.com/released/Sample_Project_RA6M3_UART_Transfer) | [Boot](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_UART) | [App](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_UART_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RA6/uart-device.html#upgrade-ra6m3-uart) |
| Xmodem | [Transfer](https://github.com/released/Sample_Project_RA6M3_Xmodem_Transfer) | [Boot](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_Xmodem) | [App](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_Xmodem_app) | [設定與接線](https://released.github.io/slide_boot_loader_for_RA6/xmodem-device.html#upgrade-ra6m3-xmodem) |

<!-- SAMPLE_REPOSITORIES_END -->

- F24 host firmware 使用完整 Tool repository，包含 firmware 共用來源與 scripts。
- Device 的 Boot、App 與 Transfer 各自持有來源、設定與工具，可分開建置。
- App-only 建置不需要 Boot checkout。
- 實際搭配安裝的 Boot／App 仍須符合 metadata、IRQ ABI、通訊與分區契約。
- 以 CS+ 開啟 App 的 `.mtpj` 並執行 Build／Rebuild，既有 hooks 自動產生、封裝及驗證。


### 交付檔與安裝範圍

F13 CAN 安裝與更新檔：

- [Boot 專用 HEX](https://raw.githubusercontent.com/released/RL78_F13_Boot_loader_CAN/main/DefaultBuild/boot0000_1FFF.hex)：範圍為 `0x0000..0x1FFF`，不包含 App。
- [初裝合併 HEX](https://raw.githubusercontent.com/released/RL78_F13_Boot_loader_CAN_app/main/boot_app.hex)：供燒錄器整體初裝。
- [CAN 更新 BIN](https://raw.githubusercontent.com/released/RL78_F13_Boot_loader_CAN_app/main/DefaultBuild/RL78_F13_Boot_loader_CAN_app_update.bin)：用於 Tool 的 CAN App 更新。

- Boot 使用燒錄器安裝。
- 日常 App 更新才在 Tool 載入 BIN。
- F24 host 的 `_bridge_update.bin` 用於 Misc。
- F13 device 的 `_update.bin` 用於 CAN。
- F24 host 更新寫入完成後，按 `Run Validated Bridge App` 啟動並重新確認 Host App。


- HEX（Intel HEX）與 MOT（Motorola S-record）含位址記錄。
- BIN 為連續映像資料，Tool 依 metadata 與 live Boot 契約核對目的地。
- 副檔名不能互換，檔案的文字大小也不等於 Flash 程式大小。


- F13 App 根目錄 `boot_app.hex` 包含 Boot、App 與剩餘區域的 `0xFF`，供燒錄器整體初裝。
- 同目錄 `boot_app.bin` 內容相同，僅供需要 raw binary 的燒錄方式使用，起點為 `0x0000`。
- 它不是 CAN 更新 BIN。
- 僅更新 App 時使用上述 CAN 更新 BIN，不使用合併映像。


- F24 App 原始 `.mot` 與 F13 原始專案 `.hex` 是編譯／封裝輸入。
- 正式安裝使用已加入 metadata／CRC 的 `_flash.mot`、`flash_app_variable_CRC.hex` 或配套合併 HEX。
- 日常更新使用對應的更新 BIN。
- 以燒錄器重燒 Boot／App 前，核對實際 MCU、檔案位址及 erase 設定。
- 分區映像不代表燒錄器一定採分區擦除。


### 操作與工程入口

| 想了解的動作 | 網站操作／流程圖 | Tool docs中的詳細說明 |
| --- | --- | --- |
| Tool／F24 (MCU CAN host) 流程與責任 | [Tool與bridge動作圖](https://released.github.io/slide_simple_renesas_isp_tool/#tool-bridge-flow) | [多介面架構與流程](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/MULTIBUS_TOOL_GUIDE_zh-TW.md) |
| MCU CAN device Boot啟動、ENTER與逾時 | [Boot→App完整條件圖](https://released.github.io/slide_boot_loader_for_RL78/#f13-boot-decision) | [Boot decision與更新流程](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/F13_BOOT_UPDATE_FLOW_zh-TW.md) |
| Tool operation | [COM／Host識別與操作起點](https://released.github.io/slide_simple_renesas_isp_tool/#tool-operation) | [共用畫面與操作指南](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/SHARED_CONSOLE_BRIDGE_GUIDE_zh-TW.md) |
| 更新確認／診斷／報告 | [App 確認、差異與驗證表](https://released.github.io/slide_simple_renesas_isp_tool/#update-confirmation) | [更新確認與驗證紀錄](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/UPDATE_VALIDATION_zh-TW.md) |
| 更新F24 (MCU CAN host) App | [Misc：Host App更新圖與RUN](https://released.github.io/slide_simple_renesas_isp_tool/#host-bridge-firmware) | [F24 UART自更新協定](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/BRIDGE_SELF_UPDATE_PROTOCOL.md) |
| Classical CAN device App 更新 | [CAN：驗證、Enter Boot、更新與確認](https://released.github.io/slide_simple_renesas_isp_tool/#f13-device-update) | [CAN區塊更新及保護](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/CAN_BLOCK_TRANSFER_V5_zh-TW.md) |
| Classical CAN Custom Transfer 通訊驗證 | [Custom Transfer 操作](https://released.github.io/slide_simple_renesas_isp_tool/#custom-transfer) | [通訊測試協定](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/F13_TRANSFER_PROTOCOL.md) |
| CAN FD device App 更新 | [CAN FD：設定、更新與 App 確認](https://released.github.io/slide_simple_renesas_isp_tool/#can-fd-update) | [CAN FD 更新說明](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/CAN_FD_UPDATE_zh-TW.md#can-fd-update) |
| CAN FD Custom Transfer 通訊驗證 | [Discover／Transfer Test 操作](https://released.github.io/slide_simple_renesas_isp_tool/#can-fd-custom-transfer) | [CAN FD 通訊測試說明](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/CAN_FD_UPDATE_zh-TW.md#can-fd-custom-transfer) |
| Boot code如何移植 | [Boot/App移植與向量工程](https://released.github.io/slide_boot_loader_for_RL78/#boot-app-porting) | [完整移植指南](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/RL78_BOOT_APP_PORTING_GUIDE_zh-TW.md) |

<a id="tool-bridge-flow"></a>

- [CAN 更新逐層導讀](https://released.github.io/slide_simple_renesas_isp_tool/#can-update-walkthrough) 對照 Tool 操作／BIN 驗證、MCU CAN host 轉送、MCU CAN device metadata／receive／Flash。
- [MD](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/CAN_UPDATE_WALKTHROUGH_zh-TW.md)／[PDF](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/CAN_UPDATE_WALKTHROUGH_zh-TW.pdf)提供相同內容的離線版本。


Flash mapping、metadata全部256個byte的address／範例值、產生與解析程式，以及CAN逐byte格式，
集中於[Flash／Metadata／CAN移植對照](https://released.github.io/slide_boot_loader_for_RL78/#flash-metadata-can-reference)。

<!-- PUBLIC_RESOURCES_END -->

## 1. 目前功能

| 功能 | 操作 |
| --- | --- |
| CAN | 自測、Custom Transfer、device App 更新 |
| I2C | I2C ISP、Custom Transfer<br>G16 Reference 為獨立唯讀探索 |
| UART / Xmodem | UART ISP、XMODEM-CRC 更新及獨立 Transfer |
| Misc | Host App UART 更新 |

## 2. 分層與 port 選擇

```mermaid
flowchart TD
    UI["共用 UI：CAN / UART / I2C / Misc、image、log、status"] --> W["單一 worker：session 與取消／清理"]
    W --> T["PC target protocol：CAN / UART / Xmodem / I2C ISP 與 Transfer"]
    T --> C["CanHost Client"]
    T --> I["I2cHost Client"]
    T --> U["UartHost Client：UART / Xmodem"]
    C --> L["Host Link v2：binary UART、128-byte payload"]
    I --> L
    U --> L
    L --> B["bridge API：能力／port 探索、通用傳輸"]
    B --> F["MCU CAN host backend：port 與 registers"]
    B --> R["各板 backend：同名 API、各自 driver／registers"]
```

- GET_PORT_INFO 回報每種 bus 的 count、port ID、route label、rate mask、TX/RX 上限，以及 repeated-start／CAN FD 能力。
- 選單只列出 firmware 啟用的 port。
- port ID 是 backend 編號，不等於電路圖 connector 編號。
- 未宣告 port catalog 的 CAN bridge 僅列出 CAN0。
- I2C 操作需具有對應能力。


- 目前 F24：CAN TX P10、RX P11、STB P12。
- UART TX P15、RX P16。
- IICA0 SCL P62、SDA P63。
- F24 I2C速度依port能力選擇100／400kHz。
- 範例使用100kHz。
- RA 板的多組 CAN / IIC 接線僅為設計參考，需由各板 firmware 明確宣告。


## 3. 使用 CAN

- 保留既有 Custom Transfer 與 CAN Upgrade。
- 請先 Open + Probe Host，再選 bridge CAN port。
- CAN rate 經 UART SET_CAN_CONFIG 在 CAN stopped 時切換。
- 不是透過 CAN 500K 發出變速 command。
- F24 支援 Classical 250K / 500K / 1M，CAN FD nominal 相同、data 固定 2M。
- bridge 變速不會同時修改 target 的設定。
- 仍需與 target／image metadata 一致。


- Bridge Board Self Test 是實體 CAN 訊號測試：STD ID 0x123、DLC8，每秒 11 22 33 44 55 66 77 counter。
- 每次啟動 counter 從 00 遞增。
- 需搭配 CAN analyzer 觀察，tool TX log 不是波形量測證據。

<!-- TRANSFER_EXAMPLES_BEGIN -->
Custom Transfer 搭配 device 的獨立 Transfer 工程。
測試包含 DEVICE_INFO、PING、ECHO、PATTERN、STATS，過程不擦寫 App Flash，也不使用更新 BIN。

### CAN_Transfer 範例分類

| MCU device／模式 | 範例原始碼 | Tool 設定 | 操作與對照 |
| --- | --- | --- | --- |
| F13 Classical CAN | [RL78_F13_CAN_Transfer](https://github.com/released/RL78_F13_CAN_Transfer) | Classical CAN／500K | [F13 量測範例](https://released.github.io/slide_simple_renesas_isp_tool/#f13-transfer-example) |
| F24 Classical CAN | [RL78_F24_CAN_Transfer](https://github.com/released/RL78_F24_CAN_Transfer) | Classical CAN／500K | [F24 操作與截圖](https://released.github.io/slide_simple_renesas_isp_tool/#f24-custom-transfer-example) |
| F24 CAN FD | [RL78_F24_CAN_FD_Transfer](https://github.com/released/RL78_F24_CAN_FD_Transfer) | CAN FD／500K／2M、BRS | [CAN FD 操作與中斷接收](https://released.github.io/slide_simple_renesas_isp_tool/#can-fd-custom-transfer) |
| RH850 Classical CAN | [工程與 EVM 接線](https://released.github.io/slide_boot_loader_for_RH850/can-device.html#rh850-can-device) | Classical CAN／500K | Device 啟用 CAN1／CAN4，依實際接線逐一測試 |
| RH850 CAN FD | [工程與 FD 設定](https://released.github.io/slide_boot_loader_for_RH850/can-device.html#guide-can-device-5) | CAN FD／500K／2M、BRS | 使用 FD Transfer，核對 8-byte 命令及 64-byte ECHO |

### Classical CAN 操作

1. 燒錄 device Transfer 工程並上電。
2. Tool 選擇 Custom Transfer、Classical500K。
3. 按 `Discover Test Target`，核對回覆的 part／target／protocol。
4. 按 `Transfer Test`。
5. 使用 PC log、device UART TRACE 與 analyzer trace 比對 sequence、command、payload、CRC 及 counters。
6. `Export Summary` 匯出結果。

Request 使用 standard `0x710`，response 使用 `0x711`，DLC8。
Payload Byte7 為 CRC-8/ATM。

<!-- TRANSFER_EXAMPLES_END -->

MCU CAN device 的 Boot 啟動條件與 App 工程設定，見 [MCU CAN device 章節](https://released.github.io/slide_boot_loader_for_RL78/)。

<!-- TRANSFER_DIAGNOSTICS_BEGIN -->
<a id="transfer-diagnostics"></a>

### Custom Transfer 診斷

Device UART（P15／P16，115200）的啟動與錯誤訊息，可對照初始化、CAN 連線及封包處理。

| Device UART 欄位 | 意義與核對方式 |
| --- | --- |
| `CAN init: OK/FAIL`、`result` | CAN 初始化結果<br>`0x0000` 表示成功，非零值依各 MCU driver 定義 |
| `global_status`／`channel_status` | F24 controller 原始狀態<br>保留完整值供診斷，不與 F13 的狀態數值直接比較 |
| `stage` | F24 初始化階段<br>`5` 表示 ready，未完成的 `1..4` 見下表 |
| `CAN config` | 編譯設定：Classical 500K、request `0x710`、response `0x711`、filter `0x710/0x7FF` |
| `STB=P12_LOW/HIGH` | MCU 的 P12 output latch<br>成功後應為 LOW，初始化失敗維持 HIGH。這不是供電或腳位電壓量測 |
| `TRACE CT RX/TX` | ID、DLC、完整資料、sequence、command 與 CRC<br>TX 表示 driver 接受傳送，不等於已收到 CAN ACK |
| `TRACE CT CAN_ERROR` | 已擷取的 Classical CAN 錯誤旗標與名稱<br>重複故障期間最多每 250 ms 輸出一次 |

| F24 stage 1..4 | 檢查位置 | 未通過時的核對方向 |
| ---: | --- | --- |
| 1 | driver configuration | 保留 result，核對 SC 與 clock／CAN 設定 |
| 2 | ID／global／channel reset state | 核對 request ID 與 controller raw status |
| 3 | start communication | 核對 driver result 與 mode transition |
| 4 | communication active | 等待有界<br>逾時回報 WAITING，核對 controller／bus 狀態 |

F24 的 `clock status: OK` 表示時鐘初始化檢查通過，不是頻率量測。
若時鐘初始化未通過，程式保留 standby，且不使用尚未符合 clock 設定的 UART 輸出。

- GET_STATS index 7／8／9 分別是 warning／error-passive／bus-off 擷取計數，index 11 是最後擷取的錯誤旗標。
- F13 由 error ISR 擷取。
- F24 由主迴圈輪詢並清除已觀察旗標，不在 ISR 格式化文字。
- 硬體旗標可能合併多次事件，計數表示軟體擷取次數。
- counter 飽和於 `0xFFFF`。
- `CLEAR_STATS` 會重設統計，因此零次紀錄不等於已量測到沒有實體錯誤。


封包比對與量測條件：

- 封包比對：開啟 Tool 的 `Detailed trace (slower)` 與 Log，另存 device UART 與 analyzer trace。
- F13 接收規則：單筆 standard data `0x710／0x7FF` 送入 RX FIFO0<br>Boot 的 `0x700` 與 raw-block IDs 不適用於 Transfer。
- 連結檢查：`tools/verify_transfer_filter.ps1 -CheckImage` 讀取 map／MOT 核對實際連結的規則表，CS+ 建置也會自動執行。
- 啟動訊息：`F13 Custom Transfer: UART0 ready; starting CAN` 出現在 CAN 初始化前<br>沒有此訊息時，核對 startup／clock／UART，不能以 `TX_END` 推定 Device 主程式已正常執行。
- 速度量測：將 device 的 `CAN_TRANSFER_UART_TRACE_ENABLE` 設為 `0U` 後重建，並關閉 Tool detailed trace<br>錯誤擷取與 GET_STATS 仍運作。

完整 byte／command／counter 定義見 [通訊測試協定](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/F13_TRANSFER_PROTOCOL.md)。
<!-- TRANSFER_DIAGNOSTICS_END -->

<!-- CUSTOM_TRANSFER_MEDIA_BEGIN -->
<a id="f24-custom-transfer-example"></a>

### F24 (MCU CAN device)：Custom Transfer 操作範例

- 範例使用 `RL78_F24_CAN_Transfer`，Classical CAN 500K，request／response 為 `0x710／0x711`。
- 操作畫面與 MCU UART 可對照 discovery、測試命令及結果。
- 點選圖片可開啟原尺寸。


- 畫面上方保留的 F13 App BIN 屬於 **OFFLINE** 檔案資訊，Custom Transfer 不使用此 BIN。
- 實際連線的 device 以 **DEVICE TARGET** 的 live 回覆為準。
- 此例為 `R7F124FP`、target `0xF24B`。
- Custom Transfer 不回報 Boot／App metadata，對應 LIVE INFO 顯示 `N/A` 是此模式的正常狀態。


#### 1. Tool：選擇通訊測試

Host 連線完成後，CAN 頁選擇 `Custom Transfer`、Classical 500K，再執行 `Discover Test Target`。

[![Tool 選擇 Custom Transfer，device 尚未探索](images/custom_transfer/CAN_custom_transfer_1.png)](images/custom_transfer/CAN_custom_transfer_1.png)

圖：Host 已連線、device 尚未探索。此模式使用通訊測試命令，更新按鈕不啟用。

#### 2. MCU UART：Discovery 回覆

- `DEVICE_INFO` 的 sequence 1..7 依序回覆 protocol、target、part prefix 與 capabilities。
- 圖中的 RX／TX 分別是 `0x710／0x711`，各筆顯示 `crc=OK`。
- target page 的 `4B F2` 為 little-endian `0xF24B`。


[![MCU UART 的 DEVICE_INFO sequence 1 到 7 收發紀錄](images/custom_transfer/CAN_custom_transfer_mcu_log_1.png)](images/custom_transfer/CAN_custom_transfer_mcu_log_1.png)

圖：Device discovery 的 CAN request／response，可核對相同 sequence、command、payload 與 CRC。

#### 3. Tool：Transfer Test 完成

探索完成後，DEVICE TARGET 顯示 `R7F124FP / 0xF24B / protocol 1.0`。
執行 `Transfer Test` 後，Log 顯示 `Custom Transfer test completed successfully`，進度為 100%。

[![Tool 顯示 F24 device 身分及 Custom Transfer 測試完成](images/custom_transfer/CAN_custom_transfer_2.png)](images/custom_transfer/CAN_custom_transfer_2.png)

- 圖：正常通訊測試完成。
- Log 的 `F24 counters: CAN RX=22, TX=22` 是 **MCU host** 的統計。
- `Custom Transfer statistic[index]` 則來自 **MCU device** 的 GET_STATS 回覆。


#### 4. MCU UART：測試命令與統計

Sequence 8..22 可對照 PING（`0x02`）、ECHO（`0x03`）、PATTERN_TEST（`0x04`）與 GET_STATS（`0x05`）。
UART 圖中各筆 request／response 均顯示 `crc=OK`，可與 Tool 結果交叉核對。

[![MCU UART 的 PING ECHO PATTERN 與 GET_STATS 收發紀錄](images/custom_transfer/CAN_custom_transfer_mcu_log_2.png)](images/custom_transfer/CAN_custom_transfer_mcu_log_2.png)

圖：Device 的測試命令與統計回覆。Counter 定義與判讀見 [Custom Transfer 診斷](#transfer-diagnostics)。

- 這組操作紀錄呈現正常 discovery／通訊測試。
- 不包含 CAN 波形量測、故障注入、斷線恢復或 Boot／App 擦寫驗證。

<!-- CUSTOM_TRANSFER_MEDIA_END -->

- CAN 更新通過 END 後，Tool 自動核對 APP_READY 與 live INFO。
- 符合載入映像的版本、build 與大小後顯示 App confirmed。
- 未確認時保留「已寫入／App 未確認」結果，不自動重寫。
- 詳細判定與補充檢查見 [更新確認](https://released.github.io/slide_simple_renesas_isp_tool/#update-confirmation)。


### UART／Xmodem／I2C ISP操作入口

- 一般Device更新在對應TAB選擇UART ISP、XMODEM-CRC或I2C ISP，載入該App的`*_update.bin`。
- 接線、可調baud／address／速度、探索與Enter Boot步驟見 [串列Device操作](https://released.github.io/slide_simple_renesas_isp_tool/serial-isp.html#serial-device-operation)。
- 此處的I2C ISP使用Metadata／CRC32。
- 下節G16 Reference是唯讀的獨立workflow。


## 4. I2C reference 探索

1. 接好 MCU CAN host 並開啟 Tool<br>Host Link UART 使用 binary protocol。
2. Open + Probe Host<br>選 I2C Master TAB。
3. 選 firmware 回報的 IICA0 port、100 kHz、7-bit slave address 0x09。
4. 確認共地、供電、pull-up 電壓與 SDA/SCL 接線，再按 Probe G16 Reference。
5. 查看 target 的 reported label、boot/app version、area range 與 erase/write/read units。
6. 可載入配套 G16 app BIN，先查看 CRC16 calculate、stored、compare<br>Start Firmware Update 仍鎖定。

- 位址欄輸入未左移的 7-bit 值 0x08..0x77。
- backend 才執行 address << 1。
- 不作 bus-wide address scan。
- 更換 port、speed 或 address 後，舊 target 顯示不再視為 current，必須重新 Probe。
- CAN/I2C 不能在同一 session 同時運作。
- CAN running 時先 Disconnect，才可換 TAB／port。
- TAB、port、I2C speed/address 與既有 CAN 選項儲存在 EXE 同目錄的 FirmwareUpgradeTool.ini。


```mermaid
%%{init: {"flowchart": {"wrappingWidth": 260, "rankSpacing": 25}}}%%
flowchart TD
    A["Open + Probe Host"] --> B{"I2C feature / port / 100kHz 可用？"}
    B -- 否 --> X["顯示缺少條件；不傳送 target command"]
    B -- 是 --> C["CAN stopped；選 port / address；ABORT 舊 staging；SET_I2C_CONFIG"]
    C --> E["00 setup；55 + repeated-start；接收 C3"]
    E --> F["Inquiry 00；驗證 length / SUM / status"]
    F --> G["進入 metadata 探索；失敗則 bounded ABORT"]
```

### 4.1 Metadata 與 image 確認

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 260, "rankSpacing": 25}}}%%
flowchart TD
    G["Signature 3A；Area 3B"] --> H{"label / SUM / geometry 有效？"}
    H -- 否 --> Y["紅色錯誤；bounded ABORT；不擦寫"]
    H -- 是 --> J["顯示 LIVE label / versions / range / units"]
    J --> K["載入 BIN：CRC16 compare；raw metadata N/A"]
    K --> Z["BLOCKED：slave READ / auth / boot CRC 缺口；不能 programming"]
```

## 5. 離線 BIN 與 live metadata 的比對

| 項目 | CAN Upgrade image | 配套 G16 raw app BIN |
| --- | --- | --- |
| 離線 size | 實際載入長度，不固定 120 KiB | 實際載入長度 |
| checksum | 末端 4 bytes CRC32 | 末端 4-byte slot 的前 2 bytes LE CRC16 |
| 計算範圍 | 全 image，排除末端 CRC32 | image [0,size-5]，排除最後 4 bytes |
| CRC 演算法 | CRC32，依 CAN image contract | CRC16/XMODEM，poly1021、init0000 |
| 離線 MCU / version / start | format6 metadata可讀取 | 沒有manifest，顯示N/A |
| 在线資訊 | INFO pages：MCU／boot/app／layout／CAN | signature label／常數 versions／area geometry |

- CAN App Start Override=Auto 使用 image metadata 的 start address。
- 手填值是相容性要求，不是任意重定位。
- 載入 BIN 後，比對 live target metadata 的身分、分區、更新介面與契約。
- CRC MATCH 表示檔案完整性通過。
- 更新仍以全部相容條件符合為前提。
- CAN post-build 依 linked image 的使用末端產生可變長度 CRC32 image。
- 容量／保留區／start 仍由專案設定界定。
- 映像長度須在 live target geometry 的允許範圍內。
- Flash／Boot／data 區域以裝置回報及映像契約核對。


- G16 sample 的 reported label RL78_G16_FPB 不是 silicon part number。
- legacy type02 也不能推論為 RA2。
- 其 boot/app version 是範例常數，不是讀取或認證實際 app 的結果。
- 此配套 linker 的 code area 為 0x1000..0x7FFF、CRC16 放在 0x7FFC，完整 area BIN 為 28672 bytes。
- 此容量由配套 G16 linker 決定。


## 6. I2C reference 支援範圍

- 目前提供 Inquiry、Signature 與 Area 探索，以及離線 BIN CRC16 檢查。
- 擦除、寫入、讀回與 App 啟動未開放。
- 連線 ACK 表示傳輸完成，不代表 Flash 讀回驗證。


## 7. 整包 staging 與錯誤清理

- G16一包最大256-byte payload加header/SUM/end共262 bytes，超過UART payload128。
- BEGIN / CHUNK 只組裝 bridge buffer，不碰 slave。
- EXECUTE 才開始一個完整 physical transaction。
- 不得將每個 UART CHUNK 變成獨立 I2C packet 或在中間插 STOP。
- FETCH 只取完成後的 RX，offset／length 不符即失敗，不回傳 partial data。


```mermaid
flowchart TD
    A["BEGIN：length/address/flags/timeout 驗證"] --> B["CHUNK：連續 offset，最大125-byte data"]
    B --> C{"全部 TX bytes 到齊？"}
    C -- 否 --> D["拒絕 EXECUTE；5 秒 idle expiry／ABORT"]
    C -- 是 --> E["EXECUTE：整包 TX，必要時 repeated-start RX"]
    E --> F{"完成、錯誤或 timeout？"}
    F -- 完成 --> G["response RX length；FETCH 分段回 PC"]
    F -- 錯誤 --> H["NACK／arbitration／bus error；ABORT 釋放 lines"]
    F -- timeout --> H
    E -. "同 seq retry" .-> I["等待原結果；完成後 replay，不重作 target side effect"]
    I --> G
```

- F24 IRQ 只移動有限 bytes／記錄 state，不 printf、不解析 target command、不作阻塞等待。
- timeout、取消與 Close COM 都走 bounded cleanup。
- ABORT 釋放 open-drain，不強推 SDA/SCL HIGH。
- 若 slave 實際拉低 SDA，software ABORT 不保證可以復原。
- 需由 analyzer／供電狀態確認。


## 8. 操作結果與硬體條件

- 更新結果依映像 CRC、裝置回覆與 reset 後 App 身分判讀，見[更新結果與報告](UPDATE_VALIDATION_zh-TW.md)。
- I2C bus speed、rise time、pull-up、clock stretching 與 repeated-start／STOP 時序依實際主從板配置確認。
- 取消與 timeout 的軟體清理不等同供電／線路故障復原<br>Tool log 與 analyzer trace 用於區分這些情況。

<!-- COMMON_IMAGE_POLICY_BEGIN -->
<a id="image-update-policy"></a>

## 更新政策與通訊速度

[更新政策與通訊速度](https://released.github.io/slide_simple_renesas_isp_tool/operation.html#image-update-policy)
<!-- COMMON_IMAGE_POLICY_END -->
