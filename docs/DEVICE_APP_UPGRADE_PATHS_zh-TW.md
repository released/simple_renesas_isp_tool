# MCU 與介面工程配置索引

- 各組合保留配對工程、映像配置及 RAM 交接位址。
- Tool 操作、共用流程與實驗資料依連結查閱。
- 依型號與介面選擇章節，不需要先讀完其他 MCU。
- 工程行為與硬體驗證範圍分開描述。
- 正常更新成功不代表冷啟動、斷電恢復或所有故障條件均通過。


| 型號與周邊 | 章節 |
| --- | --- |
| F13 / CAN | [工程設定與機制入口](#upgrade-f13-can) |
| F13 / UART | [工程設定與機制入口](#upgrade-f13-uart) |
| F13 / I2C | [工程設定與機制入口](#upgrade-f13-i2c) |
| F13 / Xmodem | [工程設定與機制入口](#upgrade-f13-xmodem) |
| F24 / CAN | [工程設定與機制入口](#upgrade-f24-can) |
| F24 / CAN FD | [工程設定與機制入口](#upgrade-f24-can-fd) |
| F24 / UART | [工程設定與機制入口](#upgrade-f24-uart) |
| F24 / I2C | [工程設定與機制入口](#upgrade-f24-i2c) |
| F24 / Xmodem | [工程設定與機制入口](#upgrade-f24-xmodem) |
| G16 / UART | [工程設定與機制入口](#upgrade-g16-uart) |
| G16 / I2C | [工程設定與機制入口](#upgrade-g16-i2c) |
| G16 / Xmodem | [工程設定與機制入口](#upgrade-g16-xmodem) |
| G22 / UART | [配對工程與實板紀錄](#upgrade-g22-uart) |
| G22 / I2C | [配對工程與實板紀錄](#upgrade-g22-i2c) |
| G22 / Xmodem | [配對工程與實板紀錄](#upgrade-g22-xmodem) |
| RH850 / CAN | [工程設定與機制入口](#upgrade-rh850-can) |
| RH850 / CAN FD | [工程設定與機制入口](#upgrade-rh850-can-fd) |
| RH850 / UART | [工程設定與機制入口](#upgrade-rh850-uart) |
| RH850 / I2C | [工程設定與機制入口](#upgrade-rh850-i2c) |
| RH850 / Xmodem | [工程設定與機制入口](#upgrade-rh850-xmodem) |

<!-- DEVICE_UPGRADE_F13_CAN_BEGIN -->
<a id="upgrade-f13-can"></a>

### F13 × CAN：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R5F10BMG／`0xF13B` |
| Boot 工程 | `RL78_F13_Boot_loader_CAN` |
| Boot Flash 用量 | 區段合計：`7,310` bytes<br>位址占用：`7,386`／`8,192` bytes<br>尾端連續餘裕：`806` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_F13_Boot_loader_CAN_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_F13_Boot_loader_CAN_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `119 KiB`<br>8 KiB Boot、App 最大 119 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | Classical 500K<br>standard control 0x700／reply 0x701，raw 0x720..0x727（各 8 bytes） |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF700` |

- [Tool CAN 操作](https://released.github.io/slide_simple_renesas_isp_tool/can-update.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/can-device.html#f13-boot-decision)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#device-update-timing)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-f13-can) · [App 返回 Boot 實作](architecture.html#enter-profile-f13-can)

<!-- DEVICE_UPGRADE_F13_CAN_END -->

<!-- DEVICE_UPGRADE_F13_UART_BEGIN -->
<a id="upgrade-f13-uart"></a>

### F13 × UART：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R5F10BMG／`0xF13B` |
| Boot 工程 | `RL78_F13_ISP_Boot_loader_UART` |
| Boot Flash 用量 | 區段合計：`6,761` bytes<br>位址占用：`6,836`／`8,192` bytes<br>尾端連續餘裕：`1,356` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_F13_ISP_Boot_loader_UART_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_F13_ISP_Boot_loader_UART_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `119 KiB`<br>8 KiB Boot、App 最大 119 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | UART framed ISP，115200／8-N-1 為範例值 |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF71C` |

- [Tool UART 操作](https://released.github.io/slide_simple_renesas_isp_tool/uart.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/uart-device.html#uart-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#f13-uart-update-measurements)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-f13-uart) · [App 返回 Boot 實作](architecture.html#enter-profile-f13-uart)

<!-- DEVICE_UPGRADE_F13_UART_END -->

<!-- DEVICE_UPGRADE_F13_I2C_BEGIN -->
<a id="upgrade-f13-i2c"></a>

### F13 × I2C：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R5F10BMG／`0xF13B` |
| Boot 工程 | `RL78_F13_ISP_Boot_loader_I2C` |
| Boot Flash 用量 | 區段合計：`7,146` bytes<br>位址占用：`7,222`／`8,192` bytes<br>尾端連續餘裕：`970` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_F13_ISP_Boot_loader_I2C_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_F13_ISP_Boot_loader_I2C_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `119 KiB`<br>8 KiB Boot、App 最大 119 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | I2C framed ISP<br>0x20／100 kHz 為範例值，Boot／App／BIN／Tool 必須一致 |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF71C` |

- [Tool I2C 操作](https://released.github.io/slide_simple_renesas_isp_tool/i2c.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/i2c-device.html#i2c-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#f13-i2c-update-measurements)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-f13-i2c) · [App 返回 Boot 實作](architecture.html#enter-profile-f13-i2c)

<!-- DEVICE_UPGRADE_F13_I2C_END -->

<!-- DEVICE_UPGRADE_F13_XMODEM_BEGIN -->
<a id="upgrade-f13-xmodem"></a>

### F13 × Xmodem：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R5F10BMG／`0xF13B` |
| Boot 工程 | `RL78_F13_ISP_Boot_loader_Xmodem` |
| Boot Flash 用量 | 區段合計：`7,257` bytes<br>位址占用：`7,332`／`8,192` bytes<br>尾端連續餘裕：`860` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_F13_ISP_Boot_loader_Xmodem_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_F13_ISP_Boot_loader_Xmodem_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `119 KiB`<br>8 KiB Boot、App 最大 119 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | XMODEM-CRC128 raw blocks，framed control 與 115200／8-N-1 |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF71C` |

- [Tool Xmodem 操作](https://released.github.io/slide_simple_renesas_isp_tool/xmodem.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/xmodem-device.html#xmodem-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#f13-xmodem-update-measurements)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-f13-xmodem) · [App 返回 Boot 實作](architecture.html#enter-profile-f13-xmodem)

<!-- DEVICE_UPGRADE_F13_XMODEM_END -->

<!-- DEVICE_UPGRADE_F24_CAN_BEGIN -->
<a id="upgrade-f24-can"></a>

### F24 × CAN：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F124FPJ5xFB／`0xF24B` |
| Boot 工程 | `RL78_F24_Boot_loader_CAN` |
| Boot Flash 用量 | 區段合計：`7,609` bytes<br>位址占用：`7,674`／`8,192` bytes<br>尾端連續餘裕：`518` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_F24_Boot_loader_CAN_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_F24_Boot_loader_CAN_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `247 KiB`<br>8 KiB Boot、App 最大 247 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | Classical 500K<br>standard control 0x700／reply 0x701，raw 0x720..0x727（各 8 bytes） |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF71C` |

- [Tool CAN 操作](https://released.github.io/slide_simple_renesas_isp_tool/can-update.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/can-device.html#f13-boot-decision)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#device-update-timing)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-f24-can) · [App 返回 Boot 實作](architecture.html#enter-profile-f24-can)

<!-- DEVICE_UPGRADE_F24_CAN_END -->

<!-- DEVICE_UPGRADE_F24_CAN_FD_BEGIN -->
<a id="upgrade-f24-can-fd"></a>

### F24 × CAN FD：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F124FPJ5xFB／`0xF24B` |
| Boot 工程 | `RL78_F24_Boot_loader_CAN_FD` |
| Boot Flash 用量 | 區段合計：`7,570` bytes<br>位址占用：`7,636`／`8,192` bytes<br>尾端連續餘裕：`556` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_F24_Boot_loader_CAN_FD_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_F24_Boot_loader_CAN_FD_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `247 KiB`<br>8 KiB Boot、App 最大 247 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | nominal 500K、data 2M、BRS<br>standard control 0x700／reply 0x701，raw 0x720（64 bytes） |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF71C` |

- [Tool CAN FD 操作](https://released.github.io/slide_simple_renesas_isp_tool/can-fd.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/can-fd-device.html#can-fd-device-engineering)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#device-update-timing)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-f24-can-fd) · [App 返回 Boot 實作](architecture.html#enter-profile-f24-can-fd)

<!-- DEVICE_UPGRADE_F24_CAN_FD_END -->

<!-- DEVICE_UPGRADE_F24_UART_BEGIN -->
<a id="upgrade-f24-uart"></a>

### F24 × UART：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F124FPJ5xFB／`0xF24B` |
| Boot 工程 | `RL78_F24_ISP_Boot_loader_UART` |
| Boot Flash 用量 | 區段合計：`7,051` bytes<br>位址占用：`7,116`／`8,192` bytes<br>尾端連續餘裕：`1,076` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_F24_ISP_Boot_loader_UART_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_F24_ISP_Boot_loader_UART_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `247 KiB`<br>8 KiB Boot、App 最大 247 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | UART framed ISP，115200／8-N-1 為範例值 |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF71C` |

- [Tool UART 操作](https://released.github.io/slide_simple_renesas_isp_tool/uart.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/uart-device.html#uart-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#f24-uart-update-measurements)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-f24-uart) · [App 返回 Boot 實作](architecture.html#enter-profile-f24-uart)

<!-- DEVICE_UPGRADE_F24_UART_END -->

<!-- DEVICE_UPGRADE_F24_I2C_BEGIN -->
<a id="upgrade-f24-i2c"></a>

### F24 × I2C：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F124FPJ5xFB／`0xF24B` |
| Boot 工程 | `RL78_F24_ISP_Boot_loader_I2C` |
| Boot Flash 用量 | 區段合計：`7,459` bytes<br>位址占用：`7,524`／`8,192` bytes<br>尾端連續餘裕：`668` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_F24_ISP_Boot_loader_I2C_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_F24_ISP_Boot_loader_I2C_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `247 KiB`<br>8 KiB Boot、App 最大 247 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | I2C framed ISP<br>0x20／100 kHz 為範例值，Boot／App／BIN／Tool 必須一致 |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF71C` |

- [Tool I2C 操作](https://released.github.io/slide_simple_renesas_isp_tool/i2c.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/i2c-device.html#i2c-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#f24-i2c-update-measurements)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-f24-i2c) · [App 返回 Boot 實作](architecture.html#enter-profile-f24-i2c)

<!-- DEVICE_UPGRADE_F24_I2C_END -->

<!-- DEVICE_UPGRADE_F24_XMODEM_BEGIN -->
<a id="upgrade-f24-xmodem"></a>

### F24 × Xmodem：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F124FPJ5xFB／`0xF24B` |
| Boot 工程 | `RL78_F24_ISP_Boot_loader_Xmodem` |
| Boot Flash 用量 | 區段合計：`7,547` bytes<br>位址占用：`7,612`／`8,192` bytes<br>尾端連續餘裕：`580` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_F24_ISP_Boot_loader_Xmodem_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_F24_ISP_Boot_loader_Xmodem_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `247 KiB`<br>8 KiB Boot、App 最大 247 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | XMODEM-CRC128 raw blocks，framed control 與 115200／8-N-1 |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF71C` |

- [Tool Xmodem 操作](https://released.github.io/slide_simple_renesas_isp_tool/xmodem.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/xmodem-device.html#xmodem-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#f24-xmodem-update-measurements)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-f24-xmodem) · [App 返回 Boot 實作](architecture.html#enter-profile-f24-xmodem)

<!-- DEVICE_UPGRADE_F24_XMODEM_END -->

<!-- DEVICE_UPGRADE_G16_UART_BEGIN -->
<a id="upgrade-g16-uart"></a>

### G16 × UART：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R5F121BCAFP／`0x016B` |
| Boot 工程 | `RL78_G16_ISP_Boot_loader_UART` |
| Boot Flash 用量 | 區段合計：`6,854` bytes<br>位址占用：`6,918`／`8,192` bytes<br>尾端連續餘裕：`1,274` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_G16_ISP_Boot_loader_UART_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_G16_ISP_Boot_loader_UART_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `23 KiB`<br>8 KiB Boot、App 最大 23 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | UART framed ISP，115200／8-N-1 為範例值 |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF71C` |

- [Tool UART 操作](https://released.github.io/slide_simple_renesas_isp_tool/uart.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/uart-device.html#uart-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#g16-uart-update-measurements)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。


- [G16 Boot console / Security ID](https://released.github.io/slide_boot_loader_for_RL78/serial-device.html#g16-boot-console-security).

[逐步移植與本介面差異](project-integration.html#porting-profile-g16-uart) · [App 返回 Boot 實作](architecture.html#enter-profile-g16-uart)

<!-- DEVICE_UPGRADE_G16_UART_END -->

<!-- DEVICE_UPGRADE_G16_I2C_BEGIN -->
<a id="upgrade-g16-i2c"></a>

### G16 × I2C：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R5F121BCAFP／`0x016B` |
| Boot 工程 | `RL78_G16_ISP_Boot_loader_I2C` |
| Boot Flash 用量 | 區段合計：`6,530` bytes<br>位址占用：`6,594`／`8,192` bytes<br>尾端連續餘裕：`1,598` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_G16_ISP_Boot_loader_I2C_app` |
| CC-RL option bytes | User `EEF7F9`／OCD `85`<br>停用 WDT，G16 OCD 低 7 位固定為 `0000101` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_G16_ISP_Boot_loader_I2C_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `23 KiB`<br>8 KiB Boot、App 最大 23 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | I2C framed ISP<br>0x20／100 kHz 為範例值，Boot／App／BIN／Tool 必須一致 |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF71C` |

- [Tool I2C 操作](https://released.github.io/slide_simple_renesas_isp_tool/i2c.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/i2c-device.html#i2c-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#g16-i2c-update-measurements)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-g16-i2c) · [App 返回 Boot 實作](architecture.html#enter-profile-g16-i2c)

<!-- DEVICE_UPGRADE_G16_I2C_END -->

<!-- DEVICE_UPGRADE_G16_XMODEM_BEGIN -->
<a id="upgrade-g16-xmodem"></a>

### G16 × Xmodem：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R5F121BCAFP／`0x016B` |
| Boot 工程 | `RL78_G16_ISP_Boot_loader_Xmodem` |
| Boot Flash 用量 | 區段合計：`7,342` bytes<br>位址占用：`7,406`／`8,192` bytes<br>尾端連續餘裕：`786` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_G16_ISP_Boot_loader_Xmodem_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_G16_ISP_Boot_loader_Xmodem_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x02000`，容量 `23 KiB`<br>8 KiB Boot、App 最大 23 KiB<br>最後 1 KiB 為保留區，App 容量包含 vectors、Metadata、padding 與 CRC。 |
| 資料介面 | XMODEM-CRC128 raw blocks，framed control 與 115200／8-N-1 |
| RAM 交接 | `0xFF710..0xFF71F`<br>返回 Boot request：`0xFF71C` |

- [Tool Xmodem 操作](https://released.github.io/slide_simple_renesas_isp_tool/xmodem.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/xmodem-device.html#xmodem-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#g16-xmodem-update-measurements)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。


- [G16 Boot console / Security ID](https://released.github.io/slide_boot_loader_for_RL78/serial-device.html#g16-boot-console-security).

[逐步移植與本介面差異](project-integration.html#porting-profile-g16-xmodem) · [App 返回 Boot 實作](architecture.html#enter-profile-g16-xmodem)

<!-- DEVICE_UPGRADE_G16_XMODEM_END -->

<!-- DEVICE_UPGRADE_G22_UART_BEGIN -->
<a id="upgrade-g22-uart"></a>

### G22 × UART：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F102GGE2DFB／`0x022B` |
| Boot 工程 | `RL78_G22_ISP_Boot_loader_UART` |
| Boot Flash 用量 | 區段合計：`7,203` bytes<br>位址占用：`7,267`／`8,192` bytes<br>尾端連續餘裕：`925` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_G22_ISP_Boot_loader_UART_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_G22_ISP_Boot_loader_UART_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 區 `0x02000–0x0F7FF`，完整 BIN 上限 54 KiB。Code Flash 擦除單位 2 KiB，`0x0F800–0x0FFFF` 保留。 |
| 資料介面 | UART framed ISP，115200／8-N-1 為範例值 |
| RAM 交接 | `0xFEF10..0xFEF1F`，返回 Boot request 位址 `0xFEF1C`，冷啟動先初始化交接簽章 |

- [Tool UART 操作](https://released.github.io/slide_simple_renesas_isp_tool/uart.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/uart-device.html#uart-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實板結果](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#g22-uart-update-measurements)集中記錄映像大小與驗證結果。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-g22-uart) · [App 返回 Boot 實作](architecture.html#enter-profile-g22-uart)

<!-- DEVICE_UPGRADE_G22_UART_END -->

<!-- DEVICE_UPGRADE_G22_I2C_BEGIN -->
<a id="upgrade-g22-i2c"></a>

### G22 × I2C：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F102GGE2DFB／`0x022B` |
| Boot 工程 | [`RL78_G22_ISP_Boot_loader_I2C`](https://github.com/released/RL78_G22_ISP_Boot_loader_I2C) |
| Boot Flash 用量 | 區段合計：`6,885` bytes<br>位址占用：`6,949`／`8,192` bytes<br>尾端連續餘裕：`1,243` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | [`RL78_G22_ISP_Boot_loader_I2C_app`](https://github.com/released/RL78_G22_ISP_Boot_loader_I2C_app) |
| Transfer 工程 | [`RL78_G22_I2C_Slave_Transfer`](https://github.com/released/RL78_G22_I2C_Slave_Transfer)，用於 PING／ECHO／計數器測試 |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_G22_ISP_Boot_loader_I2C_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | 8 KiB Boot<br>App 區 `0x02000–0x0F7FF`，完整 BIN 上限 54 KiB，含 vectors、Metadata、padding 與 CRC。擦除單位 2 KiB，`0x0F800–0x0FFFF` 保留。 |
| 資料介面 | IICA0 SCL／SDA 分別為 P60／P61，IRQ vector `0x2A`。範例為 7-bit `0x20`／100 kHz，Boot／App／BIN／Tool 設定須一致。 |
| RAM 交接 | `0xFEF10..0xFEF1F`<br>返回 Boot request：`0xFEF1C` |

- [Tool I2C 操作](https://released.github.io/slide_simple_renesas_isp_tool/i2c.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/i2c-device.html#i2c-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實板結果](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#g22-i2c-update-measurements)集中記錄映像大小與驗證結果。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-g22-i2c) · [App 返回 Boot 實作](architecture.html#enter-profile-g22-i2c)

<!-- DEVICE_UPGRADE_G22_I2C_END -->

<!-- DEVICE_UPGRADE_G22_XMODEM_BEGIN -->
<a id="upgrade-g22-xmodem"></a>

### G22 × Xmodem：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F102GGE2DFB／`0x022B` |
| Boot 工程 | `RL78_G22_ISP_Boot_loader_Xmodem` |
| Boot Flash 用量 | 區段合計：`7,602` bytes<br>位址占用：`7,667`／`8,192` bytes<br>尾端連續餘裕：`525` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `RL78_G22_ISP_Boot_loader_Xmodem_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_1FFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/RL78_G22_ISP_Boot_loader_Xmodem_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 區 `0x02000–0x0F7FF`，完整 BIN 上限 54 KiB。Code Flash 擦除單位 2 KiB，`0x0F800–0x0FFFF` 保留。 |
| 資料介面 | XMODEM-CRC128 raw blocks，framed control 與 115200／8-N-1 |
| RAM 交接 | `0xFEF10..0xFEF1F`，返回 Boot request 位址 `0xFEF1C`，冷啟動先初始化交接簽章 |

- [Tool Xmodem 操作](https://released.github.io/slide_simple_renesas_isp_tool/xmodem.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RL78/xmodem-device.html#xmodem-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RL78/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實板結果](https://released.github.io/slide_boot_loader_for_RL78/experiments.html#g22-xmodem-update-measurements)集中記錄映像大小與驗證結果。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RL78/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-g22-xmodem) · [App 返回 Boot 實作](architecture.html#enter-profile-g22-xmodem)

<!-- DEVICE_UPGRADE_G22_XMODEM_END -->

<!-- DEVICE_UPGRADE_RH850_CAN_BEGIN -->
<a id="upgrade-rh850-can"></a>

### RH850 × CAN：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F701684／`0x8501` |
| Boot 工程 | `Sample_Project_RH850_S1_Boot_loader_CAN` |
| Boot Flash 用量 | 區段合計：`46,724` bytes<br>位址占用：`48,272`／`65,536` bytes<br>尾端連續餘裕：`17,264` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `Sample_Project_RH850_S1_Boot_loader_CAN_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_FFFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/Sample_Project_RH850_S1_Boot_loader_CAN_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x10000`，容量 `960 KiB`<br>64 KiB Boot、App 最大 960 KiB<br>Flash／debugger 保留配置以配對工程與燒錄器設定核對。 |
| 資料介面 | Classical 500K<br>standard control 0x700／reply 0x701，raw 0x720..0x727（各 8 bytes） |
| RAM 交接 | `0xFEDFFFF0..0xFEDFFFFF`<br>返回 Boot request：`signature／request／反碼／owner` |

- [Tool CAN 操作](https://released.github.io/slide_simple_renesas_isp_tool/can-update.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RH850/can-device.html#guide-can-device-4)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RH850/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RH850/experiments.html#rh850-can-update-measurements)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RH850/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-rh850-can) · [App 返回 Boot 實作](architecture.html#enter-profile-rh850-can)

<!-- DEVICE_UPGRADE_RH850_CAN_END -->

<!-- DEVICE_UPGRADE_RH850_CAN_FD_BEGIN -->
<a id="upgrade-rh850-can-fd"></a>

### RH850 × CAN FD：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F701684／`0x8501` |
| Boot 工程 | `Sample_Project_RH850_S1_Boot_loader_CAN_FD` |
| Boot Flash 用量 | 區段合計：`46,704` bytes<br>位址占用：`48,252`／`65,536` bytes<br>尾端連續餘裕：`17,284` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | `Sample_Project_RH850_S1_Boot_loader_CAN_FD_app` |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_FFFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/Sample_Project_RH850_S1_Boot_loader_CAN_FD_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | App 起點 `0x10000`，容量 `960 KiB`<br>64 KiB Boot、App 最大 960 KiB<br>Flash／debugger 保留配置以配對工程與燒錄器設定核對。 |
| 資料介面 | nominal 500K、data 2M、BRS<br>standard control 0x700／reply 0x701，raw 0x720（64 bytes） |
| RAM 交接 | `0xFEDFFFF0..0xFEDFFFFF`<br>返回 Boot request：`signature／request／反碼／owner` |

- [Tool CAN FD 操作](https://released.github.io/slide_simple_renesas_isp_tool/can-fd.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RH850/can-fd-device.html#can-fd-device-engineering)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RH850/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [此組合的實驗資料與限制](https://released.github.io/slide_boot_loader_for_RH850/experiments.html#rh850-can-fd-update-measurements)與工程設定分開呈現，沒有實板紀錄的組合不推定為已驗證。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RH850/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-rh850-can-fd) · [App 返回 Boot 實作](architecture.html#enter-profile-rh850-can-fd)

<!-- DEVICE_UPGRADE_RH850_CAN_FD_END -->

<!-- DEVICE_UPGRADE_RH850_UART_BEGIN -->
<a id="upgrade-rh850-uart"></a>

### RH850 × UART：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F701684／`0x8501` |
| Boot 工程 | [`Sample_Project_RH850_S1_ISP_Boot_loader_UART`](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_UART) |
| Boot Flash 用量 | 區段合計：`32,042` bytes<br>位址占用：`33,592`／`65,536` bytes<br>尾端連續餘裕：`31,944` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | [`Sample_Project_RH850_S1_ISP_Boot_loader_UART_app`](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_UART_app) |
| Standalone Transfer | [`Sample_Project_RH850_S1_UART_Transfer`](https://github.com/released/Sample_Project_RH850_S1_UART_Transfer)<br>使用自己的 HEX，PING／ECHO／counter 測試不載入 App BIN、不擦寫 Flash |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_FFFF.hex`，以 programmer 安裝<br>MCU 與映像角色須相符 |
| Tool 更新檔 | App 工程的 `DefaultBuild/Sample_Project_RH850_S1_ISP_Boot_loader_UART_app_update.bin`<br>HEX、Boot/App 合併檔及 Transfer HEX 不載入 App 更新流程 |
| Flash 配置 | 64 KiB Boot：`0x00000–0x0FFFF`<br>App 起點 `0x10000`，上限 960 KiB，含 Metadata、vectors、padding 與 CRC |
| 資料介面 | RLIN31 TX `P0_5`／RX `P0_4`，115200／8-N-1<br>framed UART ISP，frame 與 BIN CRC32 分別驗證 |
| 接線條件 | [RH850 UART 接線](https://released.github.io/slide_boot_loader_for_RH850/serial-device.html#rh850-uart-wiring)<br>斷開 CAN／LPS 共用分支，包含 J21 3–4 及 5–6 |
| UART0 Log | [RLIN30／J14 接線](https://released.github.io/slide_boot_loader_for_RH850/serial-device.html#rh850-uart0-wiring)，115200／8-N-1，獨立於更新資料 |
| RAM 交接 | `0xFEDFFFF0..0xFEDFFFFF`<br>返回 Boot request 使用 signature、request、反碼與 owner |

- [Tool UART 操作](https://released.github.io/slide_simple_renesas_isp_tool/uart.html)提供連線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RH850/uart-device.html#uart-boot-flow)連結共用 frame CRC32、Metadata 暫存、START、DATA offset 與 END 完整映像驗證流程。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RH850/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的不同用途。完整回覆成功傳送後才執行協定重置。
- [實板量測與確認範圍](https://released.github.io/slide_boot_loader_for_RH850/experiments.html#rh850-uart-update-measurements)集中列出正式 App 與 test BIN 結果<br>standalone Transfer 通訊紀錄與 App 更新結果分開呈現。
- 程式入口為各工程的 `custom_func.c`：`hardware_init()`、`loop()`<br>移植位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RH850/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-rh850-uart) · [App 返回 Boot 實作](architecture.html#enter-profile-rh850-uart)

<!-- DEVICE_UPGRADE_RH850_UART_END -->

<!-- DEVICE_UPGRADE_RH850_I2C_BEGIN -->
<a id="upgrade-rh850-i2c"></a>

### RH850 × I2C：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F701684／`0x8501` |
| Boot 工程 | [`Sample_Project_RH850_S1_ISP_Boot_loader_I2C`](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_I2C) |
| Boot Flash 用量 | 區段合計：`33,670` bytes<br>位址占用：`35,220`／`65,536` bytes<br>尾端連續餘裕：`30,316` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | [`Sample_Project_RH850_S1_ISP_Boot_loader_I2C_app`](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_I2C_app) |
| Transfer 工程 | [`Sample_Project_RH850_S1_I2C_Slave_Transfer`](https://github.com/released/Sample_Project_RH850_S1_I2C_Slave_Transfer)，使用自己的 HEX 執行 PING／ECHO／計數器測試 |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_FFFF.hex`，由 programmer 安裝<br>確認 MCU 與擦除範圍 |
| Tool 更新檔 | App 工程的 `DefaultBuild/Sample_Project_RH850_S1_ISP_Boot_loader_I2C_app_update.bin`<br>HEX、boot_app 合併檔與 Transfer HEX 不放入 App 更新欄 |
| Flash 配置 | 64 KiB Boot 在 `0x00000–0x0FFFF`。App BIN 範圍為 `0x10000–0xFFFFF`，上限 960 KiB，含 Metadata、vectors、padding 與 CRC。 |
| 資料介面 | [RIIC1 接線與 EVM 引出點](https://released.github.io/slide_boot_loader_for_RH850/serial-device.html#rh850-i2c-wiring)。範例為 7-bit `0x20`／100 kHz，Boot／App／BIN／Tool 設定須一致。 |
| UART0 Log | [RLIN30 與 J14 接線](https://released.github.io/slide_boot_loader_for_RH850/serial-device.html#rh850-uart0-wiring)，115200 8-N-1。 |
| RAM 交接 | `0xFEDFFFF0..0xFEDFFFFF`<br>返回 Boot request：`signature／request／反碼／owner` |

- 接頭、共地、相容上拉及 CN9 的 RIIC0／RIIC1 差異集中於 [RH850 I2C 接線](https://released.github.io/slide_boot_loader_for_RH850/serial-device.html#rh850-i2c-wiring)。
- [Tool I2C 操作](https://released.github.io/slide_simple_renesas_isp_tool/i2c.html)提供接線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RH850/i2c-device.html#i2c-boot-flow)集中描述此介面的接收、CRC、更新命令與完成回覆。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RH850/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的差異<br>實際保留位址以本節表格為準。
- [實板量測與確認範圍](https://released.github.io/slide_boot_loader_for_RH850/experiments.html#rh850-i2c-update-measurements)集中記錄 Transfer 與五種 App BIN 的驗證結果。
- 程式入口為配對工程的 `custom_func.c`：`hardware_init()`／`loop()`<br>移植修改位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RH850/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-rh850-i2c) · [App 返回 Boot 實作](architecture.html#enter-profile-rh850-i2c)

<!-- DEVICE_UPGRADE_RH850_I2C_END -->

<!-- DEVICE_UPGRADE_RH850_XMODEM_BEGIN -->
<a id="upgrade-rh850-xmodem"></a>

### RH850 × Xmodem：工程設定

#### 配對工程、接線與映像

| 項目 | 此組合的設定 |
| --- | --- |
| Device／target | R7F701684／`0x8501` |
| Boot 工程 | [`Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem`](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem) |
| Boot Flash 用量 | 區段合計：`33,002` bytes<br>位址占用：`34,552`／`65,536` bytes<br>尾端連續餘裕：`30,984` bytes<br>[計算方式](architecture.html#boot-flash-usage) |
| App 工程 | [`Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem_app`](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem_app) |
| Standalone Transfer | [`Sample_Project_RH850_S1_Xmodem_Transfer`](https://github.com/released/Sample_Project_RH850_S1_Xmodem_Transfer)<br>使用自己的 HEX，RAM 串流測試不載入 App BIN、不擦寫 Flash |
| 初次安裝 | Boot 工程的 `DefaultBuild/boot0000_FFFF.hex`，以 programmer 安裝<br>MCU 與映像角色須相符 |
| Tool 更新檔 | App 工程的 `DefaultBuild/Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem_app_update.bin`<br>HEX、Boot/App 合併檔及 Transfer HEX 不載入 App 更新流程 |
| Flash 配置 | 64 KiB Boot：`0x00000–0x0FFFF`<br>App 起點 `0x10000`，上限 960 KiB，含 Metadata、vectors、padding 與 CRC |
| 資料介面 | RLIN31 TX `P0_5`／RX `P0_4`，115200／8-N-1<br>framed control 與 XMODEM-CRC128 raw blocks |
| 接線條件 | [RH850 UART／Xmodem 接線](https://released.github.io/slide_boot_loader_for_RH850/serial-device.html#rh850-uart-wiring)<br>斷開 CAN／LPS 共用分支，包含 J21 3–4 及 5–6 |
| UART0 Log | [RLIN30／J14 接線](https://released.github.io/slide_boot_loader_for_RH850/serial-device.html#rh850-uart0-wiring)，115200／8-N-1，獨立於更新資料 |
| RAM 交接 | `0xFEDFFFF0..0xFEDFFFFF`<br>返回 Boot request 使用 signature、request、反碼與 owner |

- [Tool Xmodem 操作](https://released.github.io/slide_simple_renesas_isp_tool/xmodem.html)提供連線、Discover、Enter Boot、更新與結果確認。
- [Boot 接收與驗證機制](https://released.github.io/slide_boot_loader_for_RH850/xmodem-device.html#xmodem-boot-flow)連結共用 CRC16、block sequence、EOT 與整體映像 CRC32 流程。
- [App 返回 Boot 與 RAM 交接](https://released.github.io/slide_boot_loader_for_RH850/architecture.html#boot-app-handoff)說明 ENTER 與 UART0 z/Z 的不同用途。完整回覆成功傳送後才執行協定重置。
- [實板量測與確認範圍](https://released.github.io/slide_boot_loader_for_RH850/experiments.html#rh850-xmodem-update-measurements)集中列出正式 App 與 test BIN 結果<br>standalone Transfer 的歷史測試與目前交付版分開記錄。
- 程式入口為各工程的 `custom_func.c`：`hardware_init()`、`loop()`<br>移植位置見 [Boot／App 移植](https://released.github.io/slide_boot_loader_for_RH850/porting.html)。

[逐步移植與本介面差異](project-integration.html#porting-profile-rh850-xmodem) · [App 返回 Boot 實作](architecture.html#enter-profile-rh850-xmodem)

<!-- DEVICE_UPGRADE_RH850_XMODEM_END -->
