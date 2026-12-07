[RA6 Bootloader](index.html) · [RL78](../slide_boot_loader_for_RL78/) · [RH850](../slide_boot_loader_for_RH850/)

<a id="article_top"></a>

# 各介面實驗資料

- [實驗資料與確認範圍](#experiment-scope)
- [量測條件與來源](#measurement-method)
- [I2C ISP 實板量測](#ra6m3-i2c-update-measurements)
- [I2C Custom Transfer 實板紀錄](#ra6m3-i2c-transfer-measurements)
- [UART ISP 實板量測](#ra6m3-uart-update-measurements)
- [UART Custom Transfer 實板紀錄](#ra6m3-uart-transfer-measurements)
- [Xmodem ISP 實板量測](#ra6m3-xmodem-update-measurements)
- [Xmodem Custom Transfer 實板紀錄](#ra6m3-xmodem-transfer-measurements)

<a id="experiment-scope"></a>

## 實驗資料與確認範圍

使用的 EVM：**EK-RA6M3 v1／R7FA6M3AH3CFC**。

工程存在、編譯結果與實板驗證分別判讀。各介面依下列量測表與來源紀錄確認，不由 UART 的結果推定其他介面已驗證。

| 介面 | 更新紀錄 | Transfer 紀錄 |
| --- | --- | --- |
| I2C | [量測表與結果限制](#ra6m3-i2c-update-measurements) | [獨立 Transfer 紀錄](#ra6m3-i2c-transfer-measurements) |
| UART | [量測表與結果限制](#ra6m3-uart-update-measurements) | [獨立 Transfer 紀錄](#ra6m3-uart-transfer-measurements) |
| Xmodem | [量測表與結果限制](#ra6m3-xmodem-update-measurements) | [獨立 Transfer 紀錄](#ra6m3-xmodem-transfer-measurements) |

「—」表示沒有對應數據，不代表 0 ms、更新失敗或該工程未實作。

<a id="measurement-method"></a>

## 量測條件與來源

- 各介面使用相同欄位：App BIN、Bytes、CRC32、寫入、App 確認、總耗時、量測摘要、來源報告。
- 耗時使用 ms，定義沿用 [RL78](../slide_boot_loader_for_RL78/experiments.html)／[RH850](../slide_boot_loader_for_RH850/experiments.html) 的報告口徑。
- 每筆資料須有 EVM／MCU、Tool 與韌體版本、Host／Device 設定、映像識別及報告來源。
- default BIN 與各尺寸測試 BIN 分列。Transfer 與實際 Flash 更新分列。
- COMPLETE／WARNING／FAIL／CANCELED 與 counters 保留原報告語意。
- 無對應實板證據時不以 baud、BIN 大小或模型時間推算量測值。

<a id="ra6m3-i2c-update-measurements"></a>

## I2C ISP 實板量測

<!-- GUIDE_MEASUREMENTS:i2c-current -->

[工程與接線](i2c-device.html#upgrade-ra6m3-i2c).

- 條件：EK-RA6M3 v1、IIC2、100 kHz、7-bit 位址 `0x20`。
- 正式 App 與 64／128／256／512／1024／1952 KiB 測試 BIN 均為 PASS。
- 每筆皆確認 END CRC、APP_READY 與完整 256-byte installed metadata。
- 六次 App → Boot 均由單次 ENTER 後的 live Boot 確認。
- Tool `link_retries=0`。Host counter assessment 為 UNAVAILABLE，不代表整體 bus 已證明零錯誤。
- UART 診斷文字的 LOG_DROP 不等於 I2C 二進位封包遺失，也不能用不完整的 trace 推定完整收發計數。
- 耗時依各次更新報告的 `elapsed_ms` 與分階段數值，不使用下一次操作前顯示的前次結果。

<a id="ra6m3-i2c-transfer-measurements"></a>

## I2C Custom Transfer 實板紀錄

- 三次 PING／96-byte ECHO／counters 測試通過，各次 final live INFO refresh 亦通過。
- Standalone Transfer 不載入 App BIN、不擦寫 Flash。
- [來源紀錄識別與 SHA256](data/ra6m3_i2c_transfer.json)。
- Transfer 的 UART 診斷擷取包含六筆 LOG_DROP 通知，保留此觀察限制。

<a id="ra6m3-uart-update-measurements"></a>

## UART ISP 實板量測

<!-- GUIDE_MEASUREMENTS:uart-current -->

[工程與接線](uart-device.html#upgrade-ra6m3-uart).

- 條件：EK-RA6M3 v1、UART ISP、115200／8-N-1。
- 每筆皆確認 END CRC、APP_READY 與完整 256-byte installed metadata。
- 本表各容量均為 PASS，Bridge UART RX errors／drops 均為 0。
- Host counter assessment 為 UNAVAILABLE，不代表整體 bus 已證明零錯誤。
- 診斷文字 LOG_DROP 與二進位 UART RX drops 分開判讀。

先前量測（獨立於上表）：1952 KiB / PASS_WITH_WARNINGS / Bridge RX errors +26。[JSON](data/ra6m3_uart_1998848b_previous_warning_9a4b6a33.json) / [HTML](data/ra6m3_uart_1998848b_previous_warning_9a4b6a33.html)

<a id="ra6m3-uart-transfer-measurements"></a>

## UART Custom Transfer 實板紀錄

- 三次 PING／96-byte ECHO／counters 測試通過。
- Standalone Transfer 不載入 App BIN、不擦寫 Flash。
- [來源紀錄識別與 SHA256](data/ra6m3_uart_transfer.json)。

<a id="ra6m3-xmodem-update-measurements"></a>

## Xmodem ISP 實板量測

目前量測設定：`RA6M3_BOOT_LOG_ENABLE=0`。

<!-- GUIDE_MEASUREMENTS:xmodem-current -->

[工程與接線](xmodem-device.html#upgrade-ra6m3-xmodem).

- 條件：EK-RA6M3 v1、XMODEM-CRC128、115200／8-N-1。
- 每筆皆確認 END CRC、APP_READY 與完整 256-byte installed metadata。
- 本表各容量均為 PASS，Bridge UART RX errors／drops 均為 0。
- Host counter assessment 為 UNAVAILABLE，不代表整體 bus 已證明零錯誤。
- 診斷文字 LOG_DROP 與二進位 UART RX drops 分開判讀。
- 本表使用 `RA6M3_BOOT_LOG_ENABLE=0`，Boot 開機、START、逐頁與錯誤文字均關閉。
- FACI 指令保護與完整回覆／重置條件保持啟用。
- 正式 App 與容量測試來自各自列出的測試 session，耗時是觀測值。

### Boot 逐頁 Log 開啟的獨立量測

<!-- GUIDE_MEASUREMENTS:xmodem-log-on -->

- 此表包含逐頁文字輸出，與目前關閉 Boot Log 的量測分開判讀。

### 其他已確認更新（未獨立核對 Boot Log 設定）

<!-- GUIDE_MEASUREMENTS:xmodem-additional -->

- 1952 KiB / 3,238,491 ms / Tool `link_retries=1`.
- `link_retries` 不能代替 Device XMODEM 重送計數，也不足以確認耗時差異的原因。

先前正式 App 量測：22,532 bytes，21,470 ms，PASS。使用較早、未啟用逐頁 Log 的 Boot，與上表分開判讀。 [JSON](data/ra6m3_xmodem_22532b_previous_default_3e851280.json) / [HTML](data/ra6m3_xmodem_22532b_previous_default_3e851280.html)

<a id="ra6m3-xmodem-transfer-measurements"></a>

## Xmodem Custom Transfer 實板紀錄

- 三次 PING／96-byte ECHO／counters 測試通過。
- Standalone Transfer 不載入 App BIN、不擦寫 Flash。
- [來源紀錄識別與 SHA256](data/ra6m3_xmodem_transfer.json)。
- 三次 XMODEM-CRC128 RAM sink 串流皆通過。

---

[RA6 Bootloader](index.html) · [章節索引](index.html#reader-tasks)
