param([Parameter(Mandatory=$true)][string]$DeviceRoot,[string]$BaselineSource='')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$hub=Join-Path (Split-Path -Parent $root) '#READ_ME_FIRST#'
. (Join-Path $hub 'scripts/invoke_hub_test.ps1')
$uartBackendEvidence=Join-Path $root 'tmp/internal/verification/rh850_uart_tx_complete_20261130'
[void][IO.Directory]::CreateDirectory($uartBackendEvidence)
$result=Invoke-HubOwnedTest -ProjectRoot $root -Purpose 'Actual RH850 UART backend masked TX-end completion and failure gates' -MaxBytes 32MB -Action {
    param($run)
    $vswhere=Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
    $vs=& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if(!$vs){throw 'Installed MSVC required.'}
    $lines=& cmd /d /c ('call "'+(Join-Path $vs 'Common7/Tools/VsDevCmd.bat')+'" -no_logo -arch=amd64 >nul && set')
    if($LASTEXITCODE){throw 'MSVC environment failed.'}
    foreach($line in $lines){if($line -match '^([^=]+)=(.*)$'){[Environment]::SetEnvironmentVariable($Matches[1],$Matches[2],'Process')}}
    function Native($exe,$arguments,$label){
        $start=@{FilePath=$exe;WorkingDirectory=$run.Work;WindowStyle='Hidden';PassThru=$true;RedirectStandardOutput=(Join-Path $run.Work 'stdout.txt');RedirectStandardError=(Join-Path $run.Work 'stderr.txt')}
        if($arguments){$start.ArgumentList=$arguments}
        $p=Start-Process @start
        if(!$p.HasExited){Register-HubTestProcess -Run $run -ProcessId $p.Id}
        $null=$p.Handle
        if(!$p.WaitForExit(30000)){throw 'Owned backend test producer exceeded its bound.'}
        $log=[IO.File]::ReadAllText((Join-Path $run.Work 'stdout.txt'))+[IO.File]::ReadAllText((Join-Path $run.Work 'stderr.txt'))
        [IO.File]::WriteAllText((Join-Path $uartBackendEvidence ($label+'.txt')),$log)
        if($p.ExitCode){Write-Host $log;throw ('UART backend fixture failed: '+$label)}
        if($label -notlike '*compile'){Write-Host $log.Trim()}
    }
    $cases=@()
    if($BaselineSource){$cases+=@{Bus='UART';Role='APP';Baseline=$true}}
    foreach($bus in @('UART','Xmodem')){foreach($role in @('BOOT','APP','TRANSFER')){$cases+=@{Bus=$bus;Role=$role;Baseline=$false}}}
    foreach($case in $cases){
        $name='Sample_Project_RH850_S1_'+$(if($case.Role -eq 'TRANSFER'){$case.Bus+'_Transfer'}else{'ISP_Boot_loader_'+$case.Bus+$(if($case.Role -eq 'APP'){'_app'}else{''})})
        $project=Join-Path $DeviceRoot $name
        $source=if($case.Baseline){$BaselineSource}else{Join-Path $project 'hal/device/isp_rh850_uart.c'}
        $text=[IO.File]::ReadAllText($source)
        $write='RLN31.LUTDR.UINT16 = data[at];'
        if(([regex]::Matches($text,[regex]::Escape($write))).Count -ne 1){throw 'Expected one actual LUTDR write boundary.'}
        [IO.File]::WriteAllText((Join-Path $run.Work 'actual_uart_backend.inc'),$text.Replace($write,'MockWrite(data[at]);'))
        $header=[IO.File]::ReadAllText((Join-Path $project 'src/smc_gen/Config_UART1/Config_UART1.h'))
        $settings=[IO.File]::ReadAllText((Join-Path $project 'src/smc_gen/Config_UART1/Config_UART1.c'))
        $prescaler=[regex]::Match($header,'(?m)^#define _UART1_BAUD_RATE_PRESCALER[^\r\n]+').Value
        $sampling=[regex]::Match($settings,'RLN31\.LWBR = ([^;]+);').Groups[1].Value
        $divisor=[regex]::Match($settings,'RLN31\.LBRP01\.UINT16 = ([^;]+);').Groups[1].Value
        if(!$prescaler -or !$sampling -or !$divisor){throw 'Actual generated UART settings missing.'}
        [IO.File]::WriteAllText((Join-Path $run.Work 'Config_UART1.h'),("#include `"r_cg_uart.h`"`n"+$prescaler+"`n#define MOCK_UART_LWBR ("+$sampling+")`n#define MOCK_UART_LBRP ("+$divisor+")`n"))
        $label=if($case.Baseline){'baseline'}else{$case.Bus+'_'+$case.Role}
        $compileArguments=@('/nologo','/TC','/W4','/WX','/wd4068',('/DISP_DEVICE_'+$case.Role))
        if($case.Baseline){$compileArguments+='/DEXPECT_BASELINE'}
        foreach($include in @($run.Work,$project,(Join-Path $project 'src/smc_gen/general'),(Join-Path $root 'firmware/common/isp_device'),(Join-Path $root 'firmware/common/isp_rh850'))){$compileArguments+=('/I"'+$include+'"')}
        $compileArguments+=@(('"'+(Join-Path $root 'tests/rh850_uart_backend_tests.c')+'"'),('"'+(Join-Path $root 'firmware/common/isp_device/isp_protocol.c')+'"'),'/Fe:uart_backend.exe')
        Native (Get-Command cl.exe -CommandType Application | Select-Object -First 1).Source ($compileArguments -join ' ') ($label+'_compile')
        Native (Join-Path $run.Work 'uart_backend.exe') '' $label
    }
} -Teardown {
    param($run)
    foreach($identity in (Read-HubTestRun $run.Root).processes){
        if(Test-HubProcessAlive $identity){Stop-Process -Id $identity.pid -ErrorAction Stop;Wait-Process -Id $identity.pid -Timeout 15 -ErrorAction SilentlyContinue}
    }
} -CollectArtifacts {
    param($run)
    foreach($file in Get-ChildItem -LiteralPath $run.Work -Recurse -File -Force){Register-HubArtifact -Run $run -Path $file.FullName -Producer 'Fresh actual-backend MMIO fixture inputs and native compiler/test outputs'}
} -Evidence {
    param($run,$outcome)
    [IO.File]::WriteAllText((Join-Path $uartBackendEvidence 'backend-run.txt'),('Outcome: '+$outcome+"`nRun: "+$run.Root))
}
$result.Output | ForEach-Object {Write-Host $_}
$result | Select-Object Success,Outcome,CleanupRemoved,Errors | ConvertTo-Json -Depth 5
if(!$result.Success){exit 1}
