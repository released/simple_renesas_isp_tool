# Common image policy and pre-erase validation

The defined device-CAN and bridge-UART manifests have distinct destinations.
Their shared32-byte UPD1 policy uses the same offsets and field meanings.

## Wire policy (all offsets relative to metadata, little-endian)

| Offset | Size | Meaning |
| --- | --- | --- |
| 60h | 4 | UPD1 magic31445055h |
| 64h | 1 | policy version1 HOST; version2 fixed DEVICE UART; version3 DEVICE version control |
| 65h | 1 | policy size32 |
| 66h | 1 | image role:1 DEVICE_APP,2 HOST_BRIDGE_APP |
| 67h | 1 | allowed update transports:bit0 CAN,bit1 I2C,bit2 UART |
| 68h | 4 | fixed IRQ ABI:F1V1=31563146h,F2V1=31563246h |
| 6Ch | 4 | minimum compatible boot version00MMmmpp |
| 70h | 4 | CAN/HOST zero; DEVICE UART compile-time baud, nonzero/nonFFFFFFFF |
| 74h..77h | 4 | DEVICE policy3 version_control:0 any version,1 same/newer; other profiles zero |
| 78h..7Fh | 8 | reserved zero; unknown fields rejected |
| 80h..FFh | 128 | reserved erasedFF |

The complete metadata region stays256 at app offset100h; defined core128.
Code remains at app offset200h. Policy is image update permission, not the
app's runtime peripheral inventory, authentication, a pin route or a COM ID.
CAN fields and live descriptors still establish transport parameters/layout.
CAN device producers declare DEVICE_APP/CAN, their own IRQ ABI and minimum
compatible Boot version. HOST producers declare HOST_BRIDGE_APP/UART. BUR1 duplicates minimum boot
at50h and6Ch and requires equality. BUI1 remains96 bytes; descriptor3Ch now
reports IRQ ABI rather than reserved zero. Its contract3 fixes host/UART role.
Device INFO18h packs version/size/role/live boot transport mask; INFO19h IRQ ABI.
INFO1Dh reports installed image policy:0 no valid App,1 valid/unrestricted,
3 valid/same-or-newer. Boot computes this only after full installed-image checks.
The incoming policy takes effect after a successful update, never before.

## CAN protocol5 staging

- METADATA_RESET0A DLC1 resets stale RAM staging before a new upload, no flash
  access. ACK0A/status/0LE16/256LE32. An active update rejects reset; PC performs
  one bounded ABORT and retries reset once before sending any new metadata.
- METADATA08 DLC8:[08,offsetLE16,00,data4]. Exactly64 ordered chunks assemble
  region256 in RAM, without erase/write. ACK08/status/nextOffsetLE16/totalLE32.
- Identical earlier chunks replay the current next offset; conflicting chunks,
  gaps, unaligned/out-of-range offsets or active-update staging are rejected.
  The PC sends one chunk at a time, so a retried current chunk keeps its ACK.
- SEAL09 DLC8:[09,00,00,00,regionCRC32LE]. Complete RAM metadata must pass
  full identity/layout/policy/IRQ/minboot/reserved checks and region CRC32.
  ACK09/status/256LE16/256LE32. Seal alone cannot erase.
- START02 keeps its8-byte layout, now version5. It requires sealed metadata
  and matching target/exact image size/FSL-ready. A repeated matching START
  does not reset active block offset. Flash is first touched by a fully validated COMMIT.
- Normal START rejects a lower version with status0E when the valid installed
  App enables version control. FORCE_START0E uses the same8-byte request/ACK
  layout and bypasses only this comparison for that transaction. No armed flag
  survives cancellation, completion, reset or a subsequent ordinary START.
  Other validation/Flash guards remain identical. This is not authentication.
- COMMIT validates a complete64-byte RAM block/CRC and all overlapping metadata
  against the sealed region before writing any word. See CAN_BLOCK_TRANSFER_V5_zh-TW.md.
  END still validates Flash manifest/declared size and full image CRC32.
  MCU CAN device Boot checks manifest and CRC before every App launch.
- Reset, completed/failed/aborted session clears staging on re-entry. No
  continuation across disconnect/reset: restart complete staging at offset0.
  Existing valid-app ENTER30s inactivity and invalid-app recovery semantics
  remain unchanged. A staging failure/cancel invokes best-effort ABORT/CAN_STOP.

