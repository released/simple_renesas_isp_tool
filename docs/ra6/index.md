[RA6 Bootloader](index.html) · [RL78](../slide_boot_loader_for_RL78/) · [RH850](../slide_boot_loader_for_RH850/)

<a id="article_top"></a>

# RA6 Bootloader

- [使用的 EVM 與範圍](#ra6-evm)
- [依閱讀目的進入](#reader-tasks)
- [依介面選擇](#boot-interfaces)

本指南說明 Boot／App 架構與更新流程、Metadata／IRQ、封包格式、MCU 配置、Flash 移植及實驗資料。

<a id="ra6-evm"></a>

## 使用的 EVM 與範圍

使用的 EVM：**Renesas EK-RA6M3 v1**。MCU：**R7FA6M3AH3CFC，LQFP176**。

- RA6M3 Device 範例使用 e² studio 與 FSP 6.7.0。
- UART、I2C、Xmodem 各有獨立 Transfer／Boot／App 工程。
- [EVM 接線、電壓與短路帽](serial-device.html#ra6m3-evm-wiring)。
- [工程、實板驗證與量測範圍](experiments.html#experiment-scope)。

<a id="reader-tasks"></a>

## 依閱讀目的進入

<!-- GUIDE_READER_TASKS -->

<a id="boot-interfaces"></a>

## 依介面選擇

| 介面 | 範例範圍 | 直接入口 |
| --- | --- | --- |
| CAN | 此套 RA6M3 工程未提供 | [範圍與共用協定](can-device.html) |
| CAN FD | 此套 RA6M3 工程未提供 | [範圍與共用協定](can-fd-device.html) |
| I2C | Transfer／Boot／App | [工程、流程與格式](i2c-device.html) |
| UART | Transfer／Boot／App | [工程、流程與格式](uart-device.html) |
| Xmodem | Transfer／Boot／App | [工程、流程與格式](xmodem-device.html) |

---

[RA6 Bootloader](index.html) · [章節索引](index.html#reader-tasks)
