#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
#include "isp_device_client.h"
extern "C" {
#include "hal_data.h"
#include "ra6m3_isp.h"
void ra6m3_uart_data_callback(uart_callback_args_t*);
void ra6m3_i2c_data_callback(i2c_slave_callback_args_t*);
void __wrap_iic_slave_eri_isr(void);
unsigned long TestIpsr=0,TestPrimask=0;
TestIicRegister TestIic{};
uart_ctrl_t g_uart_data_ctrl{};
i2c_slave_ctrl_t g_i2c_data_ctrl{};
#if defined(ISP_I2C)
const i2c_slave_cfg_t g_i2c_data_cfg{2,0x20,I2C_SLAVE_ADDR_MODE_7BIT,ra6m3_i2c_data_callback};
const uart_cfg_t g_uart_data_cfg{};
#else
baud_setting_t TestBaud{{0,0,1,0},0,64,0};
const sci_uart_extended_cfg_t TestBaudConfig{SCI_UART_CLOCK_INT,&TestBaud};
const uart_cfg_t g_uart_data_cfg{8,UART_DATA_BITS_8,UART_PARITY_OFF,UART_STOP_BITS_1,1,2,ra6m3_uart_data_callback,&TestBaudConfig};
const i2c_slave_cfg_t g_i2c_data_cfg{};
#endif
}
namespace {
unsigned checks=0,writes=0,aborts=0,polls=0,txAtPoll=3;
unsigned long tick=0;
const uint8_t* txPointer=nullptr;
uint8_t* rxPointer=nullptr;
uint32_t rxCapacity=0,txSize=0;
bool rejectWrite=false;
i2c_slave_event_t iicEvent=I2C_SLAVE_EVENT_ABORTED;
uint32_t iicCount=0;
void Check(bool pass,const char* why) {
    ++checks; if(!pass) { std::fprintf(stderr,"FAIL %s\n",why); std::exit(1); }
}
void UartEvent(uart_event_t event,uint32_t data=0) {
#if !defined(ISP_I2C)
    uart_callback_args_t args{event,data}; const auto old=TestIpsr;TestIpsr=1;
    ra6m3_uart_data_callback(&args);TestIpsr=old;
#else
    (void)event;(void)data;
#endif
}
void IicEvent(i2c_slave_event_t event,uint32_t bytes,uint8_t flags=0) {
#if defined(ISP_I2C)
    iicEvent=event;iicCount=bytes;TestIic.ICSR2=flags;TestIpsr=1;
    __wrap_iic_slave_eri_isr();TestIpsr=0;
#else
    (void)event;(void)bytes;(void)flags;
#endif
}
std::vector<uint8_t> Frame() {
    IspPacket packet{};packet.sequence=1;packet.command=ISP_CMD_INFO;
    std::vector<uint8_t> bytes(ISP_FRAME_MAX);bytes.resize(IspEncode(&packet,bytes.data()));return bytes;
}
#if defined(ISP_I2C)
void PrepareReply(bool beginRead=true) {
    const auto frame=Frame();
    IicEvent(I2C_SLAVE_EVENT_RX_REQUEST,0);
    Check(!Ra6m3BusIdle(),"I2C request reception defers terminal reset");
    Check(rxPointer && rxCapacity==111,"RX has an extra byte for overlength detection");
    std::copy(frame.begin(),frame.end(),rxPointer);
    IicEvent(I2C_SLAVE_EVENT_RX_COMPLETE,static_cast<uint32_t>(frame.size()),R_IIC0_ICSR2_STOP_Msk);
    uint8_t byte=0;for(auto value:frame) Check(Ra6m3BusGet(&byte) && byte==value,"STOP-delimited RX bytes");
    Check(!Ra6m3BusGet(&byte),"request has exact extent");
    Check(Ra6m3BusSend(frame.data(),static_cast<unsigned short>(frame.size()))!=0,"publish bounded reply");
    if(beginRead) {
        IicEvent(I2C_SLAVE_EVENT_TX_REQUEST,0);
        Check(txSize==113 && txPointer[0]==0xA5 && std::equal(frame.begin(),frame.end(),txPointer+1),"111-byte reply plus two driver look-ahead bytes");
    }
    Check(!Ra6m3BusReplyComplete(),"preload never establishes TX completion");
    Check(!Ra6m3BusIdle(),"unread or incomplete I2C reply defers terminal reset");
}
#endif
}
extern "C" unsigned long get_tick(void) { return tick; }
extern "C" uint32_t R_FSP_SystemClockHzGet(unsigned) { return 120000000; }
extern "C" unsigned long Ra6m3BoardIrqSave(void) { auto old=TestPrimask;TestPrimask=1;return old; }
extern "C" void Ra6m3BoardIrqRestore(unsigned long saved) { TestPrimask=saved; }
extern "C" void TestNop(void) { ++polls;++tick;if(txAtPoll && polls==txAtPoll) UartEvent(UART_EVENT_TX_COMPLETE); }
extern "C" fsp_err_t R_SCI_UART_Open(uart_ctrl_t*,const uart_cfg_t*) { return FSP_SUCCESS; }
extern "C" fsp_err_t R_SCI_UART_Close(uart_ctrl_t*) { return FSP_SUCCESS; }
extern "C" fsp_err_t R_SCI_UART_Write(uart_ctrl_t*,const uint8_t* bytes,uint32_t count) {
    ++writes;txPointer=bytes;txSize=count;polls=0;UartEvent(UART_EVENT_TX_DATA_EMPTY);return rejectWrite?1:FSP_SUCCESS;
}
extern "C" fsp_err_t R_SCI_UART_Abort(uart_ctrl_t*,unsigned) { ++aborts;return FSP_SUCCESS; }
extern "C" fsp_err_t R_IIC_SLAVE_Open(i2c_slave_ctrl_t*,const i2c_slave_cfg_t*) { return FSP_SUCCESS; }
extern "C" fsp_err_t R_IIC_SLAVE_Close(i2c_slave_ctrl_t*) { return FSP_SUCCESS; }
extern "C" fsp_err_t R_IIC_SLAVE_Read(i2c_slave_ctrl_t*,uint8_t* bytes,uint32_t count) {
    rxPointer=bytes;rxCapacity=count;return FSP_SUCCESS;
}
extern "C" fsp_err_t R_IIC_SLAVE_Write(i2c_slave_ctrl_t*,const uint8_t* bytes,uint32_t count) {
    txPointer=bytes;txSize=count;return FSP_SUCCESS;
}
extern "C" void __real_iic_slave_eri_isr(void) {
#if defined(ISP_I2C)
    // Model FSP's documented ordering: ICSR2 is cleared before the callback.
    TestIic.ICSR2=0;
    uint32_t count=iicCount;
    if(iicEvent==I2C_SLAVE_EVENT_TX_COMPLETE) {
        // FSP6.7 iic_err_slave counts loaded DRT bytes and subtracts one only
        // when total > loaded. The hardware may prefetch one byte past NACK.
        const auto loaded=(std::min)(iicCount+1,txSize);
        count=loaded;
        if(txSize>loaded) --count;
    }
    i2c_slave_callback_args_t args{iicEvent,count};ra6m3_i2c_data_callback(&args);
#endif
}
int main() {
#if !defined(ISP_I2C)
    TestBaud.brr=100;
    Check(!Ra6m3BusInit(),"generated register mismatch rejected before UART Open");
    TestBaud.brr=64;
#endif
    Check(Ra6m3BusInit()!=0,"actual adapter initialization");
    Check(Ra6m3BusIdle()!=0,"newly initialized bus is idle");
#if defined(ISP_I2C)
    const auto stopNack=R_IIC0_ICSR2_STOP_Msk|R_IIC0_ICSR2_NACKF_Msk;
    const auto request=Frame();
    IicEvent(I2C_SLAVE_EVENT_RX_REQUEST,0);
    std::copy(request.begin(),request.end(),rxPointer);
    IicEvent(I2C_SLAVE_EVENT_RX_COMPLETE,static_cast<uint32_t>(request.size()),R_IIC0_ICSR2_RDRF_Msk);
    uint8_t rejected=0;
    Check(!Ra6m3BusGet(&rejected) && Ra6m3BusReplyAbandoned(),"RDRF is not a STOP-delimited request");
    PrepareReply();IicEvent(I2C_SLAVE_EVENT_TX_COMPLETE,10,stopNack);
    Check(!Ra6m3BusReplyComplete() && Ra6m3BusReplyAbandoned(),"short read cannot authorize reset");
    PrepareReply();IicEvent(I2C_SLAVE_EVENT_TX_COMPLETE,110,stopNack);
    Check(!Ra6m3BusReplyComplete() && Ra6m3BusReplyAbandoned(),"prefetched111th byte cannot confirm a110-byte physical read");
    PrepareReply();IicEvent(I2C_SLAVE_EVENT_TX_COMPLETE,111,R_IIC0_ICSR2_NACKF_Msk|R_IIC0_ICSR2_START_Msk);
    Check(!Ra6m3BusReplyComplete() && Ra6m3BusReplyAbandoned(),"restart cannot replace STOP");
    PrepareReply();IicEvent(I2C_SLAVE_EVENT_TX_COMPLETE,111,R_IIC0_ICSR2_STOP_Msk);
    Check(!Ra6m3BusReplyComplete() && Ra6m3BusReplyAbandoned(),"STOP without master NACK is unconfirmed");
    PrepareReply();IicEvent(I2C_SLAVE_EVENT_TX_COMPLETE,111,stopNack);
    Check(Ra6m3BusReplyComplete()!=0,"full111-byte NACK/STOP confirms reply despite cleared FSP register");
    PrepareReply();IicEvent(I2C_SLAVE_EVENT_ABORTED,0);
    Check(Ra6m3BusReplyAbandoned()!=0,"aborted transfer cancels ownership");
    PrepareReply(false);tick+=2001;Ra6m3BusPoll();
    Check(!Ra6m3BusReplyComplete() && Ra6m3BusReplyAbandoned(),"unread reply expiry cancels ownership");
    const auto frame=Frame();IicEvent(I2C_SLAVE_EVENT_RX_REQUEST,0);
    std::copy(frame.begin(),frame.end(),rxPointer);IicEvent(I2C_SLAVE_EVENT_RX_COMPLETE,14,R_IIC0_ICSR2_STOP_Msk);
    IicEvent(I2C_SLAVE_EVENT_TX_REQUEST,0);Check(txPointer[0]==0,"in-flight request exposes BUSY snapshot");
    uint8_t byte=0;while(Ra6m3BusGet(&byte)) {}
    Check(Ra6m3BusSend(frame.data(),14)!=0,"foreground publishes while BUSY read is still active");
    IicEvent(I2C_SLAVE_EVENT_TX_COMPLETE,111,stopNack);
    Check(!Ra6m3BusReplyComplete(),"BUSY read cannot consume newly published reply");
    IicEvent(I2C_SLAVE_EVENT_TX_REQUEST,0);Check(txPointer[0]==0xA5,"published reply remains available");
    IicEvent(I2C_SLAVE_EVENT_TX_COMPLETE,111,stopNack);Check(Ra6m3BusReplyComplete()!=0,"subsequent complete READY read confirms reply");
    Ra6m3BusPoll();Check(Ra6m3BusIdle()!=0,"completed I2C reply releases console reset gate");
#else
    for(unsigned at=0;at!=1024;++at) UartEvent(UART_EVENT_RX_CHAR,at);
    Check(!Ra6m3BusIdle(),"unconsumed UART bytes defer terminal reset");
    std::vector<uint8_t> diagnostics(24);Ra6m3BusDiagnostics(diagnostics.data());
    firmware_upgrade::isp::UartDiagnostics parsed;std::wstring error;
    Check(firmware_upgrade::isp::ParseDiagnostics(diagnostics,&parsed,&error),"production PC parses actual adapter diagnostic format");
    Check(parsed.rx_drops==1 && parsed.rx_peak==1023 && parsed.rx_pending==1023,"bounded ring drops newest");
    for(unsigned at=0;at!=1023;++at) { uint8_t byte=0;Check(Ra6m3BusGet(&byte) && byte==static_cast<uint8_t>(at),"ring ordering"); }
    uint8_t byte=0;Check(!Ra6m3BusGet(&byte),"empty ring");
    Check(Ra6m3BusIdle()!=0,"drained UART ring releases console reset gate");
    UartEvent(UART_EVENT_ERR_FRAMING);Ra6m3BusDiagnostics(diagnostics.data());
    Check(IspRead32(diagnostics.data()+4)==1,"error snapshot counts framing event");
    const auto frame=Frame();TestIpsr=1;
    Check(!Ra6m3BusSend(frame.data(),static_cast<unsigned short>(frame.size())) && writes==0,"no TX wait in ISR");TestIpsr=0;
    TestPrimask=1;Check(!Ra6m3BusSend(frame.data(),static_cast<unsigned short>(frame.size())) && writes==0,"no TX wait with IRQ masked");TestPrimask=0;
    Check(Ra6m3BusSend(frame.data(),static_cast<unsigned short>(frame.size())) && polls==3,"TX_DATA_EMPTY alone is insufficient");
    Check(txPointer!=frame.data() && std::equal(frame.begin(),frame.end(),txPointer),"static TX storage owns complete frame");
    txAtPoll=0;Check(!Ra6m3BusSend(frame.data(),static_cast<unsigned short>(frame.size())) && aborts==1,"finite TX-complete wait");
    Check(!Ra6m3BusIdle(),"uncertain UART completion cannot authorize terminal reset");
    const auto before=writes;auto altered=frame;altered[0]^=1;
    Check(!Ra6m3BusSend(altered.data(),static_cast<unsigned short>(altered.size())) && writes==before && txPointer[0]==frame[0],"unknown TX preserves storage and forbids automatic retry");
    Ra6m3BusDiagnostics(diagnostics.data());Check(IspRead32(diagnostics.data()+12)==1,"TX timeout evidence");
#endif
    std::printf("PASS actual RA6M3 bus adapter checks=%u; FSP register/IRQ/physical completion are explicit models\n",checks);
    return 0;
}
