// Actual MFC frame and worker event path. Synthetic state only; no COM opens.
#include <afxwin.h>
#include <afxcmn.h>
#include <atlimage.h>
#include <iostream>
#include <algorithm>
#include <iterator>
#include <filesystem>
#include <fstream>
#include "../src/main_frame.h"

CWinApp test_app;
// Model only the bridge wire endpoint. Host Link framing, UART staging/client,
// cleanup/configuration invalidation and worker reconciliation are production.
class EnterHostWire final : public firmware_upgrade::host_link::Transport {
public:
    firmware_upgrade::isp::Exchange device;
    std::function<void()> on_abort;
    unsigned configurations=0U,aborts=0U;
    unsigned stats_reads=0U;
    bool drop_stats=false,short_stats=false;
    std::vector<std::uint32_t> counters={0U,0U,0U,0U,0U,0U};
    bool reject_restore=false,reject_abort=false;
    bool IsOpen() const override {return true;}
    bool WriteAll(const std::uint8_t* bytes,std::size_t count,std::uint32_t,std::wstring*) override {
        using namespace firmware_upgrade;
        host_link::Frame request;
        if(host_link::DecodeFrame(bytes,count,&request)!=host_link::DecodeResult::Ok)return false;
        auto response=request;response.type=host_link::FrameType::Response;response.payload.clear();
        const auto command=static_cast<host_link::Command>(request.command);
        auto& data=response.payload;
        if(command==host_link::Command::GetHostInfo) {
            data.resize(16U);data[0]=1U;data[1]=1U;data[2]=1U;data[3]=8U;data[4]=1U;data[5]=data[6]=2U;
            IspWrite32(data.data()+8U,20261023U);IspWrite32(data.data()+12U,0x4100U);
        } else if(command==host_link::Command::GetCapabilities) {
            data.resize(24U);IspWrite32(data.data(),0x4100U);
            data[4]=128U;data[7]=1U;IspWrite32(data.data()+20U,1000U);
        } else if(command==host_link::Command::SetUartConfig||command==host_link::Command::SetI2cConfig) {
            if(reject_restore&&configurations)response.status=host_link::Status::BadArgument;
            else data=request.payload;
            ++configurations;
        } else if(command==host_link::Command::GetUartStats) {
            ++stats_reads;
            if(drop_stats){pending.clear();return true;}
            data.resize(24U);
            for(std::size_t at=0U;at<counters.size();++at)IspWrite32(data.data()+at*4U,counters[at]);
            if(short_stats)data.pop_back();
        } else if(command==host_link::Command::UartTransaction||command==host_link::Command::I2cTransaction) {
            if(request.payload.empty())return false;
            const auto& p=request.payload;
            if(p[0]==0U)staged.clear();
            else if(p[0]==1U)staged.insert(staged.end(),p.begin()+3U,p.end());
            else if(p[0]==2U) {
                std::wstring error;
                if(!device||!device(staged,1000U,&reply,&error))response.status=host_link::Status::InternalError;
                else {
                    data.push_back(static_cast<std::uint8_t>(reply.size()));
                    data.push_back(static_cast<std::uint8_t>(reply.size()>>8U));
                }
            } else if(p[0]==3U&&p.size()==4U) {
                const auto at=static_cast<std::size_t>(p[1])|(static_cast<std::size_t>(p[2])<<8U);
                if(at>reply.size()||p[3]>reply.size()-at)return false;
                data={p[1],p[2]};data.insert(data.end(),reply.begin()+at,reply.begin()+at+p[3]);
            } else if(p[0]==4U) {
                ++aborts;staged.clear();reply.clear();
                if(reject_abort)response.status=host_link::Status::InternalError;
                if(on_abort)on_abort();
            } else if(p[0]!=5U)return false;
        } else return false;
        return host_link::EncodeFrame(response,&pending);
    }
    bool ReadSome(std::vector<std::uint8_t>* bytes,std::size_t,std::uint32_t,std::wstring* error) override {
        if(pending.empty()){*error=L"Read timeout.";return false;}
        *bytes=std::move(pending);return true;
    }
private:
    std::vector<std::uint8_t> pending,staged,reply;
};
struct WorkerResponsivenessFixture {
    static int Run(int argc,wchar_t** argv) {
        using namespace firmware_upgrade;
        if(!AfxWinInit(GetModuleHandleW(nullptr),nullptr,GetCommandLineW(),SW_HIDE)||!AfxInitRichEdit2())return 2;
        int failures=0;
        const auto check=[&](bool okay,const char* reason){if(!okay){++failures;std::cerr<<"FAIL "<<reason<<'\n';}};
        auto* frame=new CMainFrame();
        if(!frame->Create(nullptr,L"Offline ISP outcome verification - no COM",WS_OVERLAPPEDWINDOW,CRect(0,0,1366,768)))return 3;
        test_app.m_pMainWnd=frame;
        frame->worker_session_.StopAndJoin();
        while(frame->worker_session_.HasPendingEvents())frame->worker_session_.DrainEvents();
        auto& worker=frame->worker_session_;
        worker.stopping_=false;worker.cancel_requested_=false;
        unsigned infos=0U;bool fail_final=true,fail_echo=false;
        worker.state_.isp_contract=2U;worker.state_.uart_configuration.baud=100000U;
        worker.isp_client_.SetBusConfiguration(2U,worker.state_.uart_configuration);
        worker.isp_client_.SetExchange([&](const std::vector<std::uint8_t>& bytes,std::uint32_t,
            std::vector<std::uint8_t>* reply,std::wstring* error) {
            IspPacket request={},response={};
            if(!IspDecode(bytes.data(),static_cast<unsigned short>(bytes.size()),&request))return false;
            response=request;response.response=1U;
            if(request.command==ISP_CMD_INFO) {
                if(++infos==2U&&fail_final){*error=L"Injected final INFO failure.";return false;}
                response.length=88U;std::fill(std::begin(response.data),std::end(response.data),std::uint8_t{0U});
                response.data[0]=2U;response.data[1]=ISP_MODE_TRANSFER;response.data[2]=IP_I2C;response.data[3]=64U;
                response.data[4]=0x4BU;response.data[5]=0xF2U;response.data[54]=0x10U;
                IspWrite32(response.data+36U,100000U);
                const char part[]="R7F124FPJ5xFB",family[]="RL78/F24";
                std::copy(std::begin(part),std::end(part),response.data+56U);
                std::copy(std::begin(family),std::end(family),response.data+72U);
            } else if(request.command==ISP_CMD_STATS) {
                response.length=16U;std::fill_n(response.data,16U,std::uint8_t{0U});
            } else if(request.command==ISP_CMD_ECHO&&fail_echo)response.data[0]^=1U;
            unsigned char wire[ISP_FRAME_MAX]={};const auto count=IspEncode(&response,wire);
            reply->assign(wire,wire+count);return true;
        });
        std::wstring transfer_error;
        check(!worker.ProcessIspTransferTest(2U,&transfer_error)&&infos==2U,"actual worker fails when final INFO fails after data checks");
        std::wstring stages;
        for(const auto& event:worker.DrainEvents())stages+=event.text+L"\n";
        check(stages.find(L"PING/ECHO/counters passed")!=std::wstring::npos&&
            stages.find(L"final live INFO refresh failed")!=std::wstring::npos&&
            stages.find(L"final live INFO refresh passed")==std::wstring::npos,"worker reports accurate separate sub-results");
        infos=0U;fail_final=false;
        check(worker.ProcessIspTransferTest(2U,&transfer_error)&&infos==2U,"actual worker confirms final INFO on success");
        worker.DrainEvents();infos=0U;fail_echo=true;
        check(!worker.ProcessIspTransferTest(2U,&transfer_error)&&infos==1U&&
            transfer_error.find(L"I2C device Transfer")!=std::wstring::npos,"data failure stops before refresh and preserves I2C identity");
        worker.DrainEvents();
        check(argc==2,"supply the current RH850 Xmodem App BIN");
        if(argc!=2)return 4;
        std::ifstream input(std::filesystem::path(argv[1]),std::ios::binary);
        std::vector<std::uint8_t> image((std::istreambuf_iterator<char>(input)),{});
        firmware_update::ImageInfo image_info;std::wstring image_error;
        if(!firmware_update::ValidateImage(firmware_update::Profile::XmodemUpgrade,image,&image_info,&image_error))return 5;
        EnterHostWire host_wire;
        worker.host_link_client_.SetTransport(&host_wire);
        host_link::HostInfo host_info;host_link::Capabilities host_capabilities;
        check(worker.host_link_client_.Probe(0x101U,&host_info,&host_capabilities,&image_error),"production Host Link probe for cleanup/configuration");
        worker.state_.uart_ports={{bridge::Bus::Uart,0U,1U,1U,512U,512U,L"UART1"}};
        for(unsigned scenario=0U;scenario<12U;++scenario) {
            unsigned enters=0U,probes=0U,metadata_pages=0U;
            bool boot=false;
            worker.cancel_requested_=false;worker.state_.uart_valid=false;
            worker.state_.isp_contract=3U;worker.state_.uart_configuration={};
            worker.isp_client_.SetBusConfiguration(3U,worker.state_.uart_configuration);
            isp::Exchange device_exchange=[&](const std::vector<std::uint8_t>& bytes,std::uint32_t,
                std::vector<std::uint8_t>* reply,std::wstring* error) {
                IspPacket request={},response={};
                if(!IspDecode(bytes.data(),static_cast<unsigned short>(bytes.size()),&request))return false;
                response=request;response.response=1U;
                auto metadata=std::vector<std::uint8_t>(image.begin()+256U,image.begin()+512U);
                if(enters&&scenario==4U)IspWrite32(metadata.data()+12U,image_info.target_id+1U);
                if(enters&&scenario==5U)IspWrite32(metadata.data()+16U,image_info.version+1U);
                if(request.command==ISP_CMD_ENTER) {
                    ++enters;
                    if(scenario==3U)response.status=ISP_BAD_STATE;
                    else {
                        boot=scenario!=6U&&scenario!=10U;
                        if(scenario==8U)worker.cancel_requested_=true;
                        if(scenario==9U) {response.length=1U;response.data[0]=0U;}
                        if(scenario!=0U&&scenario!=9U) {*error=L"Host returned INTERNAL_ERROR for command 0x61.";return false;}
                    }
                } else if(request.command==ISP_CMD_INFO) {
                    if(enters) {
                        ++probes;
                        if(scenario==2U&&probes==1U){*error=L"Injected initial INFO timeout.";return false;}
                        if(scenario==6U)worker.cancel_requested_=true;
                        if(scenario==11U){*error=L"Injected absent device.";worker.cancel_requested_=true;return false;}
                    }
                    response.length=88U;std::fill_n(response.data,88U,std::uint8_t{0U});
                    response.data[0]=3U;response.data[1]=boot?ISP_MODE_BOOT:ISP_MODE_APP;
                    response.data[2]=IP_UART;response.data[3]=64U;response.data[6]=1U;
                    response.data[4]=metadata[12];response.data[5]=metadata[13];
                    for(const auto offsets:{std::pair{8U,28U},{12U,32U},{16U,36U},{20U,40U},{24U,44U}})
                        IspWrite32(response.data+offsets.first,IspRead32(metadata.data()+offsets.second));
                    IspWrite32(response.data+28U,image_info.policy.minimum_boot_version);
                    IspWrite32(response.data+32U,20261127U);
                    IspWrite32(response.data+36U,image_info.policy.device_uart_baud);
                    IspWrite32(response.data+40U,IspRead32(metadata.data()+16U));
                    IspWrite32(response.data+44U,image_info.build);
                    IspWrite32(response.data+48U,image_info.image_size);
                    response.data[52]=static_cast<unsigned char>(image_info.policy.version_control);
                    response.data[53]=boot?0U:1U;response.data[54]=boot?0x0FU:0x3CU;
                    std::copy_n(metadata.data()+64U,28U,response.data+56U);
                    IspWrite32(response.data+84U,image_info.policy.irq_abi);
                } else if(request.command==ISP_CMD_READ_METADATA) {
                    ++metadata_pages;response.length=64U;
                    const auto offset=static_cast<unsigned>(request.data[0])|
                        (static_cast<unsigned>(request.data[1])<<8U);
                    if(enters&&scenario==7U)metadata[128U]=0U;
                    std::copy_n(metadata.data()+offset,64U,response.data);
                    if(enters&&offset==192U&&(scenario==5U||scenario==7U))worker.cancel_requested_=true;
                } else {
                    check(false,"ENTER reconciliation sends only ENTER/INFO/READ_METADATA");
                    return false;
                }
                unsigned char wire[ISP_FRAME_MAX]={};const auto count=IspEncode(&response,wire);
                reply->assign(wire,wire+count);return true;
            };
            worker.isp_client_.SetExchange(device_exchange);
            if(scenario==8U)worker.cancel_requested_=true;
            std::wstring error;
            const auto started=GetTickCount64();
            const bool result=worker.ProcessIspEnterBoot(&error);
            const bool expected=scenario<=2U;
            check(result==expected,"actual worker accepts only verified Boot and unchanged identity/image");
            check(enters==(scenario==8U?0U:1U),"one ENTER per attempt, none after pre-send cancel");
            check(worker.state_.uart_valid==expected,"failure clears cached update permission");
            if(expected)check(worker.state_.uart_target.mode==ISP_MODE_BOOT&&metadata_pages>=8U&&error.empty(),
                "success requires Boot INFO and full installed metadata");
            if(scenario==2U)check(probes==2U,"read-only INFO retries a transient restart failure");
            if(scenario==3U||scenario==9U)check(probes==0U,"explicit rejection or malformed ACK stops reconciliation");
            if(scenario==4U)check(probes==1U,"changed target stops immediately");
            if(scenario==10U)check(GetTickCount64()-started<14000U&&probes>1U,"unchanged App cannot exceed the bounded Boot confirmation window");
            std::wstring log;
            for(const auto& event:worker.DrainEvents())log+=event.text+L"\n";
            if(scenario==1U||scenario==2U)check(log.find(L"INTERNAL_ERROR for command 0x61")!=std::wstring::npos&&
                log.find(L"ENTER acknowledgement remains unconfirmed")!=std::wstring::npos,"recovered Boot retains the original warning");
            if(scenario==7U)check(error.find(L"metadata")!=std::wstring::npos,"corrupt installed metadata remains a failure");
            if(scenario<=2U) {
                // Repeat through the worker constructor's original exchange,
                // actual Host Link and UART clients, including real resets of
                // configured_ in RecordBusCleanup.
                for(unsigned fault=0U;fault<(scenario==1U?3U:1U);++fault) {
                    ui::WorkerSession linked;
                    EnterHostWire wire;wire.device=device_exchange;
                    wire.reject_restore=fault==1U;wire.reject_abort=fault==2U;
                    linked.host_link_client_.SetTransport(&wire);
                    check(linked.host_link_client_.Probe(0x101U,nullptr,nullptr,&error),"linked Host Link identity");
                    linked.state_.isp_contract=3U;linked.state_.uart_configuration={};
                    linked.state_.uart_ports=worker.state_.uart_ports;
                    linked.isp_client_.SetBusConfiguration(3U,linked.state_.uart_configuration);
                    check(linked.uart_client_.Configure({},linked.state_.uart_ports,&error),"initial real UART configuration");
                    enters=probes=metadata_pages=0U;boot=false;
                    check(linked.ProcessIspEnterBoot(&error)==(fault==0U),"actual Host Link/UART/worker ENTER result");
                    check(enters==1U,"linked path sends ENTER once");
                    if(scenario==0U)check(wire.configurations==1U&&wire.aborts==0U,"normal ACK retains selected configuration");
                    else if(!fault)check(wire.configurations>=2U&&wire.aborts>=1U&&linked.state_.uart_valid&&
                        linked.state_.uart_target.mode==ISP_MODE_BOOT&&probes==(scenario==2U?2U:1U),
                        "lost ACK and transient INFO clean, reconfigure and confirm Boot");
                    if(fault)check(probes==0U&&!linked.state_.uart_valid,"failed abort/configuration cannot issue INFO or enable writes");
                    if(fault==2U)check(linked.state_.uart_cleanup_unconfirmed,"failed cleanup keeps the session locked");
                }
            }
        }
        worker.cancel_requested_=false;
        worker.isp_client_.SetExchange({});
        worker.state_.isp_contract=2U;
        worker.state_.i2c_ports={{bridge::Bus::I2c,0U,1U,3U,512U,512U,L"IICA0"}};
        for(const auto rate:{100000U,400000U}) {
            worker.state_.uart_configuration.baud=rate;
            std::wstring error;
            check(worker.RestoreIspBridge(&error),"I2C restore applies the selected advertised rate");
            i2c_host::Transaction transaction;transaction.transmit={0xFFU};
            std::vector<std::uint8_t> received;
            check(!worker.i2c_client_.Transfer(transaction,&received,&error)&&error.find(L"0x41")!=std::wstring::npos,
                "restored real I2C client passes its configuration gate");
        }
        const auto configured=host_wire.configurations;
        host_wire.on_abort=[&](){worker.cancel_requested_=true;};
        std::wstring canceled_error;
        check(!worker.RestoreIspBridge(&canceled_error)&&host_wire.configurations==configured&&
            canceled_error.find(L"canceled")!=std::wstring::npos,"cancel after cleanup stops before reconfiguration");
        host_wire.on_abort={};worker.cancel_requested_=false;
        worker.state_.isp_contract=3U;
        worker.update_details_.clear();
        const auto outcome_before=worker.update_result_;
        const std::vector<std::uint32_t> baseline={100U,200U,7U,3U,1U,0U};
        host_wire.counters={120U,250U,7U,3U,1U,0U};
        const auto config_before=host_wire.configurations,abort_before=host_wire.aborts;
        worker.PostUartPhaseStats(L"write ACKed",baseline);
        host_wire.counters[2]=8U;
        worker.PostUartPhaseStats(L"EOT ACKed",baseline);
        check(worker.update_details_.find(L"write ACKed]: RX errors=0; RX drops=0")!=std::wstring::npos&&
            worker.update_details_.find(L"EOT ACKed]: RX errors=1; RX drops=0")!=std::wstring::npos,
            "phase counters preserve exact deltas and distinguish the first error interval");
        host_wire.counters[2]=0xFFFFFFFFU;
        worker.PostUartPhaseStats(L"saturated",baseline);
        check(worker.update_details_.find(L"saturated]: RX errors=unavailable")!=std::wstring::npos,"saturation is not a zero delta");
        host_wire.short_stats=true;
        worker.PostUartPhaseStats(L"short reply",baseline);
        check(worker.update_details_.find(L"short reply]: unavailable")!=std::wstring::npos,"malformed stats remain unavailable");
        host_wire.short_stats=false;host_wire.drop_stats=true;
        const auto stats_before=host_wire.stats_reads;const auto queried_at=GetTickCount64();
        worker.PostUartPhaseStats(L"no reply",baseline);
        check(host_wire.stats_reads==stats_before+1U&&GetTickCount64()-queried_at<350U,
            "optional phase stats have one 100ms request and no retries");
        const auto after_timeout=host_wire.stats_reads;
        worker.cancel_requested_=true;
        worker.PostUartPhaseStats(L"canceled",baseline);
        check(host_wire.stats_reads==after_timeout,"canceled diagnostics issue no Host request");
        worker.cancel_requested_=false;host_wire.drop_stats=false;
        check(host_wire.configurations==config_before&&host_wire.aborts==abort_before&&worker.update_result_==outcome_before,
            "phase diagnostics do not configure/reset the device bus or modify the update outcome");
        worker.DrainEvents();
        frame->bus_tabs_.SetCurSel(1);
        frame->i2c_workflow_combo_.SetCurSel(1);
        frame->session_state_={};frame->session_state_.busy=true;frame->worker_command_pending_=true;
        frame->UpdateUi();
        CRect client;frame->GetClientRect(&client);frame->LayoutControls(client.Width(),client.Height());
        CString status,hint;
        frame->operation_status_card_.GetWindowTextW(status);
        frame->firmware_prerequisites_label_.GetWindowTextW(hint);
        check(status.Find(L"I2C device operation")>=0&&status.Find(L"UART device operation")<0,"I2C busy card uses selected transport");
        check(hint.Find(L"I2C connection")>=0&&hint.Find(L"UART1")<0,"I2C busy hint preserves the I2C connection");
        check(ui::WorkerSession::CommandName(ui::WorkerSession::CommandType::UartDiscover,2U)==L"I2C device discovery","worker error context uses I2C discovery");
        frame->ShowWindow(SW_SHOWNOACTIVATE);frame->UpdateWindow();
        CImage picture;picture.Create(client.Width(),client.Height(),32);
        HDC dc=picture.GetDC();frame->PrintWindow(CDC::FromHandle(dc),PW_CLIENTONLY);picture.ReleaseDC();
        check(SUCCEEDED(picture.Save(L"i2c_working.png")),"capture actual I2C working frame");
        frame->ShowWindow(SW_HIDE);
        ui::WorkerEvent terminal;terminal.kind=ui::WorkerEventKind::OperationComplete;
        terminal.text=L"ISP response framing/CRC/sequence/command mismatch. Device command was not repeated.";
        terminal.advice=guidance::Explain(terminal.text,guidance::Transport::I2c);
        terminal.guidance=guidance::Format(terminal.text,L"I2C device discovery",terminal.advice);
        frame->log_edit_.SetWindowTextW(L"");frame->closing_=true;
        frame->session_state_.busy=false;frame->ApplyWorkerEvent(terminal);
        CString log;frame->log_edit_.GetWindowTextW(log);
        check(log.Find(L"Suggested checks [Host / I2C device]")>=0&&log.Find(L"UART1")<0,"UI uses worker-owned advice without reclassification");
        check(frame->last_error_guidance_==terminal.guidance,"dialog/details retain identical worker guidance");
        frame->closing_=false;frame->SendMessageW(WM_CLOSE);
        std::cout<<"PASS worker/Host Link/UART reconciliation, I2C restoration/cancel and phase counter deltas/unavailable/100ms one-shot/cancel/outcome preservation; MFC I2C state/guidance\n";
        return failures?1:0;
    }
};
int wmain(int argc,wchar_t** argv){return WorkerResponsivenessFixture::Run(argc,argv);}
