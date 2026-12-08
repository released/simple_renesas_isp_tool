<!-- FLASH_WORKSHOP_COMMON_BEGIN -->
<a id="flash-library-workshop"></a>

## 自訂協定：Flash library 與 IDE 實作路徑

本路徑適用已有自訂 Host 與量產通訊協定，只需要建立 Renesas Boot／App、導入 Flash library 及安排交接的工程。

- 不需要本套範例的 Metadata、ISP Tool、INFO、ENTER 或更新封包。
- 保留的是 CPU startup、Flash 驅動、RAM 執行、中斷與交接所需的平台機制。
- 下列位址沿用目前串列範例的保守分區。空出的 Metadata／descriptor 區可填 `0xFF`，不把那些欄位當作啟動條件。
- 這是新建工程的操作與設計範例。現有範例的板端結果不代表新工程、自訂協定或新分區也已完成板端驗收。

### 閱讀順序與交付物

1. 先完成本節的共同流程，再選型號詳細頁的 IDE、library 與交接步驟。
2. 建立獨立 `Boot` 與 `App` 工程，以及共同的 `boot_layout.h`。
3. 完成 Flash 與交接後，才接入自訂協定 adapter。
4. 產出 Boot 安裝 HEX／MOT／ELF、App 安裝映像及固定範圍 raw BIN。
5. 依共同驗收順序，在自己的板卡與 Host 驗證。

### 共同步驟 1：固定記憶體契約

以下範圍使用半開區間：起點包含、終點不包含。`APP_LIMIT` 之後與 `APP_BASE` 之前都不可被更新擦寫。

| 型號 | `APP_BASE` | `APP_LIMIT` | erase／program 單位 | 教學 App 入口／向量 |
| --- | --- | --- | --- | --- |
| F13 | `0x02000` | `0x1FC00` | `1024`／`4` 位元組 | entry `0x02000`<br>software IRQ slots `APP_BASE + 2 * vector` |
| F24 | `0x02000` | `0x3FC00` | `1024`／`4` 位元組 | entry `0x02000`<br>software IRQ slots `APP_BASE + 2 * vector` |
| G16 | `0x02000` | `0x07C00` | `1024`／`4` 位元組 | entry `0x02000`<br>software IRQ slots `APP_BASE + 2 * vector` |
| G22 | `0x02000` | `0x0F800` | `2048`／`4` 位元組 | entry `0x02000`<br>software IRQ slots `APP_BASE + 2 * vector` |
| RH850/F1KM-S1 | `0x10000` | `0x100000` | App `32768`／`256` 位元組 | entry `0x10000`<br>EBASE `0x10200`<br>INTBP `0x10400` |
| RA6M3 | `0x10000` | `0x1F8000` | App `32768`／`128` 位元組 | vectors `0x10400`<br>code `0x10600` |

