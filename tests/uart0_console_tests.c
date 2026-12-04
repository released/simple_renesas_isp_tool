/* Actual console state machine, complete payload text, queue loss and reset
 * boundaries. Registers and physical reset are native model boundaries only.
 */
#include <assert.h>
#include <string.h>
#include "isp_console.h"
#if defined(ISP_CONSOLE_PRINTF)
#include "retarget.h"
#endif
static unsigned char key, blocked, complete, bus_idle, abandoned;
static unsigned short tick, used;
static unsigned int resets, others;
static char output[8192];
unsigned char IspConsoleReceive(unsigned char *value)
{
    if (!key)
    {
        return 0U;
    }
    *value = key;
    key = 0U;
    return 1U;
}
unsigned char IspConsoleTransmit(unsigned char value)
{
    if (blocked)
    {
        return 0U;
    }
    assert(used < sizeof(output) - 1U);
    output[used++] = (char)value;
    output[used] = '\0';
    return 1U;
}
unsigned char IspConsoleTxIdle(void){return (unsigned char)!blocked;}
unsigned char IspConsoleBusIdle(void){return bus_idle;}
unsigned char IspConsoleReplyComplete(void){return complete;}
unsigned char IspConsoleReplyAbandoned(void){return abandoned;}
unsigned short IspConsoleTick(void){return tick;}
void IspConsoleReset(void){++resets;}
int SendChar(unsigned char value)
{
    int result;
    result = IspConsoleCapture(value);
    if (result != -2)
    {
        return result;
    }
    return IspConsoleTransmit(value) ? (int)value : -1;
}
#include "isp_console.inc"

/* The same actual CAN helper is compiled against both register families. */
#if defined(ISP_CONSOLE_PRINTF)
#define UART0_CONSOLE_RH850 1
#define _UART_CLEAR_ERROR_FLAG 0x4DU
static struct { unsigned char LEST; struct { unsigned short UINT16; } LURDR; } RLN30;
typedef struct { unsigned char RFRLIN30UR1, RFRLIN30UR2; } MockFlags;
static struct { struct { MockFlags BIT; } ICRLIN30UR1, ICRLIN30UR2; } INTC2;
#else
static unsigned char SRIF0, SSR01, SDR01L, SIR01;
#endif
#define UART0_CONSOLE_RESET() IspConsoleReset()
#define UART0_CONSOLE_OTHER(value) (++others)
#include "uart0_reset_console.inc"
static void Input(unsigned char value, unsigned char error)
{
#if defined(ISP_CONSOLE_PRINTF)
    RLN30.LURDR.UINT16 = value;
    RLN30.LEST = error;
    INTC2.ICRLIN30UR1.BIT.RFRLIN30UR1 = 1U;
#else
    SDR01L = value;
    SSR01 = error;
    SRIF0 = 1U;
#endif
}
static void Start(void)
{
    key = blocked = abandoned = 0U;
    complete = bus_idle = 1U;
    tick = used = 0U;
    resets = others = 0U;
    output[0] = '\0';
    IspConsoleInit();
}
static void Pump(unsigned short count)
{
    while (count--)
    {
        IspConsolePoll(1U);
    }
}
int main(void)
{
    IspPacket rx, tx;
    unsigned short at;
    unsigned long many;
    Start();
    memset(&rx, 0, sizeof(rx));
    rx.sequence = 0x12ABU;
    rx.command = 0x23U;
    rx.length = ISP_PAYLOAD_MAX;
    for (at = 0U; at < ISP_PAYLOAD_MAX; ++at)
    {
        rx.data[at] = (unsigned char)at;
    }
    tx = rx;
    tx.response = 1U;
    complete = 0U;
    IspConsoleTrace(&rx);
    IspConsoleTrace(&tx);
    Pump(2000U);
    assert(strstr(output, "RX seq=0x12AB cmd=0x23 len=0x0060 data=[\r\n00 01 02 03 04 05 06 07\r\n08 09 ") != 0);
    assert(strstr(output, "58 59 5A 5B 5C 5D 5E 5F\r\n]\r\n") != 0);
#if defined(ISP_I2C)
    assert(strstr(output, "TX seq=") == 0);
#endif
    complete = 1U;
    Pump(2000U);
    assert(strstr(output, "TX seq=0x12AB cmd=0x23 len=0x0060 data=[\r\n00 01 02 03 04 05 06 07\r\n") != 0);
    assert(IspConsoleIdle());
    /* Empty, exact-row and partial-row payloads retain all bytes and CRLF. */
    for (at = 0U; at <= 9U; ++at)
    {
        const char *begin, *line, *end;
        unsigned short bytes;
        Start();
        rx.length = at;
        IspConsoleTrace(&rx);
        blocked = 1U;
        Pump(10U);
        assert(!used);
        blocked = 0U;
        Pump(1000U);
        begin = strstr(output, "data=[");
        assert(begin != 0);
        if (!at)
        {
            assert(strcmp(begin, "data=[]\r\n") == 0);
        }
        else
        {
            assert(begin[6] == '\r' && begin[7] == '\n');
            line = begin + 8;
            bytes = 0U;
            while (*line != ']')
            {
                end = strstr(line, "\r\n");
                assert(end != 0 && end > line);
                assert((end - line + 1) % 3 == 0);
                assert((end - line + 1) / 3 <= 8);
                bytes = (unsigned short)(bytes + (end - line + 1) / 3);
                line = end + 2;
            }
            assert(bytes == at && strcmp(line, "]\r\n") == 0);
        }
        assert(IspConsoleIdle());
    }
    rx.length = ISP_PAYLOAD_MAX;
    Start();
    blocked = 1U;
    for (many = 0UL; many < 65545UL; ++many)
    {
        IspConsoleTrace(&rx);
    }
    blocked = 0U;
    Pump(4000U);
    assert(strstr(output, "LOG_DROP=0xFFFF\r\n") != 0);
    Start();
    bus_idle = 0U;
    key = 'z';
    Pump(100U);
    assert(!resets);
    bus_idle = 1U;
    Pump(100U);
    assert(resets == 1U);
    Pump(100U);
    assert(resets == 1U);
    Start();
    blocked = 1U;
    tick = 65530U;
    key = 'Z';
    Pump(1U);
    tick = 195U;
    Pump(1U);
    assert(resets == 1U);
#if defined(ISP_MCU_G16)
    Start();
    blocked = 1U;
    IspConsoleTrace(&rx);
    assert(IspConsoleYield());
    tick = 200U;
    assert(!IspConsoleYield());
    blocked = 0U;
    Pump(100U);
    assert(strstr(output, "LOG_DROP=0x0001\r\n") != 0);
#endif
    Start();
    Uart0ResetPoll();
    assert(!resets && !others);
    Input('a', 0U);
    Uart0ResetPoll();
    assert(!resets && others == 1U);
    Input('z', 4U);
    Uart0ResetPoll();
    assert(!resets);
    Input('z', 0U);
    Uart0ResetPoll();
    assert(resets == 1U);
    Input('Z', 0U);
    Uart0ResetPoll();
    assert(resets == 2U);
    return 0;
}
