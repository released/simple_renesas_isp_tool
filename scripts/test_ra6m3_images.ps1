param([string]$DeviceRoot='D:/SourceCode/_Avery_Renesas/CS+',
      [string]$HubRoot='D:/SourceCode/python/#READ_ME_FIRST#',
      [switch]$IncludeTargets,
      [string]$EvidenceDirectory)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$projectRoot=Split-Path -Parent $PSScriptRoot
if ($EvidenceDirectory) {
    $EvidenceDirectory=[IO.Path]::GetFullPath($EvidenceDirectory)
    $boundary=[IO.Path]::GetFullPath((Join-Path $projectRoot 'docs/internal/verification')).TrimEnd('\')+'\'
    if (!$EvidenceDirectory.StartsWith($boundary,[StringComparison]::OrdinalIgnoreCase) -or
        !(Test-Path -LiteralPath $EvidenceDirectory -PathType Container)) { throw 'Evidence directory is outside the existing private verification boundary.' }
}
. (Join-Path $HubRoot 'scripts/invoke_hub_test.ps1')

$vswhere=Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
$visualStudio=& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$visualStudio) { throw 'The existing MSVC C/C++ toolchain is required.' }
$vcvars=Join-Path $visualStudio 'Common7/Tools/VsDevCmd.bat'
$environment=& cmd /d /c ('call "'+$vcvars+'" -no_logo -arch=amd64 >nul && set')
if ($LASTEXITCODE) { throw 'MSVC environment initialization failed.' }
foreach ($line in $environment) {
    if ($line -match '^([^=]+)=(.*)$') {
        [Environment]::SetEnvironmentVariable($Matches[1],$Matches[2],'Process')
    }
}

$legacyImages=@()
$templateSource=Join-Path $DeviceRoot 'Sample_Project_RA6M3_UART_printf/src'
$armRoot='C:/Renesas/e2_studio/toolchains/llvm_arm/ATfE-22.1.0-Windows-x86_64'
$armCompiler=Join-Path $armRoot 'bin/clang.exe'
if (!(Test-Path -LiteralPath $armCompiler -PathType Leaf)) { throw 'The selected installed LLVM22.1.0 compiler is required for the isolated module check.' }
$armTarget=@('--target=arm-none-eabi','-mcpu=cortex-m4','-mthumb','-mfpu=fpv4-sp-d16','-mfloat-abi=hard',
    ('--sysroot='+(Join-Path $armRoot 'lib/clang-runtimes/arm-none-eabi')))
foreach ($family in @('F13','F24','G16','G22','RH850')) {
    foreach ($bus in @('UART','I2C','Xmodem')) {
        $name=if ($family -eq 'RH850') {
            'Sample_Project_RH850_S1_ISP_Boot_loader_'+$bus+'_app'
        } else {
            'RL78_'+$family+'_ISP_Boot_loader_'+$bus+'_app'
        }
        $path=Join-Path $DeviceRoot ($name+'/DefaultBuild/'+$name+'_update.bin')
        if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw ('Missing legacy regression input: '+$path) }
        $legacyImages+=$path
    }
}

$targetImages=@()
if ($IncludeTargets) {
    foreach ($bus in @('UART','I2C','Xmodem')) {
        $name='Sample_Project_RA6M3_ISP_Boot_loader_'+$bus+'_app'
        $appRoot=Join-Path $DeviceRoot $name
        $targetImages+=Join-Path $appRoot ('Debug/'+$name+'_update.bin')
        $tests=@(Get-ChildItem -LiteralPath (Join-Path $appRoot 'test_bins/auto') -Filter '*.bin' -File)
        if ($tests.Count -ne 6) { throw ('Expected six packaged test BINs: '+$name) }
        $targetImages+=@($tests | ForEach-Object FullName)
    }
}
$allImages=@($legacyImages)+@($targetImages)
$sourceFiles=@(
    (Join-Path $projectRoot 'src/core/image_vectors.h'),
    (Join-Path $projectRoot 'src/core/isp_device_client.cpp'),
    (Join-Path $projectRoot 'src/core/firmware_update_profile.cpp'),
    (Join-Path $projectRoot 'firmware/common/isp_device/isp_protocol.c'),
    (Join-Path $projectRoot 'tests/ra6m3_image_tests.cpp'),
    (Join-Path $projectRoot 'tests/ra6m3_image_c_harness.c'),
    (Join-Path $projectRoot 'tests/ra6m3_template_tests.cpp'),
    $PSCommandPath)
