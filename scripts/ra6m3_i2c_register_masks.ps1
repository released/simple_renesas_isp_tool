function Get-Ra6m3I2cRegisterMasks {
    param([Parameter(Mandatory=$true)][string]$DeviceRoot)
    $project=Join-Path $DeviceRoot 'Sample_Project_RA6M3_I2C_Slave_Transfer'
    $header=Join-Path $project 'ra/fsp/src/bsp/cmsis/Device/RENESAS/Include/R7FA6M3AH.h'
    $source=[IO.File]::ReadAllText($header)
    $lines=@('/* Selected FSP CMSIS register definitions; generated test input. */')
    foreach($field in @('STOP','NACKF','START','RDRF')) {
        $name='R_IIC0_ICSR2_'+$field+'_Msk'
        $match=[regex]::Match($source,'(?m)^\s*#define\s+'+$name+'\s+(\(0x[0-9A-Fa-f]+UL\))')
        if(!$match.Success){throw ('Missing actual CMSIS mask: '+$name)}
        $lines+=('#define '+$name+' '+$match.Groups[1].Value)
    }
    return ($lines -join "`n")+"`n"
}
