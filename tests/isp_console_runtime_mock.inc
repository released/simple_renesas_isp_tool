/* Only the diagnostic byte I/O/reset boundary is mocked. */
#include "isp_console.h"
static unsigned char console_key, console_blocked;
static char console_output[8192];
static unsigned short console_output_size;
unsigned char IspConsoleReceive(unsigned char *value)
{
    if (!console_key)
    {
        return 0U;
    }
    *value = console_key;
    console_key = 0U;
    return 1U;
}
unsigned char IspConsoleTransmit(unsigned char value)
{
    if (console_blocked || console_output_size >= sizeof(console_output) - 1U)
    {
        return 0U;
    }
    console_output[console_output_size++] = (char)value;
    console_output[console_output_size] = '\0';
    return 1U;
}
unsigned char IspConsoleTxIdle(void)
{
    return (unsigned char)!console_blocked;
}
unsigned char IspConsoleBusIdle(void)
{
    return (unsigned char)(test_rx_at == test_rx_size);
}
unsigned char IspConsoleReplyComplete(void)
{
#if defined(ISP_I2C) && !defined(ISP_TEST_RH850)
    return test_box.reply_done;
#else
    return test_complete;
#endif
}
unsigned short IspConsoleTick(void)
{
    return test_tick;
}
unsigned char IspConsoleReplyAbandoned(void)
{
#if defined(ISP_I2C) && !defined(ISP_TEST_RH850)
    return (unsigned char)(!test_box.busy && !test_box.reply_done);
#elif defined(ISP_I2C)
    return IspBusReplyIdle();
#else
    return 0U;
#endif
}
void IspConsoleReset(void)
{
    ++test_resets;
}
#include "isp_console.inc"
void ConsoleTestInit(void)
{
    console_key = console_blocked = 0U;
    console_output_size = 0U;
    console_output[0] = '\0';
    IspConsoleInit();
}
void ConsoleTestKey(unsigned char key)
{
    console_key = key;
}
void ConsoleTestBlocked(unsigned char blocked)
{
    console_blocked = blocked;
}
const char *ConsoleTestOutput(void)
{
    return console_output;
}
