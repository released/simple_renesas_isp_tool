param([Parameter(Mandatory=$true)][string]$DeviceRoot,
      [string[]]$Mcu=@('F13','F24','G16','G22','RH850'),
      [ValidateSet('UART','I2C','Xmodem')][string[]]$Bus=@('UART','I2C','Xmodem'),
      [string]$EvidenceDirectory='')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
if(!$EvidenceDirectory){$EvidenceDirectory=Join-Path $root ('tmp\internal\verification\isp_console_'+(Get-Date -Format yyyyMMdd))}
[void][IO.Directory]::CreateDirectory($EvidenceDirectory)
$hub=Join-Path (Split-Path -Parent $root) '#READ_ME_FIRST#'
. (Join-Path $hub 'scripts\invoke_hub_test.ps1')
. (Join-Path $PSScriptRoot 'device_hal_paths.ps1')
$expected=New-Object 'Collections.Generic.HashSet[string]'
$consoleResults=New-Object 'Collections.Generic.List[string]'
$utf8=New-Object Text.UTF8Encoding($false)
$result=Invoke-HubOwnedTest -ProjectRoot $root -Purpose 'actual serial App/Transfer console runtime' -MaxBytes 32MB -Action {
    param($run)
    $vswhere=Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
    $vs=& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if(!$vs){throw 'Installed MSVC required.'}
    $lines=& cmd /d /c ('call "'+(Join-Path $vs 'Common7\Tools\VsDevCmd.bat')+'" -no_logo -arch=amd64 >nul && set')
    if($LASTEXITCODE){throw 'MSVC environment failed.'}
    foreach($line in $lines){if($line -match '^([^=]+)=(.*)$'){[Environment]::SetEnvironmentVariable($Matches[1],$Matches[2],'Process')}}
    $cl=(Get-Command cl.exe -CommandType Application | Select-Object -First 1).Source
    function Produce([string]$Name,[string]$Text){
        [void]$expected.Add($Name)
        [IO.File]::WriteAllText((Join-Path $run.Work $Name),$Text,$utf8)
    }
    function Native([string]$Exe,[string[]]$Arguments){
        [void]$expected.Add('native.stdout');[void]$expected.Add('native.stderr')
        $quoted=@($Arguments|ForEach-Object {'"'+$_+'"'}) -join ' '
        if(!(Test-Path -LiteralPath $Exe)){
            throw ('Missing native executable '+$Exe+'; prior output: '+[IO.File]::ReadAllText((Join-Path $run.Work 'native.stdout')))
        }
        $start=@{FilePath=$Exe;WorkingDirectory=$run.Work;WindowStyle='Hidden';PassThru=$true;
            RedirectStandardOutput=(Join-Path $run.Work 'native.stdout');RedirectStandardError=(Join-Path $run.Work 'native.stderr')}
        if($Arguments.Count){$start.ArgumentList=$quoted}
        $p=Start-Process @start
        if(!$p.HasExited){Register-HubTestProcess -Run $run -ProcessId $p.Id}
        $handle=$p.Handle
        $p.WaitForExit()
        if($p.ExitCode){
            Get-Content (Join-Path $run.Work 'native.stdout') -Tail 35 | Write-Host
            Get-Content (Join-Path $run.Work 'native.stderr') -Tail 20 | Write-Host
            throw ('Native command failed: '+$Exe)
        }
    }
    foreach($mode in @('RL78','G16','FULL','CURRENT')){
        $defs=@('/DISP_I2C')
        if($mode -eq 'G16'){$defs+='/DISP_MCU_G16'}
        $incs=@(('/I'+(Join-Path $root 'firmware\common\isp_device')),('/I'+(Join-Path $root 'firmware\common')))
        $objects=@()
        if($mode -in @('FULL','CURRENT')){
            $formatter=Join-Path $DeviceRoot 'Sample_Project_RH850_S1_CAN_Transfer'
            $defs+=@('/DISP_CONSOLE_PRINTF',('/DTINY_PRINTF_FULL='+$(if($mode -eq 'FULL'){1}else{0})))
            $incs+='/I'+$formatter
            [void]$expected.Add('retarget.obj')
            # Current-mode %p retains the MCU's32-bit unsigned-long ABI; this
            # x64 atom-capture test exercises %02X, not hosted pointer formats.
            $abi=if($mode -eq 'CURRENT'){@('/wd4311')}else{@()}
            Native $cl (@('/nologo','/TC','/std:c11','/W4','/WX','/wd4244','/Dputchar=RetargetPutchar','/c')+$abi+$defs+$incs+@((Join-Path $formatter 'retarget.c')))
            $objects+=Join-Path $run.Work 'retarget.obj'
        }
        [void]$expected.Add('uart0_console_tests.obj');[void]$expected.Add('uart0_console_tests.exe')
        # Vendor byte-register clear mask intentionally narrows the complement.
        Native $cl (@('/nologo','/TC','/Za','/W4','/WX','/wd4310','/c')+$defs+$incs+@((Join-Path $root 'tests\uart0_console_tests.c')))
        Native $cl (@('/nologo',(Join-Path $run.Work 'uart0_console_tests.obj'))+$objects+@('/Fe:uart0_console_tests.exe'))
        Native (Join-Path $run.Work 'uart0_console_tests.exe') @()
        Write-Host ('PASS console payload/drop/reset/register model '+$mode)
        $consoleResults.Add('PASS console payload/drop/reset/register model '+$mode)
    }
    foreach($family in $Mcu){foreach($bus in $Bus){foreach($role in @('APP','TRANSFER')){
        $rh=$family -eq 'RH850'
        $base=if($rh){'Sample_Project_RH850_S1'}else{'RL78_'+$family}
        $bootName=$base+'_ISP_Boot_loader_'+$bus
        $name=if($role -eq 'APP'){$bootName+'_app'}else{$base+'_'+$(if($bus -eq 'I2C'){'I2C_Slave'}else{$bus})+'_Transfer'}
        $project=Join-Path $DeviceRoot $name
        $app=Join-Path $DeviceRoot ($bootName+'_app')
        $text=[IO.File]::ReadAllText((Join-Path $project 'custom_func.c'))
        $defs=@(('/DISP_DEVICE_'+$role),'/DISP_TEST_CONSOLE')
        if($bus -eq 'I2C'){$defs+='/DISP_I2C'}
        if($bus -eq 'Xmodem'){$defs+='/DISP_XMODEM'}
        $incs=@(('/I'+$project),('/I'+$run.Work),('/I'+(Join-Path $root 'tests')))
        $incs+=@('device','image','isp','flash')|ForEach-Object {'/I'+(Join-Path $project ('hal\'+$_))}
        if($rh){
            $a=$text.IndexOf('static IspDevice g_device;');$b=$text.IndexOf('unsigned short IspTick(void)')
            $c=$text.IndexOf('static unsigned char Metadata(');$d=$text.IndexOf('static unsigned char RuntimeStart(void)')
            if($a -lt 0 -or $b -le $a -or $c -le $b -or $d -le $c){throw 'RH850 extraction anchors changed.'}
            Produce 'actual_runtime.inc' ($text.Substring($a,$b-$a)+$text.Substring($c,$d-$c))
            $files=@('isp_protocol.c','isp_device.c','device_image.c','image_metadata.c','image_metadata_profile.c')
            $harness='rh850_isp_runtime_harness';$tests='rh850_isp_runtime_tests'
            $incs+='/I'+(Join-Path $app 'generated_projection')
        }else{
            $defs+=@(('/DISP_MCU_'+$family),'/D__far=')
            $end=$text.IndexOf('/* Project initialization and recurring work. */');$text=$text.Substring(0,$end)
            $a=if($bus -eq 'Xmodem'){$text.IndexOf('#if defined(ISP_DEVICE_BOOT) && defined(ISP_XMODEM)')}else{$text.IndexOf('static IspDevice g_device;')}
            $b=$text.IndexOf('#if !defined(ISP_DEVICE_TRANSFER)',$a)
            if($a -lt 0 -or $b -le $a){throw 'RL78 extraction anchors changed.'}
            Produce 'actual_rl78_globals.inc' $text.Substring($a,$b-$a)
            $c=if($bus -eq 'UART'){$text.IndexOf('void IspRuntimePoll(void)')}else{$text.IndexOf('/* Included after the board-specific')}
            if($c -lt 0){throw 'RL78 transport anchor changed.'}
            Produce 'actual_rl78_transport.inc' $text.Substring($c)
            $files=@('isp_protocol.c','isp_device.c','isp_i2c_mailbox.c','image_metadata.c','image_metadata_profile.c')
            if($bus -eq 'Xmodem'){$defs+=@('/DISP_TEST_XMODEM_CONTEXT','/DISP_TEST_XMODEM_DIRECT')}
            $harness='isp_rl78_runtime_harness';$tests='isp_rl78_runtime_tests'
            $incs+='/I'+(Join-Path $root 'firmware\common\isp_device')
        }
        if($bus -eq 'Xmodem'){$files+='isp_xmodem.c'}
        $sources=@($files|ForEach-Object {
            $source=if($_ -eq 'isp_i2c_mailbox.c' -and $bus -ne 'I2C'){
                Join-Path $root 'firmware\common\isp_device\isp_i2c_mailbox.c'
            }else{Get-DeviceProjectSource $project $_}
            if($_ -eq 'image_metadata_profile.c'){
                Produce 'image_metadata_profile.c' ([regex]::Replace([IO.File]::ReadAllText($source),'(?m)^#pragma section[^\r\n]*',''))
                Join-Path $run.Work 'image_metadata_profile.c'
            }else{$source}
        })
        $sources+=Join-Path $root ('tests\'+$harness+'.c')
        foreach($s in $sources){[void]$expected.Add(([IO.Path]::GetFileNameWithoutExtension($s)+'.obj'))}
        Native $cl (@('/nologo','/TC','/W4','/WX','/c')+$defs+$incs+$sources)
        $objects=@($sources|ForEach-Object {Join-Path $run.Work ([IO.Path]::GetFileNameWithoutExtension($_)+'.obj')})
        $core=Join-Path $root 'src\core'
        foreach($f in @($tests,'isp_device_client','firmware_update_profile')){[void]$expected.Add($f+'.obj')}
        [void]$expected.Add('runtime_tests.exe')
        Native $cl (@('/nologo','/std:c++17','/EHsc','/W4','/WX')+$defs+$incs+@(('/I'+$core),(Join-Path $root ('tests\'+$tests+'.cpp')),(Join-Path $core 'isp_device_client.cpp'),(Join-Path $core 'firmware_update_profile.cpp'))+$objects+@('/Fe:runtime_tests.exe'))
        Native (Join-Path $run.Work 'runtime_tests.exe') @((Join-Path $app ('DefaultBuild\'+$bootName+'_app_update.bin')))
        $consoleResults.Add('PASS '+$name+' actual runtime and console gates')
        Write-Host $consoleResults[$consoleResults.Count-1]
    }}}
} -CollectArtifacts {
    param($run)
    foreach($name in $expected){
        $file=Join-Path $run.Work $name
        if(Test-Path -LiteralPath $file -PathType Leaf){Register-HubArtifact -Run $run -Path $file -Producer 'declared MSVC runtime harness output'}
    }
} -Evidence {
    param($run,$outcome)
    $path=Join-Path $EvidenceDirectory 'runtime.txt'
    [IO.File]::WriteAllLines($path,@($consoleResults)+@('Outcome: '+$outcome,'Run: '+$run.Root),$utf8)
}
if(!$result.Success){$result|ConvertTo-Json -Depth 6;throw 'Runtime verification/finalization failed.'}
$result|Select-Object Success,Outcome,CleanupRemoved

