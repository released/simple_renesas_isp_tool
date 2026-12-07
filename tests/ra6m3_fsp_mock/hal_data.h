#ifndef RA6M3_TEST_HAL_DATA_H
#define RA6M3_TEST_HAL_DATA_H
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif
typedef enum {
    UART_EVENT_RX_CHAR, UART_EVENT_TX_COMPLETE, UART_EVENT_TX_DATA_EMPTY,
    UART_EVENT_ERR_PARITY, UART_EVENT_ERR_FRAMING, UART_EVENT_ERR_OVERFLOW, UART_EVENT_BREAK_DETECT
} uart_event_t;
typedef struct { uart_event_t event; uint32_t data; } uart_callback_args_t;
typedef struct { unsigned abcse, abcs, bgdm, brme; } TestBaudBits;
typedef struct { TestBaudBits semr_baudrate_bits_b; unsigned cks,brr,mddr; } baud_setting_t;
typedef struct { unsigned clock; const baud_setting_t* p_baud_setting; } sci_uart_extended_cfg_t;
typedef struct { unsigned channel, data_bits, parity, stop_bits; int rxi_irq, tei_irq;
    void (*p_callback)(uart_callback_args_t*); const void* p_extend; int txi_irq; } uart_cfg_t;
typedef struct { unsigned dummy; } uart_ctrl_t;
typedef enum {
    I2C_SLAVE_EVENT_RX_REQUEST, I2C_SLAVE_EVENT_RX_COMPLETE, I2C_SLAVE_EVENT_TX_REQUEST,
    I2C_SLAVE_EVENT_TX_COMPLETE, I2C_SLAVE_EVENT_ABORTED, I2C_SLAVE_EVENT_RX_MORE_REQUEST,
    I2C_SLAVE_EVENT_TX_MORE_REQUEST
} i2c_slave_event_t;
typedef struct { i2c_slave_event_t event; uint32_t bytes; } i2c_slave_callback_args_t;
typedef struct { unsigned channel, slave, addr_mode; void (*p_callback)(i2c_slave_callback_args_t*); } i2c_slave_cfg_t;
typedef struct { unsigned dummy; } i2c_slave_ctrl_t;
typedef struct { volatile uint8_t ICSR2; } TestIicRegister;
typedef int fsp_err_t;
#define FSP_SUCCESS 0
#define UART_DATA_BITS_8 8U
#define UART_PARITY_OFF 0U
#define UART_STOP_BITS_1 1U
#define UART_DIR_TX 1U
#define SCI_UART_CLOCK_INT 0U
#define BSP_FEATURE_SCI_CLOCK 0U
#define I2C_SLAVE_ADDR_MODE_7BIT 0U
extern const uart_cfg_t g_uart_data_cfg;
extern uart_ctrl_t g_uart_data_ctrl;
extern const i2c_slave_cfg_t g_i2c_data_cfg;
extern i2c_slave_ctrl_t g_i2c_data_ctrl;
extern TestIicRegister TestIic;
#define R_IIC2 (&TestIic)
extern unsigned long TestIpsr, TestPrimask;
#define __get_IPSR() TestIpsr
#define __get_PRIMASK() TestPrimask
#define __DMB() ((void)0)
#define __DSB() ((void)0)
#define __ISB() ((void)0)
#define __disable_irq() (TestPrimask=1)
#define __set_PRIMASK(value) (TestPrimask=(value))
typedef enum { TIMER_EVENT_CYCLE_END } timer_event_t;
typedef struct { timer_event_t event; } timer_callback_args_t;
typedef struct { unsigned channel,mode; void (*p_callback)(timer_callback_args_t*); int cycle_end_irq; } timer_cfg_t;
typedef struct { unsigned dummy; } timer_ctrl_t;
typedef struct { unsigned long clock_frequency,period_counts; } timer_info_t;
typedef struct { unsigned dummy; } ioport_ctrl_t;
#define TIMER_MODE_PERIODIC 0U
#define BSP_IO_PORT_04_PIN_03 403U
#define BSP_IO_LEVEL_LOW 0U
#define BSP_IO_LEVEL_HIGH 1U
extern const uart_cfg_t g_uart_log_cfg;
extern uart_ctrl_t g_uart_log_ctrl;
extern const timer_cfg_t g_timer_tick_cfg;
extern timer_ctrl_t g_timer_tick_ctrl;
extern ioport_ctrl_t g_ioport_ctrl;
fsp_err_t R_GPT_Open(timer_ctrl_t*,const timer_cfg_t*);
fsp_err_t R_GPT_Close(timer_ctrl_t*);
fsp_err_t R_GPT_Start(timer_ctrl_t*);
fsp_err_t R_GPT_InfoGet(timer_ctrl_t*,timer_info_t*);
fsp_err_t R_IOPORT_PinWrite(ioport_ctrl_t*,unsigned,unsigned);
void TestSystemReset(void);
#define NVIC_SystemReset() TestSystemReset()
void TestNop(void);
uint32_t R_FSP_SystemClockHzGet(unsigned);
#define __NOP() TestNop()
fsp_err_t R_SCI_UART_Open(uart_ctrl_t*,const uart_cfg_t*);
fsp_err_t R_SCI_UART_Close(uart_ctrl_t*);
fsp_err_t R_SCI_UART_Write(uart_ctrl_t*,const uint8_t*,uint32_t);
fsp_err_t R_SCI_UART_Abort(uart_ctrl_t*,unsigned);
fsp_err_t R_IIC_SLAVE_Open(i2c_slave_ctrl_t*,const i2c_slave_cfg_t*);
fsp_err_t R_IIC_SLAVE_Close(i2c_slave_ctrl_t*);
fsp_err_t R_IIC_SLAVE_Read(i2c_slave_ctrl_t*,uint8_t*,uint32_t);
fsp_err_t R_IIC_SLAVE_Write(i2c_slave_ctrl_t*,const uint8_t*,uint32_t);
#ifdef __cplusplus
}
#endif
#endif
