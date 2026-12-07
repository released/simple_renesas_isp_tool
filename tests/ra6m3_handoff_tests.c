/* Actual Ra6m3LaunchApp body, with host-memory MMIO and the final CPU branch
 * substituted by the runner. PT fields capture written halfwords; the silicon
 * KEY bits read as zero. Register write protection and the CPU are not emulated.
 * No protocol, formatter or Flash model is involved.
 */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <setjmp.h>
#include <string.h>

typedef struct
{
    volatile uint16_t OAD;
    uint16_t reserved;
    volatile uint16_t CTL;
    volatile uint16_t PT;
    volatile uint32_t SA;
    volatile uint32_t EA;
} TestStackMonitor;

static struct { TestStackMonitor SP[2]; } g_monitor;
static struct { uint32_t CTRL, LOAD, VAL; } g_systick;
static struct { uint32_t ICER[3], ICPR[3]; } g_nvic;
static struct { uint32_t ICSR, VTOR; } g_scb;
static struct { uint32_t FPCCR; } g_fpu;
static uint32_t g_cookie_words[4];
static volatile uint32_t *const g_cookie = g_cookie_words;
static uint32_t g_vectors[2];
static unsigned int g_closed;
static unsigned int g_primask;
static unsigned int g_barriers;
static unsigned int g_bad_transition;
static unsigned int g_safe_baseline;
static jmp_buf g_jump;
static int g_timer_tick_ctrl;
static int g_uart_log_ctrl;

#define BSP_FEATURE_BSP_HAS_SP_MON 1
#define R_MPU_SPMON (&g_monitor)
#define SysTick (&g_systick)
#define NVIC (&g_nvic)
#define SCB (&g_scb)
#define FPU (&g_fpu)
#define SCB_ICSR_PENDSTCLR_Msk (1UL << 25)
#define SCB_ICSR_PENDSVCLR_Msk (1UL << 27)
#define FPU_FPCCR_ASPEN_Msk (1UL << 31)
#define FPU_FPCCR_LSPEN_Msk (1UL << 30)
#define RA6M3_COOKIE_MAGIC (0x41364852UL)
#define RA6M3_APP_ENTRY (0x41505052UL)
#define RA6M3_IMAGE_APP_START ((uintptr_t)g_vectors)
#define RA6M3_IMAGE_VECTOR_OFFSET 0UL
#define __disable_irq() (g_primask = 1U)
#define __DMB() (++g_barriers)
#define __DSB() (++g_barriers)
#define __ISB() (++g_barriers)

static void Ra6m3BusStop(void) { g_closed |= 1U; }
static int R_GPT_Close(int *ctrl) { (void)ctrl; g_closed |= 2U; return 0; }
static int R_SCI_UART_Close(int *ctrl) { (void)ctrl; g_closed |= 4U; return 0; }
static void __set_FPSCR(uint32_t value) { if (value) abort(); }

static void JumpToReset(uint32_t stack, uint32_t entry)
{
    unsigned int at;
    unsigned int hazard;

    hazard = (unsigned int)((g_monitor.SP[0].CTL & 1U) &&
        (stack < g_monitor.SP[0].SA || stack > g_monitor.SP[0].EA));
    g_bad_transition = hazard;
    if (!g_safe_baseline && !hazard)
    {
        /* Both monitor channels must be disabled and unlocked at handoff.
         * FSP assumes writable reset-state registers during App SystemInit.
         */
        for (at = 0U; at < 2U; ++at)
        {
            if (g_monitor.SP[at].CTL != 0U || g_monitor.SP[at].PT != 0xA500U)
            {
                abort();
            }
        }
    }
    if (!g_primask || g_closed != 7U || g_barriers < 3U ||
        g_systick.CTRL || g_systick.LOAD || g_systick.VAL ||
        entry != g_vectors[1] || stack != g_vectors[0] ||
        g_scb.VTOR != (uint32_t)(uintptr_t)g_vectors ||
        g_cookie[0] != RA6M3_COOKIE_MAGIC || g_cookie[1] != RA6M3_APP_ENTRY ||
        g_cookie[2] != (uint32_t)~RA6M3_APP_ENTRY || g_cookie[3] != (uint32_t)~RA6M3_COOKIE_MAGIC)
    {
        abort();
    }
    for (at = 0U; at < 3U; ++at)
    {
        if (g_nvic.ICER[at] != 0xFFFFFFFFUL || g_nvic.ICPR[at] != 0xFFFFFFFFUL)
        {
            abort();
        }
    }
    longjmp(g_jump, 1);
}

#include "ra6m3_launch_under_test.inc"

int main(int argc, char **argv)
{
    unsigned int at;
    unsigned int expected_hazard;

    if (argc < 4) return 2;
    g_vectors[0] = (uint32_t)strtoul(argv[1], 0, 0);
    g_vectors[1] = 0x00014AF1UL;
    expected_hazard = (unsigned int)strtoul(argv[3], 0, 0);
    g_safe_baseline = (unsigned int)(argc > 4);
    for (at = 0U; at < 2U; ++at)
    {
        g_monitor.SP[at].CTL = 1U;
        g_monitor.SP[at].PT = 0xA501U;
        g_monitor.SP[at].SA = (uint32_t)strtoul(argv[2], 0, 0);
        g_monitor.SP[at].EA = g_monitor.SP[at].SA + 4096U;
    }
    g_systick.CTRL = 7U;
    g_systick.LOAD = 100U;
    g_systick.VAL = 10U;
    if (setjmp(g_jump) == 0)
    {
        Ra6m3LaunchApp();
        abort();
    }
    if (g_bad_transition != expected_hazard) return 1;
    if (!g_bad_transition)
    {
        /* App FSP reenables its own bounds. This is a reset-state model,
         * not a substitute for executing FSP on the physical CPU.
         */
        g_monitor.SP[0].SA = g_vectors[0] - 4096U;
        g_monitor.SP[0].EA = g_vectors[0];
        g_monitor.SP[0].CTL = 1U;
        if (g_vectors[0] - 8U < g_monitor.SP[0].SA) return 3;
    }
    printf("PASS actual LaunchApp: stack-monitor hazard=%u; peripherals/cookie/vector handoff retained\n", g_bad_transition);
    return 0;
}
