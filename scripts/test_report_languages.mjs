// Focused report/shell checks; outputs belong to the caller's registered work.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {prepareReportShell,reportPaths,reportOutput} from './guide_report_shell.mjs';
import {readerFiles} from './sync_guide_languages.mjs';
const tool=resolve(fileURLToPath(new URL('../',import.meta.url)));
const [web,work]=process.argv.slice(2);assert.ok(web&&work,'Explicit website and registered work required');
const paths=await reportPaths(tool);
for(const path of paths){
 const source=await readFile(join(web,path),'utf8'),english=await readFile(join(web,path.replace(/\.html$/,'.en.html')),'utf8');
 assert.equal(prepareReportShell(source,path,'zh-Hant'),source,'Idempotent Chinese report '+path);
 assert.equal(prepareReportShell(source,path,'en'),english,'Exact English counterpart '+path);
 const raw=source.match(/<pre\b[^>]*>[^]*?<\/pre>/g)||[];
 assert.deepEqual(english.match(/<pre\b[^>]*>[^]*?<\/pre>/g)||[],raw,'Original excerpts remain unchanged');
 const prose=english.replace(/<(pre|code|nav)\b[^>]*>[^]*?<\/\1>/g,'');
 assert.ok(!/[\u3400-\u9fff]/.test(prose),'English labels and prose '+path);
 assert.ok(!/<script\b/.test(source+english),'Report switching requires no script');
 for(const [body,lang] of [[source,'zh-Hant'],[english,'en']]){
  assert.ok(body.includes('<html lang="'+lang+'">'));
  const returns=[...body.matchAll(/href="([^"]+\.html\?lang=[^"#]+#[^"]+)"/g)];
  assert.ok(returns.length,'Language-bound return route '+path);
  assert.ok(returns.every(match=>match[1].includes('lang='+lang)));
 }
}
const sample='<html><title>Test</title><h1>F13 I2C 更新量測摘要</h1><p><a href="../experiments.html#case">實板量測</a></p><table><tr><th>結果</th><td>PASS_WITH_WARNINGS</td></tr></table><pre>{"raw":"原始值","bytes":1998848}</pre></html>';
const route='slide_boot_loader_for_RL78/data/sample.html';
assert.throws(()=>prepareReportShell(sample.replace('實板量測','尚未編寫的標籤'),route,'en'),/Missing authored/);
assert.throws(()=>prepareReportShell(sample,'../escape.html','en'),/match/);
assert.throws(()=>prepareReportShell(sample+'<script>run()</script>',route,'en'),/static content/);
const english=prepareReportShell(sample,route,'en');assert.ok(english.includes('PASS_WITH_WARNINGS'));assert.ok(english.includes('"raw":"原始值"'));
let writes=0;
await assert.rejects(reportOutput(web,async()=>{writes++;})(join(web,paths[0]),sample.replace('實板量測','尚未編寫的標籤')),/Missing authored/);
assert.equal(writes,0,'Both translations are prepared before either output sink is called');
// Execute the actual PowerShell validator function, preserving unknown-anchor routing.
const validator=join(web,'slide_boot_loader_for_RH850/scripts/verify_local.ps1');
const command='$tokens=$null;$errors=$null;$ast=[Management.Automation.Language.Parser]::ParseFile($args[0],[ref]$tokens,[ref]$errors);if($errors.Count){throw "Parse failed"};$f=$ast.Find({param($n)$n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq "Test-ReaderChromeAnchor"},$true);. ([scriptblock]::Create($f.Extent.Text));$s=\'<a class="skip-link" href="#content">Skip</a><main id="content"></main>\';if(!(Test-ReaderChromeAnchor "#content" html $s)){throw "Valid anchor"};if(Test-ReaderChromeAnchor "#other" html $s){throw "Unknown route bypass"};if(Test-ReaderChromeAnchor "#content" md $s){throw "Markdown bypass"};$rejected=$false;try{Test-ReaderChromeAnchor "#content" html ($s.Replace(\'id="content"\',\'id="missing"\'))}catch{if($_.Exception.Message -eq "Invalid skip-to-content target."){$rejected=$true}else{throw}};if(!$rejected){throw "Missing target accepted"}';
const guard=spawnSync('powershell.exe',['-NoProfile','-Command','& { '+command+' }',validator],{encoding:'utf8',windowsHide:true});
assert.equal(guard.status,0,guard.stdout+guard.stderr);
let shells=0,redirects=0;
for(const file of await readerFiles(web)){
 let html;try{html=await readFile(file.replace(/\.md$/,'.html'),'utf8');}catch(error){if(error.code!=='ENOENT')throw error;continue;}
 if(!html.includes('data-guide-runtime="2.0"')){assert.match(html,/location\.replace/,'Only a legacy redirect is excluded');redirects++;continue;}
 assert.equal((html.match(/class="skip-link"/g)||[]).length,1,'Exactly one skip link '+file);
 assert.ok(html.indexOf('class="skip-link"')<html.indexOf('<aside'),'Skip precedes sidebar '+file);
 assert.match(html,/<main\b[^>]*tabindex="-1"[^>]*id="content"/);shells++;
}
const result={pairedReports:paths.length,sourceExcerpts:'UNCHANGED',englishProse:'PASS',staticSwitch:'PASS',idempotence:'PASS',missingTranslation:'REJECTED',scriptInput:'REJECTED',invalidRoute:'REJECTED',chromeAnchorControls:'PASS',skipShells:shells,legacyRedirects:redirects};
await writeFile(join(work,'report-results.json'),JSON.stringify(result,null,2)+'\n');
console.log('PASS '+paths.length+' report pairs, original excerpts, static language routes, three rejection controls and '+shells+' skip-link shells');
