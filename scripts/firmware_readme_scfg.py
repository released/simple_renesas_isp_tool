"""Transport-aware Smart Configurator copy for existing RL78 serial examples."""
import re


def selected_transport(project):
    if project.startswith(("RL78_F24_", "RL78_G16_", "RL78_G22_")):
        for transport in ("I2C", "UART", "Xmodem"):
            if re.search(r"_" + transport + r"(?:_|$)", project):
                return transport
    return None


def scfg_paragraph(project, language):
    transport = selected_transport(project)
    if transport is None:
        raise ValueError("No Smart Configurator paragraph profile for " + project)
    route = {
        "I2C": ("I2C updates use IICA0. UART0 carries diagnostic text only.",
                "I2C 更新使用 IICA0。UART0 僅傳送診斷 Log。"),
        "UART": ("Framed UART updates use UART1. UART0 carries diagnostic text only.",
                 "Framed UART 更新使用 UART1。UART0 僅傳送診斷 Log。"),
        "Xmodem": ("Xmodem uses UART1. UART0 carries diagnostic text only.",
                   "Xmodem 使用 UART1。UART0 僅傳送診斷 Log。"),
    }[transport]
    if language == "en":
        return ("- Open this project's same-name `.scfg` from the CS+ Smart Configurator node.\n"
                "- After editing, use **Generate Code**, then **Rebuild** in CS+.\n"
                "- The command-line build below is optional.\n- " + route[0])
    if language == "zh-TW":
        return ("- 從 CS+ Smart Configurator 節點開啟此工程的同名 `.scfg`。\n"
                "- 修改後執行 **Generate Code**，再於 CS+ 執行 **Rebuild**。\n"
                "- 下列命令列建置為選用入口。\n- " + route[1])
    raise ValueError("Unsupported README language")


def check_scfg_transport(project, source):
    transport = selected_transport(project)
    if transport is None:
        return
    section = re.search(r"(?ms)^## Smart Configurator\s*\n(.*?)(?=^## |\Z)", source)
    if not section:
        return
    text = section[1]
    if transport != "Xmodem" and re.search(r"\bXmodem\b", text, re.IGNORECASE):
        raise ValueError(project + ": Smart Configurator text describes the wrong transport")
    if (transport == "I2C" and re.search(r"\bUART1\b", text)) or (
            transport != "I2C" and re.search(r"\bIICA[0-9]+\b", text)):
        raise ValueError(project + ": Smart Configurator text names the wrong data peripheral")
