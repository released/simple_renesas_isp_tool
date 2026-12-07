#include "custom_func.h"
#include "ra6m3_board.h"
extern "C" {
#define putchar Ra6m3TestPutchar
#include "retarget.h"
#undef putchar
#include "misc_config.h"
}
#include <cstddef>
#include <deque>
#include <stdexcept>
#include <string>
#include <vector>

namespace {
bool boardOk = true, ledOk = true, logOk = true, logFault = false, inIsr = false;
unsigned long irqMask = 0;
unsigned int irqOnRestore = 0;
std::string output;
std::deque<unsigned char> logInput;
bool consoleTxIdle = true;
unsigned consoleResets = 0;
std::vector<unsigned char> leds;
std::size_t checks = 0, initCalls = 0, physicalTx = 0, badContextIo = 0;

void Check(bool passed, const char* label) {
    ++checks;
    if (!passed) throw std::runtime_error(label);
}
void TickIrq() {
    const auto priorOutput = output.size();
    const auto priorLeds = leds.size();
    inIsr = true;
    tmr_1ms_IRQ();
    inIsr = false;
    if (output.size() != priorOutput || leds.size() != priorLeds)
        throw std::runtime_error("Timer IRQ performed foreground I/O");
}
void Advance(unsigned long milliseconds) {
    for (unsigned long i = 0; i < milliseconds; ++i) TickIrq();
}
void Reset() {
    boardOk = ledOk = logOk = true;
    logFault = inIsr = false;
    irqMask = irqOnRestore = 0;
    output.clear();
    logInput.clear();
    consoleTxIdle = true;
    consoleResets = 0;
    leds.clear();
    physicalTx = badContextIo = 0;
}
}

extern "C" unsigned char Ra6m3BoardInit(void) {
    ++initCalls;
    return boardOk ? 1 : 0;
}
extern "C" unsigned long Ra6m3BoardMillis(void) { return get_tick(); }
extern "C" unsigned long Ra6m3BoardIrqSave(void) {
    const auto previous = irqMask;
    irqMask = 1;
    return previous;
}
extern "C" void Ra6m3BoardIrqRestore(unsigned long previous) {
    irqMask = previous;
    if (!irqMask && irqOnRestore) {
        const auto pending = irqOnRestore;
        irqOnRestore = 0;
        for (unsigned int i = 0; i < pending; ++i) TickIrq();
    }
}
extern "C" unsigned char Ra6m3BoardLedWrite(unsigned char enabled) {
    if (inIsr || irqMask) ++badContextIo;
    leds.push_back(enabled);
    return ledOk ? 1 : 0;
}
extern "C" int Ra6m3BoardLogPutChar(unsigned char value) {
    if (inIsr || irqMask) { ++badContextIo; return -1; }
    if (logFault) return -1;
    ++physicalTx;
    if (!logOk) { logFault = true; return -1; }
    output += static_cast<char>(value);
    return value;
}
extern "C" unsigned char Ra6m3BoardLogGet(unsigned char* byte) {
    if (!byte || inIsr || irqMask || logInput.empty()) return 0;
    *byte = logInput.front(); logInput.pop_front(); return 1;
}
extern "C" unsigned char Ra6m3BoardLogIdle(void) {
    return !inIsr && !irqMask && !logFault && consoleTxIdle ? 1 : 0;
}
extern "C" void Ra6m3BoardSoftwareReset(void) {
    Check(!inIsr && irqMask == 1, "Normal reset runs in foreground with IRQs quiesced");
    const std::string announcement = "SCI7: MCU reset\r\n";
    Check(output.size() >= announcement.size() && output.substr(output.size() - announcement.size()) == announcement,
          "Reset announcement completed before normal reset");
    ++consoleResets;
}

