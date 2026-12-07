#include <cstdio>
#include <cstdlib>
#include <deque>
#include <string>
extern "C" {
#include "custom_func.h"
#include "ra6m3_board.h"
#include "ra6m3_isp.h"
}
namespace {
std::deque<unsigned char> input;
std::string output;
unsigned checks=0,resets=0,protocolResets=0,polls=0;
unsigned long mask=0;
bool idle=true,txIdle=true,txOk=true,busyOnAnnouncement=false;
bool traceIdle=true;
void Check(bool pass,const char* label) {
    ++checks; if(!pass) { std::fprintf(stderr,"FAIL %s\n",label); std::exit(1); }
}
void Reset() {
    input.clear();output.clear();resets=protocolResets=polls=0;
    mask=0;idle=txIdle=txOk=true;busyOnAnnouncement=false;hardware_init();output.clear();
    traceIdle=true;
}
}
extern "C" unsigned char Ra6m3BoardInit(void) { return 1; }
extern "C" unsigned long Ra6m3BoardIrqSave(void) { const auto prior=mask;mask=1;return prior; }
extern "C" void Ra6m3BoardIrqRestore(unsigned long prior) { mask=prior; }
extern "C" unsigned char Ra6m3BoardLedWrite(unsigned char) { Check(!mask,"LED foreground only");return 1; }
extern "C" unsigned char Ra6m3BoardLogGet(unsigned char* byte) {
    if(mask||input.empty()) return 0;*byte=input.front();input.pop_front();return 1;
}
extern "C" unsigned char Ra6m3BoardLogIdle(void) { return !mask&&txIdle&&txOk?1:0; }
extern "C" int Ra6m3BoardLogPutChar(unsigned char byte) {
    Check(!mask,"Log foreground only");if(!txOk) return -1;
    output+=static_cast<char>(byte);
    if(busyOnAnnouncement && byte=='\n') { idle=false;busyOnAnnouncement=false; }
    return byte;
}
extern "C" void Ra6m3BoardSoftwareReset(void) {
    const std::string text="SCI7: MCU reset\r\n";
    Check(mask==1&&idle&&txIdle,"reset requires quiesced IRQs and idle owners");
    Check(output.size()>=text.size()&&output.substr(output.size()-text.size())==text,"complete reset announcement");
    ++resets;
}
extern "C" void IspProjectInit(void) {}
extern "C" unsigned char IspProjectReady(void) { return 1; }
extern "C" void IspProjectPoll(void) { Check(!mask,"ISP stays in foreground");++polls; }
extern "C" unsigned char IspProjectConsoleIdle(void) { return idle?1:0; }
extern "C" unsigned char IspConsoleIdle(void) { return traceIdle?1:0; }
extern "C" int IspConsoleCapture(unsigned char) { return -2; }
extern "C" unsigned char Ra6m3AppEntryValid(void) { return 1; }
extern "C" void Ra6m3RequestReset(unsigned long) { ++protocolResets; }
int main() {
    for(const auto key:{'z','Z','x','X'}) {
        Reset();input.push_back(static_cast<unsigned char>(key));loop();loop();
        Check(resets==1&&!protocolResets&&!mask,"all aliases use one normal reset without ENTER cookie");
    }
    Reset();input={'z','Z','x','X','\r','\n'};idle=false;loop();loop();
    Check(!resets&&output.empty(),"ISP streaming/reply ownership defers reset and its announcement");
    idle=true;loop();loop();Check(resets==1,"one coalesced reset after ISP becomes idle");
    Reset();input={'z'};busyOnAnnouncement=true;loop();
    Check(!resets&&!idle,"data arriving during announcement is rechecked under IRQ mask");
    idle=true;loop();Check(resets==1,"already completed announcement is not duplicated");
    Reset();input={'x'};txIdle=false;loop();Check(!resets&&output.empty(),"Log TX owner defers reset");
    txIdle=true;loop();Check(resets==1,"Log release permits pending reset");
    Reset();input={'?',0,'\r','\n'};loop();Check(!resets,"non-command bytes ignored");
    Reset();set_tick(180000);for(unsigned i=0;i<1000;++i)tmr_1ms_IRQ();loop();
    Check(sizeof(g_u32_counter)==4&&g_u32_counter==1&&get_tick()==181000&&
        output.find("ALIVE count=1")!=std::string::npos,"uint32 counter independent of elapsed tick");
    g_u32_counter=UINT32_MAX;for(unsigned i=0;i<1000;++i)tmr_1ms_IRQ();loop();
    Check(g_u32_counter==0,"uint32 counter wrap defined");
    Reset();traceIdle=false;
    for(unsigned i=0;i<1000;++i)tmr_1ms_IRQ();loop();
    Check(output.empty()&&g_u32_counter==0,"ALIVE does not interrupt an unfinished packet trace");
    traceIdle=true;loop();
    Check(g_u32_counter==1&&output.find("ALIVE count=1")!=std::string::npos,
          "pending ALIVE survives trace output without another timer period");
    Check(polls>0&&!protocolResets,"role poll remains active");
    std::printf("PASS actual RA6M3 App/Transfer custom_func console checks=%u; reset/ISP ownership are explicit models\n",checks);
}
