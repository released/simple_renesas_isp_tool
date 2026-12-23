$ErrorActionPreference='Stop'
$repo=Split-Path -Parent $PSScriptRoot
$hub=Join-Path (Split-Path -Parent $repo) '#READ_ME_FIRST#'
. (Join-Path $hub 'scripts/invoke_hub_test.ps1')
. (Join-Path $PSScriptRoot 'github_publish_core.ps1')
. (Join-Path $PSScriptRoot 'github_publish_candidate.ps1')
$bindings=@{}
foreach($relative in @('scripts/github_publish.ps1','scripts/github_publish_core.ps1','scripts/github_publish_candidate.ps1','scripts/test_tool_candidate_publication.ps1')) {
    $bindings[$relative]=Get-HubHash (Join-Path $repo $relative)
}
$script:checks=New-Object 'Collections.Generic.List[string]'
function Assert-Case([bool]$Value,[string]$Label){if(!$Value){throw $Label};$script:checks.Add($Label)}
function Reject-Case([scriptblock]$Action,[string]$Pattern,[string]$Label){
    $rejected=$false
    try {& $Action|Out-Null} catch {if($_.Exception.Message -notmatch $Pattern){throw};$rejected=$true}
    Assert-Case $rejected $Label
}
$result=Invoke-HubOwnedTest -ProjectRoot $repo -Purpose 'Tool candidate publication actual helpers/entry and local Git only' -MaxBytes 16MB -Action {
    param($run)
    $fixture=Join-Path $run.Work 'tool';[void][IO.Directory]::CreateDirectory($fixture)
    function Put([string]$Relative,[string]$Text){
        $path=Assert-HubPath $run.Work (Join-Path $fixture $Relative)
        [void][IO.Directory]::CreateDirectory((Split-Path -Parent $path))
        [IO.File]::WriteAllText($path,$Text,(New-Object Text.UTF8Encoding($false)))
    }
    $helpers=@('github_publish.ps1','github_publish_core.ps1','github_publish_candidate.ps1','github_publish_catalog.ps1')
    foreach($name in $helpers){Put ('scripts/'+$name) ([IO.File]::ReadAllText((Join-Path $PSScriptRoot $name)))}
    Put 'README.md' "# Fixture Tool`n"
    Put '.gitignore' "/docs/internal/`n/firmware/`n"
    Put 'FirmwareUpgradeTool.vcxproj' '<Project><ItemGroup><ClCompile Include="src/main.cpp"/><ResourceCompile Include="FirmwareUpgradeTool.rc"/></ItemGroup></Project>'
    Put 'FirmwareUpgradeTool.rc' 'IDI_ICON ICON "res/app.ico"'
    Put 'res/app.ico' 'synthetic resource; no resource compiler is run'
    $initial="#include `"accepted.h`"`nint main(){return 0;}`n"
    Put 'src/main.cpp' $initial;Put 'src/accepted.h' "#pragma once`n"
    $config=@{publication_enabled=$true;repository='fixture/tool';visibility='PRIVATE';branch='main';readme_title='Fixture Tool';
        identity_files=@('README.md','FirmwareUpgradeTool.vcxproj');delivery_files=@();shared_firmware_paths=@();reviewed_content_sha256=@{};
        allowed_paths=@('src/main.cpp','src/accepted.h','src/new.h','res/app.ico','FirmwareUpgradeTool.rc','FirmwareUpgradeTool.vcxproj')}
    Put 'scripts/github_repository.json' ($config|ConvertTo-Json -Depth 8)
    [void](Invoke-PublishGit $fixture @('init','-b','main'))
    [void](Invoke-PublishGit $fixture @('config','user.name','Synthetic publisher fixture'))
    [void](Invoke-PublishGit $fixture @('config','user.email','fixture@example.invalid'))
    $tracked=@('README.md','.gitignore','FirmwareUpgradeTool.vcxproj','FirmwareUpgradeTool.rc','res/app.ico','src/main.cpp','src/accepted.h','scripts/github_repository.json')+@($helpers|ForEach-Object {'scripts/'+$_})
    [void](Invoke-PublishGit $fixture (@('add','--')+$tracked))
    [void](Invoke-PublishGit $fixture @('commit','-m','Synthetic accepted base'))
    [void](Invoke-PublishGit $fixture @('remote','add','origin','https://github.com/fixture/tool.git'))
    $head=(Invoke-PublishGit $fixture @('rev-parse','HEAD')).Text
    $target=@{Root=$fixture;Branch='main';Repository='fixture/tool';Visibility='PRIVATE';Remote='https://github.com/fixture/tool.git';Title='Fixture Tool';
        IdentityFiles=@('README.md','FirmwareUpgradeTool.vcxproj');DeliveryFiles=@();HostOnly=$true;ReviewedFirmwarePaths=@();ValidateToolCandidate=$true;ScopePaths=@('src/main.cpp')}
    function Plan {return New-PublishPlan $target -LocalOnly}
    # HEAD plus one approved edit must ignore the unselected U5L worktree include.
    Put 'src/main.cpp' ($initial+"// selected maintenance`n")
    Put 'src/accepted.h' "#include `"../firmware/common/isp_u5l/u5l_image_contract.h`"`n"
    Put 'firmware/common/isp_u5l/u5l_image_contract.h' 'withheld local fixture'
    $plan=Plan
    Assert-Case (@($plan.Dependencies|Where-Object {$_.Path -eq 'src/accepted.h' -and $_.Origin -eq 'HEAD'}).Count -eq 1) 'unselected dirty header resolves from HEAD'
    Assert-Case (@($plan.Dependencies|Where-Object {$_.Path -like '*isp_u5l*'}).Count -eq 0) 'withheld local header is not silently included'
    $target.ScopePaths=@('src/main.cpp','src/accepted.h')
    Reject-Case {Plan} 'Missing Tool candidate quoted include' 'selected U5L-dependent source fails before staging'
    $target.ScopePaths=@('src/main.cpp')
    Put 'src/main.cpp' "#include `"new.h`"`nint main(){return 0;}`n";Put 'src/new.h' '#pragma once'
    Reject-Case {Plan} 'Missing Tool candidate quoted include' 'unselected new normal header is also missing'
    $target.ScopePaths=@('src/main.cpp','src/new.h')
    $plan=Plan
    Assert-Case (@($plan.Dependencies|Where-Object {$_.Path -eq 'src/new.h' -and $_.Origin -eq 'selected'}).Count -eq 1) 'explicitly selected normal header resolves'
    $snapshot=$plan.Snapshot;Put 'src/new.h' '// changed after plan'
    Reject-Case {Get-PublishCandidateDependencies $target $snapshot} 'Candidate source changed' 'selected file drift rejects stale candidate'
    $target.ScopePaths=@('src/accepted.h')
    $snapshot=Get-PublishSnapshot $target
    $snapshot.Entries['src/accepted.h']=@{Hash='deleted';Blob='';Mode=''}
    Reject-Case {Get-PublishCandidateDependencies $target $snapshot} 'Missing Tool candidate quoted include' 'planned header deletion cannot fall back to HEAD/local bytes'
    $target.ScopePaths=@('src/main.cpp')
    Put 'src/main.cpp' "#include `"../../../outside.h`"`n"
    Reject-Case {Plan} 'escaped project' 'quoted include cannot escape the repository'
    Put 'src/main.cpp' "#include PICKED_HEADER`n"
    Reject-Case {Plan} 'Unsupported macro include' 'macro include requires explicit dependency review'
    Put 'src/main.cpp' "#include `"tool_build_identity.h`"`n"
    Reject-Case {Plan} 'not bound to its pre-build' 'generated-header name alone does not authorize a missing dependency'
    Put 'src/main.cpp' "#include `"another.generated.h`"`n"
    Reject-Case {Plan} 'Missing Tool candidate quoted include' 'unrecognized generated header is not exempt'
    Put 'src/main.cpp' ($initial+"// selected maintenance`n")
    $target.ScopePaths=@('res/app.ico')
    $snapshot=Get-PublishSnapshot $target;$snapshot.Entries['res/app.ico']=@{Hash='deleted';Blob='';Mode=''}
    Reject-Case {Get-PublishCandidateDependencies $target $snapshot} 'Missing Tool candidate resource' 'planned resource deletion is detected'
    $snapshot=Get-PublishSnapshot $target
    $snapshot.Entries['scripts/github_publish_candidate.ps1']=@{Hash='deleted';Blob='';Mode=''}
    Reject-Case {Get-PublishCandidateDependencies $target $snapshot} 'Missing Tool candidate build dependency' 'publisher cannot be released without its imported helper'
    $target.ScopePaths=@('src/main.cpp')
    # Invoke the actual copied entry; --CheckLocal cannot contact GitHub.
    function Invoke-Entry([int]$Expected,[string]$Pattern,[string]$Label){
        Put 'docs/internal/scope.json' (ConvertTo-Json -InputObject @($target.ScopePaths))
        $start=New-Object Diagnostics.ProcessStartInfo
        $start.FileName=(Get-Command powershell.exe -CommandType Application|Select-Object -First 1).Source
        $start.Arguments='-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "'+(Join-Path $fixture 'scripts/github_publish.ps1')+'" -CheckLocal -ScopeFile docs/internal/scope.json'
        $start.UseShellExecute=$false;$start.CreateNoWindow=$true;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true
        $process=New-Object Diagnostics.Process;$process.StartInfo=$start
        try {
            [void]$process.Start();$stdout=$process.StandardOutput.ReadToEndAsync();$stderr=$process.StandardError.ReadToEndAsync()
            if(!$process.HasExited){Register-HubTestProcess -Run $run -ProcessId $process.Id}
            if(!$process.WaitForExit(30000)){$process.Kill();$process.WaitForExit();throw 'Owned fixture entry timed out'}
            $output=$stdout.Result+$stderr.Result
            Assert-Case ($process.ExitCode -eq $Expected -and $output -match $Pattern) $Label
        } finally {$process.Dispose()}
    }
    Invoke-Entry 0 'Tool candidate compile dependencies resolved' 'actual entry accepts scoped maintenance preview'
    $target.ScopePaths=@('src/main.cpp','src/accepted.h')
    $entrySource=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'github_publish.ps1'))
    $binding=';ValidateToolCandidate=$true'
    if([regex]::Matches($entrySource,[regex]::Escape($binding)).Count -ne 1){throw 'Candidate validation entry binding changed'}
    try {
        Put 'scripts/github_publish.ps1' ($entrySource.Replace($binding,''))
        Invoke-Entry 0 'Repository: fixture/tool' 'negative control reproduces missing entry validation binding'
    } finally {Put 'scripts/github_publish.ps1' $entrySource}
    Invoke-Entry 1 'Missing Tool candidate quoted include' 'actual entry rejects selected U5L dependency before staging'
    Assert-Case ((Invoke-PublishGit $fixture @('rev-parse','HEAD')).Text -ceq $head) 'success/failure preview leaves HEAD unchanged'
    Assert-Case (!(Invoke-PublishGit $fixture @('diff','--cached','--name-only')).Text) 'success/failure preview leaves index empty'
    # Exercise the actual pre-commit and pre-push path against an owned local bare remote.
    $target.ScopePaths=@('src/main.cpp');$bare=Join-Path $run.Work 'remote.git'
    [void](Invoke-PublishProcess git @('init','--bare','--initial-branch=main',$bare))
    [void](Invoke-PublishGit $fixture @('remote','set-url','origin',$bare));$target.Remote=$bare
    [void](Invoke-PublishGit $fixture @('push','origin','HEAD:refs/heads/main'))
    $probe={param($t)
        $sha=(Invoke-PublishGit $t.Root @('ls-remote','--exit-code','origin','refs/heads/main')).Text.Split([char]9)[0]
        return @{Repository=$t.Repository;Visibility='PRIVATE';Sha=$sha}
    }
    $plan=New-PublishPlan $target -Probe $probe
    Invoke-PublishPlan $plan 'Synthetic scoped maintenance' -Probe $probe|Out-Null
    $local=(Invoke-PublishGit $fixture @('rev-parse','HEAD')).Text
    Assert-Case ((& $probe $target).Sha -ceq $local) 'ordinary local push matches candidate commit SHA'
    $files=(Invoke-PublishGit $fixture @('diff-tree','--no-commit-id','--name-only','-r','HEAD')).Text
    Assert-Case ($files -ceq 'src/main.cpp') 'only explicit maintenance file enters the commit'
    Assert-Case ([IO.File]::ReadAllText((Join-Path $fixture 'src/accepted.h')) -match 'isp_u5l') 'unselected local U5L work survives publication'
} -CollectArtifacts {
    param($run)
    Register-HubArtifactTree -Run $run -Producer 'exclusive synthetic source/Git/helper/entry fixture producer'
}
$evidence=Join-Path $repo 'docs/internal/publication_candidate_20261223/tests.json'
$sourceUnchanged=$true
foreach($relative in $bindings.Keys){if((Get-HubHash (Join-Path $repo $relative)) -cne $bindings[$relative]){$sourceUnchanged=$false}}
Write-HubJson $evidence @{success=($result.Success -and $sourceUnchanged);source_unchanged=$sourceUnchanged;bindings=$bindings;cleanup=$result.CleanupRemoved;errors=$result.Errors;cases=$script:checks.ToArray();hardware=$false;network=$false}
if(!$sourceUnchanged){throw 'Candidate publication sources changed during verification'}
if(!$result.Success){$result|ConvertTo-Json -Depth 5|Write-Host;throw 'Candidate publication checks or owned cleanup failed'}
Write-Host ('PASS '+$script:checks.Count+' candidate publication checks; fixture retired')