std::size_t TestRa6m3Template() {
    Reset();
    hardware_init();
    const auto banner = output;
    Check(AppStatusGet()->initialized && !AppStatusGet()->init_error,
          "Existing initialization interface remains valid");
    Check(output == "RA6M3 UART printf ready | SCI7 115200 8-N-1\r\nLOG TX P613 J23-2 | RX P614 J23-1\r\n",
          "Verified tiny_printf interface emits unchanged startup and wiring text");
    loop();
    Advance(499);
    Check(leds.empty() && output == banner, "IRQ counts alone do not perform I/O");
    loop();
    Check(leds.empty() && output == banner, "No early foreground work");
    Advance(1);
    Check(leds.empty(), "500ms IRQ raises a flag, not a GPIO write");
    loop();
    Check(leds == std::vector<unsigned char>{1} && output == banner, "Foreground consumes LED500 flag");
    Advance(500);
    Check(output == banner, "1000ms IRQ does not format or send Log");
    loop();
    Check(leds == std::vector<unsigned char>({1,0}) &&
          output == banner + "ALIVE count=1 | LED command=0 error=0\r\n",
          "Foreground consumes both period flags once");
    const auto once = output;
    loop();
    Check(output == once && leds.size() == 2, "Cleared flags do not repeat work");
    Check(!badContextIo, "I/O occurs outside ISR and the flag critical section");

    Reset(); hardware_init();
    set_tick(500000UL);
    loop();
    Check(leds.empty() && output == banner, "Changing now without ISR periods cannot schedule work");
    Advance(500); loop();
    Check(leds.size() == 1, "Timer divider drives scheduling independently of get_tick value");

    Reset(); hardware_init();
    Advance(10000);
    Check(leds.empty() && output == banner, "Ten seconds of IRQs only coalesce pending flags");
    loop();
    Check(leds.size() == 1 && output == banner + "ALIVE count=1 | LED command=1 error=0\r\n",
          "Delayed consumer performs one operation per pending flag");
    const auto delayed = output;
    loop();
    Check(leds.size() == 1 && output == delayed, "No catch-up burst after flag consumption");
    Advance(499); loop();
    Check(leds.size() == 1, "Next divider boundary is not early");
    Advance(1); loop();
    Check(leds.size() == 2 && output == delayed, "Next500ms phase remains anchored to IRQ");
    Advance(500); loop();
    Check(leds.size() == 3 && output.find("ALIVE count=2") != std::string::npos,
          "Next1000ms phase remains anchored to IRQ");

    Reset(); hardware_init(); set_tick(0xFFFFFF00UL);
    Advance(499); loop();
    Check(get_tick() == 0xF3UL && leds.empty(), "32bit tick wrap does not shorten500ms divider");
    Advance(1); loop();
    Check(get_tick() == 0xF4UL && leds.size() == 1, "500ms remains exact across wrap");
    Advance(500); loop();
    Check(get_tick() == 0x2E8UL && leds.size() == 2 && output.find("ALIVE count=1") != std::string::npos,
          "1000ms remains exact across wrap");

    Reset(); hardware_init(); Advance(999);
    irqOnRestore = 1;
    loop();
    Check(leds.size() == 1 && output == banner && get_tick() == 1000,
          "IRQ after atomic take remains pending instead of being cleared");
    loop();
    Check(leds.size() == 2 && output.find("ALIVE count=1") != std::string::npos,
          "Next foreground iteration observes the new IRQ flags");
    Check(!badContextIo, "Boundary interleaving retains enabled IRQs during I/O");
    irqMask = 1; set_tick(42); loop();
    Check(irqMask == 1 && get_tick() == 42, "Critical sections preserve a previously masked PRIMASK");
    irqMask = 0;

    Reset(); boardOk = false;
    const auto beforeInit = initCalls;
    hardware_init(); Advance(2000); loop(); loop();
    Check(AppStatusGet()->init_error && !AppStatusGet()->initialized,
          "Initialization error remains explicit");
    Check(initCalls == beforeInit + 1 && output.empty() && leds.empty(), "No automatic initialization retry");

    Reset(); logOk = false; hardware_init();
    Check(AppStatusGet()->initialized && AppStatusGet()->log_error && physicalTx == 1,
          "Full formatter propagates bounded SendChar failure");
    Advance(1000); loop(); Advance(1000); loop();
    Check(leds.size() == 2 && physicalTx == 1, "Log failure stops Log attempts while LED flags continue");

    Reset(); hardware_init(); ledOk = false;
    Advance(500); loop(); Advance(500); loop(); LED_Toggle();
    Check(AppStatusGet()->led_error && leds.size() == 1 && output.find("error=1\r\n") != std::string::npos,
          "LED failure stops writes while periodic Log continues");

    Reset(); hardware_init(); output.clear();
    Check(tiny_printf("%08lX|%lld|%.3f|%*.*s", 0xAABBCCDDUL, 1234567890123LL, 1.25, 5, 3, "abcdef") == 34,
          "Reference formatter keeps long, long long, floating and dynamic fields");
    Check(output == "AABBCCDD|1234567890123|1.250|  abc", "Reference format bytes match");
    output.clear();
    const std::string large(500, 'x');
    Check(tiny_printf("%s", large.c_str()) == 500 && output == large,
          "Reference streamed formatting is not replaced by a truncated fixed buffer");
    output.clear();
    Check(tiny_printf("%q", 1) < 0, "Full formatter rejects unsupported format");
    Check(tiny_printf("ok") == 2, "Format error does not poison a later valid call");

    output.clear();
    Check(tiny_printf("") == 0 && output.empty(), "Only empty output returns zero on success");
    const std::string alive = "ALIVE count=1234 | LED command=1 error=0\r\n";
    const int aliveResult = tiny_printf("ALIVE count=%lu | LED command=%u error=%u\r\n",
                                      1234UL, 1U, 0U);
    Check(aliveResult == static_cast<int>(alive.size()) && output == alive,
          "Actual ALIVE format returns the emitted character count");
    output.clear();
    logOk = false;
    Check(tiny_printf("UART failure") == -1 && output.empty(),
          "Enabled full formatter propagates the UART output failure");
    Reset(); hardware_init();

    static_assert(sizeof(g_u32_counter) == 4, "ALIVE counter must be uint32");
    Check(g_u32_counter == 0, "ALIVE counter initializes independently");
    set_tick(180000); Advance(1000); loop();
    Check(g_u32_counter == 1 && get_tick() == 181000 && output.find("ALIVE count=1") != std::string::npos,
          "ALIVE count does not display elapsed milliseconds");
    g_u32_counter = UINT32_MAX;
    Advance(1000); loop();
    Check(g_u32_counter == 0 && output.find("ALIVE count=0") != std::string::npos,
          "uint32 ALIVE count wraps without changing the timer tick");
    for (const auto key : {'z','Z','x','X'}) {
        Reset(); hardware_init();
        logInput.push_back(static_cast<unsigned char>(key));
        Check(consoleResets == 0, "RX ownership alone never resets from ISR");
        loop(); loop();
        Check(consoleResets == 1 && !irqMask, "Each reset alias executes once and preserves the model IRQ state");
    }
    Reset(); hardware_init();
    logInput = {'z','Z','x','X','\r','\n'};
    loop(); loop();
    Check(consoleResets == 1, "A queued alias burst coalesces into one reset");
    Reset(); hardware_init();
    logInput = {'?','0',0,'\r','\n'};
    loop(); Check(consoleResets == 0, "Unrelated terminal bytes never reset");
    consoleTxIdle = false; logInput.push_back('z'); loop();
    Check(consoleResets == 0 && output == banner, "Reset waits for the Log TX owner");
    consoleTxIdle = true; loop();
    Check(consoleResets == 1, "Deferred reset executes when the Log UART becomes idle");
    Reset(); hardware_init();
    const auto priorTx = physicalTx;
    logOk = false; logInput.push_back('x'); loop(); loop();
    Check(!consoleResets && AppStatusGet()->log_error && physicalTx == priorTx + 1,
          "Failed reset announcement is not retried or treated as complete");
    Reset(); hardware_init();

    unsigned char bytes[4] = {'A','B','C',0x7E};
    unsigned char copied[4] = {};
    copy_buffer(copied, bytes, 3);
    Check(copied[0] == 'A' && copied[2] == 'C' && copied[3] == 0, "Existing copy_buffer name and behavior");
    reset_buffer(copied, 0x123UL, 3);
    Check(copied[0] == 0x23 && copied[2] == 0x23 && copied[3] == 0, "Existing reset_buffer retains byte fill");
    Check(compare_buffer(bytes, bytes, 3) == 0 && compare_buffer(bytes, copied, 3) == 1,
          "Existing compare_buffer name and result convention");
    output.clear(); dump_buffer8_hex(bytes, 3);
    Check(output.find("41 42 43 ") != std::string::npos && output.find("7E") == std::string::npos,
          "Partial byte row never reads or prints the following element");
    unsigned short words16[2] = {0x0041,0xCAFE};
    output.clear(); dump_buffer16_hex(words16, 1);
    Check(output.find("0041 ") != std::string::npos && output.find("CAFE") == std::string::npos,
          "Partial16bit row is bounded");
    unsigned long words32[2] = {0x41UL,0xDEADBEEFUL};
    output.clear(); dump_buffer32_hex(words32, 1);
    Check(output.find("00000041 ") != std::string::npos && output.find("DEADBEEF") == std::string::npos,
          "Partial32bit row and unsigned long format are bounded");
    output.clear(); dump_buffer8_hex(nullptr, 1); dump_buffer16_hex(words16, 0); dump_buffer32_hex(words32, -1);
    Check(output.empty(), "Empty/invalid dump bounds do not read or emit payload");
    Check(!badContextIo, "All tested Log and helper I/O remains foreground-only");
    return checks;
}
