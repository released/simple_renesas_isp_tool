$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'github_publish_core.ps1')
. (Join-Path $PSScriptRoot 'github_publish_catalog.ps1')
$root=Split-Path -Parent $PSScriptRoot
$config=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'github_repository.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$target=@{HostOnly=$true;ReviewedFirmwarePaths=@($config.shared_firmware_paths)}
$checks=0
foreach($path in @('res/app_icon.ico','res/app_icon.svg','scripts/generate_app_icon.ps1')) {
    if($path -cnotin $config.allowed_paths -or !(Test-ToolPublicationPath $path)) {
        throw ('Approved application icon source is absent from publication scope: '+$path)
    }
    $checks++
}
foreach($path in @('res/unreviewed.ico','docs/internal/icon_candidates_20261219/comparison.png',
                   'docs/internal/icon_release_20261219/resource-verification.json','MANUAL_CLEANUP.md')) {
    if($path -cin $config.allowed_paths) {throw ('Unreviewed icon or local record entered pinned scope: '+$path)}
    $checks++
}
foreach($path in @('firmware/RL78_F24_Bridge_boot/README.md','firmware/RL78_F24_Bridge_app/README.md')) {
    if(!(Test-HostBridgeDocumentationPath $path) -or (Test-PublishHostWithheld $target $path)) { throw 'Host README documentation was withheld.' }
    $checks++
}
foreach($path in @('firmware/RL78_F24_Bridge_boot/custom_func.c','firmware/RL78_F24_Bridge_app/README.en.md',
    'firmware/RL78_F24_Bridge_app/README.md.bak','firmware/RL78_F24_Bridge_app/../README.md')) {
    if(Test-HostBridgeDocumentationPath $path) { throw 'Host README exception accepted another path.' }
    $checks++
}
foreach($path in $config.allowed_paths) {
    if(!(Test-ToolPublicationPath $path)){throw ('Pinned scope is withheld: '+$path)}
    if($path -cmatch '^firmware/' -and (Test-PublishHostWithheld $target $path)) {
        throw ('Shared mirror missing from exact Tool opt-in: '+$path)
    }
    $checks++
}
foreach($path in @('firmware/common/isp_ra6m3/ra6m3_runtime.c',
    'firmware/common/isp_ra6m3/ra6m3_board.c','firmware/common/isp_device/unreviewed.c',
    'firmware/common/isp_rh850/unreviewed.c','mcu/unreviewed.c','sample_projects/unreviewed.c')) {
    if(!(Test-PublishHostWithheld $target $path)){throw ('Unknown firmware entered Tool scope: '+$path)}
    if(Test-ToolPublicationPath $path){throw ('Unknown firmware entered catalog: '+$path)}
    $checks++
}
foreach($path in $config.shared_firmware_paths) {
    if(!(Test-PublishHostWithheld @{HostOnly=$true} $path)) {
        throw 'A firmware opt-in must not change the legacy host-only default.'
    }
    if($path -cnotin $config.allowed_paths){throw 'Shared path is absent from pinned publication scope.'}
    $checks++
}
foreach($path in @('docs/ARCHITECTURE_V2.md','docs/internal/private.json',
    'scripts/test_ra6m3_runtime.ps1','tests/ra6m3_isp_runtime_tests.cpp')) {
    if($path -cin $config.allowed_paths){throw ('Local-only content entered the pinned scope: '+$path)}
    $checks++
}
$catalog='docs/i18n/firmware_readme_zh_tw.json'
$expected=$config.reviewed_content_sha256.$catalog
$accepted=[IO.File]::ReadAllText((Join-Path $root $catalog)).Replace("`r`n","`n").Replace("`r","`n")
Assert-PublishReviewedText $catalog $accepted $expected
$checks++
Assert-PublishReviewedText $catalog ($accepted.Replace("`n","`r`n")+"`r`n") $expected
$checks++
foreach($text in @(($accepted+"`nUnreviewed content"),
    ([IO.File]::ReadAllText((Join-Path $root $catalog))))) {
    if ((Get-PublishReviewedTextHash $text) -ceq $expected) { continue }
    $rejected=$false
    try { Assert-PublishReviewedText $catalog $text $expected }
    catch { $rejected=$_.Exception.Message.StartsWith('Reviewed publication content changed:') }
    if(!$rejected){throw 'Unreviewed mixed catalog was not rejected.'}
    $checks++
}
Write-Output ('PASS '+$checks+' Tool publication scope checks; no Git writes, device access or fixture outputs.')
