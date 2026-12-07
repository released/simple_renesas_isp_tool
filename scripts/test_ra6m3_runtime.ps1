param([string]$DeviceRoot='D:/SourceCode/_Avery_Renesas/CS+',
      [string]$HubRoot='D:/SourceCode/python/#READ_ME_FIRST#',
      [string]$EvidenceDirectory,
      [ValidateSet('All','UART','I2C','Xmodem')][string]$Interface='All',
      [switch]$BackendOnly)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$root=Split-Path -Parent $PSScriptRoot
if($BackendOnly -and $Interface -eq 'Xmodem'){throw 'Xmodem uses the UART backend; select UART for a backend-only check.'}
if ($EvidenceDirectory) {
    $EvidenceDirectory=[IO.Path]::GetFullPath($EvidenceDirectory)
    $boundary=[IO.Path]::GetFullPath((Join-Path $root 'docs/internal')).TrimEnd('\')+'\'
    if (!$EvidenceDirectory.StartsWith($boundary,[StringComparison]::OrdinalIgnoreCase) -or
        !(Test-Path -LiteralPath $EvidenceDirectory -PathType Container)) { throw 'Evidence directory is outside the existing private verification boundary.' }
}
. (Join-Path $HubRoot 'scripts/invoke_hub_test.ps1')
. (Join-Path $PSScriptRoot 'ra6m3_i2c_register_masks.ps1')
$vswhere=Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
$vs=& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$vs) { throw 'The existing MSVC toolchain is required.' }
$environment=& cmd /d /c ('call "'+(Join-Path $vs 'Common7/Tools/VsDevCmd.bat')+'" -no_logo -arch=amd64 >nul && set')
if ($LASTEXITCODE) { throw 'MSVC environment initialization failed.' }
foreach ($line in $environment) {
    if ($line -match '^([^=]+)=(.*)$') { [Environment]::SetEnvironmentVariable($Matches[1],$Matches[2],'Process') }
}
$cases=@()
foreach ($bus in @('UART','Xmodem','I2C')) {
    if($Interface -ne 'All' -and $bus -ne $Interface){continue}
    foreach ($role in @('Transfer','Boot','App')) {
        $suffix=if ($role -eq 'Transfer') { if ($bus -eq 'I2C') {'I2C_Slave_Transfer'} else {$bus+'_Transfer'} }
            elseif ($role -eq 'App') {'ISP_Boot_loader_'+$bus+'_app'} else {'ISP_Boot_loader_'+$bus}
        $path=Join-Path $DeviceRoot ('Sample_Project_RA6M3_'+$suffix)
        if (!(Test-Path -LiteralPath (Join-Path $path '.project'))) { throw ('Missing independent project: '+$path) }
        $cases+=@([pscustomobject]@{Bus=$bus;Role=$role;Path=$path})
    }
}
$inputs=@((Join-Path $root 'tests/ra6m3_console_tests.cpp'),(Join-Path $root 'tests/ra6m3_board_tests.cpp'),
    (Join-Path $root 'tests/ra6m3_fsp_mock/fsp_version.h'),(Join-Path $root 'tests/ra6m3_isp_runtime_tests.cpp'),(Join-Path $root 'tests/ra6m3_bus_tests.cpp'),
    (Join-Path $root 'tests/ra6m3_fsp_mock/hal_data.h'),(Join-Path $root 'src/core/isp_device_client.cpp'),
    (Join-Path $root 'src/core/firmware_update_profile.cpp'),$PSCommandPath)
