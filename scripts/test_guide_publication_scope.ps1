# Exercise the real classifier in an isolated caller-owned test workspace.
param([Parameter(Mandatory=$true)][string]$WorkRoot)
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')).TrimEnd('\')
$work=[IO.Path]::GetFullPath($WorkRoot).TrimEnd('\')
if(!(Test-Path -LiteralPath $work -PathType Container) -or
   $work -ieq $root -or $work.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase)) {
    throw 'Supply an existing isolated test workspace outside the project.'
}
$fixture=Join-Path $work ('guide-publication-scope-'+[guid]::NewGuid().ToString('N'))
if(Test-Path -LiteralPath $fixture){throw 'Use a fresh caller-owned test workspace.'}
foreach($relative in @('scripts','docs/data')){
    [void](New-Item -ItemType Directory -Path (Join-Path $fixture $relative) -Force)
}
$catalog=Join-Path $fixture 'scripts/github_publish_catalog.ps1'
$scopePath=Join-Path $fixture 'scripts/guide_public_scope.json'
$profilesPath=Join-Path $fixture 'docs/data/device_upgrade_paths.json'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'github_publish_catalog.ps1') -Destination $catalog
$scope=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'guide_public_scope.json') -Raw -Encoding UTF8|ConvertFrom-Json
$profiles=Get-Content -LiteralPath (Join-Path $root 'docs/data/device_upgrade_paths.json') -Raw -Encoding UTF8|ConvertFrom-Json
function Write-Fixture($ScopeValue,$ProfileValue) {
    $ScopeValue|ConvertTo-Json -Depth 12|Set-Content -LiteralPath $scopePath -Encoding UTF8
    ConvertTo-Json -InputObject @($ProfileValue) -Depth 12|Set-Content -LiteralPath $profilesPath -Encoding UTF8
}
function Expect([string]$Path,[bool]$Expected) {
    if((Test-ToolPublicationPath $Path) -ne $Expected){throw "Unexpected classification: $Path"}
    $script:checks++
}
$checks=0
Write-Fixture $scope $profiles
. $catalog
$documents=@('docs/DEVICE_APP_UPGRADE_PATHS_zh-TW.md','docs/Device_App_Upgrade_Guide_zh-TW.pdf',
    'docs/ISP_SERIAL_TRANSPORT_GUIDE_zh-TW.md','docs/ISP_UART_DEVICE_DESIGN_zh-TW.md',
    'docs/ISP_UART_DEVICE_DESIGN_zh-TW.pdf','docs/RH850_BOOTLOADER_ARCHITECTURE_zh-TW.md',
    'docs/RH850_ISP_DEVICE_DESIGN_zh-TW.md','docs/RH850_ISP_DEVICE_DESIGN_zh-TW.pdf',
    'docs/data/device_upgrade_paths.json','scripts/device_upgrade_content.mjs',
    'scripts/verify_device_upgrade_paths.mjs','docs/data/rh850_i2c_update_timing.json',
    'docs/data/rh850_uart_transfer.json','docs/data/rh850_xmodem_transfer.json','docs/data/rh850_uart_update_timing.json',
    'docs/data/rh850_xmodem_update_timing.json')
foreach($path in $documents){Expect $path $true}
$probe=$documents[0]
Write-Fixture $scope (@($profiles)+@{key='unaccepted-uart'})
Expect $probe $false
Write-Fixture $scope @($profiles|Where-Object {$_.key -notin @('rh850-uart','rh850-i2c','rh850-xmodem')})
Expect $probe $false
Write-Fixture $scope (@($profiles)+@($profiles[0]))
Expect $probe $false
Write-Fixture @{schema=1;keys=@($scope.keys)+@($scope.keys[0])} $profiles
Expect $probe $false
Write-Fixture @{schema=2;keys=$scope.keys} $profiles
Expect $probe $false
Write-Fixture @{schema=1;keys=@('RH850-uart')} $profiles
Expect $probe $false
Write-Fixture @{schema=1;keys=@()} @()
Expect $probe $false
Set-Content -LiteralPath $scopePath -Value '{invalid' -Encoding UTF8
Expect $probe $false
Move-Item -LiteralPath $scopePath -Destination ($scopePath+'.saved')
Expect $probe $false
Write-Fixture $scope $profiles
Set-Content -LiteralPath $profilesPath -Value '{invalid' -Encoding UTF8
Expect $probe $false
Move-Item -LiteralPath $profilesPath -Destination ($profilesPath+'.saved')
Expect $probe $false
Write-Fixture $scope $profiles
foreach($path in @('firmware/common/isp_rh850/isp_rh850_uart.c',
    'firmware/common/isp_device/isp_runtime_transport.inc','scripts/sync_isp_runtime.ps1',
    'scripts/prepare_rh850_serial_scfg.ps1','tests/rh850_isp_runtime_tests.cpp',
    'scripts/test_isp_console_runtime.ps1')) {
    Expect $path $true
}
foreach($path in @('docs/internal/private.md','HANDOFF.md',
    'firmware/common/isp_ra6m3/ra6m3_runtime.c','firmware/common/isp_rh850/unreviewed.c')) {
    Expect $path $false
}
$config=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'github_repository.json') -Raw -Encoding UTF8|ConvertFrom-Json
foreach($path in @($documents)+@('scripts/guide_public_scope.json','scripts/test_guide_publication_scope.ps1')) {
    if($path -cnotin $config.allowed_paths){throw "Missing pinned publication path: $path"}
    $checks++
}
foreach($path in $config.allowed_paths){Expect $path $true}
foreach($path in @($config.allowed_paths|Where-Object {$_ -cmatch '^firmware/'})) {
    if($path -cnotin $config.shared_firmware_paths){throw 'Unreviewed firmware entered the Tool updater.'}
    $checks++
}
Write-Output "PASS $checks documentation scope, malformed/missing/duplicate/unaccepted scope and retained firmware exclusions"
