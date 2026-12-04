/* Actual UART backend with MMIO/tick boundaries modeled in this translation unit. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "isp_protocol.h"
#include "isp_transport_config.h"
#include "Config_UART1.h"

typedef struct
{
    unsigned short UINT16;
} MockData;
typedef struct
{
    unsigned char LWBR, LST, LEST, LUOR1;
    MockData LURDR, LUTDR, LBRP01;
} MockUart;
typedef struct
{
    unsigned char MKRLIN31UR0, RFRLIN31UR0;
} MockIrqBits;
typedef struct
{
    MockIrqBits BIT;
} MockIrq;
static struct
{
    MockIrq ICRLIN31UR0;
} INTC2;
static struct
{
    unsigned long CKSC_ILINS_ACT, CKSC_ILIND_ACT;
} CLKCTL;
static MockUart mock_uart;
static unsigned long mock_polls, mock_completed, mock_written, mock_syncs;
static unsigned short mock_tick, mock_tick_step;
static unsigned char mock_pending, mock_missing, mock_busy, mock_active_poll;
static unsigned char mock_bytes[ISP_FRAME_MAX];

static void Check(unsigned char condition, const char *message)
{
    if (!condition)
    {
        fprintf(stderr, "FAIL %s\n", message);
        exit(1);
    }
}
static MockUart *MockAccess(void)
{
    ++mock_polls;
    if (mock_busy)
    {
        mock_uart.LST = _UART_TRANSMISSION_OPERATED;
    }
    else if (mock_pending)
    {
        ++mock_active_poll;
        if (!mock_missing && mock_active_poll >= 5U)
        {
            mock_uart.LST = 0U;
            mock_pending = 0U;
            ++mock_completed;
            if (mock_uart.LUOR1 & _UART_INT_TRANSMISSION_END)
            {
                INTC2.ICRLIN31UR0.BIT.RFRLIN31UR0 = 1U;
            }
        }
        else if (!mock_missing && mock_active_poll >= 3U)
        {
            mock_uart.LST = _UART_TRANSMISSION_OPERATED;
        }
        /* The first two reads deliberately remain idle before TX starts. */
    }
    return &mock_uart;
}
static void MockWrite(unsigned char byte)
{
    Check((unsigned char)!mock_pending, "no byte overwrites an unfinished transmission");
    Check((unsigned char)(mock_written < sizeof(mock_bytes)), "bounded TX bytes");
    Check((unsigned char)!INTC2.ICRLIN31UR0.BIT.RFRLIN31UR0,
          "clear previous completion before every byte");
    mock_bytes[mock_written++] = byte;
    mock_uart.LUTDR.UINT16 = byte;
    mock_pending = 1U;
    mock_active_poll = 0U;
    mock_uart.LST = 0U;
}
unsigned short IspTick(void)
{
    mock_tick = (unsigned short)(mock_tick + mock_tick_step);
    return mock_tick;
}
unsigned long Device_IrqSave(void)
{
    return 0UL;
}
void Device_IrqRestore(unsigned long saved)
{
    (void)saved;
}
void R_Config_UART1_Create(void)
{
    mock_uart.LWBR = MOCK_UART_LWBR;
    mock_uart.LBRP01.UINT16 = MOCK_UART_LBRP;
    mock_uart.LUOR1 = 1U;
}
void R_Config_UART1_Start(void)
{
    INTC2.ICRLIN31UR0.BIT.MKRLIN31UR0 = 0U;
}
void R_Config_UART1_Stop(void)
{
    INTC2.ICRLIN31UR0.BIT.MKRLIN31UR0 = 1U;
}
#define RLN31 (*MockAccess())
#define __syncp() (++mock_syncs)
#define ISP_RH850_H
/* Only the LUTDR write is substituted; every wait/guard/IRQ/config statement is actual code. */
#include "actual_uart_backend.inc"

