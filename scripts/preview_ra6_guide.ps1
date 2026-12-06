param([int]$Port=8766)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'workspace_paths.ps1')
$web=Get-CompanionPath -Kind Web
& node (Join-Path $PSScriptRoot 'sync_bootloader_guides.mjs') $web --check
if ($LASTEXITCODE) { throw 'Guide projection is stale; synchronize the canonical Markdown sources first.' }
Write-Output ('RA6 Bootloader: http://127.0.0.1:'+$Port+'/slide_boot_loader_for_RA6/')
Write-Output ('Root entry: http://127.0.0.1:'+$Port+'/')
Write-Output 'Local preview only. Ctrl+C stops the server.'
& node (Join-Path $PSScriptRoot 'serve_web_guides.mjs') $web $Port
exit $LASTEXITCODE
