param([ValidateSet('Generate','Build')][string]$Phase,
      [Parameter(Mandatory=$true)][string]$Case,
      [string[]]$Names,
      [string]$Parent = 'D:/SourceCode/_Avery_Renesas/CS+')
$ErrorActionPreference = 'Stop'
. 'D:/SourceCode/python/#READ_ME_FIRST#/scripts/test_artifact_lifecycle.ps1'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$caseRoot = [IO.Path]::GetFullPath($Case)
$run = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $caseRoot 'run.local.json') | ConvertFrom-Json
$manifest = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $caseRoot 'initialization.json') | ConvertFrom-Json
if (!$Names -or !@($Names).Count) { $Names = @($manifest.projects | ForEach-Object name) }
foreach ($name in $Names) {
    if ($name -cnotin @($manifest.projects | ForEach-Object name)) { throw ('Project outside exact scope: '+$name) }
}
$sdk = 'C:/Renesas/e2_studio'
$workspace = Join-Path $root ('tmp/ra6m3_e2_'+$run.Id.Substring(0,8))
$stamp = [DateTime]::UtcNow.ToString('yyyyMMdd_HHmmss_fff')
$stdout = Join-Path $run.Work ($Phase+'_'+$stamp+'.stdout.log')
$stderr = Join-Path $run.Work ($Phase+'_'+$stamp+'.stderr.log')
if ($Phase -eq 'Generate') {
    $exe = Join-Path $sdk 'eclipse/e2studio-cli.exe'
    $arguments = @('-data',$workspace,'ease','run','-engine','org.eclipse.ease.lang.python.py4j.engine',
        '-script',(Join-Path $PSScriptRoot 'regenerate_ra6m3_samples.py'),$Parent)+$Names
} else {
    $exe = Join-Path $sdk 'eclipse/e2studioc.exe'
    $arguments = @('-nosplash','--launcher.suppressErrors','-data',$workspace,
        '-application','org.eclipse.cdt.managedbuilder.core.headlessbuild','-no-indexer')
    foreach ($name in $Names) { $arguments += @('-import',([uri](Join-Path $Parent $name)).AbsoluteUri) }
    foreach ($name in $Names) { $arguments += @('-build',($name+'/Debug')) }
}
$quoted = @($arguments | ForEach-Object { '"'+$_+'"' })
$temp = Join-Path $workspace 'process_temp'
[void][IO.Directory]::CreateDirectory($temp)
$previousTemp=$env:TEMP; $previousTmp=$env:TMP
$env:TEMP=$temp; $env:TMP=$temp
try {
$process = Start-Process -FilePath $exe -ArgumentList $quoted -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $stdout -RedirectStandardError $stderr
} finally { $env:TEMP=$previousTemp; $env:TMP=$previousTmp }
$handle = $process.Handle
Register-HubTestProcess -Run $run -ProcessId $process.Id
try {
    $process.WaitForExit()
    $process.Refresh()
    $result = $process.ExitCode
} finally { $process.Dispose() }
$output = [IO.File]::ReadAllText($stdout)
$errorText = [IO.File]::ReadAllText($stderr)
if ($Phase -eq 'Generate') {
    foreach ($name in $Names) {
        if (!$output.Contains('GENERATED='+$name) -or !$output.Contains('PROBLEMS='+$name+':[]')) { $result = 1 }
    }
} elseif ($output.Contains('Build Failed.') -or $output -match '(?m)^.+(?::\d+:\d+:|ld\.lld:)\s*error:') {
    $result = 1
}
[pscustomobject]@{Phase=$Phase;Names=$Names;ExitCode=$result;Stdout=$stdout;Stderr=$stderr} |
    ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 -LiteralPath (Join-Path $caseRoot ($Phase+'_'+$stamp+'.json'))
Write-Output ('SDK '+$Phase+' exit='+$result)
Get-Content -Tail 18 -Encoding UTF8 -LiteralPath $stdout
if ($result -ne 0) { Get-Content -Tail 20 -Encoding UTF8 -LiteralPath $stderr; exit $result }
