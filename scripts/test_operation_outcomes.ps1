param([Parameter(Mandatory=$true)][string]$DeviceRoot,
      [ValidateSet('Core','Client','Mailbox','Sync','UI')][string[]]$Area=@('Core','Client','Mailbox','Sync'))
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$hub=Join-Path (Split-Path -Parent $root) '#READ_ME_FIRST#'
. (Join-Path $hub 'scripts\invoke_hub_test.ps1')
. (Join-Path $PSScriptRoot 'device_hal_paths.ps1')
$expected=New-Object 'Collections.Generic.HashSet[string]'
$records=New-Object 'Collections.Generic.List[string]'
$utf8=New-Object Text.UTF8Encoding($false)
function Get-FunctionSource([string]$Text,[string]$Name){
    $match=[regex]::Match($Text,'(?m)^(?:void|unsigned char) '+$Name+'\([^\r\n]*\)\s*\{')
    if(!$match.Success){throw ('Missing actual function '+$Name)}
    $depth=1;$at=$match.Index+$match.Length
    while($at -lt $Text.Length -and $depth){if($Text[$at] -eq '{'){$depth++};if($Text[$at] -eq '}'){$depth--};$at++}
    if($depth){throw 'Unbalanced actual function.'}
    return $Text.Substring($match.Index,$at-$match.Index)
}
$result=Invoke-HubOwnedTest -ProjectRoot $root -Purpose 'accepted operation outcome and recovery repairs' -MaxBytes 64MB -Action {
    param($run)
    function Produce([string]$Name,[string]$Text){
        [void]$expected.Add($Name);$path=Join-Path $run.Work $Name
        [void][IO.Directory]::CreateDirectory((Split-Path -Parent $path))
        [IO.File]::WriteAllText($path,$Text,$utf8)
    }
    function Native([string]$Exe,[string[]]$Arguments){
        [void]$expected.Add('stdout.log');[void]$expected.Add('stderr.log')
        $start=@{FilePath=$Exe;WorkingDirectory=$run.Work;WindowStyle='Hidden';PassThru=$true;
            RedirectStandardOutput=(Join-Path $run.Work 'stdout.log');RedirectStandardError=(Join-Path $run.Work 'stderr.log')}
        if($Arguments.Count){$start.ArgumentList=@($Arguments|ForEach-Object {'"'+$_+'"'}) -join ' '}
        $p=Start-Process @start
        if(!$p.HasExited){Register-HubTestProcess -Run $run -ProcessId $p.Id}
        $handle=$p.Handle;$p.WaitForExit()
        if($p.ExitCode){Get-Content (Join-Path $run.Work 'stdout.log') -Tail 25|Write-Host;Get-Content (Join-Path $run.Work 'stderr.log') -Tail 15|Write-Host;throw ('Native test failed: '+$Exe)}
    }
    if(@($Area|Where-Object {$_ -ne 'Sync'}).Count){
        $vswhere=Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
        $vs=& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
        if(!$vs){throw 'Installed MSVC required.'}
        $lines=& cmd /d /c ('call "'+(Join-Path $vs 'Common7\Tools\VsDevCmd.bat')+'" -no_logo -arch=amd64 >nul && set')
        if($LASTEXITCODE){throw 'MSVC environment failed.'}
        foreach($line in $lines){if($line -match '^([^=]+)=(.*)$'){[Environment]::SetEnvironmentVariable($Matches[1],$Matches[2],'Process')}}
        $cl=(Get-Command cl.exe -CommandType Application|Select-Object -First 1).Source
    }
    $core=Join-Path $root 'src\core';$common=Join-Path $root 'firmware\common\isp_device'
    if('Core' -in $Area){
        foreach($name in @('operation_outcome_tests.obj','operation_outcome_tests.exe')){[void]$expected.Add($name)}
        Native $cl @('/nologo','/std:c++17','/W4','/WX','/EHsc',('/I'+$core),(Join-Path $root 'tests\operation_outcome_tests.cpp'),'/Fe:operation_outcome_tests.exe')
        Native (Join-Path $run.Work 'operation_outcome_tests.exe') @()
        $records.Add('PASS Tool transport guidance, operation names and structured JSON/HTML evidence')
    }
    if('UI' -in $Area){
        $objects=Join-Path $root 'tmp\internal\build\obj\x64\Release'
        $inputs=@(Get-ChildItem -LiteralPath $objects -Filter '*.obj'|Where-Object {$_.Name -notin @('app.obj','main.obj')}|ForEach-Object FullName)
        $resources=@(Get-ChildItem -LiteralPath $objects -Filter '*.res'|ForEach-Object FullName)
        if($inputs.Count -lt 30){throw 'Build the formal Release Tool before its actual-frame test.'}
        foreach($name in @('isp_worker_ui_tests.obj','isp_worker_ui_tests.exe','i2c_working.png','FirmwareUpgradeTool.ini')){[void]$expected.Add($name)}
        Native $cl (@('/nologo','/std:c++17','/W4','/WX','/EHsc','/MT','/DNDEBUG','/D_UNICODE','/DUNICODE','/D_AFX_NO_MFC_CONTROLS_IN_DIALOGS',
            (Join-Path $root 'tests\isp_worker_ui_tests.cpp'))+$inputs+$resources+@('/Fe:isp_worker_ui_tests.exe','/link','/LTCG','/SUBSYSTEM:CONSOLE','setupapi.lib','cfgmgr32.lib','comctl32.lib'))
        Native (Join-Path $run.Work 'isp_worker_ui_tests.exe') @((Join-Path $DeviceRoot 'Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem_app\DefaultBuild\Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem_app_update.bin'))
        $records.Add('PASS actual MFC startup/I2C working state, worker data/final-INFO success/failure paths and identical terminal guidance; no COM opens')
    }
    if('Client' -in $Area){foreach($bus in @('UART','I2C','Xmodem')){
        $project=Join-Path $DeviceRoot ('RL78_F24_ISP_Boot_loader_'+$bus)
        $incs=@(('/I'+$common),('/I'+$core),('/I'+$project),('/I'+(Join-Path $project 'hal\image')))
        $defs=if($bus -eq 'Xmodem'){@('/DISP_XMODEM','/DISP_DEVICE_BOOT','/DISP_TEST_DEVICE_CONTEXT','/DISP_TEST_XMODEM_CONTEXT','/DISP_TEST_XMODEM_DIRECT','/DISP_TEST_FIXED_PROFILE')}else{@()}
        $files=@('isp_protocol.c','isp_device.c','isp_i2c_mailbox.c')
        if($bus -eq 'Xmodem'){$files+='isp_xmodem.c'}
        $sources=@($files|ForEach-Object {Join-Path $common $_})
        $sources+=Get-DeviceProjectSource $project 'image_metadata.c'
        Produce 'image_metadata_profile.c' ([regex]::Replace([IO.File]::ReadAllText((Get-DeviceProjectSource $project 'image_metadata_profile.c')),'(?m)^#pragma section[^\r\n]*',''))
        $sources+=Join-Path $run.Work 'image_metadata_profile.c'
        $objects=@($sources|ForEach-Object {$name=[IO.Path]::GetFileNameWithoutExtension($_)+'.obj';[void]$expected.Add($name);Join-Path $run.Work $name})
        Native $cl (@('/nologo','/TC','/W4','/WX','/c')+$defs+$incs+$sources)
        $test=if($bus -eq 'Xmodem'){'isp_xmodem_client_tests'}else{'isp_client_tests'}
        foreach($name in @($test,'isp_device_client','firmware_update_profile')){[void]$expected.Add($name+'.obj')}
        [void]$expected.Add('client.exe')
        Native $cl (@('/nologo','/std:c++17','/W4','/WX','/EHsc')+$defs+$incs+@((Join-Path $root ('tests\'+$test+'.cpp')),(Join-Path $core 'isp_device_client.cpp'),(Join-Path $core 'firmware_update_profile.cpp'))+$objects+@('/Fe:client.exe'))
        Native (Join-Path $run.Work 'client.exe') @((Join-Path $DeviceRoot ('RL78_F24_ISP_Boot_loader_'+$bus+'_app\DefaultBuild\RL78_F24_ISP_Boot_loader_'+$bus+'_app_update.bin')))
        $records.Add('PASS '+$bus+' production client/actual C engine: success, rejection, lost END/EOT, cancel and no replay')
    }}
    if('Mailbox' -in $Area){foreach($kind in @('RL78','RH850')){
        $source=if($kind -eq 'RL78'){'firmware\common\isp_device\isp_i2c.c'}else{'firmware\common\isp_rh850\isp_rh850_i2c.c'}
        $text=[IO.File]::ReadAllText((Join-Path $root $source))
        $poll=if($kind -eq 'RL78'){'IspI2cPoll'}else{'IspBusPoll'}
        $idle=if($kind -eq 'RL78'){'IspI2cReplyIdle'}else{'IspBusReplyIdle'}
        Produce 'actual_i2c_poll.inc' ((Get-FunctionSource $text $poll)+"`n"+(Get-FunctionSource $text $idle))
        foreach($name in @('isp_i2c_console_timeout_tests.obj','isp_i2c_mailbox.obj','mailbox.exe')){[void]$expected.Add($name)}
        $defs=@('/DISP_I2C');if($kind -eq 'RH850'){$defs+='/DISP_TEST_RH850'}
        Native $cl (@('/nologo','/TC','/Za','/W4','/WX')+$defs+@(('/I'+$common),('/I'+$run.Work),(Join-Path $root 'tests\isp_i2c_console_timeout_tests.c'),(Join-Path $common 'isp_i2c_mailbox.c'),'/Fe:mailbox.exe'))
        Native (Join-Path $run.Work 'mailbox.exe') @()
        $records.Add('PASS '+$kind+' actual backend timeout + mailbox/console: partial NACK/STOP, 1999/2000ms, bus-idle and IRQ-mask preservation')
    }}
    if('Sync' -in $Area){
        $serial=@();foreach($base in @('RL78_F13','RL78_F24','RL78_G16','RL78_G22','Sample_Project_RH850_S1')){foreach($bus in @('UART','I2C')){
            $serial+=($base+'_ISP_Boot_loader_'+$bus+'_app')
            $serial+=($base+'_'+$(if($bus -eq 'I2C'){'I2C_Slave'}else{'UART'})+'_Transfer')
        }}
        $can=@('RL78_F13_CAN_Transfer','RL78_F13_Boot_loader_CAN_app','RL78_F24_CAN_Transfer','RL78_F24_Boot_loader_CAN_app',
            'RL78_F24_CAN_FD_Transfer','RL78_F24_Boot_loader_CAN_FD_app','Sample_Project_RH850_S1_CAN_Transfer','Sample_Project_RH850_S1_Boot_loader_CAN_app',
            'Sample_Project_RH850_S1_CAN_FD_Transfer','Sample_Project_RH850_S1_Boot_loader_CAN_FD_app')
        $names=$serial+$can
        foreach($scope in @('full','partial')){foreach($name in $names){
            if($scope -eq 'partial' -and $name -eq $names[0]){continue}
            if($name -in $serial){
                $files=@{ 'isp_console.h'='isp_device';'isp_console.inc'='isp_device' }
                if($name.StartsWith('Sample_')){$files['isp_console_rh850.inc']='isp_rh850'}else{$files['isp_console_rl78.inc']='isp_device'}
                foreach($f in $files.Keys){Produce ('sync-'+$scope+'\'+$name+'\hal\device\'+$f) ([IO.File]::ReadAllText((Join-Path $root ('firmware\common\'+$files[$f]+'\'+$f))))}
                Produce ('sync-'+$scope+'\'+$name+'\custom_func.c') "IspConsoleInit(); IspConsoleTrace(&g_request); IspConsoleTrace(&g_reply); IspConsolePoll(); IspConsoleYield(); #include `"isp_console.inc`""
            }else{
                Produce ('sync-'+$scope+'\'+$name+'\hal\device\uart0_reset_console.inc') ([IO.File]::ReadAllText((Join-Path $root 'firmware\common\uart0_reset_console.inc')))
                Produce ('sync-'+$scope+'\'+$name+'\custom_func.c') '    Uart0ResetPoll();'
            }
        }}
        $sync=Join-Path $root 'scripts\sync_isp_console.ps1'
        $full=Join-Path $run.Work 'sync-full';$partial=Join-Path $run.Work 'sync-partial';$empty=Join-Path $run.Work 'sync-empty'
        [void][IO.Directory]::CreateDirectory($empty)
        $report=& $sync -DeviceRoot $full -CheckOnly -RequireAll
        if($report.Checked -ne 30 -or $report.Skipped){throw 'Full receipt mismatch.'}
        $report=& $sync -DeviceRoot $partial -CheckOnly
        if($report.Checked -ne 29 -or $report.Skipped -ne 1){throw 'Partial receipt mismatch.'}
        function Rejected([scriptblock]$Action,[string]$Expected){
            try{& $Action;throw 'Expected rejection was absent.'}catch{if($_.Exception.Message -notlike ('*'+$Expected+'*')){throw}}
        }
        Rejected {& $sync -DeviceRoot $partial -CheckOnly -RequireAll} 'Missing required console projects'
        $sentinel='sync-partial\'+$names[1]+'\hal\device\isp_console.h'
        Produce $sentinel 'unchanged sentinel before missing-scope rejection'
        $sentinelPath=Join-Path $run.Work $sentinel
        $sentinelHash=(Get-FileHash -LiteralPath $sentinelPath).Hash
        Rejected {& $sync -DeviceRoot $partial -RequireAll} 'Missing required console projects'
        if((Get-FileHash -LiteralPath $sentinelPath).Hash -cne $sentinelHash){throw 'Incomplete scope modified a present project before rejection.'}
        Rejected {& $sync -DeviceRoot $partial -Project $names[0]} 'Missing required console projects'
        Rejected {& $sync -DeviceRoot $empty -CheckOnly} 'No console projects were checked'
        Rejected {& $sync -DeviceRoot $full -CheckOnly -Project 'UnknownProject'} 'Unknown console project'
        Produce ('sync-full\'+$names[0]+'\hal\device\isp_console.h') 'drift'
        Rejected {& $sync -DeviceRoot $full -CheckOnly -RequireAll} 'Console mirror drift'
        $report=& $sync -DeviceRoot $full -Project $names[0] -RequireAll
        if($report.Checked -ne 1 -or $report.Expected -ne 1){throw 'Selected receipt mismatch.'}
        $records.Add('PASS console sync: full30, partial29, required missing, empty/wrong root, unknown selection, drift and selected repair')
    }
    $records|ForEach-Object {Write-Host $_}
} -CollectArtifacts {
    param($run)
    foreach($name in $expected){$path=Join-Path $run.Work $name;if(Test-Path -LiteralPath $path -PathType Leaf){Register-HubArtifact -Run $run -Path $path -Producer 'declared operation-outcome compiler/fixture producer'}}
} -Evidence {
    param($run,$outcome)
    $dir=Join-Path $root 'tmp\internal\verification\review_20261112';[void][IO.Directory]::CreateDirectory($dir)
    [IO.File]::WriteAllLines((Join-Path $dir ('outcomes-'+($Area -join '-')+'.txt')),@($records)+@('Outcome: '+$outcome,'Run: '+$run.Root),$utf8)
    if('UI' -in $Area -and (Test-Path -LiteralPath (Join-Path $run.Work 'i2c_working.png'))){
        Copy-Item -LiteralPath (Join-Path $run.Work 'i2c_working.png') -Destination (Join-Path $dir 'i2c_working.png')
    }
}
if(!$result.Success){$result|ConvertTo-Json -Depth 6;throw 'Operation outcome verification/finalization failed.'}
$result|Select-Object Success,Outcome,CleanupRemoved
