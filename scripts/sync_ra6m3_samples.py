"""Explicitly project owned RA6M3 runtime sources into prepared local projects.

Configuration initialization is opt-in and is never a normal pre-build action.
"""
import argparse
import json
from pathlib import Path
import shutil
import struct
import xml.etree.ElementTree as ET

from prepare_ra6m3_samples import PROJECTS

ROOT = Path(__file__).resolve().parents[1]
COMMON = ROOT / "firmware/common"


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def copy(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


def words(text, count):
    return struct.unpack("<" + "I" * count, text.encode("ascii").ljust(count * 4, b"\0"))


def project_config(target, bus, role):
    contract, transport, protocol = {"UART": (1, 4, 0x55), "Xmodem": (3, 4, 0x58),
                                      "I2C": (2, 2, 0x49)}[bus]
    values = {
        "ISP_CONTRACT_ID": contract, "ISP_UPDATE_TRANSPORT": transport,
        "ISP_BOOT_PROTOCOL_ID": protocol, "ISP_BUS_RATE": 100000 if bus == "I2C" else 115200,
        "ISP_POLICY_UART_BAUD": 0 if bus == "I2C" else 115200,
        "ISP_LINK_PARAMETER_0": 100000 if bus == "I2C" else 0,
        "ISP_LINK_PARAMETER_1": 0x20 if bus == "I2C" else 0,
        "ISP_I2C_ADDRESS": 0x20,
        "RA6M3_LOG_ENABLE": 0 if role == "Boot" else 1,
    }
    if not (target / "src/isp_project_config.h").exists():
        write(target / "src/isp_project_config.h",
              "#ifndef ISP_PROJECT_CONFIG_H\n#define ISP_PROJECT_CONFIG_H\n" +
              "/* Editable device link settings; keep FSP configuration and paired images aligned. */\n" +
              "\n".join(f"#define {k} ({v}UL)" for k, v in values.items()) + "\n#endif\n")
    write(target / "ra6m3_project.json", json.dumps({"bus": bus, "role": role,
          "fsp": "6.7.0", "target": "R7FA6M3AH3CFC"}, indent=2) + "\n")
    metadata = {
        "IMAGE_FORMAT_VERSION": 6, "IMAGE_MANIFEST_SIZE": 128,
        "IMAGE_METADATA_REGION_SIZE": 256, "IMAGE_METADATA_DETAILED_STATUS": 1,
        "IMAGE_BOOT_VERSION": 0x10000, "IMAGE_BOOT_BUILD": 20261203,
    }
    write(target / "src/image_metadata_config.h", "#ifndef IMAGE_METADATA_CONFIG_H\n"
          '#define IMAGE_METADATA_CONFIG_H\n#include "ra6m3_image_layout.h"\n' +
          "\n".join(f"#define {k} (0x{v:X}UL)" for k, v in metadata.items()) +
          "\n#define IMAGE_APPLICATION_CAPACITY RA6M3_IMAGE_APP_CAPACITY\n"
          "#define IMAGE_MINIMUM_IMAGE_SIZE RA6M3_IMAGE_MINIMUM_SIZE\n#endif\n")
    core = [0x00505349, 0x00038006, protocol | (1 << 16) | (1 << 24), 0xA603,
            0, 0, 0, 0x10000, 0x1E8000, 0x200000, 0x10000, 0x8000,
            values["ISP_LINK_PARAMETER_0"], values["ISP_LINK_PARAMETER_1"], 0, 0,
            *words("R7FA6M3AH3CFC", 4), *words("RA6M3", 3), 0x608,
            0x31445055, (transport << 24) | 0x012003, 0x31563341, 0x10000,
            values["ISP_POLICY_UART_BAUD"], 0, 0, 0]
    assert len(core) == 32
    fmt = lambda a: ",\n    ".join(f"0x{v:08X}UL" for v in a)
    text = '#include "image_metadata.h"\n#include "image_metadata_config.h"\n#include "isp_project_config.h"\n'
    profile = [f"0x{v:08X}UL" for v in core]
    profile[12:14] = ["ISP_LINK_PARAMETER_0", "ISP_LINK_PARAMETER_1"]
    profile[28] = "ISP_POLICY_UART_BAUD"
    profile[27] = "IMAGE_BOOT_VERSION"
    text += "const unsigned long g_image_metadata_contract[32] = {\n    " + ",\n    ".join(profile) + "\n};\n"
    if role == "App":
        if not (target / "src/app_image_config.h").exists():
            write(target / "src/app_image_config.h", "#ifndef APP_IMAGE_CONFIG_H\n#define APP_IMAGE_CONFIG_H\n"
                  "#define APP_IMAGE_VERSION (0x00010000UL)\n#define APP_IMAGE_BUILD (20261203UL)\n"
                  "#define APP_IMAGE_VERSION_CONTROL (0UL)\n#endif\n")
        app = profile.copy()
        app[4:7] = ["APP_IMAGE_VERSION", "APP_IMAGE_BUILD", "0xFFFFFFFFUL"]
        app[29] = "APP_IMAGE_VERSION_CONTROL"
        text += '#include "hal_data.h"\n#include "app_image_config.h"\n'
        text += 'extern uint8_t g_main_stack[];\nvoid Reset_Handler(void);\n'
        text += '__attribute__((used,section(".app_prefix")))\n'
        text += 'const uintptr_t g_app_prefix[2] = {(uintptr_t)&g_main_stack[BSP_CFG_STACK_MAIN_BYTES], (uintptr_t)Reset_Handler};\n'
        text += '__attribute__((used,section(".app_metadata")))\n'
        text += "const unsigned long g_app_metadata[64] = {\n    " + ",\n    ".join(app + ["0xFFFFFFFFUL"] * 32) + "\n};\n"
        text += '__attribute__((used,section(".app_descriptor")))\n'
        text += "const unsigned long g_app_descriptor[8] = {0x31563341UL,0x400UL,112UL,0x600UL,0x1FFE0000UL,0x2007FFE0UL,0UL,0UL};\n"
    write(target / "src/hal/image/image_metadata_profile.c", text)


def initialize_config(target, bus, role):
    path = target / "configuration.xml"
    tree = ET.parse(path)
    root = tree.getroot()
    pins = root.find("./raPinConfiguration/pincfg[@active='true']")
    settings = []
    if bus == "I2C":
        settings = [("p511", "p511.iic2.sda"), ("p512", "p512.iic2.scl"),
                    ("iic2.mode", "iic2.mode.enabled"), ("iic2.sda", "iic2.sda.p511"),
                    ("iic2.scl", "iic2.scl.p512")]
    else:
        settings = [("p104", "p104.sci8.rxd"), ("p105", "p105.sci8.txd"),
                    ("sci8.mode", "sci8.mode.asynchronous.a"),
                    ("sci8.rxd", "sci8.rxd.p104"), ("sci8.txd", "sci8.txd.p105")]
    settings += [(p + ".gpio_mode", p + ".gpio_mode.gpio_mode_peripheral")
                 for p in (["p511", "p512"] if bus == "I2C" else ["p104", "p105"])]
    for key, value in settings:
        if pins.find(f"./configSetting[@configurationId='{key}']") is not None:
            raise RuntimeError("Pin already initialized: " + key)
        ET.SubElement(pins, "configSetting", {"altId": value, "configurationId": key})
    for prop in root.iter("property"):
        if prop.get("id") == "config.bsp.common.soft_reset":
            prop.set("value", "config.bsp.common.soft_reset.enabled")
        if prop.get("id") == "config.driver.flash_hp.param_code_flash_programming_enable":
            prop.set("value", "config.driver.flash_hp.param_code_flash_programming_enable.enabled")
        if prop.get("id") == "config.driver.flash_hp.param_data_flash_programming_enable":
            prop.set("value", "config.driver.flash_hp.param_data_flash_programming_enable.disabled")
    tree.write(path, encoding="utf-8", xml_declaration=True)
    path = target / ".cproject"
    tree = ET.parse(path)
    for option in tree.getroot().iter("option"):
        superclass = option.get("superClass", "")
        if superclass.endswith("compiler.macro"):
            defines = ["ISP_DEVICE_" + role.upper()]
            if role == "App":
                defines += ["BSP_BOOTLOADED_APPLICATION"]
            if bus != "UART":
                defines.append("ISP_I2C" if bus == "I2C" else "ISP_XMODEM")
            for value in defines:
                ET.SubElement(option, "listOptionValue", {"builtIn": "false", "value": value})
        if superclass.endswith("compiler.includesFiles"):
            for subdir in ("isp", "image", "device", "flash"):
                ET.SubElement(option, "listOptionValue", {"builtIn": "false",
                    "value": '"${workspace_loc:/${ProjName}/src/hal/' + subdir + '}"'})
        if bus == "I2C" and superclass.endswith("linker.other.userDefinedOptions"):
            ET.SubElement(option, "listOptionValue", {"builtIn": "false", "value": "-Wl,--wrap=iic_slave_eri_isr"})
        if role == "Boot" and superclass.endswith("linker.other.userDefinedOptions"):
            ET.SubElement(option, "listOptionValue", {"builtIn": "false", "value": "-Wl,--wrap=SystemInit"})
    tree.write(path, encoding="utf-8", xml_declaration=True)
    text = path.read_text(encoding="utf-8")
    path.write_text(text.replace("?>", '?>\n<?fileVersion 4.0.0?>', 1), encoding="utf-8")


def configure_build(target):
    path = target / ".cproject"
    tree = ET.parse(path)
    for builder in tree.getroot().iter("builder"):
        # A fresh SDK import can request Clean before generating its makefile.
        builder.set("cleanBuildTarget", "-f ../makefile.targets clean-obj")
    for config in tree.getroot().iter("configuration"):
        if config.get("artifactName"):
            config.attrib.pop("postbuildStep", None)
    tree.write(path, encoding="utf-8", xml_declaration=True)
    text = path.read_text(encoding="utf-8")
    path.write_text(text.replace("?>", '?>\n<?fileVersion 4.0.0?>', 1), encoding="utf-8")


def bind_console_trace(text):
    """Bind a fresh App/Transfer workflow; routine API sync never calls this."""
    old = "    FLAG_PROJ_TIMER_PERIOD_500MS = 0U;\n    FLAG_PROJ_TIMER_PERIOD_1000MS = 0U;"
    new = "    FLAG_PROJ_TIMER_PERIOD_500MS = 0U;\n    if (IspConsoleIdle())\n    {\n        FLAG_PROJ_TIMER_PERIOD_1000MS = 0U;\n    }\n"
    new += "    else\n    {\n        timer_period_1000ms = 0U;\n    }"
    # Only loop clears flags in this order; initialization remains unconditional.
    if text.count(old) != 1:
        raise RuntimeError("Console timer flag binding changed.")
    text = text.replace(old, new, 1)
    old = "int SendChar(unsigned char ch)\n{\n    return Ra6m3BoardLogPutChar(ch);\n}"
    new = "int SendChar(unsigned char ch)\n{\n    int captured;\n\n    captured = IspConsoleCapture(ch);\n"
    new += "    if (captured != -2)\n    {\n        return captured;\n    }\n    return Ra6m3BoardLogPutChar(ch);\n}"
    if text.count(old) != 1:
        raise RuntimeError("Console formatter binding changed.")
    return text.replace(old, new)


def synchronize(parent, initialize, build_settings, selected_bus):
    for bus, role, name in PROJECTS:
        if selected_bus and bus != selected_bus:
            continue
        target = parent / name
        if not (target / ".project").is_file():
            raise SystemExit("Prepared project missing: " + name)
        project_config(target, bus, role)
        for leaf in ("isp_device.c", "isp_device.h", "isp_protocol.c", "isp_protocol.h",
                     "isp_fixed_profile.h", "isp_xmodem.c", "isp_xmodem.h",
                     "isp_i2c_mailbox.c", "isp_i2c_mailbox.h"):
            if (leaf.startswith("isp_xmodem") and bus != "Xmodem") or (
                    leaf.startswith("isp_i2c_mailbox") and bus != "I2C"):
                continue
            copy(COMMON / "isp_device" / leaf, target / "src/hal/isp" / leaf)
            if leaf == "isp_protocol.c":
                # Arm promotes 16-bit operands to int. Narrow only the complete
                # bounded LE16 expression; preserve every serialized byte.
                path = target / "src/hal/isp" / leaf
                text = path.read_text(encoding="utf-8")
                import re
                text, count = re.subn(r"= (\(unsigned short\)(?:bytes|p)\[\d\] \| \(\(unsigned short\)(?:bytes|p)\[\d\] << 8\));",
                                      r"= (unsigned short)(\1);", text)
                if count != 4:
                    raise RuntimeError("LE16 projection anchors changed.")
                path.write_text(text, encoding="utf-8")
            if leaf == "isp_device.c":
                path = target / "src/hal/isp" / leaf
                text = path.read_text(encoding="utf-8")
                text = text.replace("at = (unsigned short)request->data[0] | ((unsigned short)request->data[1] << 8);",
                    "at = (unsigned short)((unsigned short)request->data[0] | ((unsigned short)request->data[1] << 8));")
                path.write_text(text, encoding="utf-8")
            if leaf == "isp_xmodem.c":
                path = target / "src/hal/isp" / leaf
                text = path.read_text(encoding="utf-8")
                text = text.replace("(crc << 1) ^ 0x1021U : crc << 1", "((unsigned int)crc << 1) ^ 0x1021U : (unsigned int)crc << 1")
                path.write_text(text, encoding="utf-8")
        for leaf in ("image_metadata.c", "image_metadata.h"):
            if role != "Transfer" or leaf.endswith(".h"):
                copy(COMMON / "device_metadata" / leaf, target / "src/hal/image" / leaf)
        for leaf in ("ra6m3_image_layout.h", "ra6m3_image_contract.h"):
            copy(COMMON / "isp_ra6m3" / leaf, target / "src/hal/image" / leaf)
        for leaf in ("ra6m3_isp.h", "ra6m3_isp_runtime.c"):
            copy(COMMON / "isp_ra6m3" / leaf, target / "src/hal/isp" / leaf)
        if role != "Boot":
            for leaf in ("isp_console.h", "isp_console.inc"):
                copy(COMMON / "isp_device" / leaf, target / "src/hal/isp" / leaf)
        leaf = "ra6m3_i2c.c" if bus == "I2C" else "ra6m3_uart.c"
        copy(COMMON / "isp_ra6m3" / leaf, target / "src/hal/device" / leaf)
        if role != "Transfer":
            copy(COMMON / "isp_ra6m3/ra6m3_image.c", target / "src/hal/image/ra6m3_image.c")
            copy(COMMON / "isp_ra6m3/ra6m3_handoff.c", target / "src/hal/device/ra6m3_handoff.c")
        if role == "Boot":
            for leaf in ("ra6m3_flash.c", "ra6m3_page_writer.c", "ra6m3_page_writer.h"):
                copy(COMMON / "isp_ra6m3" / leaf, target / "src/hal/flash" / leaf)
            for leaf in ("ra6m3_boot_memory.c", "ra6m3_boot_memory.h", "ra6m3_boot_startup.c"):
                copy(COMMON / "isp_ra6m3" / leaf, target / "src/hal/device" / leaf)
            copy(COMMON / "isp_ra6m3/tools/verify_boot_startup.ps1", target / "scripts/verify_boot_startup.ps1")
        copy(COMMON / "isp_ra6m3/tools/prepare_linker.ps1", target / "scripts/prepare_linker.ps1")
        copy(COMMON / "isp_ra6m3/tools/package_image.ps1", target / "scripts/package_image.ps1")
        copy(COMMON / "isp_ra6m3/tools/validate_configuration.ps1", target / "scripts/validate_configuration.ps1")
        build_script = target / "scripts/build_project.ps1"
        build_text = build_script.read_text(encoding="utf-8")
        build_text = build_text.replace("'-application', 'org.eclipse.cdt.managedbuilder.core.headlessbuild',",
                                       "'-application', 'org.eclipse.cdt.managedbuilder.core.headlessbuild', '-no-indexer',")
        build_text = build_text.replace("$Workspace = Join-Path $projectRoot '.e2build-workspace'",
                                       "$Workspace = Join-Path ([IO.Path]::GetDirectoryName($projectRoot)) ('.e2build-'+$name)")
        build_script.write_text(build_text, encoding="utf-8")
        write(target / "script/fsp.lld", "/* Project-local ISP layout derived from current FSP output. */\nINCLUDE isp_layout.lld\n")
        write(target / "makefile.targets", "# IDE Clean retains formal images.\n.PHONY: clean-obj ra6m3-layout\n"
              "clean-obj:\n\tpowershell -NoProfile -ExecutionPolicy Bypass -File \"../scripts/clean_intermediates.ps1\"\n"
              f"{name}.elf: ra6m3-layout\nra6m3-layout:\n"
              "\tpowershell -NoProfile -ExecutionPolicy Bypass -File \"../scripts/prepare_linker.ps1\" -BuildDir .\n"
              ".PHONY: ra6m3-package\nsecondary-outputs: ra6m3-package\n"
              f"ra6m3-package: {name}.elf {name}.srec\n"
              "\tpowershell -NoProfile -ExecutionPolicy Bypass -File \"../scripts/package_image.ps1\" -BuildDir .\n")
        source = target / "src/custom_func.c"
        text = source.read_text(encoding="utf-8")
        if '#include "hal/isp/ra6m3_isp.h"' not in text:
            text = text.replace('#include "retarget.h"', '#include "retarget.h"\n#include "hal/isp/ra6m3_isp.h"')
            text = text.replace("    /* Atomically consume", "    IspProjectPoll();\n    /* Atomically consume")
            text = text.replace("    g_AppStatus.initialized = 1U;", "    g_AppStatus.initialized = 1U;\n    IspProjectInit();")
            source.write_text(text, encoding="utf-8")
        text = source.read_text(encoding="utf-8")
        if '#include "isp_project_config.h"' not in text:
            if role != "Boot" and "void UARTx_Process(" in text:
                text = bind_console_trace(text)
                text = text.replace("g_console_reset_pending && Ra6m3BoardLogIdle()",
                                    "g_console_reset_pending && Ra6m3BoardLogIdle() && IspProjectConsoleIdle()")
                text = text.replace("    if (!irq_state)\n", "    if (!irq_state && IspProjectConsoleIdle())\n")
            text = text.replace('#include "retarget.h"', '#include "retarget.h"\n#include "isp_project_config.h"')
            text = text.replace("if (timer_period_1000ms && !g_AppStatus.log_error)",
                                "if (RA6M3_LOG_ENABLE && timer_period_1000ms && !g_AppStatus.log_error)")
            start = text.index('    ret = tiny_printf("RA6M3 UART printf ready | SCI7 115200 8-N-1\\r\\n");')
            end = text.index('\n}\n\nconst APP_STATUS_T', start)
            startup = text[start:end].replace('RA6M3 UART printf ready | SCI7 115200 8-N-1',
                                               'RA6M3 serial ISP ready | SCI7 Log 115200 8-N-1')
            startup = '\n'.join('    ' + line if line else line for line in startup.splitlines())
            text = text[:start] + '    if (RA6M3_LOG_ENABLE)\n    {\n' + startup + '\n    }' + text[end:]
            if role == "App":
                text = text.replace("    if (!Ra6m3BoardInit())", "    if (!Ra6m3AppEntryValid())\n"
                    "    {\n        Ra6m3RequestReset(RA6M3_RESET_ENTER);\n        return;\n    }\n"
                    "    if (!Ra6m3BoardInit())")
            source.write_text(text, encoding="utf-8")
        text = source.read_text(encoding="utf-8")
        if "if (!IspProjectReady())" not in text:
            text = text.replace("    IspProjectInit();", "    IspProjectInit();\n"
                "    if (!IspProjectReady())\n    {\n        g_AppStatus.initialized = 0U;\n"
                "        g_AppStatus.init_error = 1U;\n        if (RA6M3_LOG_ENABLE)\n        {\n"
                '            (void)tiny_printf("ISP initialization failed; check FSP/link configuration\\r\\n");\n'
                "        }\n        return;\n    }")
            source.write_text(text, encoding="utf-8")
        if role != "Boot":
            workflow = source.read_text(encoding="utf-8")
            for required in ("IspConsoleCapture(ch)", "if (IspConsoleIdle())"):
                if required not in workflow:
                    raise RuntimeError("Missing project-owned trace binding: " + name + ": " + required)
            board = (target / "src/hal/device/ra6m3_board.c").read_text(encoding="utf-8")
            if "Ra6m3BoardLogTxIdle" not in board:
                raise RuntimeError("Missing project-owned read-only Log TX query: " + name)
        if initialize:
            initialize_config(target, bus, role)
        if build_settings:
            configure_build(target)
        print("SYNC=" + name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parent", required=True, type=Path)
    parser.add_argument("--initialize-configuration", action="store_true")
    parser.add_argument("--build-settings", action="store_true")
    parser.add_argument("--bus", choices=["UART", "I2C", "Xmodem"])
    args = parser.parse_args()
    synchronize(args.parent.resolve(), args.initialize_configuration, args.build_settings, args.bus)