$inputs+=(Join-Path $DeviceRoot 'Sample_Project_RA6M3_I2C_Slave_Transfer/ra/fsp/src/r_iic_slave/r_iic_slave.c')
$inputs+=(Join-Path $DeviceRoot 'Sample_Project_RA6M3_I2C_Slave_Transfer/ra/fsp/src/bsp/cmsis/Device/RENESAS/Include/R7FA6M3AH.h')
$inputs+=(Join-Path $PSScriptRoot 'ra6m3_i2c_register_masks.ps1')
foreach ($case in $cases) { $inputs+=@(Get-ChildItem -LiteralPath (Join-Path $case.Path 'src') -Recurse -File | ForEach-Object FullName) }
$baseSource=Join-Path $DeviceRoot 'Sample_Project_RA6M3_UART_printf/src'
$inputs+=@(Get-ChildItem -LiteralPath $baseSource -Recurse -File | ForEach-Object FullName)
$hashes=@($inputs | Select-Object -Unique | ForEach-Object { [pscustomobject]@{Path=$_;Sha256=(Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash} })
$result=Invoke-HubOwnedTest -ProjectRoot $root -Purpose 'Selected actual RA6M3 runtime/engine/profile/page and bus paths with explicit transport and memory-only Flash models; no board access' -MaxBytes 80MB -Action {
    param($run)
    $previousTemp=$env:TEMP; $previousTmp=$env:TMP
    $env:TEMP=$run.Work; $env:TMP=$run.Work
    Push-Location -LiteralPath $run.Work
    try {
        $runtimeCases=@($cases | Where-Object { !$BackendOnly })
        foreach ($case in $runtimeCases) {
            $prefix=$case.Bus+'_'+$case.Role
            $source=Join-Path $case.Path 'src'
            $include=@(('/I'+$source),('/I'+(Join-Path $source 'hal/isp')),('/I'+(Join-Path $source 'hal/image')),
                ('/I'+(Join-Path $root 'firmware/common/isp_ra6m3')),('/I'+(Join-Path $root 'firmware/common/isp_device')),
                ('/I'+(Join-Path $root 'src/core')))
            $defines=@('/DISP_DEVICE_'+$case.Role.ToUpperInvariant())
            if ($case.Bus -eq 'Xmodem') { $defines+='/DISP_XMODEM' }
            if ($case.Bus -eq 'I2C') { $defines+='/DISP_I2C' }
            $files=@((Join-Path $source 'hal/isp/ra6m3_isp_runtime.c'),(Join-Path $source 'hal/isp/isp_protocol.c'),
                (Join-Path $source 'hal/isp/isp_device.c'),(Join-Path $root 'firmware/common/isp_ra6m3/ra6m3_page_writer.c'))
            if ($case.Bus -eq 'Xmodem') { $files+=(Join-Path $source 'hal/isp/isp_xmodem.c') }
            if ($case.Role -ne 'Transfer') {
                $files+=@((Join-Path $source 'hal/image/ra6m3_image.c'),(Join-Path $source 'hal/image/image_metadata.c'))
            }
            if ($case.Role -ne 'Boot') { $files+=(Join-Path $source 'retarget.c') }
            # The exact selected project's contract initializer is extracted.
            # SDK-bound linked App prefix/metadata sections are checked in ELF,
            # independently of this native runtime test.
            $profile=[IO.File]::ReadAllText((Join-Path $source 'hal/image/image_metadata_profile.c'))
            $marker=$profile.IndexOf('#include "hal_data.h"')
            if ($marker -ge 0) { $profile=$profile.Substring(0,$marker) }
            $profilePath=Join-Path $run.Work ($prefix+'_profile.c')
            [IO.File]::WriteAllText($profilePath,$profile,(New-Object Text.UTF8Encoding($false)))
            $files+=$profilePath
            $objects=@(); $index=0
            foreach ($file in $files) {
                $object=Join-Path $run.Work ($prefix+'_'+$index+'.obj'); $index++
                $fileDefines=@($defines)
                if($file.EndsWith('retarget.c')){$fileDefines+='/Dputchar=Ra6m3TestPutchar'}
                if($file.EndsWith('ra6m3_image.c')){$fileDefines+='/DRa6m3Installed=Ra6m3InstalledActual'}
                & cl /nologo /TC /W4 /WX /c @include @fileDefines ('/Fo'+$object) $file 2>&1 |
                    Tee-Object -FilePath ($prefix+'_compile.log') -Append
                if ($LASTEXITCODE) { throw ('Actual C module compile failed: '+$prefix+' '+$file) }
                $objects+=$object
            }
            # The MCU Xmodem parser has an 8-bit count to save RAM. The PC
            # parser uses the normal layout. Compile both real implementations
            # with distinct symbols instead of accidentally linking unlike ABIs.
            $pcProtocol=@('IspRead32','IspWrite32','IspBytesEqual','IspBytesCopy','IspCrc32','IspEncode','IspDecode','IspStreamInit','IspStreamFeed') |
                ForEach-Object { '/D'+$_+'=Pc'+$_ }
            $hostObject=Join-Path $run.Work ($prefix+'_pc_protocol.obj')
            & cl /nologo /TC /W4 /WX /c @include @pcProtocol ('/Fo'+$hostObject) `
                (Join-Path $source 'hal/isp/isp_protocol.c') 2>&1 | Tee-Object -FilePath ($prefix+'_compile.log') -Append
            if($LASTEXITCODE){throw ('PC protocol compile failed: '+$prefix)}
            $objects+=$hostObject
            $exe=Join-Path $run.Work ($prefix+'.exe')
            foreach ($cpp in @((Join-Path $root 'tests/ra6m3_isp_runtime_tests.cpp'),
                    (Join-Path $root 'src/core/isp_device_client.cpp'),(Join-Path $root 'src/core/firmware_update_profile.cpp'))) {
                $object=Join-Path $run.Work ($prefix+'_'+[IO.Path]::GetFileNameWithoutExtension($cpp)+'.obj')
                $cppDefines=@(if ($cpp.EndsWith('ra6m3_isp_runtime_tests.cpp')) { $defines }
                              elseif($cpp.EndsWith('isp_device_client.cpp')){$pcProtocol})
                & cl /nologo /EHsc /std:c++17 /W4 /WX /c @include @cppDefines ('/Fo'+$object) $cpp 2>&1 |
                    Tee-Object -FilePath ($prefix+'_compile.log') -Append
                if ($LASTEXITCODE) { throw ('Actual C++ test compile failed: '+$prefix+' '+((Get-Content -Tail 8 -LiteralPath ($prefix+'_compile.log')) -join "`n")) }
                $objects+=$object
            }
            & cl /nologo /EHsc ('/Fe'+$exe) @objects 2>&1 | Tee-Object -FilePath ($prefix+'_compile.log') -Append
            if ($LASTEXITCODE) { throw ('Actual runtime test link failed: '+$prefix+' '+((Get-Content -Tail 8 -LiteralPath ($prefix+'_compile.log')) -join "`n")) }
            & $exe 2>&1 | Tee-Object -FilePath ($prefix+'_test.log')
            if ($LASTEXITCODE) { throw ('Runtime assertion failed: '+$prefix) }
            if($case.Bus -ne 'I2C' -and $case.Role -ne 'Transfer') {
                & $exe --bus-failure 2>&1 | Tee-Object -FilePath ($prefix+'_init_failure_test.log')
                if($LASTEXITCODE){throw ('UART initialization failure assertion failed: '+$prefix)}
            }
            if($case.Role -eq 'Boot') {
                & $exe --idle 2>&1 | Tee-Object -FilePath ($prefix+'_idle_test.log')
                if($LASTEXITCODE){throw ('Boot idle assertion failed: '+$prefix)}
            }
        }
        foreach ($bus in @('UART','I2C')) {
            if($Interface -ne 'All' -and $bus -ne $Interface){continue}
            $case=$cases | Where-Object { $_.Bus -eq $bus -and $_.Role -eq 'Transfer' } | Select-Object -First 1
            $prefix=$bus+'_backend';$source=Join-Path $case.Path 'src'
            $include=@(('/I'+(Join-Path $root 'tests/ra6m3_fsp_mock')),('/I'+$source),
                ('/I'+(Join-Path $source 'hal/isp')),('/I'+(Join-Path $source 'hal/device')),
                ('/I'+(Join-Path $source 'hal/image')),('/I'+(Join-Path $root 'src/core')))
            $defines=@('/DISP_DEVICE_TRANSFER');if($bus -eq 'I2C'){$defines+='/DISP_I2C'}
            $files=@((Join-Path $source 'hal/isp/isp_protocol.c'),
                (Join-Path $source ('hal/device/ra6m3_'+$bus.ToLowerInvariant()+'.c')))
            if($bus -eq 'I2C'){$files+=(Join-Path $source 'hal/isp/isp_i2c_mailbox.c')}
            if($bus -eq 'I2C') {
                $maskHeader=Join-Path $run.Work 'ra6m3_i2c_register_masks.h'
                [IO.File]::WriteAllText($maskHeader,(Get-Ra6m3I2cRegisterMasks -DeviceRoot $DeviceRoot))
                $include+=('/FI'+$maskHeader)
            }
            $objects=@();$index=0
            foreach($file in $files){
                $object=Join-Path $run.Work ($prefix+'_'+$index+'.obj');$index++
                & cl /nologo /TC /W4 /WX /c @include @defines ('/Fo'+$object) $file 2>&1 | Tee-Object -FilePath ($prefix+'_compile.log') -Append
                if($LASTEXITCODE){throw ('Bus C compile failed: '+$prefix+' '+((Get-Content -Tail 8 ($prefix+'_compile.log')) -join "`n"))}
                $objects+=$object
            }
            foreach($cpp in @((Join-Path $root 'tests/ra6m3_bus_tests.cpp'),(Join-Path $root 'src/core/isp_device_client.cpp'),
                              (Join-Path $root 'src/core/firmware_update_profile.cpp'))){
                $object=Join-Path $run.Work ($prefix+'_'+[IO.Path]::GetFileNameWithoutExtension($cpp)+'.obj')
                $cppDefines=@(if($cpp.EndsWith('ra6m3_bus_tests.cpp')){$defines})
                & cl /nologo /EHsc /std:c++17 /W4 /WX /c @include @cppDefines ('/Fo'+$object) $cpp 2>&1 | Tee-Object -FilePath ($prefix+'_compile.log') -Append
                if($LASTEXITCODE){throw ('Bus C++ compile failed: '+$prefix+' '+((Get-Content -Tail 8 ($prefix+'_compile.log')) -join "`n"))}
                $objects+=$object
            }
            $exe=Join-Path $run.Work ($prefix+'.exe')
            & cl /nologo /EHsc ('/Fe'+$exe) @objects 2>&1 | Tee-Object -FilePath ($prefix+'_compile.log') -Append
            if($LASTEXITCODE){throw ('Bus test link failed: '+$prefix)}
            & $exe 2>&1 | Tee-Object -FilePath ($prefix+'_test.log')
            if($LASTEXITCODE){throw ('Bus assertion failed: '+$prefix)}
        }
        # Compile each actual role workflow separately; the harness models only
        # physical board/reset and ISP ownership, not the custom_func logic.
        $consoleCases=@($cases | Where-Object { !$BackendOnly -and $_.Role -ne 'Boot' })
        if(!$BackendOnly -and $Interface -eq 'All'){$consoleCases+=[pscustomobject]@{Bus='SCI7';Role='Board';Path=(Split-Path -Parent $baseSource)}}
        foreach($case in $consoleCases) {
            $prefix=$case.Bus+'_'+$case.Role+'_console';$source=Join-Path $case.Path 'src'
            $include=@(('/I'+(Join-Path $root 'tests/ra6m3_fsp_mock')),('/I'+$source),
                ('/I'+(Join-Path $source 'hal/isp')),('/I'+(Join-Path $source 'hal/device')),
                ('/I'+(Join-Path $source 'hal/image')))
            $defines=@();$objects=@();$index=0
            if($case.Role -eq 'Board') {
                $files=@((Join-Path $source 'hal/device/ra6m3_board.c'))
                $harness=Join-Path $root 'tests/ra6m3_board_tests.cpp'
            } else {
                $defines=@(('/DISP_DEVICE_'+$case.Role.ToUpperInvariant()),'/Dputchar=Ra6m3TestPutchar')
                if($case.Bus -eq 'Xmodem'){$defines+='/DISP_XMODEM'}
                if($case.Bus -eq 'I2C'){$defines+='/DISP_I2C'}
                $files=@((Join-Path $source 'custom_func.c'),(Join-Path $source 'retarget.c'))
                $harness=Join-Path $root 'tests/ra6m3_console_tests.cpp'
            }
            foreach($file in $files){
                $object=Join-Path $run.Work ($prefix+'_'+$index+'.obj');$index++
                & cl /nologo /TC /W4 /WX /c @include @defines ('/Fo'+$object) $file 2>&1 | Tee-Object -FilePath ($prefix+'_compile.log') -Append
                if($LASTEXITCODE){throw ('Console C compile failed: '+$prefix)}
                $objects+=$object
            }
            $object=Join-Path $run.Work ($prefix+'_harness.obj')
            $harnessDefines=@($defines | Where-Object { $_ -notlike '/Dputchar=*' })
            & cl /nologo /EHsc /std:c++17 /W4 /WX /c @include @harnessDefines ('/Fo'+$object) $harness 2>&1 | Tee-Object -FilePath ($prefix+'_compile.log') -Append
            if($LASTEXITCODE){throw ('Console harness compile failed: '+$prefix)}
            $objects+=$object;$exe=Join-Path $run.Work ($prefix+'.exe')
            & cl /nologo /EHsc ('/Fe'+$exe) @objects 2>&1 | Tee-Object -FilePath ($prefix+'_compile.log') -Append
            if($LASTEXITCODE){throw ('Console link failed: '+$prefix)}
            & $exe 2>&1 | Tee-Object -FilePath ($prefix+'_test.log')
            if($LASTEXITCODE){throw ('Console assertion failed: '+$prefix)}
        }
    } finally { Pop-Location; $env:TEMP=$previousTemp; $env:TMP=$previousTmp }
} -CollectArtifacts {
    param($run)
    Register-HubArtifactTree -Run $run -Producer 'MSVC nine-role RA6M3 runtime integration tests'
} -Evidence {
    param($run,$outcome,$output)
    foreach ($entry in $hashes) {
        if ((Get-FileHash -LiteralPath $entry.Path -Algorithm SHA256).Hash -cne $entry.Sha256) {
            throw ('Source changed during runtime verification: '+$entry.Path)
        }
    }
    $logs=@{}
    foreach ($file in Get-ChildItem -LiteralPath $run.Work -File -Filter '*.log') {
        $logs[$file.Name]=[IO.File]::ReadAllText($file.FullName)
    }
    $path=Join-Path $root 'docs/internal/verification/ra6m3_derivatives_20261203/runtime_tests.json'
    if ($EvidenceDirectory) { $path=Join-Path $EvidenceDirectory 'runtime_tests.json' }
    [pscustomobject]@{Outcome=$outcome;Cases=$cases;Logs=$logs;Inputs=$hashes;Interface=$Interface;BackendOnly=[bool]$BackendOnly;
        Boundary='Actual project runtime/engines/image verification/page writer; FSP transport, reset and physical Flash are explicit models. No board operation.'} |
        ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 -LiteralPath $path
}
Write-Output $result
if (!$result.Success) { foreach($entry in $result.Errors) { Write-Output $entry.Message }; exit 1 }
