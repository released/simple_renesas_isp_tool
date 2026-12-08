param([string]$WebRoot='D:\SourceCode\_Avery_Markdown\web\released.github.io',[switch]$BrowserOnly,
      [string]$EvidenceDirectory='',
      [ValidateSet('operation','device','update')][string[]]$Document=@('operation','device','update'))
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
if(!$EvidenceDirectory){$EvidenceDirectory=Join-Path $root ('tmp\internal\verification\isp_console_'+(Get-Date -Format yyyyMMdd))}
[void][IO.Directory]::CreateDirectory($EvidenceDirectory)
$hub=Join-Path (Split-Path -Parent $root) '#READ_ME_FIRST#'
. (Join-Path $hub 'scripts\invoke_hub_test.ps1')
$declared=New-Object 'Collections.Generic.List[string]'
$guideResults=New-Object 'Collections.Generic.List[string]'
$result=Invoke-HubOwnedTest -ProjectRoot $root -Purpose 'console guide PDF/browser verification' -MaxBytes 128MB -Action {
    param($run)
    function Native([string]$Exe,[string]$Arguments){
        $p=Start-Process -FilePath $Exe -ArgumentList $Arguments -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $run.Work 'stdout.log') -RedirectStandardError (Join-Path $run.Work 'stderr.log')
        if(!$p.HasExited){Register-HubTestProcess -Run $run -ProcessId $p.Id}
        $handle=$p.Handle;$p.WaitForExit()
        if($p.ExitCode){Get-Content (Join-Path $run.Work 'stdout.log') -Tail 12|Write-Host;Get-Content (Join-Path $run.Work 'stderr.log') -Tail 12|Write-Host;throw ('Guide command failed '+$Exe)}
    }
    if(!$BrowserOnly){
    $prepare=Join-Path $run.Work 'prepare.mjs'
    [IO.File]::WriteAllText($prepare,@'
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
const {serialPdfSource}=await import(pathToFileURL(process.argv[2]+'/scripts/serial_guide_content.mjs'));
await writeFile(process.argv[3],await serialPdfSource(process.argv[2],'RL78'));
'@)
    Native (Get-Command node.exe).Source ('"'+$prepare+'" "'+$root+'" "'+(Join-Path $run.Work 'device.md')+'"')
    $docs=@(
        @{Label='operation';Source=(Join-Path $root 'docs\ISP_UART_TOOL_GUIDE_zh-TW.md');Output='ISP_UART_Tool_Operation_zh-TW.pdf';Title='Serial ISP Tool Operation'},
        @{Label='device';Source=(Join-Path $run.Work 'device.md');Output='ISP_UART_DEVICE_DESIGN_zh-TW.pdf';Title='RL78 Serial ISP Device Design'},
        @{Label='update';Source=(Join-Path $root 'docs\UPDATE_VALIDATION_zh-TW.md');Output='UPDATE_VALIDATION_zh-TW.pdf';Title='Firmware Update Validation'})
    $mermaid=Get-Command mmdc.cmd -CommandType Application -ErrorAction SilentlyContinue|Select-Object -First 1
    $mmdc=if($mermaid){$mermaid.Source}else{
        Get-ChildItem -Path (Join-Path $env:LOCALAPPDATA 'npm-cache\_npx\*\node_modules\.bin\mmdc.cmd') -ErrorAction SilentlyContinue|Select-Object -First 1 -ExpandProperty FullName
    }
    if(!$mmdc){throw 'An existing local Mermaid CLI is required; no package installation is performed.'}
    foreach($doc in @($docs|Where-Object {$_.Label -in $Document})){
        $dir=Join-Path $run.Work $doc.Label
        [void][IO.Directory]::CreateDirectory($dir)
        $declared.Add($dir)
        $rendered=Join-Path $dir 'rendered.md'
        Native $env:ComSpec ('/d /s /c ""'+$mmdc+'" -i "'+$doc.Source+'" -o "'+$rendered+'" -a "'+(Join-Path $dir 'diagrams')+'" -e png -b white --size 1800 -j 4"')
        Native (Get-Command python.exe).Source ('"'+(Join-Path $root 'scripts\generate_f13_guide_pdf.py')+'" --source "'+$rendered+'" --output "'+(Join-Path $root ('docs\'+$doc.Output))+'" --title "'+$doc.Title+'" --footer "FirmwareUpgradeTool" --asset-root "'+(Join-Path $root 'docs')+'"')
        $guideResults.Add('PASS regenerated '+$doc.Output)
        Write-Host $guideResults[$guideResults.Count-1]
    }
    }
    $audit=Join-Path $run.Work 'audit.py'
    [IO.File]::WriteAllText($audit,@'
from pathlib import Path
import fitz,json,hashlib,sys
from PIL import Image,ImageDraw
root=Path(sys.argv[1]); out=Path(sys.argv[2])
records=[]
for name in sys.argv[3].split('|'):
 p=root/'docs'/name; doc=fitz.open(p); matches=[]
 for at,page in enumerate(doc):
  text=page.get_text()
  assert text.strip() and 'SourceCode' not in text and '_Avery' not in text
  if ('device_program' in text or '\u653e\u68c4\u4ea4\u6613' in text or '\u4ea4\u6613\u653e\u68c4' in text) and not matches: matches.append(at)
  for block in page.get_text('blocks'):
   assert block[0]>=-1 and block[1]>=-1 and block[2]<=page.rect.width+1 and block[3]<=page.rect.height+1
 assert matches
 page=doc[matches[0]]; page.get_pixmap(matrix=fitz.Matrix(1.4,1.4)).save(out/(p.stem+'_review.png'))
 for first in range(0,len(doc),12):
  count=min(12,len(doc)-first); sheet=Image.new('RGB',(680,330*((count+2)//3)),'white'); draw=ImageDraw.Draw(sheet)
  for offset in range(count):
   pix=doc[first+offset].get_pixmap(matrix=fitz.Matrix(.35,.35),alpha=False)
   image=Image.frombytes('RGB',(pix.width,pix.height),pix.samples)
   x=(offset%3)*225; y=(offset//3)*330
   sheet.paste(image,(x,y+20)); draw.text((x+4,y+3),'Page '+str(first+offset+1),fill='black')
  sheet.save(out/(p.stem+'_sheet_'+str(first//12+1)+'.png'))
 records.append(dict(file=name,pages=len(doc),sha256=hashlib.sha256(p.read_bytes()).hexdigest(),review_page=matches[0]+1))
(out/'pdf.json').write_text(json.dumps(records,indent=2))
print('PASS selected PDFs: text bounds/private-path checks and selected review pages')
'@)
    $pdfNames=@{operation='ISP_UART_Tool_Operation_zh-TW.pdf';device='ISP_UART_DEVICE_DESIGN_zh-TW.pdf';update='UPDATE_VALIDATION_zh-TW.pdf'}
    $selectedPdf=($Document|ForEach-Object {$pdfNames[$_]}) -join '|'
    $pdfReview=Join-Path $run.Work 'pdf-review'
    [void][IO.Directory]::CreateDirectory($pdfReview)
    Native (Get-Command python.exe).Source ('"'+$audit+'" "'+$root+'" "'+$pdfReview+'" "'+$selectedPdf+'"')
    $env:FIRMWARE_BROWSER_WORK=$run.Work
    try{
        Native (Get-Command node.exe).Source ('"'+(Join-Path $root 'scripts\test_web_browser.mjs')+'" "'+$WebRoot+'" /slide_simple_renesas_isp_tool/serial-isp.html#serial-uart0-console /slide_simple_renesas_isp_tool/status-and-reports.html#uart0-local-reset /slide_boot_loader_for_RL78/serial-device.html')
    }finally{Remove-Item Env:FIRMWARE_BROWSER_WORK -ErrorAction SilentlyContinue}
    $guideResults.Add('PASS actual HTTP/browser console guide pages,anchors,tables and narrow layout')
} -CollectArtifacts {
    param($run)
    foreach($name in @('stdout.log','stderr.log','prepare.mjs','device.md','audit.py')){
        $file=Join-Path $run.Work $name
        if(Test-Path -LiteralPath $file -PathType Leaf){Register-HubArtifact -Run $run -Path $file -Producer 'declared PDF/browser verification producer'}
    }
    foreach($dir in $declared){
        foreach($file in Get-ChildItem -LiteralPath $dir -Recurse -File){
            if($file.Name -ne 'rendered.md' -and $file.Name -notmatch '^rendered-\d+\.png$'){throw ('Unknown Mermaid output '+$file.FullName)}
            Register-HubArtifact -Run $run -Path $file.FullName -Producer 'Mermaid renderer in declared fresh document directory'
        }
    }
    $browser=Join-Path $run.Work 'browser'
    $pdfReview=Join-Path $run.Work 'pdf-review'
    if(Test-Path -LiteralPath $pdfReview){foreach($file in Get-ChildItem -LiteralPath $pdfReview -File){Register-HubArtifact -Run $run -Path $file.FullName -Producer 'Selected PDF text audit, review page and bounded contact sheets'}}
    if(Test-Path -LiteralPath $browser){
        # Only this fresh private Chromium profile and its runner outputs.
        foreach($file in Get-ChildItem -LiteralPath $browser -Recurse -File -Force){
            Register-HubArtifact -Run $run -Path $file.FullName -Producer 'private Chromium profile/screenshot producer'
        }
    }
} -Evidence {
    param($run,$outcome)
    $file=Join-Path $EvidenceDirectory 'guides.txt'
    [IO.File]::WriteAllLines($file,@($guideResults)+@('Outcome: '+$outcome,'Run: '+$run.Root))
    $browser=Join-Path $run.Work 'browser'
    $pdfReview=Join-Path $run.Work 'pdf-review'
    if(Test-Path -LiteralPath $pdfReview){foreach($file in Get-ChildItem -LiteralPath $pdfReview -File){Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $EvidenceDirectory $file.Name)}}
    foreach($pattern in @('*serial-isp*anchor.png','*status-and-reports*anchor.png','*serial-device*desktop.png','*serial-isp*narrow.png')){
        $image=Get-ChildItem -LiteralPath $browser -Filter $pattern -File -ErrorAction SilentlyContinue|Select-Object -First 1
        if($image){Copy-Item -LiteralPath $image.FullName -Destination (Join-Path $EvidenceDirectory $image.Name)}
    }
    if($env:FIRMWARE_BROWSER_WIRING -eq '1'){
        foreach($image in Get-ChildItem -LiteralPath $browser -File -Filter '*wiring*.png'){
            Copy-Item -LiteralPath $image.FullName -Destination (Join-Path $EvidenceDirectory $image.Name)
        }
    }
    $browserReceipt=Join-Path $browser 'results.json'
    if(Test-Path -LiteralPath $browserReceipt){Copy-Item -LiteralPath $browserReceipt -Destination (Join-Path $EvidenceDirectory 'browser.json')}
}
if(!$result.Success){$result|ConvertTo-Json -Depth 6;throw 'Guide verification/finalization failed.'}
$result|Select-Object Success,Outcome,CleanupRemoved
