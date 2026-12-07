// Authored English templates translate prose; technical literals stay source-owned.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {guidePlatforms} from './guide_entry_content.mjs';
import {finderRevision} from './guide_navigation_profiles.mjs';

export const hasCjk=text=>/[\u3400-\u9fff]/u.test(text);
const literal=/`+[^`]*`+|\]\([^\n)]*\)|<[^>\n]+>|https?:\/\/[^\s<>]+|[A-Za-z0-9_][A-Za-z0-9_./,:=+%()-]*/g;
export function templateFor(text){
  const values=[];
  const template=text.replace(literal,value=>{values.push(value);return '@@'+(values.length-1)+'@@';});
  return {template,values,id:createHash('sha256').update(template).digest('hex').slice(0,16)};
}
export function prepareLanguageShell(html,site,key){
  assert.ok(site==='slide_simple_renesas_isp_tool'||guidePlatforms.some(p=>site==='slide_boot_loader_for_'+p.id),'Registered guide site');
  assert.match(key,/^[A-Za-z0-9_./-]+\.md$/);
  if(!/<body[^>]*data-guide-runtime="2\.0"/.test(html))return html;
  html=html.replace(/\sdata-language-page="[^"]*"/g,'')
    .replace(/\sdata-guide-finder-version="[^"]*"/g,'')
    .replace(/<body\b/,'<body data-language-page="'+key+'"');
  html=html.replace(/<body\b/,'<body data-guide-finder-version="'+finderRevision+'"');
  html=html.replace(/<body\b[^>]*>/,tag=>tag.replace(/\sdata-markdown="[^"]*"/g,'')
    .replace('<body','<body data-markdown="'+key.split('/').at(-1)+'"'));
  if(!html.includes('class="skip-link"'))html=html.replace(/(<body\b[^>]*>)/,'$1\n  <a class="skip-link" href="#content">跳至正文</a>');
  html=html.replace(/<main\b[^>]*id="content"[^>]*>/,tag=>tag.includes('tabindex=')?tag:tag.replace('<main','<main tabindex="-1"'));
  html=html.replace(/\s*<!-- GUIDE_LANGUAGE_SCRIPTS_BEGIN -->[^]*?<!-- GUIDE_LANGUAGE_SCRIPTS_END -->\s*/,'\n');
  const scripts='  <!-- GUIDE_LANGUAGE_SCRIPTS_BEGIN -->\n  <script src="/'+site+'/guide-languages.js"></script>\n  <script src="/assets/guide-language.js"></script>\n  <script src="/assets/guide-finder-data.js"></script>\n  <script src="/assets/guide-finder.js"></script>\n  <!-- GUIDE_LANGUAGE_SCRIPTS_END -->\n';
  const app=/^[\t ]*<script src="(?:\/notices_can\/assets\/app\.js|[^\"]*assets\/app\.js)"><\/script>/m;
  assert.ok(app.test(html),'Existing shared runtime required: '+key);
  html=html.replace(app,match=>scripts+'  '+match.trimStart());
  const name=key.split('/').at(-1),english=name.replace(/\.md$/,'.en.md');
  html=html.replace(/<noscript>[^]*?<\/noscript>/,
    '<noscript><p class="noscript">直接閱讀原稿／Read the source: <a href="'+name+'" lang="zh-Hant">繁體中文</a> | <a href="'+english+'" lang="en">English</a>.</p></noscript>');
  return html;
}
export function labelChinesePdfDownloads(source){
  let fence=null;
  return source.split('\n').map(line=>{
    const marker=/^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if(marker){
      if(fence&&marker[1][0]===fence.char&&marker[1].length>=fence.length&&!marker[2].trim())fence=null;
      else if(!fence)fence={char:marker[1][0],length:marker[1].length};
      return line;
    }
    if(fence)return line;
    return line.replace(/\[([^\]\n]+)\](\([^\n)]*_zh-TW\.pdf(?:[?#][^\n)]*)?\))/g,
      (_,label,url)=>'['+label+(/Traditional Chinese/.test(label)?'':' (Traditional Chinese)')+']'+url);
  }).join('\n');
}
export function transformGuideMarkdown(source,translate){
  let fence=null,comment=false,sequence=false;
  const phrase=text=>{
    if(!hasCjk(text))return text;
    const prefix=/^\s*/.exec(text)[0],suffix=/\s*$/.exec(text)[0];
    const value=text.slice(prefix.length,text.length-suffix.length);
    const unit=templateFor(value);
    if(!hasCjk(unit.template))return text;
    const english=translate({...unit,source:value});
    const slots=[...english.matchAll(/@@(\d+)@@/g)].map(x=>Number(x[1])).sort((a,b)=>a-b);
    assert.deepEqual(slots,unit.values.map((_,i)=>i),'English must preserve every technical literal: '+unit.id);
    assert.ok(!hasCjk(english),'English prose contains untranslated text: '+unit.id);
    return prefix+english.replace(/@@(\d+)@@/g,(_,i)=>unit.values[Number(i)])+suffix;
  };
  return source.replace(/\r\n?/g,'\n').split('\n').map(line=>{
    const marker=/^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if(marker){
      if(fence&&marker[1][0]===fence.char&&marker[1].length>=fence.length)fence=null;
      else if(!fence){fence={char:marker[1][0],length:marker[1].length,kind:marker[2].trim()};sequence=false;}
      return line;
    }
    if(fence){
      if(fence.kind!=='mermaid')return line;
      if(/^\s*sequenceDiagram\b/.test(line))sequence=true;
      let value=line;
      if(/^\s*acc(?:Title|Descr):/.test(value))return value.replace(/^(\s*acc(?:Title|Descr):\s*)(.*)$/,(_,p,text)=>p+phrase(text));
      value=value.replace(/"([^"\n]*)"/g,(_,label)=>'"'+phrase(label)+'"');
      value=value.replace(/\|([^|\n]+)\|/g,(_,label)=>'|'+phrase(label)+'|');
      value=value.replace(/([\[{])([^\[\]{}"\n]+)([\]}])/g,(_,a,label,b)=>a+phrase(label)+b);
      value=value.replace(/(--\s+)([^<>\n]+?)(\s+-->)/g,(_,a,label,b)=>a+phrase(label)+b);
      value=value.replace(/^(\s*(?:participant|actor)\s+\S+\s+as\s+)(.*)$/,(_,a,label)=>a+phrase(label));
      value=value.replace(/^(\s*(?:opt|loop|alt|else|par|and|critical|option|break|title)\s+)(.*)$/,(_,a,label)=>a+phrase(label));
      value=value.replace(/^(\s*(?:Note\s+[^:]+|[^:"\n]*-{1,2}>>?[^:]+):\s*)(.*)$/i,(_,a,label)=>a+phrase(label));
      assert.ok(!hasCjk(value),'Unsupported diagram label needs review: '+line);
      if(sequence)assert.ok((value.match(/;/g)||[]).length<=(line.match(/;/g)||[]).length,
        'Sequence diagram labels must not introduce semicolon separators: '+line);
      return value;
    }
    if(comment||line.trim().startsWith('<!--')){comment=!line.includes('-->');return line;}
    line=line.replace(/<[^>]+>/g,tag=>tag.replace(/\b(alt|title|aria-label)="([^"]*)"/g,(_,key,value)=>key+'="'+phrase(value)+'"'));
    if(/^\s*\|/.test(line)){
      // Temporarily shield inline-code pipes before selecting authored cells.
      const codes=[];
      const safe=line.replace(/`+[^`]*`+/g,value=>{codes.push(value);return '\u0001'+(codes.length-1)+'\u0002';});
      return safe.split(/(?<!\\)\|/).map(cell=>phrase(cell.replace(/\u0001(\d+)\u0002/g,(_,i)=>codes[Number(i)]))).join('|');
    }
    const prefix=/^(\s*(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+))/.exec(line)?.[1]||'';
    return prefix+phrase(line.slice(prefix.length));
  }).join('\n');
}