$sourceFiles+=@(Get-ChildItem -LiteralPath (Join-Path $projectRoot 'firmware/common/isp_ra6m3') -File | ForEach-Object { $_.FullName })
$sourceFiles+=@(Get-ChildItem -LiteralPath $templateSource -Recurse -File | ForEach-Object { $_.FullName })
$sourceHashes=@($sourceFiles | ForEach-Object { [pscustomobject]@{Path=$_;Sha256=(Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash} })
$legacyHashes=@($legacyImages | ForEach-Object { [pscustomobject]@{Path=$_;Sha256=(Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash} })
$targetHashes=@($targetImages | ForEach-Object { [pscustomobject]@{Path=$_;Sha256=(Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash} })

$result=Invoke-HubOwnedTest -ProjectRoot $projectRoot -Purpose 'RA6M3 A3V1 C/PC image contract with 15 unchanged RL78/RH850 BIN regressions; no device writes' -MaxBytes 30MB -Action {
    param($run)
    Push-Location -LiteralPath $run.Work
    try {
        $include=Join-Path $projectRoot 'firmware/common/isp_ra6m3'
        & cl /nologo /TC /W4 /WX /c ('/I'+$include) (Join-Path $projectRoot 'tests/ra6m3_image_c_harness.c') 2>&1 | Tee-Object -FilePath 'compile_c.log'
        if ($LASTEXITCODE) { throw 'Actual shared C validator compilation failed.' }
        & cl /nologo /TC /W4 /WX /c ('/I'+$include) (Join-Path $projectRoot 'firmware/common/isp_ra6m3/ra6m3_page_writer.c') 2>&1 | Tee-Object -FilePath 'compile_page.log'
        if ($LASTEXITCODE) { throw 'Actual RA6M3 page adapter compilation failed.' }
        # Target-independent ABI modules only. This is not an FSP/project build
        # and does not replace FSP generation or the complete IDE project build.
        & $armCompiler --version 2>&1 | Tee-Object -FilePath 'arm_compiler.log'
        if ($LASTEXITCODE) { throw 'Existing Arm compiler version check failed.' }
        & $armCompiler @armTarget -std=c90 -pedantic -Wall -Wextra -Werror ('-I'+$include) -c (Join-Path $projectRoot 'tests/ra6m3_image_c_harness.c') -o arm_vectors.o 2>&1 | Tee-Object -FilePath 'compile_arm_vectors.log'
        if ($LASTEXITCODE) { throw 'Strict C90 Cortex-M4 validator compilation failed.' }
        & $armCompiler @armTarget -std=c90 -pedantic -Wall -Wextra -Werror ('-I'+$include) -c (Join-Path $projectRoot 'firmware/common/isp_ra6m3/ra6m3_page_writer.c') -o arm_page.o 2>&1 | Tee-Object -FilePath 'compile_arm_page.log'
        if ($LASTEXITCODE) { throw 'Strict C90 Cortex-M4 page adapter compilation failed.' }
        & $armCompiler @armTarget -std=c11 -Wall -Wextra -Werror ('-I'+$templateSource) -c (Join-Path $templateSource 'custom_func.c') -o arm_template.o 2>&1 | Tee-Object -FilePath 'compile_arm_template.log'
        if ($LASTEXITCODE) { throw 'Cortex-M4 foreground source compilation failed.' }
        & $armCompiler @armTarget -std=c11 -Wall -Wextra -Werror ('-I'+$templateSource) -c (Join-Path $templateSource 'retarget.c') -o arm_log.o 2>&1 | Tee-Object -FilePath 'compile_arm_log.log'
        if ($LASTEXITCODE) { throw 'Cortex-M4 reference retarget compilation failed.' }
        & $armCompiler @armTarget -std=c11 -Wall -Wextra -Werror ('-I'+$templateSource) -c (Join-Path $templateSource 'misc_config.c') -o arm_misc.o 2>&1 | Tee-Object -FilePath 'compile_arm_misc.log'
        if ($LASTEXITCODE) { throw 'Cortex-M4 reference utility compilation failed.' }
        & cl /nologo /TC /W4 /WX /c (Join-Path $projectRoot 'firmware/common/isp_device/isp_protocol.c') 2>&1 | Tee-Object -FilePath 'compile_protocol.log'
        if ($LASTEXITCODE) { throw 'Existing C wire implementation compilation failed.' }
        $templateIncludes=@(('/I'+$templateSource),('/I'+(Join-Path $templateSource 'hal/device')))
        & cl /nologo /TC /std:c11 /W4 /WX /c @templateIncludes (Join-Path $templateSource 'custom_func.c') (Join-Path $templateSource 'misc_config.c') 2>&1 | Tee-Object -FilePath 'compile_template.log'
        if ($LASTEXITCODE) { throw 'Actual base foreground source compilation failed.' }
        # Rename only the hosted CRT putchar symbol; execute the actual formatter.
        & cl /nologo /TC /std:c11 /W4 /WX /Dputchar=Ra6m3TestPutchar /c @templateIncludes (Join-Path $templateSource 'retarget.c') 2>&1 | Tee-Object -FilePath 'compile_retarget.log'
        if ($LASTEXITCODE) { throw 'Actual reference retarget compilation failed.' }
        & cl /nologo /std:c++17 /EHsc /W4 /WX ('/I'+$include) @templateIncludes ('/I'+(Join-Path $projectRoot 'src/core')) (Join-Path $projectRoot 'tests/ra6m3_image_tests.cpp') (Join-Path $projectRoot 'tests/ra6m3_template_tests.cpp') (Join-Path $projectRoot 'src/core/firmware_update_profile.cpp') (Join-Path $projectRoot 'src/core/isp_device_client.cpp') ra6m3_image_c_harness.obj ra6m3_page_writer.obj isp_protocol.obj custom_func.obj misc_config.obj retarget.obj /Fe:ra6m3_image_tests.exe 2>&1 | Tee-Object -FilePath 'compile_cpp.log'
        if ($LASTEXITCODE) { throw 'Production image-parser test compilation failed.' }
        & .\ra6m3_image_tests.exe @allImages 2>&1 | Tee-Object -FilePath 'tests.log'
        if ($LASTEXITCODE) { throw 'RA6M3 or existing image regression failed.' }
    } finally { Pop-Location }
} -CollectArtifacts {
    param($run)
    foreach ($name in @('ra6m3_image_c_harness.obj','ra6m3_image_tests.obj',
                        'firmware_update_profile.obj','ra6m3_image_tests.exe',
                        'ra6m3_page_writer.obj','custom_func.obj','misc_config.obj','retarget.obj','ra6m3_template_tests.obj',
                        'isp_protocol.obj','isp_device_client.obj','compile_protocol.log',
                        'arm_vectors.o','arm_page.o','arm_compiler.log','compile_arm_vectors.log','compile_arm_page.log',
                        'arm_template.o','arm_log.o','arm_misc.o','compile_arm_template.log','compile_arm_log.log','compile_arm_misc.log',
                        'compile_c.log','compile_page.log','compile_template.log','compile_retarget.log','compile_cpp.log','tests.log')) {
        $path=Join-Path $run.Work $name
        if (Test-Path -LiteralPath $path -PathType Leaf) {
            Register-HubArtifact -Run $run -Path $path -Producer 'MSVC RA6M3 C/production parser test build'
        }
    }
} -Evidence {
    param($run,$outcome,$output)
    $evidence=Join-Path $projectRoot 'docs/internal/verification/ra6m3_bootstrap_20261202/image_tests.json'
    if ($IncludeTargets) { $evidence=Join-Path $projectRoot 'docs/internal/verification/ra6m3_derivatives_20261203/image_tests.json' }
    if ($EvidenceDirectory) { $evidence=Join-Path $EvidenceDirectory 'image_tests.json' }
    foreach ($entry in @($sourceHashes)+@($legacyHashes)+@($targetHashes)) {
        if ((Get-FileHash -LiteralPath $entry.Path -Algorithm SHA256).Hash -cne $entry.Sha256) {
            throw ('Input changed during verification: '+$entry.Path)
        }
    }
    $logs=@{}
    foreach ($name in @('compile_c.log','compile_page.log','compile_protocol.log','compile_template.log','compile_cpp.log','tests.log',
                        'arm_compiler.log','compile_arm_vectors.log','compile_arm_page.log',
                        'compile_arm_template.log','compile_arm_log.log','compile_arm_misc.log','compile_retarget.log')) {
        $path=Join-Path $run.Work $name
        if (Test-Path -LiteralPath $path -PathType Leaf) { $logs[$name]=[IO.File]::ReadAllText($path) }
    }
    $armObjects=@()
    foreach ($name in @('arm_vectors.o','arm_page.o','arm_template.o','arm_log.o','arm_misc.o')) {
        $path=Join-Path $run.Work $name
        if (!(Test-Path -LiteralPath $path -PathType Leaf)) { continue }
        $bytes=[IO.File]::ReadAllBytes($path)
        if ($bytes.Length -lt 52 -or $bytes[0] -ne 127 -or $bytes[1] -ne 69 -or
            $bytes[2] -ne 76 -or $bytes[3] -ne 70 -or $bytes[4] -ne 1 -or $bytes[5] -ne 1 -or
            $bytes[16] -ne 1 -or $bytes[17] -ne 0 -or $bytes[18] -ne 40 -or $bytes[19] -ne 0) {
            throw ('Expected a32-bit little-endian Arm relocatable object: '+$name)
        }
        $armObjects+=[pscustomobject]@{Name=$name;Machine='Arm';Class=32;Endian='little';
            Sha256=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash}
    }
    [pscustomobject]@{Outcome=$outcome;Output=@($output | ForEach-Object { [string]$_ });Logs=$logs;
        SourceInputs=$sourceHashes;LegacyInputs=$legacyHashes;TargetInputs=$targetHashes;Hardware='NOT RUN';
        ArmCompiler='Installed LLVM22.1.0, Cortex-M4F; standalone module compilation only';
        ArmCompileArguments=$armTarget;ArmObjects=$armObjects;
        FspTargetBuild='NOT RUN by this runner; installed FSP6.7.0 target build has separate evidence';
        FspDependentSources='hal_entry.c and ra6m3_board.c are compiled by the separate real e2 studio project build'} |
        ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $evidence -Encoding UTF8
}
$result | Select-Object Success,Outcome,CleanupRemoved,Errors | ConvertTo-Json -Depth 5
if (!$result.Success) { throw 'Image verification or test retirement failed.' }
