param([Parameter(Mandatory=$true)][string]$WebRoot,[switch]$Baseline,[switch]$BrowserOnly,[switch]$Maintenance,[switch]$Reports,[switch]$Findability,[switch]$FlashWorkshop,[switch]$TaskPages,[string]$EvidenceDirectory)
$ErrorActionPreference='Stop'
if($Baseline -and $Maintenance){throw 'Select baseline or maintenance verification separately.'}
if($Reports -and ($Baseline -or $Maintenance)){throw 'Select report verification separately.'}
if($Findability -and ($Reports -or $Maintenance)){throw 'Select findability verification separately.'}
if($TaskPages -and ($Reports -or $Maintenance -or $Findability -or $Baseline -or $FlashWorkshop)){throw 'Select task-page verification separately.'}
if($FlashWorkshop -and ($Reports -or $Maintenance -or $Findability -or $Baseline)){throw 'Select Flash workshop verification separately.'}
$project=Split-Path -Parent $PSScriptRoot
$hub=[IO.Path]::GetFullPath((Join-Path $project '..\#READ_ME_FIRST#'))
. (Join-Path $hub 'scripts\invoke_hub_test.ps1')
$guideEvidenceDirectory=if($Reports -and $env:WEB_REPORT_NARROW_ONLY -eq '1'){Join-Path $project 'docs\internal\web_optimization_20261207_r8_r9\narrow-final'}elseif($Reports){Join-Path $project 'docs\internal\web_optimization_20261207_r8_r9\verified'}elseif($Maintenance){Join-Path $project 'docs\internal\web_optimization_20261207_r5_r7\verified'}else{Join-Path $project ('docs\internal\web_optimization_20261207\'+$(if($Baseline){'baseline-browser'}elseif($env:WEB_OPT_FAST -eq '1'){'keyboard-final'}else{'verified'}))}
if($EvidenceDirectory){
 $guideEvidenceDirectory=[IO.Path]::GetFullPath($EvidenceDirectory)
 $boundary=[IO.Path]::GetFullPath((Join-Path $project 'docs/internal')).TrimEnd('\')+'\'
 if(!$guideEvidenceDirectory.StartsWith($boundary,[StringComparison]::OrdinalIgnoreCase)){throw 'Evidence must remain in project-local docs/internal.'}
}
$result=Invoke-HubOwnedTest -ProjectRoot $project -Purpose 'Accepted guide R1-R4 isolated projection and browser verification' -MaxBytes 600MB -Action {
 param($run)
 $node=(Get-Command node -CommandType Application | Select-Object -First 1).Source
 $runFile=Join-Path $run.Work 'run.json'
 [IO.File]::WriteAllText($runFile,($run|ConvertTo-Json),(New-Object Text.UTF8Encoding($false)))
 Register-HubArtifact -Run $run -Path $runFile -Producer 'Owned test identity'
 $saved=@{}
 foreach($name in @('WEB_TEST_OUTPUT','WEB_TEST_RUN_FILE','WEB_TEST_HUB_ROOT','WEB_OPT_PROFILE_CATALOG')){$saved[$name]=[Environment]::GetEnvironmentVariable($name,'Process')}
 try {
  $env:WEB_TEST_OUTPUT=Join-Path $run.Work 'browser'
  $env:WEB_TEST_RUN_FILE=$runFile
  $env:WEB_TEST_HUB_ROOT=$hub
  $env:WEB_OPT_PROFILE_CATALOG=Join-Path $project 'docs\data\boot_flash_usage.json'
  New-Item -ItemType Directory -Path $env:WEB_TEST_OUTPUT | Out-Null
  if(!$Baseline -and !$BrowserOnly){
   if($TaskPages -and $env:WEB_TASK_MODE -ne 'model-labels'){
    & $node (Join-Path $PSScriptRoot 'test_guide_projection_plan.mjs') $WebRoot $run.Work
    if($LASTEXITCODE){throw 'Task-page projection rejection/recovery failed.'}
   }
   $projectionScript=if($TaskPages -and $env:WEB_TASK_MODE -eq 'readability'){'test_guide_readability.mjs'}elseif($TaskPages -and $env:WEB_TASK_MODE -eq 'model-labels'){'test_guide_model_tasks.mjs'}elseif($TaskPages){'test_guide_task_pages.mjs'}elseif($FlashWorkshop){'test_flash_workshop.mjs'}elseif($Findability){'test_guide_findability.mjs'}elseif($Reports){'test_report_languages.mjs'}elseif($Maintenance){'test_guide_maintenance.mjs'}else{'test_guide_projection_plan.mjs'}
   & $node (Join-Path $PSScriptRoot $projectionScript) $WebRoot $run.Work
   if($LASTEXITCODE){throw 'Planned projection regression failed.'}
   if($Findability){
    & $node (Join-Path $PSScriptRoot 'test_guide_navigation_followup.mjs') $WebRoot $run.Work
    if($LASTEXITCODE){throw 'Guide navigation semantics failed.'}
    & $node (Join-Path $PSScriptRoot 'test_guide_projection_plan.mjs') $WebRoot $run.Work
    if($LASTEXITCODE){throw 'Guide projection rejection/recovery failed.'}
   }
  }
  $mode=if($TaskPages){'--guide-task-pages'}elseif($FlashWorkshop){'--flash-workshop'}elseif($Findability){$(if($Baseline){'--guide-findability-baseline'}else{'--guide-findability'})}elseif($Reports){'--guide-reports'}elseif($Maintenance){'--guide-maintenance'}elseif($Baseline){'--guide-optimization-baseline'}else{'--guide-optimization'}
  $worker=Start-Process -FilePath $node -WindowStyle Hidden -PassThru -ArgumentList @(('"{0}"' -f (Join-Path $WebRoot 'scripts\test_web_runtime.mjs')),$mode) -RedirectStandardOutput (Join-Path $run.Work 'stdout.txt') -RedirectStandardError (Join-Path $run.Work 'stderr.txt')
  [void]$worker.Handle
  Register-HubTestProcess -Run $run -ProcessId $worker.Id
  # Findability includes the added 46 sidebar/locale and legacy journeys.
  $browserLimit=if($Findability){900000}else{480000}
  if(!$worker.WaitForExit($browserLimit)){throw 'Focused guide browser check timed out.'}
  Get-Content (Join-Path $run.Work 'stdout.txt') -Encoding UTF8
  Get-Content (Join-Path $run.Work 'stderr.txt') -Encoding UTF8
  if($worker.ExitCode){throw ('Focused browser exit '+$worker.ExitCode)}
 } finally {foreach($name in $saved.Keys){[Environment]::SetEnvironmentVariable($name,$saved[$name],'Process')}}
} -Teardown {
 param($run)
 foreach($identity in (Read-HubTestRun $run.Root).processes){if(Test-HubProcessAlive $identity){Stop-Process -Id $identity.pid -ErrorAction Stop;Wait-Process -Id $identity.pid -Timeout 15 -ErrorAction SilentlyContinue}}
} -CollectArtifacts {
 param($run)
 foreach($file in Get-ChildItem -LiteralPath $run.Work -File -Recurse -Force){Register-HubArtifact -Run $run -Path $file.FullName -Producer 'Fresh isolated guide fixture, browser profile or generated result'}
} -Evidence {
 param($run)
 New-Item -ItemType Directory -Path $guideEvidenceDirectory -Force | Out-Null
 foreach($name in @('findability-results.json','browser\results-findability.json','browser\results-findability-baseline.json','browser\finder-en-desktop.png','browser\finder-zh-narrow.png','report-results.json','browser\results-reports.json','browser\results-reports-narrow.json','browser\report-en-narrow.png','browser\skip-en-desktop.png','stdout.txt','stderr.txt','maintenance-results.json','browser\results-maintenance.json','browser\runtime-unavailable-en.png','browser\runtime-unavailable-zh-Hant.png','projection-results.json','browser\results-optimization.json','browser\optimization.png','browser\view-failure.png','browser\RA6_BOOTLOADER_zh-Hant.pdf','browser\RA6_BOOTLOADER_en.pdf','browser\RL78_BOOT_APP_PORTING_GUIDE_zh-TW.pdf','browser\RH850_BOOT_APP_PORTING_GUIDE_zh-TW.pdf')){
  $path=Join-Path $run.Work $name
  if(Test-Path -LiteralPath $path){Copy-Item -LiteralPath $path -Destination (Join-Path $guideEvidenceDirectory (Split-Path -Leaf $name))}
 }
 if($TaskPages){foreach($name in @('readability-results.json','browser/readability-browser.json','browser/readability-serial-isp-1366.png','browser/readability-serial-wiring-390.png','browser/readability-reports-and-recovery-1366.png','model-task-results.json','browser/task-model-results.json','browser/model-task-1366.png','browser/model-task-390.png','browser/task-results.json','browser/task-tool-bookmarks.json','browser/task-1366.png','browser/task-390.png')){if(Test-Path -LiteralPath (Join-Path $run.Work $name)){Copy-Item -LiteralPath (Join-Path $run.Work $name) -Destination $guideEvidenceDirectory}}}
 if($Findability){foreach($name in @('navigation-results.json','browser/navigation-followup.json','browser/serial-protocol-en-1366.png','browser/serial-protocol-zh-390.png','browser/wiring-all-models-390.png')){if(Test-Path -LiteralPath (Join-Path $run.Work $name)){Copy-Item -LiteralPath (Join-Path $run.Work $name) -Destination $guideEvidenceDirectory}}}
 if($FlashWorkshop -or $TaskPages){foreach($file in Get-ChildItem -LiteralPath (Join-Path $run.Work 'browser') -File | Where-Object {$_.Name -like 'FLASH_LIBRARY_*' -or $_.Name -like 'workshop-*'}){Copy-Item -LiteralPath $file.FullName -Destination $guideEvidenceDirectory}}
}
$result.Output | ForEach-Object {Write-Host $_}
$result | Select-Object Success,Outcome,CleanupRemoved,Errors | ConvertTo-Json -Depth 5
if(!$result.Success){exit 1}
