# Shared single-owner web projection. Non-owner pages contain links, not copies.
. (Join-Path $PSScriptRoot 'web_guide_layout.ps1')
function ConvertTo-PublicSerialGuide {
    param([string]$Section, [string]$Canonical)
    if ($Section -cnotin @('UART_TOOL_GUIDE','SERIAL_DEVICE_GUIDE','RL78_PORTING')) { return $Canonical }
    $profiles = [IO.File]::ReadAllText((Join-Path $PSScriptRoot '..\docs\data\device_upgrade_paths.json')) | ConvertFrom-Json
    $scope = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'guide_public_scope.json')) | ConvertFrom-Json
    if ($scope.schema -ne 1 -or !$scope.keys -or
        @($scope.keys | Select-Object -Unique).Count -ne @($scope.keys).Count) {
        throw 'Invalid explicit public guide scope.'
    }
    if (Compare-Object @($scope.keys) @($profiles.key)) {
        throw 'Guide profiles differ from the explicitly accepted public keys.'
    }
    $rh850I2cPublished = $profiles.key -contains 'rh850-i2c'
    $rh850XmodemPublished = $profiles.key -contains 'rh850-xmodem'
    $rh850UartPublished = $profiles.key -contains 'rh850-uart'
    # Preserve full engineering documents; project only the accepted web scope.
    $text = $Canonical.Replace("`r`n", "`n")
    $showG22Wiring = $profiles.key -contains 'g22-i2c' -and $profiles.key -contains 'g22-uart' -and
        $profiles.key -contains 'g22-xmodem'
    if ($showG22Wiring) {
        $text = $text.Replace('F13、F24、G16、G22、RH850', 'F13、F24、G16、G22')
        $text = $text.Replace('F13／F24／G22／RH850', 'F13／F24／G22')
    } else {
        $text = [regex]::Replace($text, '(?m)^\| G22[^\n]*\n', '')
        $text = $text.Replace('F13、F24、G16、G22、RH850', 'F13、F24、G16')
        $text = $text.Replace('F13、F24、G16、G22', 'F13、F24、G16')
        $text = $text.Replace('F13／F24／G22／RH850', 'F13／F24')
        $text = $text.Replace('F24、G16、G22', 'F24、G16').Replace('G16／G22', 'G16')
    }
    if ($Section -ceq 'UART_TOOL_GUIDE') {
        if (!$showG22Wiring) {
            $text = $text.Replace('，G22 使用其工程的 SAU0 路由', '')
            $text = $text.Replace('G16 FPB schematic R12TU0180EJ、G22 FPB schematic R20UT5122EJ。', 'G16 FPB schematic R12TU0180EJ。')
            $text = $text.Replace('F13、F24、G16 或 G22', 'F13、F24 或 G16')
        }
        if ($rh850I2cPublished) {
            $i2c = 'https://released.github.io/slide_boot_loader_for_RH850/i2c-device.html#upgrade-rh850-i2c'
            $wiring = 'https://released.github.io/slide_boot_loader_for_RH850/serial-device.html#rh850-serial-wiring'
            $text = [regex]::Replace($text, '(?m)^RH850 的 RLIN31／RIIC1[^\n]*$', "RH850 UART／Xmodem、I2C 與獨立 Log 接線見 [RH850 接線速查]($wiring)。")
            $text = [regex]::Replace($text, '(?m)^RH850 工程名稱與安裝檔[^\n]*$', "RH850 I2C 的配對工程、安裝 HEX 和更新 BIN 見 [RH850 I2C 映像]($i2c)。")
            if ($rh850XmodemPublished) {
                $xmodem = 'https://released.github.io/slide_boot_loader_for_RH850/xmodem-device.html#upgrade-rh850-xmodem'
                $text = [regex]::Replace($text, '(?m)^RH850 I2C 的配對工程[^\n]*$', "RH850 的配對工程、安裝 HEX 和更新 BIN 見 [I2C 映像]($i2c)／[Xmodem 映像]($xmodem)。")
                if ($rh850UartPublished) {
                    $uart = 'https://released.github.io/slide_boot_loader_for_RH850/uart-device.html#upgrade-rh850-uart'
                    $text = [regex]::Replace($text, '(?m)^RH850 的配對工程[^\n]*$', "RH850 的配對工程、安裝 HEX 和更新 BIN 見 [UART 映像]($uart)／[I2C 映像]($i2c)／[Xmodem 映像]($xmodem)。")
                }
            }
        } else {
            $text = $text.Replace('RH850 的 RLIN31／RIIC1、獨立 Log 及 EVM 腳位集中於 [RH850 平台配置]', 'RH850 串列主題僅列共用協定參考，不提供配對工程；[公開範圍]')
            $text = $text.Replace('RH850 工程名稱與安裝檔集中於 [RH850 工程與建置]', 'RH850 串列配對工程與安裝檔不在公開範圍；[共用協定參考]')
        }
        if (!$rh850I2cPublished -and !$rh850XmodemPublished -and !$rh850UartPublished) {
            $text = $text.Replace('使用既有 CS+ 與 Windows PowerShell；RL78 使用 CC-RL，RH850 使用 CC-RH。', '使用既有 CS+、CC-RL 與 Windows PowerShell。')
            $text = $text.Replace('燒錄器安裝8-KiB Boot；RH850 安裝檔見上述平台建置章節', '燒錄器安裝8-KiB Boot')
        }
    }
    return $text
}
function Get-WebGuideProjection {
    param([string]$Section, [string]$Folder, [string]$Canonical)
    $catalog = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'web_guide_sections.json')) | ConvertFrom-Json
    $entry = $catalog.PSObject.Properties[$Section]
    if (!$entry) { throw "Unknown guide section: $Section" }
    $config = $entry.Value
    if ($config.PSObject.Properties['deferred'] -and $config.deferred) {
        return "<!-- ${Section}_BEGIN -->`n<!-- ${Section}_END -->"
    }
    if ($Folder -ceq $config.owner) {
        $Canonical = ConvertTo-PublicSerialGuide -Section $Section -Canonical $Canonical
        if ($Section -ceq 'DEVICE_WORKSHOP') {
            return [regex]::Replace($Canonical,'(?s)<a id="device-update-timing"></a>.*?(?=<!-- DEVICE_WORKSHOP_END -->)',
                "[App update measurements](experiments.html#device-update-timing).`n")
        }
        return $Canonical
    }
    $layout = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'web_guide_layout.json')) | ConvertFrom-Json
    $page = $layout.PSObject.Properties[$config.owner].Value.sections.PSObject.Properties[$Section].Value
    if (!$page) { throw "Missing owner chapter for $Section" }
    $url = 'https://released.github.io/'+$config.owner+'/'+$page+'.html#'+$config.anchor
    if ($config.PSObject.Properties['entry']) { $url='https://released.github.io/'+$config.owner+'/'+$config.entry }
    $linkText=$config.title
    return "<!-- ${Section}_BEGIN -->`n<a id=`"$($config.anchor)`"></a>`n`n## $($config.title)`n`n[$linkText]($url)`n<!-- ${Section}_END -->"
}

