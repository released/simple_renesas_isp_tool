# GitHub 原始碼與交付檔同步

- 根目錄 `github_push.bat` 是忽略於 Git 的本機操作入口；公開 repository 保留 `scripts/` 內的可重用 helper。
- 原始碼 checkout 可直接執行下列 PowerShell 入口，既有本機 batch 仍可沿用。
- 已追蹤的 root batch 僅取消追蹤，保留磁碟檔案與既有歷史。

這個入口供維護原始碼與交付檔使用，與 Tool 的 MCU 韌體更新操作分開。
使用現有 Git for Windows、Windows PowerShell 5.1 及 Git 登入設定；不需 Python。
首次建立 GitHub 遠端另需已安裝並登入的 GitHub CLI（`gh`）；既有 repository 的日常同步沿用 Git。

## 發布範圍與驗證依據

### Tool 文件的獨立發布範圍

- `scripts/guide_public_scope.json` 是已核准指南組合的唯一清單。
- 文件分類器要求 `docs/data/device_upgrade_paths.json` 與核准清單完全相符。
- 目前的 20 組包含 RH850 CAN、CAN FD、I2C、UART 與 Xmodem 指南。
- 缺少清單、重複項目、格式錯誤或新增未核准組合時，文件發布停止。
- `scripts/github_repository.json` 逐檔列出 Tool 文件、公開報告摘錄與產生器的候選路徑。
- `scripts/github_publish.ps1 -ScopeFile` 只提交指定檔案，保留其他本機變更。

指南核准與 MCU 專案發布各自驗證。
這份文件範圍不新增韌體 repository、不放行共用串列 runtime，也不代替各範例對應映像的實板依據。

### 已驗證共用檔案的指定維護

- 已完成實板驗證的 RL78／RH850 串列共用副本，依明列的檔案範圍維護。
- `scripts/github_repository.json` 的 `shared_firmware_paths` 是 Tool 入口的逐檔允許清單。
- 每個共用檔案也須列在 `allowed_paths`，並通過發布分類器。
- 使用 `-ScopeFile` 限定本次提交，其他本機變更保留原狀。
- PC 映像檢查所需的 RA6M3 映像契約與分區標頭獨立列入。
- 上述兩份標頭不包含 RA6M3 driver、Flash、startup 或 runtime 實作。
- 未列入的韌體、尚未驗證的實作與工程紀錄繼續保留本機。
- 混合範例字典的公開內容另以 `reviewed_content_sha256` 綁定。
- 本機字典若包含尚未發布的範例，需保留本機版本，改以已審核的公開內容發布。
- 內容與雜湊不符時，入口會在預覽與提交前停止。
- 這項維護不新增 MCU repository，也不擴大整批韌體 repository 的範圍。

`scripts/test_tool_publication_scope.ps1` 檢查允許清單與未知韌體的拒絕條件。
分類檢查不代替實板驗證。

### MCU 韌體與整批交付

未經實板驗證的 MCU 韌體相關內容一律暫不公開，不限 MCU、角色、repository 或目錄。
Tool 內的共用／模板原始碼、韌體映像、專用指南、建置／同步腳本及測試／mock 也適用；
編譯、host/model/smoke 測試通過不能代替對應版本、實板與介面設定的驗證。

`github_push.bat` 預設同步十五個 CAN device repository、F13／F24 I2C 的六個專案與 `simple_renesas_isp_tool`，共二十二個 repository。
Tool 包含 PC 來源、`build/FirmwareUpgradeTool.exe`、適用文件與選定的 F24 host Boot／App 來源及交付檔。
網站由獨立入口維護。未列入整批清單的 MCU 工程及其專用資料保留在本機。
選定的來源、EXE、文件、交付映像與 repository 路徑會組成 SHA256 快照；確認後若內容改變，流程停止。

