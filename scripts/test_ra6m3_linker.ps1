param([string]$DeviceRoot='D:/SourceCode/_Avery_Renesas/CS+',
      [string]$HubRoot='D:/SourceCode/python/#READ_ME_FIRST#',
      [Parameter(Mandatory=$true)][string]$EvidenceDirectory)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$root=Split-Path -Parent $PSScriptRoot
$EvidenceDirectory=[IO.Path]::GetFullPath($EvidenceDirectory)
$boundary=[IO.Path]::GetFullPath((Join-Path $root 'docs/internal/verification')).TrimEnd('\')+'\'
if (!$EvidenceDirectory.StartsWith($boundary,[StringComparison]::OrdinalIgnoreCase) -or
    !(Test-Path -LiteralPath $EvidenceDirectory -PathType Container)) { throw 'Invalid private evidence directory.' }
. (Join-Path $HubRoot 'scripts/invoke_hub_test.ps1')
$cases=@()
foreach($bus in @('UART','I2C','Xmodem')) {
    foreach($role in @('Transfer','Boot','App')) {
        $suffix=if($role -eq 'Transfer'){if($bus -eq 'I2C'){'I2C_Slave_Transfer'}else{$bus+'_Transfer'}}
            elseif($role -eq 'App'){'ISP_Boot_loader_'+$bus+'_app'}else{'ISP_Boot_loader_'+$bus}
        $cases+=@([pscustomobject]@{Role=$role;Name=('Sample_Project_RA6M3_'+$suffix);
            Path=(Join-Path $DeviceRoot ('Sample_Project_RA6M3_'+$suffix))})
    }
}
$inputs=@($PSCommandPath,(Join-Path $root 'firmware/common/isp_ra6m3/tools/prepare_linker.ps1'))
foreach($case in $cases){
    foreach($relative in @('scripts/prepare_linker.ps1','scripts/validate_configuration.ps1',
        'Debug/fsp_gen.lld','ra6m3_project.json','configuration.xml','src/isp_project_config.h',
        'ra_gen/hal_data.c','ra_gen/pin_data.c','ra_gen/bsp_clock_cfg.h')){
        $inputs+=Join-Path $case.Path $relative
    }
}
$hashes=@($inputs | ForEach-Object {[pscustomobject]@{Path=$_;Sha256=(Get-FileHash -LiteralPath $_).Hash}})
$results=[Collections.Generic.List[object]]::new()
$result=Invoke-HubOwnedTest -ProjectRoot $root -Purpose 'Actual nine RA6M3 linker projections across observed FSP whitespace forms and fail-closed anchors' -MaxBytes 10MB -Action {
    param($run)
    $reference=[IO.File]::ReadAllText((Join-Path $DeviceRoot 'Sample_Project_RA6M3_UART_Transfer/Debug/fsp_gen.lld')).Replace("`r`n","`n")
    # Derive controlled variants from actual FSP content. No project is required
    # to retain an old serializer's formatting after a later IDE generation.
    $space=[regex]::Replace($reference,'(?m)^[\t ]+','  ')
    $tab=[regex]::Replace($reference,'(?m)^[\t ]+',"`t`t")
    $expected=@{}
    function CheckProjection($Case,[string]$Source,[bool]$Accepted,[string]$Label){
        $folder=Join-Path $run.Work ([string]$results.Count)
        [void][IO.Directory]::CreateDirectory($folder)
        [IO.File]::WriteAllText((Join-Path $folder 'fsp_gen.lld'),$Source)
        $output=Join-Path $folder 'isp_layout.lld'
        [IO.File]::WriteAllText($output,'PRESERVE PRIOR OUTPUT')
        $errorText='';$messages=@()
        try {$messages=@(& (Join-Path $Case.Path 'scripts/prepare_linker.ps1') -BuildDir $folder)}
        catch {$errorText=$_.Exception.Message}
        if($Accepted){
            if($errorText){throw ($Case.Name+' '+$Label+': '+$errorText)}
            $actual=[IO.File]::ReadAllText($output)
            if(!$actual.Contains('RAM_LENGTH = 0x9FFE0;') -or
                !$actual.Contains('ASSERT(__ddsc_RAM_END <= 0x2007FFE0')){throw 'Handoff RAM guard missing.'}
            if($Case.Role -eq 'App'){
                foreach($token in @('APP_HEADER (rx) : ORIGIN = 0x10000, LENGTH = 0x400',
                    'FLASH_START = 0x10600;','FLASH_LENGTH = 0x1E7A00;',
                    'ASSERT(. <= __flash_vectors$$Base + 448',
                    '.app_crc ALIGN(.,4)','ASSERT(ADDR(.app_crc)+4 <= 0x1F8000')){
                    if(!$actual.Contains($token)){throw ('Missing App invariant: '+$token)}
                }
                if($actual -notmatch '(?s)__flash_readonly_gap\$\$\s*:.*?\}\s*> FLASH\s'){
                    throw 'App initialization table still occupies the vector gap.'
                }
            }elseif($Case.Role -eq 'Boot'){
                foreach($token in @('FLASH_LENGTH = 0xFBC0;','*r_sci_uart.o(.text* .rodata*)',
                    '*r_iic_slave.o(.text* .rodata*)','*ra6m3_board.o(.text* .rodata*)',
                    'ASSERT(__ddsc_FLASH_END <= 0x10000')){
                    if(!$actual.Contains($token)){throw ('Missing Boot RAM/bound invariant: '+$token)}
                }
            }elseif($actual.Contains('APP_HEADER') -or $actual.Contains('FLASH_LENGTH =')){
                throw 'Standalone Transfer gained a Boot/App partition.'
            }
            $normalized=$actual -replace '\s',''
            if(!$expected.ContainsKey($Case.Name)){$expected[$Case.Name]=$normalized}
            elseif($normalized -cne $expected[$Case.Name]){throw 'Whitespace variant changed projected linker tokens.'}
        }else{
            if(!$errorText -or [IO.File]::ReadAllText($output) -cne 'PRESERVE PRIOR OUTPUT'){
                throw 'Invalid projection was accepted or overwrote the prior layout.'
            }
        }
        $results.Add([pscustomobject]@{Project=$Case.Name;Case=$Label;Accepted=$Accepted;Error=$errorText})
    }
    foreach($case in $cases){
        foreach($form in @('Space','Tab','Mixed')){
            $source=if($form -eq 'Space'){$space}else{$tab}
            if($form -eq 'Mixed'){
                $source=[regex]::Replace($source,'(?m)^[\t ]+',' '+"`t"+'   ')
                $source=$source.Replace("SECTIONS`n{", "`tSECTIONS `n `t{")
            }
            foreach($newline in @('LF','CRLF')){
                $input=if($newline -eq 'CRLF'){$source.Replace("`n","`r`n")}else{$source}
                CheckProjection $case $input $true ($form+'_'+$newline)
            }
        }
        $actualInput=[IO.File]::ReadAllText((Join-Path $case.Path 'Debug/fsp_gen.lld'))
        CheckProjection $case $actualInput $true 'Actual generated input'
    }
    foreach($case in @($cases | Where-Object Name -like '*UART*')){
        $anchors=@('KEEP(*(.fixed_vectors))','*bsp_linker.?*(.rodata.*)',
            '*(.ram_from_flash)','*(.ram_code_from_flash)','.flash.endof ALIGN(.,512)')
        if($case.Role -eq 'App'){$anchors+=@('SECTIONS','RAM (rwx)','KEEP(*(.application_vectors))','/***** OPTION_SETTING_OFS0')}
        foreach($anchor in $anchors){
            CheckProjection $case ($tab.Replace($anchor,'REMOVED')) $false ('Missing '+$anchor)
            $duplicate=if($anchor -eq 'SECTIONS'){"SECTIONS`n{"}else{$anchor}
            CheckProjection $case ($tab+"`n"+$duplicate+"`n") $false ('Duplicate '+$anchor)
        }
    }
    Write-Output ('PASS '+$results.Count+' actual linker projection cases; no generated project input modified')
} -CollectArtifacts {
    param($run)
    Register-HubArtifactTree -Run $run -Producer 'Exclusive generated linker projection fixtures'
} -Evidence {
    param($run,$outcome,$output)
    foreach($entry in $hashes){if((Get-FileHash -LiteralPath $entry.Path).Hash -cne $entry.Sha256){throw ('Input changed during verification: '+$entry.Path)}}
    [pscustomobject]@{Outcome=$outcome;Results=$results.ToArray();Inputs=$hashes;Output=$output;
        Boundary='Actual helpers and actual FSP inputs; isolated layout files only; no device access'} |
        ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 -LiteralPath (Join-Path $EvidenceDirectory 'linker_tests.json')
}
Write-Output ($result | Select-Object Success,Outcome,CleanupRemoved,Errors | ConvertTo-Json -Depth 4)
if(!$result.Success){foreach($errorItem in $result.Errors){Write-Output $errorItem.Message};exit 1}