function Sync-WebGuideSection {
    param([string]$Section, [string]$SourcePath, [string]$WebRoot,
          [switch]$CheckOnly, [string[]]$DocTargets = @())
    if ($Section -cin @('UPDATE_EVIDENCE','UART_TOOL_GUIDE','SERIAL_DEVICE_GUIDE')) {
        & node (Join-Path $PSScriptRoot 'sync_bootloader_guides.mjs') $WebRoot $(if ($CheckOnly) {'--check'})
        if ($LASTEXITCODE) { throw 'Task-owned update guide projection failed.' }
        return
    }
    $pattern = '(?s)<!-- '+$Section+'_BEGIN -->.*?<!-- '+$Section+'_END -->'
    $source = [IO.File]::ReadAllText($SourcePath)
    $blocks = [regex]::Matches($source,$pattern)
    if ($blocks.Count -ne 1) { throw "Expected one canonical section: $Section" }
    $canonical = $blocks[0].Value
    $targets = @()
    foreach ($folder in @('slide_boot_loader_for_RL78','slide_simple_renesas_isp_tool')) {
        $targets += @{Path=(Get-WebGuideSectionPath -WebRoot $WebRoot -Folder $folder -Section $Section);Folder=$folder}
    }
    foreach ($path in $DocTargets) { $targets += @{Path=$path;Folder='docs'} }
    $updates = @()
    # Validate all marker counts and expected projections before writing any file.
    foreach ($target in $targets) {
        $text = [IO.File]::ReadAllText($target.Path)
        $matches = [regex]::Matches($text,$pattern)
        if ($matches.Count -ne 1) { throw "Expected one $Section block: $($target.Path)" }
        $expected = Get-WebGuideProjection -Section $Section -Folder $target.Folder -Canonical $canonical
        if ($CheckOnly) {
            if ($matches[0].Value.Replace("`r`n","`n") -cne $expected.Replace("`r`n","`n")) {
                throw "Guide projection differs: $($target.Path) / $Section"
            }
        } else {
            $replacement = $expected
            $updates += @{Path=$target.Path;Text=[regex]::Replace($text,$pattern,
                [Text.RegularExpressions.MatchEvaluator]{param($m) $replacement})}
        }
    }
    foreach ($update in $updates) {
        [IO.File]::WriteAllText($update.Path,$update.Text,(New-Object Text.UTF8Encoding($false)))
    }
    Write-Host "PASS: single-owner guide section $Section synchronized/verified."
}
