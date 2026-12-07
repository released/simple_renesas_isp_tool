#include <cstdio>
#include <cstdlib>
#include <initializer_list>
extern "C" {
#include "hal_data.h"
#include "ra6m3_board.h"
void ra6m3_uart_log_callback(uart_callback_args_t*);
void ra6m3_timer_tick_callback(timer_callback_args_t*);
unsigned long TestIpsr=0,TestPrimask=0;
uart_ctrl_t g_uart_log_ctrl{};
timer_ctrl_t g_timer_tick_ctrl{};
ioport_ctrl_t g_ioport_ctrl{};
const uart_cfg_t g_uart_log_cfg{7,8,0,1,1,2,ra6m3_uart_log_callback,nullptr,3};
const timer_cfg_t g_timer_tick_cfg{0,TIMER_MODE_PERIODIC,ra6m3_timer_tick_callback,4};
}
namespace {
unsigned checks=0,polls=0,aborts=0,resets=0,ticks=0,txCompleteAt=3;
unsigned long tick=0;
void Check(bool pass,const char* why) {
    ++checks;if(!pass){std::fprintf(stderr,"FAIL %s\n",why);std::exit(1);}
}
void Event(uart_event_t kind,uint32_t byte=0) {
    const auto old=TestIpsr;TestIpsr=1;
    uart_callback_args_t args{kind,byte};ra6m3_uart_log_callback(&args);TestIpsr=old;
}
}
extern "C" unsigned long get_tick(void){return tick;}
extern "C" void tmr_1ms_IRQ(void){++ticks;}
extern "C" void TestNop(void){++polls;++tick;if(txCompleteAt&&polls==txCompleteAt)Event(UART_EVENT_TX_COMPLETE);}
extern "C" void TestSystemReset(void){Check(!TestIpsr&&TestPrimask==1,"NVIC reset in foreground only");++resets;}
extern "C" fsp_err_t R_SCI_UART_Open(uart_ctrl_t*,const uart_cfg_t*){return FSP_SUCCESS;}
extern "C" fsp_err_t R_SCI_UART_Close(uart_ctrl_t*){return FSP_SUCCESS;}
extern "C" fsp_err_t R_SCI_UART_Write(uart_ctrl_t*,const uint8_t*,uint32_t){polls=0;Event(UART_EVENT_TX_DATA_EMPTY);return FSP_SUCCESS;}
extern "C" fsp_err_t R_SCI_UART_Abort(uart_ctrl_t*,unsigned){++aborts;return FSP_SUCCESS;}
extern "C" fsp_err_t R_GPT_Open(timer_ctrl_t*,const timer_cfg_t*){return FSP_SUCCESS;}
extern "C" fsp_err_t R_GPT_Close(timer_ctrl_t*){return FSP_SUCCESS;}
extern "C" fsp_err_t R_GPT_Start(timer_ctrl_t*){return FSP_SUCCESS;}
extern "C" fsp_err_t R_GPT_InfoGet(timer_ctrl_t*,timer_info_t* info){info->clock_frequency=120000000;info->period_counts=120000;return FSP_SUCCESS;}
extern "C" fsp_err_t R_IOPORT_PinWrite(ioport_ctrl_t*,unsigned pin,unsigned){Check(pin==403,"LED pin unchanged");return FSP_SUCCESS;}
int main(){
    Check(Ra6m3BoardInit()!=0,"actual board init");
    unsigned char byte=0;
    Check(!Ra6m3BoardLogGet(nullptr)&&!Ra6m3BoardLogGet(&byte),"empty/invalid input bounded");
    for(unsigned i=0;i<31;++i)Event(UART_EVENT_RX_CHAR,i);
    for(unsigned i=0;i<31;++i)Check(Ra6m3BoardLogGet(&byte)&&byte==i,"31-byte ring preserves order");
    for(unsigned i=0;i<32;++i)Event(UART_EVENT_RX_CHAR,'z');
    Check(!Ra6m3BoardLogGet(&byte),"overflow invalidates ambiguous command batch");
    Event(UART_EVENT_RX_CHAR,'x');Check(Ra6m3BoardLogGet(&byte)&&byte=='x',"fresh command recovers after overflow");
    for(const auto error:{UART_EVENT_ERR_PARITY,UART_EVENT_ERR_FRAMING,UART_EVENT_ERR_OVERFLOW,UART_EVENT_BREAK_DETECT}){
        Event(UART_EVENT_RX_CHAR,'z');Event(error);Check(!Ra6m3BoardLogGet(&byte),"RX errors discard queued commands");
    }
    Event(UART_EVENT_RX_CHAR,'Z');TestIpsr=1;Check(!Ra6m3BoardLogGet(&byte)&&!Ra6m3BoardLogIdle(),"no foreground console in ISR");
    Ra6m3BoardSoftwareReset();Check(!resets,"ISR cannot reset");TestIpsr=0;
    Check(Ra6m3BoardLogGet(&byte)&&byte=='Z',"foreground owns command drain");
    Check(Ra6m3BoardLogPutChar('A')=='A'&&polls==3,"physical TX_COMPLETE required after TX_DATA_EMPTY");
    Check(Ra6m3BoardLogIdle()!=0,"successful TX releases Log owner");
    TestPrimask=1;Check(Ra6m3BoardLogPutChar('B')<0,"no blocking Log with IRQ disabled");
    Check(Ra6m3BoardLogTxIdle()&&!Ra6m3BoardLogIdle(),"masked reset may query TX ownership without permitting foreground I/O");TestPrimask=0;
    Ra6m3BoardSoftwareReset();Check(resets==1,"normal foreground NVIC reset hook");TestPrimask=0;
    txCompleteAt=0;Check(Ra6m3BoardLogPutChar('C')<0&&aborts==1,"bounded failed TX");
    Ra6m3BoardSoftwareReset();Check(resets==1&&!Ra6m3BoardLogIdle(),"unknown Log completion cannot authorize reset");
    Check(Ra6m3BoardLogPutChar('D')<0&&aborts==1,"failed Log is not retried");
    std::printf("PASS actual RA6M3 SCI7 board queue/TX/reset checks=%u; FSP and physical IRQ/reset are explicit models\n",checks);
}
