param([Parameter(Mandatory=$true)][string]$DeviceRoot,[switch]$CheckOnly,
      [string[]]$Project=@(),[switch]$RequireAll)
$ErrorActionPreference='Stop'
$tool=Split-Path -Parent $PSScriptRoot
$DeviceRoot=(Resolve-Path -LiteralPath $DeviceRoot).Path
if(!(Test-Path -LiteralPath $DeviceRoot -PathType Container)){throw 'DeviceRoot must be a directory.'}
$targets=@()
foreach($mcu in @('F13','F24','G16','G22')){
    foreach($bus in @('UART','I2C','Xmodem')){
        $targets+=@{Name=('RL78_'+$mcu+'_ISP_Boot_loader_'+$bus+'_app');RH=$false}
        $targets+=@{Name=('RL78_'+$mcu+'_'+$(if($bus -eq 'I2C'){'I2C_Slave'}else{$bus})+'_Transfer');RH=$false}
    }
}
foreach($bus in @('UART','I2C','Xmodem')){
    $targets+=@{Name=('Sample_Project_RH850_S1_ISP_Boot_loader_'+$bus+'_app');RH=$true}
    $targets+=@{Name=('Sample_Project_RH850_S1_'+$(if($bus -eq 'I2C'){'I2C_Slave'}else{$bus})+'_Transfer');RH=$true}
}
$canNames=@('RL78_F13_CAN_Transfer','RL78_F13_Boot_loader_CAN_app',
    'RL78_F24_CAN_Transfer','RL78_F24_Boot_loader_CAN_app',
    'RL78_F24_CAN_FD_Transfer','RL78_F24_Boot_loader_CAN_FD_app',
    'Sample_Project_RH850_S1_CAN_Transfer','Sample_Project_RH850_S1_Boot_loader_CAN_app',
    'Sample_Project_RH850_S1_CAN_FD_Transfer','Sample_Project_RH850_S1_Boot_loader_CAN_FD_app')
$catalog=@($targets|ForEach-Object {$_.Name})+$canNames
foreach($name in $Project){if($name -notin $catalog){throw ('Unknown console project: '+$name)}}
$selected=@(if($Project.Count){$Project|Select-Object -Unique}else{$catalog})
$missing=@($selected|Where-Object {!(Test-Path -LiteralPath (Join-Path $DeviceRoot $_) -PathType Container)})
if($missing.Count -and ($RequireAll -or $Project.Count)){
    throw ('Missing required console projects: '+($missing -join ', '))
}
$present=@($selected|Where-Object {$_ -notin $missing})
if(!$present.Count){throw 'No console projects were checked. Verify DeviceRoot or the selected project scope.'}
foreach($target in $targets){
    if($target.Name -notin $present){continue}
    $project=Join-Path $DeviceRoot $target.Name
    $files=@{
        'isp_console.h'='isp_device';'isp_console.inc'='isp_device'
    }
    if($target.RH){$files['isp_console_rh850.inc']='isp_rh850'}
    else{$files['isp_console_rl78.inc']='isp_device'}
    foreach($name in $files.Keys){
        $source=Join-Path $tool ('firmware\common\'+$files[$name]+'\'+$name)
        $destination=Join-Path $project ('hal\device\'+$name)
        if(!(Test-Path -LiteralPath (Split-Path -Parent $destination))){throw 'Missing existing HAL.'}
        if((Test-Path -LiteralPath $destination) -and
            [IO.File]::ReadAllText($source).Replace("`r`n","`n") -ceq
            [IO.File]::ReadAllText($destination).Replace("`r`n","`n")){continue}
        if($CheckOnly){throw ('Console mirror drift: '+$destination)}
        Copy-Item -LiteralPath $source -Destination $destination
    }
    # API synchronization never overwrites project-owned orchestration.
    $workflow=[IO.File]::ReadAllText((Join-Path $project 'custom_func.c'))
    foreach($required in @('IspConsoleInit();','IspConsoleTrace(&g_request);',
                          'IspConsoleTrace(&g_reply);','IspConsolePoll(',
                          '#include "isp_console.inc"')){
        if(!$workflow.Contains($required)){throw ('Missing console workflow in '+$target.Name+': '+$required)}
    }
    if($target.Name -like 'RL78_G16_*' -and !$workflow.Contains('IspConsoleYield()')){
        throw ('Missing bounded borrowed-buffer service: '+$target.Name)
    }
}
foreach($name in $canNames){
    if($name -notin $present){continue}
    $project=Join-Path $DeviceRoot $name
    $source=Join-Path $tool 'firmware\common\uart0_reset_console.inc'
    $destination=Join-Path $project 'hal\device\uart0_reset_console.inc'
    if(!(Test-Path -LiteralPath $destination) -or
        [IO.File]::ReadAllText($source).Replace("`r`n","`n") -cne
        [IO.File]::ReadAllText($destination).Replace("`r`n","`n")){
        if($CheckOnly){throw ('CAN console mirror drift: '+$destination)}
        Copy-Item -LiteralPath $source -Destination $destination
    }
    $workflow=[IO.File]::ReadAllText((Join-Path $project 'custom_func.c'))
    if(!$workflow.Contains('    Uart0ResetPoll();')){throw ('Missing foreground CAN console: '+$name)}
}
Write-Host ('PASS console mirrors: checked={0}, expected={1}, skipped={2}' -f $present.Count,$selected.Count,$missing.Count)
if($missing.Count){Write-Host ('Skipped absent projects: '+($missing -join ', '))}
[pscustomobject]@{Expected=$selected.Count;Checked=$present.Count;Skipped=$missing.Count;Projects=$present;Missing=$missing}
