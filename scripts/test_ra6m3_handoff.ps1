param([string]$DeviceRoot='D:/SourceCode/_Avery_Renesas/CS+',
      [Parameter(Mandatory=$true)][string]$EvidenceDirectory)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$root=Split-Path -Parent $PSScriptRoot
$case=[IO.Path]::GetFullPath($EvidenceDirectory)
if(!$case.StartsWith((Join-Path $root 'docs/internal/verification/'),[StringComparison]::OrdinalIgnoreCase) -or
   !(Test-Path -LiteralPath $case -PathType Container)){throw 'Invalid private evidence directory.'}
. 'D:/SourceCode/python/#READ_ME_FIRST#/scripts/invoke_hub_test.ps1'
$python=(Get-Command python -CommandType Application|Select-Object -First 1).Source
$vswhere=Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
$vs=& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
$environment=& cmd /d /c ('call "'+(Join-Path $vs 'Common7/Tools/VsDevCmd.bat')+'" -no_logo -arch=amd64 >nul && set')
if($LASTEXITCODE){throw 'MSVC setup failed.'}
foreach($line in $environment){if($line -match '^([^=]+)=(.*)$'){[Environment]::SetEnvironmentVariable($Matches[1],$Matches[2],'Process')}}
$rows=[Collections.Generic.List[object]]::new()
$result=Invoke-HubOwnedTest -ProjectRoot $root -Purpose 'Actual three RA6M3 LaunchApp bodies; original stack-NMI counterexamples, valid same-stack controls and corrected handoffs' -MaxBytes 20MB -Action {
    param($run)
    Push-Location -LiteralPath $run.Work
    try {
        foreach($bus in @('UART','I2C','Xmodem')){
            $name='Sample_Project_RA6M3_ISP_Boot_loader_'+$bus
            $project=Join-Path $DeviceRoot $name
            $source=[IO.File]::ReadAllText((Join-Path $project 'src/hal/device/ra6m3_handoff.c')).Replace("`r`n","`n")
            $body=[regex]::Match($source,'(?ms)^void Ra6m3LaunchApp\(void\)\n\{.*?^\}\n').Value
            if(!$body){throw 'Actual LaunchApp body missing.'}
            $guard='(?ms)^#if BSP_FEATURE_BSP_HAS_SP_MON\n.*?^#endif\n'
            if([regex]::Matches($body,$guard).Count -ne 1){throw 'Selected target monitor guard missing/duplicated.'}
            $old=[regex]::Replace($body,$guard,'')
            $script=@'
import json,struct,sys
from pathlib import Path
sys.path.insert(0,sys.argv[1])
from verify_ra6m3_targets import Elf
p=Path(sys.argv[2]);b=Elf(p/'Debug'/(p.name+'.elf'));a=Elf(p.with_name(p.name+'_app')/'Debug'/(p.name+'_app.elf'))
s=b.symbols['g_main_stack'];print(json.dumps({'base':s['address'],'limit':s['address']+s['size'],'msp':struct.unpack('<I',a.read(0x10400,4))[0]}))
'@
            $values=($script | & $python -B - (Join-Path $root 'scripts') $project) | ConvertFrom-Json
            if($LASTEXITCODE){throw 'Actual stack symbols unavailable.'}
            foreach($mode in @('old','new')){
                $text=if($mode -eq 'old'){$old}else{$body}
                [IO.File]::WriteAllText((Join-Path $run.Work 'ra6m3_launch_under_test.inc'),$text)
                $exe=Join-Path $run.Work ($bus+'_'+$mode+'.exe')
                & cl /nologo /TC /std:c11 /W4 /WX ('/I'+$run.Work) (Join-Path $root 'tests/ra6m3_handoff_tests.c') ('/Fe'+$exe) 2>&1 |
                    Set-Content -LiteralPath (Join-Path $run.Work ($bus+'_'+$mode+'_compile.log')) -Encoding UTF8
                if($LASTEXITCODE){throw ('Actual handoff compile failed: '+$bus+' '+$mode)}
                $expected=if($mode -eq 'old'){1}else{0}
                $output=@(& $exe $values.msp $values.base $expected)
                if($LASTEXITCODE){throw ('Actual handoff assertion failed: '+$bus+' '+$mode)}
                $rows.Add([pscustomobject]@{Bus=$bus;Case=$mode;AppMsp=$values.msp;BootBase=$values.base;Output=$output})
                if($mode -eq 'old'){
                    $output=@(& $exe ($values.base+2048) $values.base 0 'same-stack-control')
                    if($LASTEXITCODE){throw 'Valid same-stack control failed.'}
                    $rows.Add([pscustomobject]@{Bus=$bus;Case='same-stack-control';Output=$output})
                }
            }
        }
    } finally { Pop-Location }
} -CollectArtifacts {
    param($run)
    Register-HubArtifactTree -Run $run -Producer 'Declared fresh actual-function includes, native handoff objects/EXEs and compiler logs'
}
$final=@($result|Where-Object {$_.PSObject.Properties['Success']})[-1]
[ordered]@{Success=[bool]$final.Success;Outcome=[string]$final.Outcome;CleanupRemoved=[bool]$final.CleanupRemoved;Cases=@($rows.ToArray());
    Errors=@($final.Errors|ForEach-Object {[ordered]@{Stage=[string]$_.Stage;Message=[string]$_.Message}})} |
    ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $case 'native_handoff.json') -Encoding UTF8
if(!$final.Success){throw 'Actual handoff verification/finalization failed.'}
Write-Output ('PASS actual LaunchApp handoff cases: '+$rows.Count)