互動執行時，先核對畫面的選取／保留清單及 `tmp/internal/github_publish_review.json` 逐檔清單。
輸入 `VALIDATED_AND_PUSH` 表示本次選定的 MCU device／F24 host 來源與映像已完成實板驗證，並同意發布這份確切清單。
僅有前版實板結果時，須由維護者另外明確核准這次快照的例外，記錄前版依據與本版離線回歸結果；
該紀錄不會將本版標記為已實板驗證，也不能套用到其他專案或後續修改。
`-Yes` 只略過一般提交確認，不能代替驗證依據或例外核准。
發布紀錄與本機路徑保存在已忽略的 `tmp`，不加入公開操作頁面。
預設整批同步成功後會保留 `tmp/internal/github_publish/last_isp_f13_i2c_acceptance.json`。
下次互動執行若快照相同，可沿用紀錄並輸入 `PUSH`；內容變動則需重新確認。

## 範圍與保留檔

固定順序為 F13 Boot／App／Transfer → F24 Classical Transfer／Boot／App → F24 CAN FD Transfer／Boot／App → RH850 Classical Transfer／Boot／App → RH850 CAN FD Transfer／Boot／App → Tool／F24 host。

| Repository／專案 | DefaultBuild 僅保留 |
| --- | --- |
| [F13 Boot](https://github.com/released/RL78_F13_Boot_loader_CAN) | `boot0000_1FFF.hex` |
| [F13 App](https://github.com/released/RL78_F13_Boot_loader_CAN_app) | `RL78_F13_Boot_loader_CAN_app_update.bin` |
| [F13 Transfer](https://github.com/released/RL78_F13_CAN_Transfer) | `RL78_F13_CAN_Transfer.mot`，燒錄器安裝獨立通訊測試映像 |
| F24 device `RL78_F24_CAN_Transfer` | `RL78_F24_CAN_Transfer.hex`，燒錄器安裝獨立通訊測試映像 |
| F24 device `RL78_F24_Boot_loader_CAN` | `boot0000_1FFF.hex`，燒錄器安裝 Boot |
| F24 device `RL78_F24_Boot_loader_CAN_app` | `RL78_F24_Boot_loader_CAN_app_update.bin`，Tool CAN 頁更新 App |
| F24 device `RL78_F24_CAN_FD_Transfer` | `RL78_F24_CAN_FD_Transfer.hex`，燒錄器安裝 FD 通訊測試映像 |
| F24 device `RL78_F24_Boot_loader_CAN_FD` | `boot0000_1FFF.hex`，燒錄器安裝 FD Boot |
| F24 device `RL78_F24_Boot_loader_CAN_FD_app` | `RL78_F24_Boot_loader_CAN_FD_app_update.bin`，Tool CAN FD 更新 App |
| RH850 `Sample_Project_RH850_S1_CAN_Transfer` | `Sample_Project_RH850_S1_CAN_Transfer.mot` |
| RH850 `Sample_Project_RH850_S1_Boot_loader_CAN` | `boot0000_FFFF.hex` |
| RH850 `Sample_Project_RH850_S1_Boot_loader_CAN_app` | `Sample_Project_RH850_S1_Boot_loader_CAN_app_update.bin` |
| RH850 `Sample_Project_RH850_S1_CAN_FD_Transfer` | `Sample_Project_RH850_S1_CAN_FD_Transfer.mot` |
| RH850 `Sample_Project_RH850_S1_Boot_loader_CAN_FD` | `boot0000_FFFF.hex` |
| RH850 `Sample_Project_RH850_S1_Boot_loader_CAN_FD_app` | `Sample_Project_RH850_S1_Boot_loader_CAN_FD_app_update.bin` |
| Tool 內 F24 host Boot | `firmware/RL78_F24_Bridge_boot/DefaultBuild/RL78_F24_Bridge_boot.mot` |
| Tool 內 F24 host App | `firmware/RL78_F24_Bridge_app/DefaultBuild/RL78_F24_Bridge_app_bridge_update.bin` 及 `RL78_F24_Bridge_app_flash.mot` |

Tool 的 `build/FirmwareUpgradeTool.exe` 另列為必要交付檔；缺少或空白時，整批在整理前停止。
`build` 不作清理；INI、log、reports 與其他執行期資料保留在本機。

只依明確檔名保留，不會因為副檔名是 BIN／HEX／MOT 就全部保留。
其他原始碼、共用 driver、專案設定、根目錄的 App 初裝合併映像及正式文件不在清理範圍內。
F13 App 根目錄的 `boot_app.hex` 供燒錄器初裝；`boot_app.bin` 是相同內容的 raw binary，起點為 `0x0000`，不是 Tool 的 CAN 更新映像。
各操作應選用的檔案與下載連結集中於[下載與操作總覽](https://released.github.io/slide_simple_renesas_isp_tool/#downloads)。
F24 device App 根目錄的 `boot_app.hex` 保留作 Boot／App 合併初裝，與 F13 的分工相同。
二十四個 DefaultBuild 韌體交付檔及 Tool EXE 取自 `scripts/github_publish_catalog.ps1`；入口依選取項目核對固定範圍；F13／F24 I2C 擴充見下節。
Tool firmware 只選取 F24 Bridge Boot／App、`f24_board`、`f24_bridge_common` 及列出的 Host 共用檔。
另納入 RH850 CAN 共用 driver mirror、CAN 專用文件與明列的 CAN 建置／同步入口。
未明列的韌體目錄與專用支援檔案保留在本機，不以 MCU 名稱整批放行。
已驗證串列共用檔案的指定維護範圍見前節。
檔名分類只用於界定候選範圍，實際發布仍需對應版本的實板依據及完整檔案清單確認。
工程交接、檢查清單及產生式驗證資料保留在本機；忽略規則與逐檔發布清單共同限定交付範圍。
這個入口不重新編譯、不調整版號，也不納入 web repository。

## 路徑與執行

在 Tool repository 根目錄操作。
十五個 MCU device checkout 可放在 Tool 相鄰目錄；其他位置可使用本機設定或環境變數：

| 專案 | 本機設定／命令參數 | 環境變數 |
| --- | --- | --- |
| F13 Transfer | `F13TransferProject` | `FIRMWARE_F13_DEVICE_TRANSFER_PROJECT` |
| F13 Boot | `F13BootProject` | `FIRMWARE_F13_BOOT_PROJECT` |
| F13 App | `F13AppProject` | `FIRMWARE_F13_APP_PROJECT` |
| F24 device Transfer | `F24TransferProject` | `FIRMWARE_F24_DEVICE_TRANSFER_PROJECT` |
| F24 device Boot | `F24BootProject` | `FIRMWARE_F24_DEVICE_BOOT_PROJECT` |
| F24 device App | `F24AppProject` | `FIRMWARE_F24_DEVICE_APP_PROJECT` |
| F24 FD Transfer | `F24FdTransferProject` | `FIRMWARE_F24_DEVICE_FD_TRANSFER_PROJECT` |
| F24 FD Boot | `F24FdBootProject` | `FIRMWARE_F24_DEVICE_FD_BOOT_PROJECT` |
| F24 FD App | `F24FdAppProject` | `FIRMWARE_F24_DEVICE_FD_APP_PROJECT` |
| RH850 CAN Transfer | `Rh850TransferProject` | `FIRMWARE_RH850_DEVICE_TRANSFER_PROJECT` |
| RH850 CAN Boot | `Rh850BootProject` | `FIRMWARE_RH850_BOOT_PROJECT` |
| RH850 CAN App | `Rh850AppProject` | `FIRMWARE_RH850_APP_PROJECT` |
| RH850 FD Transfer | `Rh850FdTransferProject` | `FIRMWARE_RH850_DEVICE_FD_TRANSFER_PROJECT` |
| RH850 FD Boot | `Rh850FdBootProject` | `FIRMWARE_RH850_DEVICE_FD_BOOT_PROJECT` |
| RH850 FD App | `Rh850FdAppProject` | `FIRMWARE_RH850_DEVICE_FD_APP_PROJECT` |

1. 複製 `scripts/github_push.paths.example.psd1` 為根目錄的 `github_push.local.psd1`。
2. 將十五個值填為這台電腦的 checkout 完整路徑。
3. 此檔已排除於 Git；不放 token、密碼或其他登入資料。

路徑優先順序：命令參數 → 本機設定檔 → 環境變數 → Tool 相鄰目錄。

需要只讀預覽時，直接執行下方不帶 `-Execute` 的 PowerShell 命令。
批次檔會帶入 `-Execute`，列出範圍、保留檔與快照後，要求本次驗證／發布確認。

入口只接受 catalog 明列且完整選取的 repository，不以名稱 regex 推定其他韌體可公開。
若僅同步十五個 CAN device repository，使用 `-IncludeRh850 -CanOnly`；其紀錄為 `last_can15_acceptance.json`，不涵蓋 Tool／F24 host。

### 日常同步順序

1. 完成受影響的 Tool／MCU 建置、封裝與驗證。
2. 完成 MD、web 章節及 PDF 的來源同步與連結檢查。
3. 執行 Tool 根目錄的 `github_push.bat`，核對本次清單後發布二十二個 repository。
4. 透過獨立網站發布入口同步，再確認 GitHub Pages 已部署。

Batch 負責提交與推送，不會代替編譯、產生 PDF、修改內文或修正原始碼網址。

僅預覽，不整理、不提交：

```powershell
.\scripts\push_github.ps1 -IncludeRh850 -IncludeF24I2c -IncludeF13I2c
```

互動執行，或直接點擊 `github_push.bat`：

```powershell
.\scripts\push_github.ps1 -IncludeRh850 -IncludeF24I2c -IncludeF13I2c -Execute -Message 'Sync Tool and validated device examples'
```

非互動執行需提供已核對的本機紀錄：

```powershell
.\scripts\push_github.ps1 -IncludeRh850 -IncludeF24I2c -IncludeF13I2c -Execute -Yes -AcceptanceFile '.\tmp\internal\release_acceptance.json'
```

紀錄包含 `Schema`、`Scope`、`SnapshotId`、逐檔雜湊、`BoardValidated`、`ValidationBasis` 與 `Evidence`。
預設二十二個 repository 使用 `Schema=5`，並以本次實際選取的 `Scope` 核對。
CAN-only 的十五個 repository 使用獨立範圍，舊版或不同組合的紀錄不能混用。
一般實板驗證使用 `ValidationBasis=current-board`、`BoardValidated=true`。
明確核准的前版實板／本版離線回歸例外使用 `prior-board-offline-regression`，
保留 `BoardValidated=false`，並須有 `ExceptionAuthorized=true` 與此次核准依據。
缺少紀錄、內容不符、證據空白或快照已變更時拒絕執行；不會自動建立核准。

## 首次建立 repository

整批清單內尚未建立 Git 的專案，使用：

```bat
github_push.bat new
```

先核對二十一個 device 與 Tool 的路徑、交付檔，再以 `CREATE` 明確同意初始化缺少的 repository 及建立對應公開遠端。
已存在的 repository 不重新初始化；首次遠端需為空白，已有歷史時停止並保留現場。
初始化只建立 main、origin 與空白初始 commit，不先 stage MCU 來源；之後仍須通過完整清單、快照及發布確認。
初始化／建立遠端若已完成，後續取消發布不會自動回復；一般重試不需再加 `new`。

直接使用 PowerShell 時，以 `-IncludeRh850 -InitializeMissing -CreateRemote -Execute` 選取相同流程。
省略 `-Execute` 僅列出待初始化項目，不建立 Git 或遠端。
未指定 `-IncludeRh850` 的 PowerShell 呼叫保留原九個 RL78 device（加 Tool 為十個）的相容範圍；batch 固定加入此參數。
兩種範圍的快照／驗證紀錄分開，舊十個 repository 的紀錄不能授權十六個 repository。

## 整理、驗證與恢復

所有專案通過前置檢查與本次快照確認後，才進行整理與同步。

```mermaid
flowchart TD
    PLAN[核對十六個 repository、main、origin 與必要交付檔] --> CONFIRM{本次快照的驗證／發布確認？}
    CONFIRM -->|否| STOP[不變更檔案或 index]
    CONFIRM -->|是| FETCH[核對各 origin main 祖先關係<br/>首次發佈則確認遠端完全為空]
    FETCH --> VALID{全部符合？}
    VALID -->|否| STOP
    VALID -->|是| BACKUP[其餘 DefaultBuild 內容移至本機 tmp 備份]
    BACKUP --> INDEX[Stage；核對保留清單與本機資料排除規則]
    INDEX --> COMMIT[再次核對來源／映像快照<br/>十六個 repository 各自 commit]
    COMMIT --> PUSH[依序一般 push；核對十個遠端 commit SHA]
    PUSH --> RESULT{全部完成？}
    RESULT -->|是| OK[保留 log 與備份]
    RESULT -->|否| REVIEW[停止；依 log 檢視已完成項目及剩餘提交]
```

- `DefaultBuild` 其餘內容移至 `tmp/internal/github_publish/<本次執行>/`，沒有永久刪除。
  `f13_boot`、`f13_app`、`f13_transfer`、`f24_device_transfer`、`f24_device_boot`、`f24_device_app`、
  `f24_fd_transfer`、`f24_fd_boot`、`f24_fd_app`、`rh850_can_transfer`、`rh850_can_boot`、`rh850_can_app`、
  `rh850_fd_transfer`、`rh850_fd_boot`、`rh850_fd_app`、`bridge_boot`、`bridge_app`
  對應表格中的十七個目錄；同一層保留 `publish.log` 與 `release_acceptance.json`。
- 搬移任何輸出前，先檢查 `tmp/`、本機路徑設定、Tool 執行期 INI／log／reports。
  已被追蹤或未被忽略的本機資料會使流程停止，並列出 repository 與相對路徑；不自動刪除或取消追蹤。
- 缺少／空白交付檔、錯誤 origin、非 main、未處理的 staged changes、Git 操作未完成、junction／symlink，均停止。
  已明確取消本機資料追蹤的 staged deletion 可納入提交；其餘 staged 新增、修改或原始碼刪除仍停止。
  不自動切換分支、不 pull／merge／rebase、不 force push。
- 遠端 main 必須是本機 HEAD 的祖先。若遠端已有本機沒有的修改，先檢視及同步，再重新執行。
- 十六個 repository 的 push **不是原子交易**。若第二個 push 失敗，第一個可能已完成。
  保留各 repository 的 commit 與備份，修正原因後重新執行；沒有變更時不另建空 commit。
- 只更新目前分支內容，不重寫 Git 歷史；先前已提交的建置輸出仍可由歷史版本查到。
- Tool 尚未推送的 commit 若含保留項目，整批在整理前停止；檔案先加入再移除的 commit 也會檢查。
  已公開的歷史不由本腳本刪除或改寫。
- 編譯期間不要執行整理。核對後若 Git 狀態或交付檔變動，流程停止；鎖定檔案不會強制刪除。
- 預覽與整理不等於韌體驗證。交付前仍依各專案的編譯、metadata／CRC 與實板驗證程序確認。

需要恢復除錯輸出時，可正常重建，或由本次備份複製回原 `DefaultBuild`。
同名檔已重新產生時先比對內容，不直接覆寫。
隔離流程測試為 `scripts/verify_isp_publication.ps1 -IncludeRh850`，使用本機測試 repository／bare remote，
驗證十六個 repository、EXE／文件／Host 交付、保留項目、來源漂移及遠端 SHA，不連接 GitHub。
`scripts/verify_can_publication.ps1` 保留 CAN-only 範圍的驗證。
測試資料完成後由執行器移除；合成紀錄不代表韌體實板驗證。

## 本機資料排除與重試

`.gitignore` 會排除尚未追蹤的檔案；已在 Git index 中的檔案，仍需另外取消追蹤。
CS+ 根目錄的 `QualityReport(...).txt` 是含本機路徑的建置紀錄，也適用此規則；保留本機檔案，確認後只移除 Git 追蹤。
出現 `Local-only data is tracked` 時，在訊息指出的 repository 中核對檔案，再以 `--cached` 保留本機內容：

```powershell
git ls-files -- tmp/
# Example: remove only the reviewed log from Git tracking, not from disk.
git rm --cached -- tmp/build/app_rebuild.log
```

同時在該 repository 的 `.gitignore` 加入 `/tmp/`，避免下一次 `git add` 再次納入。
`Local-only data is not ignored` 則表示檔案尚未追蹤，但目前忽略規則不足；調整 `.gitignore` 後再預覽。

取消追蹤會在 index 中顯示 `D`；對上述本機資料而言，這是待提交的追蹤移除，不代表本機檔案被刪除。
發佈腳本允許這類 staged deletion，其他原始碼或交付檔的既有暫存變更仍需另外檢視。
下一次發佈只更新目前分支；這項排除不會清除初始 commit 或其他歷史紀錄中的檔案。

若先前執行已搬移 DefaultBuild 輸出，可依 `publish.log` 與備份核對該次整理。
需要解除腳本留下的暫存刪除時，只處理已確認的個別路徑，保留其他 staged changes；不重設整個 index 或還原工作目錄。
確認後執行 `scripts/push_github.ps1` 預覽，再透過 `github_push.bat` 檢視清單並確認當次版本。

## 第一次加入 device repository

每個 checkout 需已有自己的 `.git`、`main`、至少一個本機 commit，以及正確 `origin`。
本入口不建立 GitHub repository、不初始化 Git、不替使用者選擇登入帳號或修改 remote。
缺少 `.git` 時在任何整理／stage／commit 之前停止。

F24 device 的預期 origin 分別對應 `released/RL78_F24_CAN_Transfer`、
`released/RL78_F24_Boot_loader_CAN`、`released/RL78_F24_Boot_loader_CAN_app`；
CAN FD 對應 `released/RL78_F24_CAN_FD_Transfer`、`released/RL78_F24_Boot_loader_CAN_FD`、
`released/RL78_F24_Boot_loader_CAN_FD_app`。
名稱是清單中的驗證值，不代表本腳本會建立遠端或已確認遠端存在。
首次 commit 前可參考 `scripts/github_push.device.gitignore.example`，
將本機 `tmp`、CS+ 中間檔及其他 DefaultBuild 輸出排除，並檢查預計提交的檔案。

已建立但完全為空的 origin 可作首次 main 發佈；若遠端有其他 refs 卻沒有 main，流程停止供檢視。
既有 main 仍須符合祖先檢查，不因首次加入專案而放寬覆寫保護。

<a id="fd-publication-layout"></a>

## FD 工程目錄與生成路徑

FD Boot、App 與 Transfer 各自包含來源碼、設定及 PowerShell helpers，可分別建置。
搭配安裝的 Boot／App 契約保持相容；各 README 列出本機 build 入口。
發佈腳本只處理發佈，不代替 MCU 建置或同步工程設定。

FD 的 `tools/prepare_projects.ps1` 使用相對的產生器檔名與輸出目錄，
並整理 `iodefine.h` 命令註解；SFR 宣告、授權文字與 CS+ 工具鏈安裝設定保持不變。
SC 重新生成後依 README 執行準備／建置入口；`-CheckOnly` 會檢查上述路徑狀態。
公開原始碼不依賴某台電腦的工作區路徑；本機發佈路徑只保存在已忽略的 `github_push.local.psd1`。


## Tool 建置相依檢查

### 指定 Tool 檔案的獨立入口

- `github_push.bat tool` 僅處理 Tool，不執行二十二個 repository 的整批流程。
- `-ScopeFile` 指定已審核的專案相對路徑 JSON 陣列。
- 發布候選內容由 Git `HEAD` 加上實際選取的修改及刪除組成。
- 未選取的來源沿用 `HEAD`，其他本機開發內容保留原狀。

以下以本機範圍檔 `docs/internal/tool-scope.json` 示意：

```bat
github_push.bat tool -DryRun -ScopeFile docs/internal/tool-scope.json
github_push.bat tool -ScopeFile docs/internal/tool-scope.json
```

第一步核對遠端與候選清單，第二步經既有 `PUSH` 確認後提交及推送。

- 檢查涵蓋候選專案的編譯項目、quoted include、明列的圖示資源與更新器的固定 helper 引用。
- 既有建置身分標頭須能追溯至原有 pre-build 及產生器。
- 缺少或刪除相依檔案、路徑越界、來源異動及未解析的 macro include 都會停止流程。
- 選取需要新標頭的來源時，該標頭也須屬於可發布範圍並明確選取。
- Tool 需要某份韌體標頭，不代表該標頭自動取得公開資格。

### 整批韌體入口

- 原有整批入口仍檢查本機實際 Tool 來源及其相依檔案。
- 排除範圍內、已存在於 Git 基準的共用檔案必須與基準 blob 相同。
- 新增或變更的未核准韌體相依內容會停止整批流程。
- 待推送歷史仍依原範圍檢查，保留逐版本實板依據與發布確認。

相依性檢查不執行編譯器，也不取代受影響的建置、實板驗證或發布確認。

## F13 / F24 I2C publication scope

The default batch includes both F13 and F24 I2C Custom Transfer, ISP Boot and ISP App
triplets in addition to the fifteen CAN device projects and Tool/F24 Host: twenty-two
repositories. Other UART/I2C/Xmodem families and roles stay outside this scope.

| Project | DefaultBuild delivery | Local path key |
| --- | --- | --- |
| RL78_F13_I2C_Slave_Transfer | RL78_F13_I2C_Slave_Transfer.hex | F13I2cTransferProject |
| RL78_F13_ISP_Boot_loader_I2C | boot0000_1FFF.hex | F13I2cBootProject |
| RL78_F13_ISP_Boot_loader_I2C_app | RL78_F13_ISP_Boot_loader_I2C_app_update.bin | F13I2cAppProject |
| RL78_F24_I2C_Slave_Transfer | RL78_F24_I2C_Slave_Transfer.hex | F24I2cTransferProject |
| RL78_F24_ISP_Boot_loader_I2C | boot0000_1FFF.hex | F24I2cBootProject |
| RL78_F24_ISP_Boot_loader_I2C_app | RL78_F24_ISP_Boot_loader_I2C_app_update.bin | F24I2cAppProject |

Schema 5 acceptance binds the exact selected source/image inventory. Earlier
10/16/19-repository receipts cannot authorize the expanded scope. The I2C triplet is
selected with `-IncludeF13I2c` / `-IncludeF24I2c`; an incomplete triplet is rejected.
`-IncludeRh850 -CanOnly` without that switch retains the established fifteen-CAN
scope. `-Yes` still requires an exact matching acceptance file.

Each I2C project also carries a self-contained `github_push.bat` for subsequent
updates to its own PUBLIC released/project main branch. First-time Git and remote
creation remain separate from publication; `github_push.bat new` previews and
requires explicit CREATE confirmation. Normal updates never create remotes.
