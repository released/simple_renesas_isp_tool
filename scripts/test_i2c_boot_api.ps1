param([Parameter(Mandatory=$true)][string]$DeviceRoot)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$hub=Join-Path (Split-Path -Parent $root) '#READ_ME_FIRST#'
. (Join-Path $hub 'scripts\invoke_hub_test.ps1')
$expected=New-Object 'Collections.Generic.HashSet[string]'
$copies=New-Object 'Collections.Generic.List[string]'
$records=New-Object 'Collections.Generic.List[object]'
$originals=New-Object 'Collections.Generic.List[object]'
$utf8=New-Object Text.UTF8Encoding($false)
$result=Invoke-HubOwnedTest -ProjectRoot $root -Purpose 'isolated I2C Boot shared API compile/budget guards' -MaxBytes 128MB -Action {
    param($run)
    $compiler=Join-Path ${env:ProgramFiles(x86)} 'Renesas Electronics\CS+\CC\CubeSuite+.exe'
    if(!(Test-Path -LiteralPath $compiler)){throw 'Installed CS+ required.'}
    foreach($mcu in @('F13','F24','G16','G22','RH850')){
        $name=if($mcu -eq 'RH850'){'Sample_Project_RH850_S1_ISP_Boot_loader_I2C'}else{'RL78_'+$mcu+'_ISP_Boot_loader_I2C'}
        $source=[IO.Path]::GetFullPath((Join-Path $DeviceRoot $name))
        $copy=Join-Path $run.Work $name
        [void][IO.Directory]::CreateDirectory($copy);$copies.Add($copy)
        $pending=New-Object 'Collections.Generic.Stack[string]';$pending.Push($source)
        while($pending.Count){
            $folder=$pending.Pop()
            foreach($file in Get-ChildItem -LiteralPath $folder -Force){
                if($file.Attributes -band [IO.FileAttributes]::ReparsePoint){throw ('Linked source refused: '+$file.FullName)}
                $relative=$file.FullName.Substring($source.Length+1)
                if(($relative -split '\\')[0] -in @('.git','DefaultBuild','tmp','test_bins','QualityReport')){continue}
                $destination=Join-Path $copy $relative
                if($file.PSIsContainer){[void][IO.Directory]::CreateDirectory($destination);$pending.Push($file.FullName)}else{
                    $originals.Add([pscustomobject]@{Path=$file.FullName;Hash=(Get-FileHash -LiteralPath $file.FullName).Hash})
                    [void]$expected.Add($destination)
                    Copy-Item -LiteralPath $file.FullName -Destination $destination
                }
            }
        }
        $project=Join-Path $copy ($name+'.mtpj')
        $xml=[IO.File]::ReadAllText($project)
        # Relocate the optional SC output in this synthetic copy only; no SC
        # generation occurs during the existing normal build hooks.
        $xml=$xml.Replace($source,$copy).Replace($source.Replace('\','/'),$copy.Replace('\','/'))
        $xml=[regex]::Replace($xml,'<GenerateFileFolder>[^<]*</GenerateFileFolder>',('<GenerateFileFolder>'+(Join-Path $copy 'sc-preview')+'</GenerateFileFolder>'))
        [IO.File]::WriteAllText($project,$xml,$utf8)
        $stdout=Join-Path $run.Work ($mcu+'.stdout');$stderr=Join-Path $run.Work ($mcu+'.stderr')
        [void]$expected.Add($stdout);[void]$expected.Add($stderr)
        $p=Start-Process -FilePath $compiler -ArgumentList ('/br "'+$project+'"') -WorkingDirectory $copy -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
        if(!$p.HasExited){Register-HubTestProcess -Run $run -ProcessId $p.Id}
        $handle=$p.Handle;$p.WaitForExit()
        $text=[IO.File]::ReadAllText($stdout)
        if($text -notmatch 'Build ended\(Error:0, Warning:\d+\)' -or $text -match 'Failed:[1-9]'){
            $text -split '\r?\n'|Select-Object -Last 40|Write-Host;throw ('Isolated Boot build failed: '+$name)
        }
        $records.Add([pscustomobject]@{Project=$name;Passed=$true;Warnings=@($text -split '\r?\n'|Where-Object {$_ -match 'W\d{7}:|Warning:\d+'})})
        Write-Host ('PASS isolated '+$name+' actual target build and existing budget/image guards')
    }
} -CollectArtifacts {
    param($run)
    foreach($file in $expected){if(Test-Path -LiteralPath $file -PathType Leaf){Register-HubArtifact -Run $run -Path $file -Producer 'explicit isolated Boot source/native-log copy'}}
    foreach($copy in $copies){foreach($name in @('DefaultBuild','tmp','generated_projection','sc-preview')){
        $folder=Join-Path $copy $name
        if(Test-Path -LiteralPath $folder){foreach($file in Get-ChildItem -LiteralPath $folder -Recurse -File -Force){Register-HubArtifact -Run $run -Path $file.FullName -Producer 'CS+ build in declared fresh output directory'}}
    }}
} -Evidence {
    param($run,$outcome)
    $changed=@($originals|Where-Object {(Get-FileHash -LiteralPath $_.Path).Hash -cne $_.Hash})
    $dir=Join-Path $root 'tmp\internal\verification\review_20261112'
    [pscustomobject]@{Outcome=$outcome;Builds=$records.ToArray();OriginalSourceFiles=$originals.Count;Changed=$changed;Run=$run.Root}|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $dir 'isolated_boot_builds.json') -Encoding UTF8
    if($changed.Count){throw 'Original Boot source changed during isolated build.'}
}
if(!$result.Success){$result|ConvertTo-Json -Depth 6;throw 'Isolated Boot API verification/finalization failed.'}
$result|Select-Object Success,Outcome,CleanupRemoved
