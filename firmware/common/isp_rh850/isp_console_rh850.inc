/* Foreground diagnostic UART0 only; UART1/RIIC1 retain binary ISP ownership.
 * All generated UART0 IRQs remain masked. Poll and acknowledge their requests.
 */
unsigned char IspConsoleReceive(unsigned char *value)
{
    unsigned char error;
    if (!INTC2.ICRLIN30UR1.BIT.RFRLIN30UR1 &&
        !INTC2.ICRLIN30UR2.BIT.RFRLIN30UR2)
    {
        return 0U;
    }
    error = (unsigned char)(RLN30.LEST & _UART_CLEAR_ERROR_FLAG);
    *value = (unsigned char)RLN30.LURDR.UINT16;
    RLN30.LEST &= (unsigned char)~_UART_CLEAR_ERROR_FLAG;
    INTC2.ICRLIN30UR1.BIT.RFRLIN30UR1 = 0U;
    INTC2.ICRLIN30UR2.BIT.RFRLIN30UR2 = 0U;
    return (unsigned char)!error;
}
unsigned char IspConsoleTxIdle(void)
{
    return (unsigned char)!(RLN30.LST & _UART_TRANSMISSION_OPERATED);
}
unsigned char IspConsoleTransmit(unsigned char value)
{
    if (!IspConsoleTxIdle())
    {
        return 0U;
    }
    return (unsigned char)(SendChar(value) >= 0);
}
unsigned char IspConsoleBusIdle(void)
{
#if defined(ISP_I2C)
    return (unsigned char)!(RIIC1.CR2.UINT32 & 0x80UL);
#else
    unsigned char snapshot[24];
    IspBusDiagnostics(snapshot);
    return (unsigned char)(!IspRead32(snapshot + 20U) &&
                           !(RLN31.LST & (_UART_TRANSMISSION_OPERATED |
                                          _UART_RECEPTION_OPERATED)) &&
                           !INTC2.ICRLIN31UR1.BIT.RFRLIN31UR1);
#endif
}
unsigned char IspConsoleReplyComplete(void)
{
    return IspBusReplyComplete();
}
unsigned short IspConsoleTick(void)
{
    return IspTick();
}
unsigned char IspConsoleReplyAbandoned(void)
{
#if defined(ISP_I2C)
    return IspBusReplyIdle();
#else
    return 0U;
#endif
}
void IspConsoleReset(void)
{
    Device_RequestReset(0UL);
}