static void Setup(void)
{
    memset(&mock_uart, 0, sizeof(mock_uart));
    memset(&INTC2, 0, sizeof(INTC2));
    mock_polls = mock_completed = mock_written = mock_syncs = 0UL;
    mock_tick = 0U;
    mock_tick_step = 1U;
    mock_pending = mock_missing = mock_busy = mock_active_poll = 0U;
    CLKCTL.CKSC_ILINS_ACT = CLKCTL.CKSC_ILIND_ACT = 1UL;
#if !defined(ISP_DEVICE_BOOT)
    g_tx_errors = 0UL;
#endif
    Check(IspBusInit(), "actual generated baud/clock accepted");
    Check(INTC2.ICRLIN31UR0.BIT.MKRLIN31UR0, "TX interrupt stays masked");
}
int main(void)
{
    unsigned char ack;
#if !defined(EXPECT_BASELINE)
    unsigned char bytes[4];
#endif
    ack = 6U;
    Setup();
#if defined(EXPECT_BASELINE)
    Check(IspBusSend(&ack, 1U), "baseline reports success");
    Check((unsigned char)(mock_completed == 0UL && mock_pending),
          "baseline returns before delayed TX starts/completes");
    puts("REPRODUCED baseline: idle UTS permits premature final ACK completion");
#else
    Check((unsigned char)(mock_uart.LUOR1 == (1U | _UART_INT_TRANSMISSION_END)),
          "end interrupt selected; unrelated option bits preserved");
    INTC2.ICRLIN31UR0.BIT.RFRLIN31UR0 = 1U;
    Check(IspBusSend(&ack, 1U), "single final ACK accepted");
    Check((unsigned char)(mock_completed == 1UL && !mock_pending && mock_syncs),
          "fresh end event proves final ACK completed despite initially idle UTS/stale IRQ");
    Setup();
    bytes[0] = bytes[1] = bytes[2] = bytes[3] = ack;
    Check(IspBusSend(bytes, 4U), "repeated bytes sent");
    Check((unsigned char)(mock_completed == 4UL && !memcmp(bytes, mock_bytes, 4U)),
          "all repeated wire bytes complete in order");
    Setup();
    Check((unsigned char)(!IspBusSend(0, 1U) && !IspBusSend(bytes, 0U) &&
          !IspBusSend(bytes, ISP_FRAME_MAX + 1U) && !mock_written), "invalid input never writes");
    Setup();
    mock_missing = 1U;
    Check((unsigned char)!IspBusSend(&ack, 1U), "idle without end event expires");
    Check((unsigned char)(mock_written == 1UL && !mock_completed), "missing TX event is not success");
#if !defined(ISP_DEVICE_BOOT)
    Check((unsigned char)(g_tx_errors == 1UL), "TX timeout diagnostic retained");
    Setup();
    mock_missing = 1U;
    g_tx_errors = 0xFFFFFFFFUL;
    Check((unsigned char)!IspBusSend(&ack, 1U), "missing event fails with saturated diagnostics");
    Check((unsigned char)(g_tx_errors == 0xFFFFFFFFUL), "TX error counter saturation retained");
#endif
    Setup();
    mock_missing = 1U;
    mock_tick_step = 0U;
    Check((unsigned char)!IspBusSend(&ack, 1U), "frozen timer has finite poll guard");
    Check((unsigned char)(mock_polls < 1000100UL), "finite frozen-timer bound");
    Setup();
    mock_busy = 1U;
    Check((unsigned char)(!IspBusSend(&ack, 1U) && !mock_written), "initial busy expires without overwrite");
    Setup();
    mock_tick = 65530U;
    Check(IspBusSend(&ack, 1U), "tick wrap preserves completion");
    Setup();
    mock_tick_step = 100U;
    Check((unsigned char)!IspBusSend(&ack, 1U), "frame deadline remains bounded");
    puts("PASS actual RH850 UART backend: fresh TX-end/idle, repeated bytes, stale IRQ, deadlines, frozen tick and diagnostics");
#endif
    return 0;
}
