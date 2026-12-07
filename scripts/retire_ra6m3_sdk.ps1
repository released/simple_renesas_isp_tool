param([Parameter(Mandatory=$true)][string]$Case,
      [switch]$Snapshot,[switch]$Apply)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$projectRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')).TrimEnd('\')
$caseRoot=[IO.Path]::GetFullPath($Case)
if (!$caseRoot.StartsWith((Join-Path $projectRoot 'docs\internal\verification\ra6m3_'),[StringComparison]::OrdinalIgnoreCase)) {
    throw 'Case is outside the RA engineering record boundary.'
}
$run=Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $caseRoot 'run.local.json') | ConvertFrom-Json
if ($run.Id -notmatch '^[a-f0-9]{32}$') { throw 'Invalid run identity.' }
$suffix=$run.Id.Substring(0,8)
$roots=@(
    [IO.Path]::GetFullPath((Join-Path $projectRoot ('tmp/ra6m3_e2_'+$suffix))),
    [IO.Path]::GetFullPath(('D:/SourceCode/_Avery_Renesas/CS+/Sample_Project_RA6M3_UART_Transfer/tmp/e2_'+$suffix)))
$manifestPath=Join-Path $caseRoot 'sdk_cleanup_manifest.json'
function Get-ExactTree([string]$Root) {
    $ancestor=$Root
    while ($ancestor) {
        if (Test-Path -LiteralPath $ancestor) {
            if ((Get-Item -LiteralPath $ancestor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
                throw ('Reparse ancestor: '+$ancestor)
            }
        }
        $ancestor=[IO.Path]::GetDirectoryName($ancestor)
    }
    $pending=[Collections.Generic.Stack[string]]::new()
    if (Test-Path -LiteralPath $Root) { $pending.Push($Root) }
    while ($pending.Count) {
        $item=Get-Item -LiteralPath $pending.Pop() -Force
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw ('Reparse item: '+$item.FullName) }
        $item
        if ($item.PSIsContainer) {
            foreach ($child in Get-ChildItem -LiteralPath $item.FullName -Force) { $pending.Push($child.FullName) }
        }
    }
}
foreach ($process in Get-CimInstance Win32_Process) {
    if ($process.ProcessId -eq $PID) { continue }
    foreach ($root in $roots) {
        if ($process.CommandLine -and $process.CommandLine.IndexOf($root,[StringComparison]::OrdinalIgnoreCase) -ge 0) {
            throw ('SDK workspace is active: '+$process.ProcessId)
        }
    }
}
$tree=@($roots | ForEach-Object { Get-ExactTree $_ })
$files=@($tree | Where-Object { !$_.PSIsContainer })
if ($Snapshot) {
    if ($Apply -or (Test-Path -LiteralPath $manifestPath)) { throw 'Snapshot is one-time and separate from Apply.' }
    # These fresh private workspaces were exclusively created by the selected
    # recorded EASE/CDT invocations; they are not existing user IDE workspaces.
    $entries=@($files | ForEach-Object {
        [pscustomobject]@{Path=$_.FullName;Bytes=$_.Length;Sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash}
    })
    [pscustomobject]@{RunId=$run.Id;Roots=$roots;Producer='Recorded private EASE/CDT FSP6.7.0 invocations';Files=$entries} |
        ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $manifestPath -Encoding UTF8
    return
}
$manifest=Get-Content -Raw -Encoding UTF8 -LiteralPath $manifestPath | ConvertFrom-Json
if ($manifest.RunId -cne $run.Id -or (@($manifest.Roots) -join '|') -cne ($roots -join '|')) { throw 'Scope mismatch.' }
$known=@{}
foreach ($entry in $manifest.Files) {
    if ($known.ContainsKey($entry.Path)) { throw 'Duplicate manifest path.' }
    $known[$entry.Path]=$entry
}
if ($files.Count -ne $known.Count) { throw 'Workspace inventory changed.' }
[long]$bytes=0
foreach ($file in $files) {
    if (!$known.ContainsKey($file.FullName)) { throw ('Unknown file: '+$file.FullName) }
    $entry=$known[$file.FullName]
    if ($file.Length -ne $entry.Bytes -or (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash -cne $entry.Sha256) {
        throw ('Changed file: '+$file.FullName)
    }
    $bytes+=$file.Length
}
if ($Apply) {
    foreach ($file in $files) { Remove-Item -LiteralPath $file.FullName -Force }
    foreach ($directory in @($tree | Where-Object PSIsContainer | Sort-Object { $_.FullName.Length } -Descending)) {
        if (@(Get-ChildItem -LiteralPath $directory.FullName -Force).Count) { throw 'Nonempty directory preserved.' }
        Remove-Item -LiteralPath $directory.FullName -Force
    }
}
$receipt=[pscustomobject]@{Applied=[bool]$Apply;Files=$files.Count;Bytes=$bytes;Roots=$roots}
if ($Apply) { $receipt | ConvertTo-Json -Depth 3 | Set-Content -LiteralPath (Join-Path $caseRoot 'sdk_cleanup.json') -Encoding UTF8 }
$receipt