1. 將所選列的 `APP_BASE`、`APP_LIMIT`、erase／program 單位寫入 `boot_layout.h`。Boot 與 App 都包含此檔。
2. 在 linker 設定相同位址與長度。原始碼常數不會自動移動 linker section。
3. 保留型號步驟指定的 IRQ、library 與交接 RAM。兩份 startup 都不能清除交接區。
4. 檢查 map：Boot 的最高載入位址小於 `APP_BASE`，App 的最低／最高載入位址都在自己的範圍。
5. 若更改分區，先完成[分區修改與限制](#boot-partition-resize)，再繼續本流程。

### 共同步驟 2：建立不依賴範例協定的工程

1. 依型號步驟建立兩個 IDE 工程，選相同 MCU、compiler、clock 與板卡。
2. 先讓兩份一般工程分別完成 GPIO、timer 與獨立 Log。ISR 只計數／舉旗標，工作放在前景迴圈。
3. 將 App 搬到表列的位址，再加入型號步驟指定的 startup／IRQ／handoff 機制。先用 programmer 同時安裝 Boot 與 App，證明交接正常。
4. 將 Flash library 與 adapter 加入 Boot。一般 App 只加入返回要求與 reset，不需要帶入整份 Flash library。
5. 不加入範例的 `hal/isp` parser、`image_metadata.c`、`image_metadata_profile.c` 或產生 update BIN 的 pre/post-build。
6. Flash adapter 中若包含 `user_def.h` 或 image header，將其 geometry 依賴改為 `boot_layout.h` 的同值常數。保留範圍檢查與原廠型別。
7. 不移除 IDE 正常需要的 vendor startup、section copy、option 位元組、BSP 或 Flash library source。重新產生周邊後核對只有一份 vector／callback 實作。

### 共同步驟 3：固定長度 raw BIN 與啟動判斷

本教學提供一種不含範例 Metadata 的具體配置：整個 App 範圍填滿，最後四個 位元組 存放 little-endian CRC32。既有產品可由自己的完整性格式取代這個配置。

1. 將 App linker 的可用結束位址設為 `APP_LIMIT - 4`，保留尾端 checksum。
2. 從 App HEX／MOT／ELF 取出 `[APP_BASE, APP_LIMIT - 4)` 的位址資料。未使用的洞填 `0xFF`，不得用整個 programmer 檔當作 raw 位元組。
3. CRC32 使用 reflected polynomial `0xEDB88320`、initial `0xFFFFFFFF`、final XOR `0xFFFFFFFF`，範圍不含最後四個 位元組。
4. 在 BIN 尾端附加這個 checksum，總長度必須剛好等於 `APP_LIMIT - APP_BASE`。Host 與 Boot 都驗證相同範圍。
5. 供 programmer 首次安裝的 App HEX／MOT 也要在 `APP_LIMIT - 4` 放入同一個 checksum。僅安裝沒有此 footer 的一般 App 輸出，會被此教學 Boot 的啟動檢查拒絕。
6. Boot 上電先檢查入口／向量合法，再用 Flash 內容重算 checksum。全空白、錯誤入口或 checksum 不符都停留 Boot。
7. 新更新先擦除 App 第一個 block，使舊入口失效，再依序完成其餘擦寫。所有頁面與整體 checksum 正確才允許啟動。

這種單一 App 區配置提供更新失敗後回到 Boot 的恢復能力，不提供舊 App 回滾或密碼學驗證。CRC 也不等於韌體來源認證。

### 共同步驟 4：接入自訂協定的唯一邊界

自訂協定 adapter 負責下列四種事件。事件名稱是教學中的軟體邊界，不是要求修改既有 wire command。

| 事件 | Boot 的完整平台動作 | 回覆時機 |
| --- | --- | --- |
| begin | 檢查更新長度及目標範圍<br>初始化 library<br>拒絕忙碌或錯配狀態 | 尚未擦寫時可拒絕<br>成功後才接受資料 |
| data | 將資料放入 RAM buffer<br>先擦除該 block，再寫入完整 program 單位<br>readback 比較 | 寫入及 readback 完成後 |
| finish | 補齊最後 program 單位<br>核對全部長度與 Flash checksum<br>回到 read mode | 全部檢查完成後 |
| return | App 先結束資料收送及回覆<br>記錄一次性 Boot request，再 reset | 完整回覆離開周邊後才 reset |

- 每次呼叫先檢查 `address >= APP_BASE`、`length <= APP_LIMIT - address` 與 alignment，先檢查 address 上限再做減法，避免整數溢位。
- buffer 的生命週期涵蓋整個 library 呼叫。尾頁先填 `0xFF`，每個實體 program 單位只寫一次。
- Flash busy 時的收包／回覆策略依型號步驟處理。不能假定原本在其他平台可連續 streaming 的協定，在此平台也不會丟資料。
- library 回傳失敗、取消或逾時後不自動重複 erase／write。保留原始狀態，確認 read mode 與實際範圍後，由既有協定決定恢復。

### 共同步驟 5：App 自己使用 Flash 時

一般韌體更新由 Boot 寫 App。若 App 另需儲存參數，不能直接把 Boot 的 App 擦除 API 用來寫目前正在執行的程式區。

1. 在自己的 linker 契約另保留完整 erase block，從 App 可用容量扣除。
2. 優先依器件能力選擇 Data Flash。Code Flash 與 Data Flash API、單位、BGO 與讀取限制不同。
3. 若使用 Code Flash，依本型號相同的 RAM／IRQ／busy 規則建立另一個限定範圍 adapter，禁止擦除執行中的 App 與 Boot。
4. 同一時間只能有一個 Flash owner。先完成參數寫入或更新，再交接 library。不能從 ISR 或兩個 task 同時呼叫。

### 驗收與失敗時的檢查順序

1. 在 IDE 的 map 檢查分區、startup、RAM copy、stack、交接 RAM 及 IRQ，先不要執行 Flash。
2. 用 programmer 安裝 Boot＋App，關閉 debug session，斷電重啟。確認真正由 Boot 進入 App，以及 timer／資料／Log 中斷均正確。
3. 用自己的 Host 只送 discovery／狀態與 return，確認 App 完整回覆後回到 Boot。沒有 return 服務時，以硬體 recovery 條件進入 Boot。
4. 先在 App 最後一個允許 block 測試 erase、blank check、單頁 program 與 readback，不使用 Boot 或 option 區做測試。
5. 更新小映像，再更新最大映像。比對 Host 原資料、Flash readback 與完整 checksum，不能只看收到 ACK。
6. 在更新中斷電／取消後，上電應停在 Boot。測試第一／最後頁、錯位址、超限、重複頁、缺頁及錯 checksum。
7. library 初始化失敗先核對 MCU、clock、voltage、library Type 與工作 RAM。擦寫後無法執行先核對 read mode、向量、stack、入口與實際下載檔。

若使用 CS+ Debug 安裝 RL78，保留表列尾端區域給 debug monitor。需要使用尾端容量時，依分區章節改用 RFP 的正式安裝路徑，不能只拔掉 debugger。
<!-- FLASH_WORKSHOP_COMMON_END -->

<!-- FLASH_WORKSHOP_RL78_BEGIN -->
<a id="flash-csplus"></a>

### RL78：在 CS+ 建立兩個工程

1. 以 `File → New → Create New Project` 建立獨立 Boot 與 App，選 `RL78`、`CC-RL`，器件使用所選型號步驟中的完整 part number。
2. 在 Project Tree 選 compiler，於 Property 的 compile／link 設定加入本工程的 include 目錄、library 與 section。使用本機 IDE 的對應語言標籤即可。
3. F13 使用 Code Generator。F24、G16、G22 使用自己的 Smart Configurator 設定 clock、timer 與所需資料周邊，生成後加入產生碼。
4. 在檔案群組以 `Add → Add Files` 加入型號詳細頁列出的 library、adapter、startup 與向量檔。排除重複 startup／vector 及另一工程的 source。
5. 在 linker 的 section start 設定 Boot 及 App 位址，在 ROM-to-RAM 設定資料／程式複製配對。map 必須能對應每個執行區與儲存區。
6. 兩份工程都保留器件正確的 option 位元組／security ID。App 安裝／更新範圍不包含 Boot 的低位址 option 區。
7. 以 `Build → Rebuild Project` 重建所選工程，核對輸出目錄、map、HEX 與時間。燒錄配置指定這份絕對輸出路徑，不以最後開啟的 debug session 猜測工程。

<a id="flash-rl78-handoff"></a>

### RL78：共用 IRQ 與返回安排

1. Boot 保有硬體 reset／normal vector。App 不再於硬體 vector 位址產生第二份表。
2. 保留所選工程的 `*_boot_vectors.asm`、App `app_irq_table.inc`、`app_irq_config.h` 與 `app_irq_handlers.h`。每個向量使用四 位元組 的 `BR !!handler` slot。

自訂格式的 App 只保留 IRQ wrapper，不沿用 Metadata 的 assembly emission：

- F13／G16／G22 的 `ftable_RL78_*.asm` 保留 `app_irq_table.inc`，移除 `.appmeta .CSEG AT APP_MANIFEST_TABLE` 起的 Metadata 資料區。`ftable.inc` 只保留向量需要的 `FLASH_TABLE .EQU 0x2000`。
- F24 的 Metadata 位於 `ftable.inc`，移除其 `.appmeta` 資料區。`ftable_RL78_F24.asm` 仍包含 `app_irq_table.inc`，linker 將 `.app_vectors` 放在 `0x02000`。
- 不執行原範例的完整映像生成 hook，避免下次建置又補回 Metadata。向量 slot 本身仍須完整，不能連同 table 一起移除。
3. App 表的 reset slot 位於 `APP_BASE`，normal vector slot 位於 `APP_BASE + 2 * vector`。例如 G16 timer vector `0x1C` 對應 `0x2038`。
4. 新增 ISR 時改 App handler mapping，生成完整表並檢查 map／反組譯有正確 branch／RETI。未使用的向量也保留 default ISR。
5. Boot 驗證 raw image 後先停資料與 timer、DI、寫入 handoff signature 及 App owner `0x55`，最後以所選 assembly 的 `Device_Jump()` branch 到 `APP_BASE`。
6. App 從自己的 reset slot 進 startup，重新建立 stack、data／BSS 與周邊。不能直接呼叫 `main()` 跳過 startup。
7. App 收到自訂 return 事件後，在前景等完整回覆完成及 Flash idle，再於交接區 `+12` 寫 `0xAA55AA55`，執行所選工程的 `IspBoardReset()`。
8. Boot startup 先保存這個要求，消費後清除，並將 IRQ owner 設為 Boot `0xAA`。要求有效時停留 Boot，不能因 App checksum 正確就立即跳回 App。

完成前述停止周邊、handoff 與 owner 寫入後，最小 CC-RL branch helper 如下。將此 assembly 檔加入 Boot，且只保留一個 `_Device_Jump` 定義。

```asm
.PUBLIC _Device_Jump
.SECTION .text, TEXT
_Device_Jump:
    DI
    BR !!0x02000
```

F24 現有 helper 已包含停止周邊與 handoff，沿用時不另加第二份。其他工程若只有 C 的 extern 宣告而沒有 assembly body，必須補入上面的定義，並在 map 核對解析到本工程。

- 這些 RAM owner／request 是本機 startup／IRQ 契約，與 wire protocol 或範例 Metadata 格式無關。
- 可替換此契約，但 Boot／App、startup 與 vector dispatcher 必須成套修改。

<a id="flash-only-f13"></a>

### F13：FSL Type01 逐步配置

[共同流程與驗收](#flash-library-workshop) · [CS+ 建立工程](#flash-csplus) · [IRQ／返回安排](#flash-rl78-handoff)

器件 `R5F10BMG`，教學配置沿用串列範例的 CPU `32 MHz`、Boot `8 KiB`。

1. 依共用 CS+ 步驟建立工程。加入原廠 `FSL/lib/fsl.lib`、`fsl.h` 與 `fsl_types.h`，include／library search path 指向本工程的 `FSL/lib`。
2. 對照[完整 Flash adapter](https://github.com/released/RL78_F13_ISP_Boot_loader_UART/blob/main/hal/flash/fsl_flash_interface.c)，建立本工程的 adapter。`init_fcl()` 是此範例的歷史函式名，內部實際使用 FSL。
3. 等 clock／PLL 確認正常後，descriptor 設 `FULL_SPEED_MODE`、`FREQUENCY_32M`、`INTERNAL_MODE`。呼叫 `FSL_Init()` 並檢查 `FSL_OK`。
4. 依序呼叫 `FSL_Open()`、`FSL_PrepareFunctions()`、需要擴充功能時的 `FSL_PrepareExtFunctions()`。不可在準備完成前開始擦寫。
5. Boot linker 沿用 `FSL_FCD`、`FSL_RCD`、`FSL_BCD`、`FSL_BECD`，ROM 區從 `0x000D8` 起。一般 data／BSS 從 `0xFE500` 起，保留 `0xFF700` 的 `.boot_info`。
6. 依 [FSL 手冊](https://www.renesas.com/en/document/mat/rl78-family-flash-self-programming-library-type01-users-manual)核對所選 part 的 self-RAM，不能把 library 工作區配置成一般變數。此配置使用 internal status check，Flash 期間關閉一般中斷。
7. 擦除 `0x2000` 時 block number 為 `0x2000 >> 10 = 8`。`FSL_BlankCheck(8)` 回 blank error 才呼叫 `FSL_Erase(8)`，其他錯誤直接停止。
8. 寫入使用 `__near fsl_write_t` 與 RAM source，destination `0x2000`、word count `1` 代表四 位元組。檢查 `FSL_Write()` 結果，再 readback 四 位元組。
9. 完成後依 library 生命週期呼叫 `FSL_Close()`，確認讀取可用再恢復 IRQ。自訂 Host 在此段採送一段、等待完成回覆的節奏。
10. App 一般 text 起點沿用 `0x02200`，`0x02000` 起保留完整 IRQ slots。交接 RAM 位址 `0xFF710`、大小 `16`，套用共用 RL78 交接步驟。

- 此 F13 part 的 FSL self-RAM 為 `0xFDF00..0xFE2FF`，不得配置一般資料。
- 另依[原廠 self-RAM 清單](https://www.renesas.com/en/document/mat/rl78-family-self-ram-list-flash-self-programming-library-rev305)，擦寫期間的 `0xFFE20..0xFFEDF` 不得放 stack、library buffer／arguments、ISR branch destination 或 DMA source／destination。

[F13 Boot 工程與設定](https://github.com/released/RL78_F13_ISP_Boot_loader_UART) · [F13 App startup／IRQ 參照](https://github.com/released/RL78_F13_ISP_Boot_loader_UART_app)

<a id="flash-only-f24"></a>

### F24：RFD Type02 逐步配置

[共同流程與驗收](#flash-library-workshop) · [CS+ 建立工程](#flash-csplus) · [IRQ／返回安排](#flash-rl78-handoff)

器件 `R7F124FPJ5xFB`，此路徑以串列範例的 CPU `40 MHz` 為準。CAN 比較範例的 `4 MHz` 不能直接代入。

1. 依共用 CS+ 步驟建立工程。加入本工程 `RFDRL78T02/include` 與 common／Code Flash source，保留其 CC-RL 設定。
2. 使用[完整 adapter](https://github.com/released/RL78_F24_ISP_Boot_loader_UART/blob/main/hal/flash/f24_flash.c)與 [RFD Type02 手冊](https://www.renesas.com/en/document/mat/renesas-flash-driver-rl78-type-02-users-manual-rl78f23-and-rl78f24-rev111)。CPU 時鐘確認後呼叫 `R_RFD_Init(40U)`。
3. linker 將 ROM 的 `RFD_DATA_n`、`RFD_CMN_f`、`RFD_CF_f`、`DRAM_f` 與對應 RAM 執行區分開。現有 Boot 的 RAM 群組從 `0xF9F00` 起，實際區間依 map 核對。
4. startup 在第一次 Flash 呼叫前完成 ROM→RAM copy。F24 原工程的手寫投影位於 `generated_projection/cstart.asm`，不是只修改 SC 原始 startup 就會生效。
5. 將 adapter 的 `execute()`、`wait_end()`、失敗 reset 與所需 constants 一起放在 `DRAM` 執行區。Flash programming mode 期間的整條呼叫鏈都不能回到 Code Flash。
6. 先保存 IRQ 狀態並 DI，再進入 `R_RFD_ENUM_FLASH_MODE_CODE_PROGRAMMING`。擦除 `0x2000` 使用 block `8`，以 `R_RFD_EraseCodeFlashReq()` 送出要求。
7. 依序等待 `R_RFD_CheckCFDFSeqEndStep1()`、`R_RFD_CheckCFDFSeqEndStep2()`，取得 error status，再呼叫 `R_RFD_ClearSeqRegister()`。保留 adapter 的有限等待與失敗 reset。
8. 四 位元組 RAM buffer 透過 `R_RFD_WriteCodeFlashReq()` 寫入四 位元組 對齊位址，完成後使用相同結束流程。
9. 必須切到並確認 `R_RFD_ENUM_FLASH_MODE_CODE_TO_NONPROGRAMMABLE`，才返回 Flash-resident 呼叫端、readback 與恢復 IRQ。切換失敗走 RAM 中的 reset 路徑。
10. App text 起點 `0x02200`，IRQ slots 從 `0x02000` 起。交接 RAM `0xFF710`／`16` 位元組，與 startup 的清除範圍及 vector owner 配對。

[F24 Boot 工程與設定](https://github.com/released/RL78_F24_ISP_Boot_loader_UART) · [F24 App startup／IRQ 參照](https://github.com/released/RL78_F24_ISP_Boot_loader_UART_app)

<a id="flash-only-g16"></a>

### G16：RFSP Type01 逐步配置

[共同流程與驗收](#flash-library-workshop) · [CS+ 建立工程](#flash-csplus) · [IRQ／返回安排](#flash-rl78-handoff)

器件 `R5F121BCAFP`，CPU `16 MHz`、Code Flash `32 KiB`、RAM `2 KiB`。沿用 Boot `8 KiB`，本路徑不提供擴大到 `32 KiB` 的 Boot 配置。

1. 依共用 CS+ 步驟建立工程。加入 `RFSPRL78T01/include` 與 common／Code Flash source，不加入 F24／G22 的 RFD driver。
2. 對照[完整 adapter](https://github.com/released/RL78_G16_ISP_Boot_loader_UART/blob/main/hal/flash/device_flash.c)及 [Renesas Flash library 選型入口](https://www.renesas.com/en/software-tool/code-flash-libraries-flash-self-programming-libraries)，使用 G16 的 RFSP Type01。時鐘確認後呼叫 `R_RFSP_Init(16U)`。
3. G16 使用 CPU stall 模式，不把 F24 的整套 library RAM copy 搬入 `2 KiB` RAM。仍須讓 Host 在每次 Flash 動作完成後才送下一段。
4. Boot 一般 ROM 從 `0x000D8` 起、App text 從 `0x02200` 起。data／BSS 從 `0xFF720`，stack 保留 `512` 位元組，起點 `0xFFC20`，saddr 從 `0xFFE20` 起。
5. 交接 RAM 位址 `0xFF710`、大小 `16`，不能與 data／BSS 清除重疊。CC-RL 的 option byte 保留已選器件設定，尤其不可直接套用 IAR 的無 WDT 值。
6. 保存 IRQ 並 DI，進入 `R_RFSP_ENUM_FLASH_MODE_CODE_PROGRAMMING`。擦除 `0x2000` 使用 block `8`，呼叫 `R_RFSP_EraseCodeFlashReq()`。
7. 等待兩階段 seq end，再讀取 seq error status。寫入使用 `R_RFSP_WriteCodeFlashReq()`，位址與 RAM buffer 對齊四 位元組。
8. 確認切回 `R_RFSP_ENUM_FLASH_MODE_NONPROGRAMMABLE` 後才恢復 IRQ 與 readback。adapter 的 critical-section Exit 不自行 EI，避免與外層 owner 的 IRQ 還原衝突。
9. 配置完整 `g16_boot_vectors.asm` 與 App IRQ 表，套用共用 RL78 交接。App 可用區結束 `0x07C00`，不能因為 Boot 可編譯就忽略剩餘容量及 stack。

[G16 Boot 工程與設定](https://github.com/released/RL78_G16_ISP_Boot_loader_UART) · [G16 App startup／IRQ 參照](https://github.com/released/RL78_G16_ISP_Boot_loader_UART_app)

<a id="flash-only-g22"></a>

### G22：RFD Type01 逐步配置

[共同流程與驗收](#flash-library-workshop) · [CS+ 建立工程](#flash-csplus) · [IRQ／返回安排](#flash-rl78-handoff)

器件 `R7F102GGE2DFB`、CPU `32 MHz`，使用 G22 的 RFD Type01，erase 單位是 `2 KiB`。

1. 依共用 CS+ 步驟建立工程。加入本工程 `RFDRL78T01/include` 與 common／Code Flash source，不使用 G16 的 RFSP。
2. 對照[完整 adapter](https://github.com/released/RL78_G22_ISP_Boot_loader_UART/blob/main/hal/flash/device_flash.c)及 [RFD Type01 手冊](https://www.renesas.com/en/document/man/renesas-flash-driver-rl78-type-01-users-manual-rl78g23)。時鐘確認後呼叫 `R_RFD_Init(32U)`。
3. Boot ROM 從 `0x000D8` 起。data／BSS 從 `0xFEF20`，RAM 執行 sections 從 `0xFF400`，stack 從 `0xFFC20`，交接區位於 `0xFEF10`／`16` 位元組。
4. startup 複製 `RFD_DATA_n`、`RFD_CMN_f`、`RFD_CF_f`、`DRAM_f` 至對應 RAM sections。保留緊接執行區的 `RFD_EXEC_TAIL` 與 `10` 位元組 prefetch 餘裕。
5. 參照 F24 的 RAM call-chain／IRQ 保存流程，但使用本器件的 driver、位址與 enum。擦除 `0x2000` 的 block number 是 `0x2000 >> 11 = 4`，不是 F24 的 `8`。
6. programming mode 使用 `R_RFD_ENUM_FLASH_MODE_CODE_PROGRAMMING`，四 位元組 program、兩階段 seq end、error status 與 clear register 都由本工程 adapter 處理。
7. 返回前切到並確認 `R_RFD_ENUM_FLASH_MODE_UNPROGRAMMABLE`。不要把 F24 的 mode 名稱複製到 G22。
8. App text 從 `0x02200` 起、IRQ slots 從 `0x02000` 起，使用完整 `g22_boot_vectors.asm` 及 App mapping。依共用 RL78 流程保存要求、reset、消費要求並停留 Boot。
9. 最後保護區從 `0x0F800` 起，必須保留整個 `2 KiB` block，不能只保留 `1 KiB` debug 尾端。

[G22 Boot 工程與設定](https://github.com/released/RL78_G22_ISP_Boot_loader_UART) · [G22 App startup／IRQ 參照](https://github.com/released/RL78_G22_ISP_Boot_loader_UART_app)
<!-- FLASH_WORKSHOP_RL78_END -->

<!-- FLASH_WORKSHOP_RH850_BEGIN -->
<a id="flash-only-rh850"></a>

### RH850/F1KM-S1：CS+、FCL 與交接逐步配置

[先完成共同流程與驗收設定](#flash-library-workshop)

本路徑使用 `R7F701684`、CPU `120 MHz`、Code Flash `1 MiB` 與目前 EVM。其他 F1KM part 的容量／block table 不能直接套用。

#### 1．建立 CS+ Boot／App

1. 選 `File → New → Create New Project`，分別建立 Boot 與 App，選 `RH850`、`CC-RH` 與器件 `R7F701684`。
2. 設定板卡 clock：外部 `16 MHz`、CPU `120 MHz`。先讓 GPIO／timer／獨立 Log 正常，不把資料周邊當成 Flash 初始化條件。
3. 透過 `Add → Add Files` 加入本工程的 vendor startup、clock／system 產生碼、library、assembly adapter 與必要的 reset／IRQ helper。不能同時註冊兩份 reset 或中斷表。
4. Boot 的 reset 起點保持 `0`，Boot 載入範圍必須小於 `0x10000`。App entry `0x10000`、exception table `0x10200`、完整 INTBP table `0x10400`、一般 code `0x11000`。
5. 在 compiler Property 的 linker section 設定對照[Boot 工程](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_UART)與 [App 工程](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_UART_app)的 `.mtpj`，保留 section 名稱與 CPU ABI。
6. 自訂協定工程不註冊 Metadata／descriptor source 或範例封裝 hooks。保留入口、exception／IRQ 空間及未使用洞，依共同 raw BIN 流程打包。

#### 2．加入 FCL 與 RAM 配置

1. 加入 `FCL`、`FCL_user` 的原廠 source／header 與本工程 include path，使用 [FCL Type T01 手冊](https://www.renesas.com/en/document/apn/rh850-code-flash-libraries)。
2. `FCL_user/fcl_cfg.h` 保留 `R_FCL_NO_BFA_SWITCH` 與 `R_FCL_HANDLER_CALL_INTERNAL`。這些是所選 F1KM 路徑，不能任意換成其他器件的 FCU copy 選項。
3. `fcl_descriptor.h` 設 CPU frequency `120`、工作 RAM `0xFEDF8000`。linker 將 `FCL_RESERVED` 放在此處，大小 `0x7000`，Boot／App 的一般 RAM 與 stack 都不得重疊。
4. 在一般 read mode 呼叫 `R_FCL_Init()`，成功後呼叫 `R_FCL_CopySections()`。依目前 internal-handler 模式，以 `FCLUser_Open()`／`FCLUser_Close()` 包住 `R_FCL_Execute()`。
5. 第一個 request 設 `R_FCL_CMD_PREPARE_ENV`，要求最終 status `R_FCL_OK`。request 與 data buffer 存在 RAM 且保持有效，整個呼叫保存／關閉 IRQ。
6. 查詢 `R_FCL_CMD_GET_BLOCK_CNT` 與 `R_FCL_CMD_GET_BLOCK_END_ADDR`，核對完整容量及第一個 App block。低位址八個 `8 KiB` block 之後，App 使用 `32 KiB` block。
7. 例如 App 起點 `0x10000` 對應 erase index `8`，`0x18000` 對應 index `9`。request `R_FCL_CMD_ERASE` 的 count `1` 表示一個 block，不能使用 `address / 0x8000` 當 index。
8. `R_FCL_CMD_WRITE` 使用 destination address、count `1` 與四 位元組 對齊的 RAM buffer，代表一頁 `256` 位元組。頁面完成、read mode 恢復後才 readback。
9. 依[完整 Flash adapter](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_UART/blob/main/hal/flash/device_flash.c)及 geometry 檢查建立範圍閘門。不能在 Flash busy 時印 Log、跑 Flash-resident ISR 或開始下一個 request。

#### 3．IRQ、Boot→App 與 App→Boot

1. 保留 App 的完整 `512` 項 IRQ table 及 exception table，未使用項目指向 default handler。新周邊的 IRQ mapping 依器件生成設定加入。
2. Boot 與 App startup 都初始化需要的 RAM ECC，並保留 `0xFEDFFFF0` 起的交接區。不可在讀取未初始化 Flash／RAM 前跳過器件的 ECC 安全流程。
3. Boot 先檢查 raw image checksum、entry 與完整向量。停止資料與 timer、保存 handoff 後，使用[實際 CPU assembly](https://github.com/released/Sample_Project_RH850_S1_ISP_Boot_loader_UART/blob/main/hal/device/device_cpu.asm)的 `Device_JumpAsm()`。
4. 該路徑 DI、設定 INTBP `0x10400`、EBASE `0x10200`、PSW 狀態並 `synci`，最後 branch 到 `0x10000`。App 從 startup 建立自己的 stack、gp／ep 與 data／BSS。
5. App 的自訂 return 服務完整送出回覆後，呼叫 `Device_RequestReset(BOOT_APP_ENTER_REQUEST)`。從目前 `custom_func.c` 保留此函式及 reset helper，無須保留 ISP parser。
6. Boot 驗證 request／complement 與 reset 原因，消費一次性要求後停留。冷啟動不信任殘留 RAM request，沒有有效 App 也停留 Boot。

RH850 的 raw image checksum／readback 保留 `hal/device/device_read.c`：先 `Device_ReadPrepare()` 複製 RAM reader，再用 `Device_FlashRead()`。保留 `RAM_READ` 與 `READ_RAM` section、ECC 設定保存及還原，避免更新中斷後讀取未寫入區域造成例外。

若修改 App 起點，assembly 中 INTBP、EBASE、entry 與 App linker 必須同時修改。只改 C header 的容量不會改變這些固定 branch。
<!-- FLASH_WORKSHOP_RH850_END -->

<!-- FLASH_WORKSHOP_RA6_BEGIN -->
<a id="flash-only-ra6m3"></a>

### RA6M3：e² studio、FSP Flash HP 與交接逐步配置

[先完成共同流程與驗收設定](#flash-library-workshop)

板卡為 EK-RA6M3，器件 `R7FA6M3AH3CFC`，使用專案配置相符的 FSP `6.7.0` 與 GCC。

#### 1．建立 e² studio Boot／App

1. 選 `File → New → Renesas C/C++ Project → Renesas RA`，分別建立獨立 Boot 與 App，選 EK-RA6M3／`R7FA6M3AH3CFC`、FSP `6.7.0`、GCC 與 bare-metal。
2. 開啟 `configuration.xml`，先設定 clocks、GPIO、SCI Log 與 GPT tick，再 `Generate Project Content`。確認 MCU／board package 與 FSP 版本都能解析。
3. 於 Stacks 選 `New Stack → Storage → Flash (r_flash_hp)`，instance 命名 `g_flash`。啟用 Code Flash Programming，停用 Data Flash Programming 及 Data Flash Background Operation。
4. 再次生成後核對 `hal_data.h` 的 `g_flash_ctrl`／`g_flash_cfg` 與 `ra_cfg/fsp_cfg/r_flash_hp_cfg.h` 的 Code Flash enable。一般 App 不需更新 Flash 時可不加入此 stack。
5. 由 Project Properties → C/C++ Build → Settings 的 linker 設定選本工程的 linker script。保留 FSP `script/fsp.lld` 的 section／copy table 結構，以本地受控 script 設定位址，不直接手改下一次生成會覆蓋的檔案。
6. Boot FLASH 範圍為 `[0, 0x10000)`。App 保留 `[0x10000, 0x10400)` 的洞、vectors 從 `0x10400`、code 從 `0x10600`，最後四 位元組 checksum 位於 `0x1F7FFC`。
7. SRAM origin `0x1FFE0000`，供一般 sections／stack 使用的上限 `0x2007FFE0`，其後 `32` 位元組 是交接區。核對 linker 的 RAM length `0x9FFE0`。
8. App 的 vector 區保留 `112` words，前 `16` 為 core vectors，其後 `96` 為 ICU slots。FSP 的 vector／ELC event table 與 App 自己的生成設定必須一致。

在受控 linker 設定加入下列值，並保留 FSP 的固定 vectors／options：

```text
Boot:
  FLASH_START = 0x440;
  FLASH_LENGTH = 0xFBC0;
App:
  FLASH_START = 0x10600;
  FLASH_LENGTH = 0x1E79FC;
  FLASH_GAP_START = 0x10400;
  FLASH_GAP_LENGTH = 0x200;
Both:
  RAM_START = 0x1FFE0000;
  RAM_LENGTH = 0x9FFE0;
```

Boot 的低位址固定 vectors／options 由 FSP 保留。App 將 `.fixed_vectors` 接 `.application_vectors` 放入 `FLASH_GAP`，總長 `448` 位元組，再補到 `512` 位元組。將 `__flash_readonly_gap$$` 內的 BSP 初始化表改放 `FLASH`，不能占用此向量區。

App 不加入 `image_metadata_profile.c`，也不需要 `.app_prefix`、`.app_metadata`、`.app_descriptor` 或原映像 descriptor 驗證。保留標準 `Reset_Handler`、FSP core／ICU vectors 與 App-entry cookie 的 startup 檢查。
9. 用 `Build Project` 建置所選工程。於 `Run → Debug Configurations` 核對 Project 與 C/C++ Application 指向該工程的本次 ELF，避免下載另一工程的舊 ELF。

[現有 Boot 的 linker 配置參照](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_UART/blob/main/scripts/prepare_linker.ps1)展示 RAM sections 與邊界 assertions。自訂工程需要其中的平台配置，不需要範例 Metadata header／descriptor section 或其封裝指令。

#### 2．Flash HP 初始化、擦除與寫入

1. 以 [FSP Flash HP 文件](https://renesas.github.io/fsp/group___f_l_a_s_h___h_p.html)核對 API。使用 RA6M3 器件的 FCLK 規格，現有 adapter 要求 `20..60 MHz`，不能以其他 RA 的最低時鐘直接套用。
2. 呼叫 `R_FLASH_HP_Open(&g_flash_ctrl, &g_flash_cfg)`，檢查 `FSP_SUCCESS`。Data Flash BGO 必須保持停用，本流程 Code Flash 操作為 blocking。
3. Boot 的 Code Flash P/E driver、busy-time helper、constants 與必要 IRQ closure 都在 RAM。FSP 使用 `.ram_from_flash`／`.ram_code_from_flash`，保留 startup copy table 及 linker placement。
4. 若 Flash busy 期間繼續收 I2C／SCI 或 timer，中斷本體、所有被呼叫函式及資料也都必須在 RAM，並將 VTOR 指到對齊 `512` 位元組 的 RAM vector table。
5. 以[完整 Flash adapter](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_UART/blob/main/src/hal/flash/ra6m3_flash.c)的 `Ra6m3FlashInit()` 檢查 RAM vector 範圍。只把 API 名稱標成 RAM，仍不足以保證整個 IRQ 呼叫鏈安全。
6. 擦除 App 第一個 block：`R_FLASH_HP_Erase(&g_flash_ctrl, 0x10000U, 1U)`。count `1` 是一個 `32 KiB` block，不是一個 byte。
7. 寫入使用 `R_FLASH_HP_Write(&g_flash_ctrl, source, destination, 128U)`。source 為四 位元組 對齊、整段有效的 RAM buffer，destination 為 `128` 位元組 對齊位址。
8. 一個 `128` 位元組 實體單位只寫一次。資料小於此單位時先累積到 RAM page，完成或最後一頁才補 `0xFF` 後寫入，避免重複寫同頁產生 Flash error。
9. API 成功及 read mode 恢復後執行 readback。完成全部資料再算整體 checksum。使用完畢並確認 idle 後才 `R_FLASH_HP_Close()`。
10. 正式更新驗收需以 standalone 執行。先 Terminate debug session，再重新斷電啟動，不能以 debugger 正在停住 CPU 的結果判斷 Host streaming。

#### 3．Boot→App 與可選 App→Boot

1. Boot 的 raw image 檢查需確認 MSP 對齊且位於允許 RAM，reset vector 的 Thumb bit 為 `1`，入口與非空白 IRQ handlers 都在 App 範圍。
2. 使用[完整 handoff source](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_UART/blob/main/src/hal/device/ra6m3_handoff.c)的 `Ra6m3LaunchApp()` 順序，保留 CPU 清理及 naked assembly branch。
3. 停資料、GPT、Log、SysTick，disable／clear NVIC pending，清除 PendSV／SysTick pending。App 以自己的 FSP startup 重新建立 ICU event links。
4. 更換 MSP 前停用 Boot 的 stack monitor，保留原 source 的 SPMON unlock／disable。PRIMASK 無法阻止錯誤 stack bounds 所產生的 NMI。
5. 建立 App-entry cookie，VTOR 指向 `0x10400`，重設需要的 FPU 狀態。assembly 設定 MSP、CONTROL／BASEPRI／FAULTMASK，最後 branch 到 App reset handler。
6. App 的 return adapter 完整回覆後，在前景呼叫 `Ra6m3RequestReset(RA6M3_RESET_ENTER)`。保留 magic／reason／complement、barrier 與 `NVIC_SystemReset()`，不直接呼叫 Boot main。
7. Boot startup 在一般 BSS 清除前保留並消費此 RAM 要求。`Ra6m3TakeBootRequest()` 核對 software reset／POR，再清除要求與 sticky reset flags，避免重啟後誤留 Boot。
8. 若產品沒有 App return 服務，Boot 仍需提供明確的硬體 recovery 條件，且無效 App 必須保持可更新。這個條件不能由 PC Tool 憑空補上。

[RA6M3 Boot 工程](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_UART) · [RA6M3 App 工程](https://github.com/released/Sample_Project_RA6M3_ISP_Boot_loader_UART_app)
<!-- FLASH_WORKSHOP_RA6_END -->