Host Link remains128 payload/142 frame; bridges transport generic frames only.
No target flash semantics are added to F24 CAN/I2C transport. F24 self-update
continues four64-byte STAGE pages before BEGIN, now with UPD1 policy checking.
F13 ROM guard stays8KiB plus>=512 spare; compiler symbol-delete removes unused
C driver functions while assembly vectors remain explicit. CRC32 is table-free
and tested against PC CRC; physical maximum-image CRC latency remains MANUAL.
Compiler option reference: [Renesas CC-RL link optimization](https://tool-support.renesas.com/autoupdate/support/onlinehelp/csp/V4.01.00/CS%2B.chm/Compiler-CCRL.chm/Output/bd_option_link29.html).

<!-- COMMON_IMAGE_POLICY_BEGIN -->
<a id="image-update-policy"></a>

## 更新政策與通訊速度

BIN metadata 提供更新目的地、允許介面、MCU 身分與 Boot 契約。
版本政策與密碼確認的維護操作集中於 [force 降版](https://released.github.io/slide_simple_renesas_isp_tool/#force-old-version)。
Tool 將這些欄位與目前選定的 port、live device 資訊一併核對。

| UI 資訊 | 來源與作用 |
| --- | --- |
| Allowed Updates | App 目的地及允許 CAN／I2C／UART 更新的清單 |
| Min Boot / IRQ ABI | 映像所需的最低 Boot 版本、固定向量介面 |
| MCU、版本、分區、CRC | 載入 BIN 的離線資訊 |
| LIVE INFO | 目前連線裝置回報的資訊 |

- 選定介面與映像政策不同時，Tool 保留 BIN 原有資訊並顯示 BLOCKED。
- UI、worker 與 device Boot 分別執行對應驗證。
- 改變 port／address／rate 後會重新探索。


Metadata 位址與欄位格式見 [Device 映像對照](https://released.github.io/slide_boot_loader_for_RL78/#flash-metadata-can-reference)。

<a id="三條通訊路徑的速度"></a>

### 通訊路徑與速度

| 路徑 | 設定來源 | 範例與調整方式 |
| --- | --- | --- |
| PC ↔ MCU host 的 Host Link | Tool Host Baud 與 host live 能力 | 上電115200，可協商460800／921600<br>與 device bus 速度獨立 |
| Host ↔ CAN device | Device Boot／App driver、metadata 與 Tool CAN Mode／rate | Classical 500K<br>FD nominal500K／data2M、BRS<br>選項需符合 live 能力與映像 |
| Host ↔ UART／Xmodem device | Boot／App UART 分頻、metadata、Tool Device baud | 範例115200、8-N-1<br>可選或輸入 baud，仍須符合實際時脈分頻與 host 能力 |
| Host ↔ I2C device | Slave address、Boot／App timing、metadata 與 Tool I2C 設定 | 範例7-bit0x20／100kHz<br>address不左移，速度依 host 宣告能力選擇 |
| PC ↔ host Boot 的自身 App 更新 | Host Boot 描述器 | Misc／UART115200 |

Device 串列配置的必要一致項目見 [通訊設定與更新必要條件](https://released.github.io/slide_simple_renesas_isp_tool/serial-isp.html#serial-update-requirements)。

- Host Link 換速完成後會重新確認 host 身分。
- 尚未確認時，host 在2秒內回到115200。
- 已確認後維持該次連線速度。


- Device 改為 250K／1M 時，依 [Device CAN 速率配置](https://released.github.io/slide_boot_loader_for_RL78/#device-can-bitrate) 同步修改 driver timing、Boot／App 的速率契約並重建安裝。
- Tool 下拉選單只設定 host，不改變 device。


```mermaid
sequenceDiagram
    participant P as PC Tool
    participant H as MCU CAN host
    P->>H: 115200 Probe / Baud INFO
    P->>H: SET 460800 或921600
    H-->>P: 原速度 ACK 傳送完成
    Note over P,H: 切換 Host Link 速度
    P->>H: 新速度 CONFIRM
    H-->>P: ACK / 身分資訊
    Note over H: 2秒未確認則回115200
```

### 更新前的核對路徑

```mermaid
flowchart TD
    BIN["讀取 BIN metadata 與 CRC"] --> ROUTE{"目的地／介面符合？"}
    ROUTE -->|否| STOP["顯示 BLOCKED；停止更新"]
    ROUTE -->|是| LIVE["核對 live device<br/>MCU、分區、IRQ ABI、最低 Boot 版本"]
    LIVE --> META["完整 metadata 暫存與驗證"]
    META --> VALID{"驗證通過？"}
    VALID -->|否| STOP
    VALID -->|是| WRITE["更新 App；END 驗證 Flash 映像"]
    WRITE --> BOOT["重啟時由 MCU device Boot<br/>驗證映像後啟動 App"]
```

CRC提供完整性檢查。映像驗證與實板功能測試分別記錄。
Device UART metadata 的 `device_uart_baud` 由 Boot／App 編譯設定決定，獨立於 Host Baud。
<!-- COMMON_IMAGE_POLICY_END -->
