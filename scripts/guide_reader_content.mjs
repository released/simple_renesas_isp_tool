// Reader routes contain links; protocol, configuration and evidence keep one owner.
export function readerTasks(platform) {
  const tool = platform === 'Tool';
  const pair = (page, label) => tool
    ? `[RL78](../slide_boot_loader_for_RL78/${page})／[RH850](../slide_boot_loader_for_RH850/${page})`
    : `[${label}](${page})`;
  return ['<a id="reader-tasks"></a>', '', '## 依目的開始', '',
    '| 想了解的內容 | 直接入口 |', '| --- | --- |',
    '| ISP 流程與平台差異 | '+pair('architecture.html', 'Boot／App 生命週期')+' |',
    '| App 返回 Boot 的機制 | '+(tool ? '[RL78](../slide_boot_loader_for_RL78/architecture.html#app-enter-boot)／[RH850](../slide_boot_loader_for_RH850/architecture.html#app-enter-boot)／[RA6](../slide_boot_loader_for_RA6/app-development.html#app-enter-boot)' : '[ENTER、回覆完成與重置](architecture.html#app-enter-boot)')+' |',
    '| ISP 封包格式 | '+pair('protocols.html', 'Host Link／Device 協定／映像格式')+' |',
    '| ISP Tool 操作 | '+(tool ? '[選擇操作介面](#tool-interfaces)' : '[選擇操作介面](../slide_simple_renesas_isp_tool/index.html#tool-interfaces)')+' |',
    '| 導入自己的專案 | '+pair('porting.html#porting-start', '移植起步路徑')+' |',
    '| MCU 與周邊範例 | '+pair('examples.html#device-upgrade-paths', '依型號選擇介面')+' |',
    '| MCU／板卡接線 | '+pair('examples.html#example-wiring', '資料、Log 與板卡設定')+' |', ''].join('\n');
}

export function readerPages(platform, upgrades) {
  const common = '../slide_boot_loader_for_RL78/';
  const wiring = platform === 'RH850'
    ? '[UART／Xmodem](serial-device.html#rh850-uart-wiring) · [I2C](serial-device.html#rh850-i2c-wiring) · [UART0 Log](serial-device.html#rh850-uart0-wiring) · [CAN／CAN FD](can-device.html#rh850-evm-can-ports)'
    : '[F13／F24／G16／G22 串列資料與 Log](../slide_simple_renesas_isp_tool/serial-isp.html#serial-rl78-wiring) · [CAN 板端配置](can-device.html#guide-can-device-2) · [CAN FD 配置](can-fd-device.html#guide-can-device-6)';
  const examples = [upgrades.index(platform), '',
    '每個配置入口連到配對工程、安裝 HEX、App 更新 BIN、Tool 操作與實板紀錄。',
    '工程存在、公開程式碼與各角色的實板確認範圍分開列於配置及實驗章節，不由同介面其他角色的結果推定。', '',
    '<a id="example-roles"></a>', '', '## Transfer、Boot 與 App', '',
    '| 角色 | 用途與檔案 |', '| --- | --- |',
    '| Standalone Transfer | 獨立通訊測試；以 programmer 安裝自己的 HEX，不載入 App BIN、不擦寫 App Flash |',
    '| Boot | 以 programmer 初次安裝 Boot HEX；管理相容 App 的更新及啟動 |',
    '| App | 使用配對工程產生的 update BIN，由 Tool 更新；不能以 Boot／Transfer HEX 代替 |', '',
    '<a id="example-wiring"></a>', '', '## 接線入口', '', wiring, '',
    '接線表由各平台的既有章節維護；資料介面與獨立診斷 Log 分開核對。', '',
    '[各介面實驗資料與確認範圍](experiments.html#experiment-scope)。'].join('\n');
  const formats = [
    ['CAN', 'reference.html#guide-reference-10', 'control／raw image／response、ID、長度、CRC 與序號', 'can-device'],
    ['CAN FD', common+'can-fd-device.html#can-fd-wire-format', 'BEGIN8／DATA64／COMMIT8、FD+BRS、padding 與 ACK', 'can-fd-device'],
    ['I2C', common+'i2c-device.html#i2c-protocol', '7-bit 位址、write／read 交易、framed control 與 CRC32', 'i2c-device'],
    ['UART', common+'serial-device.html#guide-serial-device-5', 'framed header、command、sequence、payload 與 CRC32', 'uart-device'],
    ['Xmodem', common+'xmodem-device.html#xmodem-protocol', 'framed control、CRC128 block、ACK／NAK 與 EOT', 'xmodem-device']
  ];
  const protocols = ['<a id="packet-layers"></a>', '', '## 先區分通訊層與映像格式', '',
    '| 層級 | 資料與用途 | 規格入口 |', '| --- | --- | --- |',
    '| PC ↔ Bridge | Host Link binary frame、交易命令與 Bridge 狀態；不是 Device ISP payload | [Host Link v2](https://github.com/released/simple_renesas_isp_tool/blob/main/docs/HOST_LINK_PROTOCOL_V2.md) |',
    '| Bridge ↔ Device | 以下五種 Device 更新協定；Bridge 轉送不代表已通過 Device 映像驗證 | [依介面選擇封包](#device-wire-formats) |',
    '| App BIN | Metadata、向量／IRQ、程式及映像 CRC；是檔案格式，不是另一種通訊 frame | [Metadata 與映像 decode](reference.html) |', '',
    '<a id="device-wire-formats"></a>', '', '## Device ISP 封包格式', '',
    '共用串列與 CAN FD wire 說明由 RL78 章節維護，適用相同 wire 契約的 RH850 工程；平台腳位、Flash、IRQ 與 RAM 仍以所選 MCU 配置為準。', '',
    '| 介面 | 格式與範例 | 內容 | 本平台工程／流程 |', '| --- | --- | --- | --- |',
    ...formats.map(([bus, url, detail, page]) => `| ${bus} | [${bus} 封包](${url}) | ${detail} | [${platform} ${bus}](${page}.html) |`), '',
    '[平台架構與交接差異](architecture.html) · [MCU／介面配置](examples.html) · [Tool 操作](../slide_simple_renesas_isp_tool/)。'].join('\n');
  return {examples, protocols};
}
