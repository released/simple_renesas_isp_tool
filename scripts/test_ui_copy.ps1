param([ValidateSet('Release','Debug')][string]$Configuration='Release',
      [Parameter(Mandatory=$true)][string]$DeviceRoot,
      [ValidateSet('can_prerequisite_ui_tests','misc_host_ui_tests','isp_worker_ui_tests','header_layout_tests','interface_layout_tests')][string[]]$Fixture=@('can_prerequisite_ui_tests','misc_host_ui_tests','isp_worker_ui_tests'))
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$hub=Join-Path (Split-Path -Parent $root) '#READ_ME_FIRST#'
. (Join-Path $hub 'scripts\invoke_hub_test.ps1')
$expected=New-Object 'Collections.Generic.HashSet[string]'
$evidencePrefix=if($Fixture.Count -eq 1 -and $Fixture[0] -in @('header_layout_tests','interface_layout_tests')){$Fixture[0].Replace('_tests','')}else{'ui_copy'}
$uiCopyEvidenceDir=Join-Path $root ('tmp\internal\verification\'+$evidencePrefix+'_'+$Configuration)
[void][IO.Directory]::CreateDirectory($uiCopyEvidenceDir)
$sources=$Fixture
foreach($name in $sources){
    [void]$expected.Add($name+'.obj')
    $text=[IO.File]::ReadAllText((Join-Path $root ('tests\'+$name+'.cpp')))
    foreach($match in [regex]::Matches($text,'L"([^"\r\n]+\.png)"')){[void]$expected.Add($match.Groups[1].Value)}
}
foreach($name in @('ui_fixture.exe','ui_fixture.pdb','ui_fixture.ilk','vc143.pdb','serial_port_catalog_tests.obj','FirmwareUpgradeTool.ini','stdout.log','stderr.log')){[void]$expected.Add($name)}
$result=Invoke-HubOwnedTest -ProjectRoot $root -Purpose 'accepted UI copy and native frame verification' -MaxBytes 512MB -Action {
    param($run)
    $vswhere=Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
    $vs=& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if(!$vs){throw 'Installed MSVC/MFC required.'}
    $lines=& cmd /d /c ('call "'+(Join-Path $vs 'Common7\Tools\VsDevCmd.bat')+'" -no_logo -arch=amd64 >nul && set')
    if($LASTEXITCODE){throw 'MSVC environment failed.'}
    foreach($line in $lines){if($line -match '^([^=]+)=(.*)$'){[Environment]::SetEnvironmentVariable($Matches[1],$Matches[2],'Process')}}
    function Native([string]$Exe,[string[]]$Arguments,[string]$Label){
        $start=@{FilePath=$Exe;WorkingDirectory=$run.Work;WindowStyle='Hidden';PassThru=$true;
            RedirectStandardOutput=(Join-Path $run.Work 'stdout.log');RedirectStandardError=(Join-Path $run.Work 'stderr.log')}
        if($Arguments.Count){$start.ArgumentList=($Arguments|ForEach-Object {'"'+$_+'"'}) -join ' '}
        $p=Start-Process @start
        if(!$p.HasExited){Register-HubTestProcess -Run $run -ProcessId $p.Id}
        try {
            $null=$p.Handle
            if(!$p.WaitForExit(60000)){
                if($p.Path -cne $Exe){throw 'Owned process identity changed.'}
                Stop-Process -Id $p.Id
                $p.WaitForExit()
                throw 'Owned UI fixture exceeded its bound.'
            }
            $p.WaitForExit()
            $output=@([IO.File]::ReadAllLines((Join-Path $run.Work 'stdout.log')))+@([IO.File]::ReadAllLines((Join-Path $run.Work 'stderr.log')))
            $output|Set-Content -LiteralPath (Join-Path $uiCopyEvidenceDir ($Label+'.log')) -Encoding UTF8
            if($p.ExitCode){$output|Select-Object -Last 20|Write-Host;throw ('Native UI check failed: '+$Label)}
        } finally {$p.Dispose()}
    }
    $objects=Join-Path $root ('tmp\internal\build\obj\x64\'+$Configuration)
    $inputs=@(Get-ChildItem -LiteralPath $objects -Filter '*.obj'|Where-Object {$_.Name -notin @('app.obj','main.obj')}|ForEach-Object FullName)
    $resources=@(Get-ChildItem -LiteralPath $objects -Filter '*.res'|ForEach-Object FullName)
    if($inputs.Count -lt 30){throw 'Build the selected Tool configuration first.'}
    $cl=(Get-Command cl.exe -CommandType Application|Select-Object -First 1).Source
    $runtime=if($Configuration -eq 'Debug'){@('/MTd','/D_DEBUG')}else{@('/MT','/DNDEBUG')}
    $link=if($Configuration -eq 'Debug'){@('/DEBUG','/INCREMENTAL','/OPT:NOICF')}else{@('/LTCG')}
    if($Configuration -eq 'Debug'){Copy-Item -LiteralPath (Join-Path $objects 'vc143.pdb') -Destination (Join-Path $run.Work 'vc143.pdb')}
    $images=@('RL78_F13_Boot_loader_CAN_app','RL78_F24_Boot_loader_CAN_FD_app','RL78_F24_ISP_Boot_loader_UART_app','RL78_F24_ISP_Boot_loader_I2C_app','RL78_F24_ISP_Boot_loader_Xmodem_app')|
        ForEach-Object {Join-Path $DeviceRoot ($_+'\DefaultBuild\'+$_+'_update.bin')}
    if('can_prerequisite_ui_tests' -in $sources){foreach($image in $images){if(!(Test-Path -LiteralPath $image -PathType Leaf)){throw ('Missing reference BIN: '+$image)}}}
    foreach($name in $sources){
        $files=@((Join-Path $root ('tests\'+$name+'.cpp')))
        if($name -eq 'misc_host_ui_tests'){$files+=Join-Path $root 'tests\serial_port_catalog_tests.cpp'}
        Native $cl (@('/nologo','/std:c++17','/W4','/WX','/EHsc',('/I'+(Join-Path $root 'src\core')),'/D_UNICODE','/DUNICODE','/D_AFX_NO_MFC_CONTROLS_IN_DIALOGS')+$runtime+$files+$inputs+$resources+@('/Fe:ui_fixture.exe','/link')+$link+@('/SUBSYSTEM:CONSOLE','setupapi.lib','cfgmgr32.lib','comctl32.lib')) ($name+'-build')
        [string[]]$arguments=@(if($name -eq 'can_prerequisite_ui_tests'){$images}elseif($name -eq 'misc_host_ui_tests'){@((Join-Path $root 'firmware\RL78_F24_Bridge_app\DefaultBuild\RL78_F24_Bridge_app_bridge_update.bin'))}elseif($name -eq 'isp_worker_ui_tests'){@((Join-Path $DeviceRoot 'Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem_app\DefaultBuild\Sample_Project_RH850_S1_ISP_Boot_loader_Xmodem_app_update.bin'))}else{@()})
        [IO.File]::WriteAllText((Join-Path $run.Work 'FirmwareUpgradeTool.ini'), '')
        Native (Join-Path $run.Work 'ui_fixture.exe') $arguments $name
    }
} -CollectArtifacts {
    param($run)
    foreach($name in $expected){$path=Join-Path $run.Work $name;if(Test-Path -LiteralPath $path -PathType Leaf){Register-HubArtifact -Run $run -Path $path -Producer 'declared native UI compiler/frame fixture'}}
} -Evidence {
    param($run,$outcome)
    foreach($name in $expected){if($name.EndsWith('.png') -and (Test-Path -LiteralPath (Join-Path $run.Work $name))){Copy-Item -LiteralPath (Join-Path $run.Work $name) -Destination (Join-Path $uiCopyEvidenceDir $name)}}
    $linkedProduct=Join-Path $root ('tmp\internal\build\'+$Configuration.ToLowerInvariant()+'\x64\FirmwareUpgradeTool.exe')
    @{Outcome=$outcome;Configuration=$Configuration;Fixtures=$sources;Run=$run.Root;Hardware=$false;
      LinkedProductVersion=(Get-Item -LiteralPath $linkedProduct).VersionInfo.FileVersion;
      LinkedProductSHA256=(Get-FileHash -LiteralPath $linkedProduct).Hash;FormalExeSHA256=(Get-FileHash (Join-Path $root 'build\FirmwareUpgradeTool.exe')).Hash}|
        ConvertTo-Json|Set-Content -LiteralPath (Join-Path $uiCopyEvidenceDir 'result.json') -Encoding UTF8
}
if(!$result.Success){$result|ConvertTo-Json -Depth 5;throw 'UI verification/finalization failed.'}
$result|Select-Object Success,Outcome,CleanupRemoved
