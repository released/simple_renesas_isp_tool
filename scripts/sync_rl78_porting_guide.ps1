param([string]$WebRoot='', [switch]$CheckOnly)
$ErrorActionPreference='Stop'
$repo=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'workspace_paths.ps1')
$WebRoot=Get-CompanionPath -Kind Web -ExplicitPath $WebRoot
# Compatibility entry: the common planner owns complete content and both languages.
$arguments=@((Join-Path $PSScriptRoot 'sync_bootloader_guides.mjs'),$WebRoot)
if($CheckOnly){$arguments+='--check'}
& node @arguments
if($LASTEXITCODE){throw 'Common guide projection failed.'}
Write-Host 'PASS: RL78 porting uses the common guide generation/check entry.'
