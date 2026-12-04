/* Actual backend timeout/idle bodies + mailbox + console. Only registers,
 * UART byte I/O, time and reset are native boundaries. */
#include <assert.h>
#include <string.h>
#include <stdio.h>
#include "isp_i2c_mailbox.h"
#include "isp_console.h"
static IspI2cMailbox g_mailbox;
static unsigned char g_addressed, g_accepted, irq_mask, key, bus_idle;
static unsigned short g_last_activity, tick;
static unsigned int resets;
#if defined(ISP_TEST_RH850)
#define g_box g_mailbox
static unsigned char g_reading;
#define g_bus_activity g_last_activity
unsigned long Device_IrqSave(void)
{
    unsigned char previous;
    previous = irq_mask;
    irq_mask = 1U;
    return previous;
}
void Device_IrqRestore(unsigned long previous)
{
    irq_mask = (unsigned char)previous;
}
#else
#define IICAMK0 irq_mask
#endif
unsigned short IspTick(void)
{
    return tick;
}
#include "actual_i2c_poll.inc"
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
    (void)value;
    return 1U;
}
unsigned char IspConsoleTxIdle(void)
{
    return 1U;
}
unsigned char IspConsoleBusIdle(void)
{
    return bus_idle;
}
unsigned char IspConsoleReplyComplete(void)
{
    return g_mailbox.reply_done;
}
unsigned char IspConsoleReplyAbandoned(void)
{
#if defined(ISP_TEST_RH850)
    return IspBusReplyIdle();
#else
    return IspI2cReplyIdle();
#endif
}
unsigned short IspConsoleTick(void)
{
    return tick;
}
void IspConsoleReset(void)
{
    ++resets;
}
#include "isp_console.inc"
static void Poll(void)
{
#if defined(ISP_TEST_RH850)
    IspBusPoll();
#else
    IspI2cPoll(tick);
#endif
    IspConsolePoll(1U);
}
static void Start(void)
{
    static unsigned char reply[14];
    IspPacket packet;
    unsigned char at, byte;
    IspMailboxInit(&g_mailbox);
    IspConsoleInit();
    tick = g_last_activity = 0U;
    resets = 0U;
    bus_idle = 1U;
    key = 0U;
    irq_mask = 1U;
    memset(&packet,0,sizeof(packet));
    packet.response = 1U;
    assert(IspMailboxStart(&g_mailbox,0U));
    for (at = 0U; at < 14U; ++at)
    {
        assert(IspMailboxReceive(&g_mailbox,0U));
    }
    IspMailboxStop(&g_mailbox);
    while (IspMailboxGet(&g_mailbox,&byte))
    {
    }
    assert(IspMailboxPublish(&g_mailbox,reply,14U));
    IspConsoleTrace(&packet);
}
#if !defined(ISP_TEST_RH850)
static int FreshRequest(unsigned short captured, unsigned short activity, unsigned char mask)
{
    unsigned char at, byte;
    static unsigned char reply[14];
    IspMailboxInit(&g_mailbox);
    irq_mask = mask;
    tick = g_last_activity = activity;
    assert(IspMailboxStart(&g_mailbox, 0U));
    for (at = 0U; at < 14U; ++at)
    {
        assert(IspMailboxReceive(&g_mailbox, (unsigned char)(0x40U + at)));
    }
    IspMailboxStop(&g_mailbox);
    /* Caller captured time, then an IRQ received a request at the next tick.
     * The older argument must not erase the newer STOP-delimited request. */
    IspI2cPoll(captured);
    if (!g_mailbox.busy || !g_mailbox.ready || irq_mask != mask)
    {
        puts("FAIL stale caller time discarded a fresh I2C request");
        return 0;
    }
    for (at = 0U; at < 14U; ++at)
    {
        assert(IspMailboxGet(&g_mailbox, &byte));
        assert(byte == (unsigned char)(0x40U + at));
    }
    assert(IspMailboxPublish(&g_mailbox, reply, 14U));
    assert(IspMailboxStart(&g_mailbox, 1U));
    for (at = 0U; at < ISP_I2C_REPLY_BYTES; ++at)
    {
        (void)IspMailboxNext(&g_mailbox);
    }
    IspMailboxNack(&g_mailbox);
    IspMailboxStop(&g_mailbox);
    assert(g_mailbox.reply_done && !g_mailbox.busy && irq_mask == mask);
    return 1;
}
#endif
int main(void)
{
    unsigned short at;
#if !defined(ISP_TEST_RH850)
    if (!FreshRequest(1000U, 1001U, 0U) || !FreshRequest(1000U, 1001U, 1U) ||
        !FreshRequest(65535U, 0U, 0U) || !FreshRequest(65535U, 0U, 1U))
    {
        return 1;
    }
#endif
    Start();
    g_last_activity = 65530U;
    tick = 1993U;
    Poll();
    assert(g_mailbox.busy && irq_mask == 1U);
    tick = 1994U;
    Poll();
    assert(!g_mailbox.busy && irq_mask == 1U);
    Start();
    assert(IspMailboxStart(&g_mailbox,1U));
    for (at = 0U; at < 17U; ++at)
    {
        (void)IspMailboxNext(&g_mailbox);
    }
    IspMailboxNack(&g_mailbox);
    IspMailboxStop(&g_mailbox);
    key = 'z';
    tick = 1999U;
    Poll();
    assert(!resets&&g_mailbox.busy&&irq_mask==1U);
    tick = 2000U;
    Poll();
    assert(!g_mailbox.busy&&!g_mailbox.reply_done&&irq_mask==1U);
    for (at = 0U; at < 100U; ++at)
    {
        Poll();
    }
    assert(resets==1U);
    Start();
    tick = 2000U;
    for (at = 0U; at < 100U; ++at)
    {
        Poll();
    }
    assert(!resets);
    key = 'z';
    for (at = 0U; at < 100U; ++at)
    {
        Poll();
    }
    assert(resets==1U);
    Start();
    key = 'z';
    bus_idle = 0U;
    tick = 2000U;
    Poll();
    for (at = 0U; at < 100U; ++at)
    {
        Poll();
    }
    assert(!resets);
    bus_idle = 1U;
    for (at = 0U; at < 100U; ++at)
    {
        Poll();
    }
    assert(resets==1U);
    Start();
    irq_mask = 0U;
    key = 'z';
    Poll();
    assert(irq_mask==0U&&!resets);
    assert(IspMailboxStart(&g_mailbox,1U));
    for (at = 0U; at < ISP_I2C_REPLY_BYTES; ++at)
    {
        (void)IspMailboxNext(&g_mailbox);
    }
    IspMailboxNack(&g_mailbox);
    Poll();
    assert(!resets);
    IspMailboxStop(&g_mailbox);
    for (at = 0U; at < 100U; ++at)
    {
        Poll();
    }
    assert(resets==1U&&g_mailbox.reply_done&&irq_mask==0U);
    return 0;
}
