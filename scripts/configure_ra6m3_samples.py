"""Run with the installed e2 studio EASE Python engine, never CPython.

Arguments: the independent project parent, followed by exact project names.
Only those prepared projects are imported and generated. No board access.
"""
import sys

loadModule("/FSP/Configuration")
workspace = org.eclipse.core.resources.ResourcesPlugin.getWorkspace()
for name in sys.argv[2:]:
    path = sys.argv[1].replace("\\", "/") + "/" + name
    description = workspace.loadProjectDescription(org.eclipse.core.runtime.Path(path + "/.project"))
    project = workspace.getRoot().getProject(name)
    if not project.exists():
        project.create(description, None)
    if not project.isOpen():
        project.open(None)
    config = openDDSCConfiguration(name)
    hal = next(thread for thread in config.getThreads() if thread.isHal())
    values = {}
    if "I2C" in name:
        module_id = "module.driver.i2c_on_iic_slave"
        values = {
            "module.driver.i2c_slave.name": "g_i2c_data",
            "module.driver.i2c_slave.channel": "2",
            "module.driver.i2c_slave.slave": "0x20",
            "module.driver.i2c_slave.p_callback": "ra6m3_i2c_data_callback",
            "module.driver.i2c_slave.ipl": "board.icu.common.irq.priority8",
            "module.driver.i2c_slave.eri_ipl": "board.icu.common.irq.priority8",
            "module.driver.i2c_slave.scl_low_hold_wait_enable":
                "module.driver.i2c_slave.scl_low_hold_wait_enable.enabled",
        }
    else:
        module_id = "module.driver.uart_on_sci_uart"
        values = {
            "module.driver.uart.name": "g_uart_data",
            "module.driver.uart.channel": "8",
            "module.driver.uart.baud": "115200",
            "module.driver.uart.baudrate_max_err": "2",
            "module.driver.uart.callback": "ra6m3_uart_data_callback",
        }
        for irq in ("rxi_ipl", "txi_ipl", "tei_ipl", "eri_ipl"):
            values["module.driver.uart." + irq] = "board.icu.common.irq.priority8"
    existing = list(hal.getStacks())
    if len(existing) != 3:
        raise RuntimeError("Expected baseline IOPORT, Log and GPT stacks in " + name)
    module = hal.createStack(module_id)
    for key, value in values.items():
        module.getProperty(key).setValue(value)
    if "ISP_Boot_loader" in name and not name.endswith("_app"):
        flash = hal.createStack("module.driver.flash_on_flash_hp")
        flash.getProperty("module.driver.flash.name").setValue("g_flash")
        flash.getProperty("module.driver.flash.data_flash_bgo").setValue(
            "module.driver.flash.data_flash_bgo.disabled")
    config.save()
    print("CONFIGURED=" + name, flush=True)
    print("PROBLEMS=" + str(list(config.getProblems())), flush=True)
    config.generateProjectContent(None)
    print("GENERATED=" + name, flush=True)
