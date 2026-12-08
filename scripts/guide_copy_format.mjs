// Editorial layout only. Fences, inline code, URLs, anchors and headings stay literal.
const protectedInline=/(`+[^`]*`+|\[[^\]]*\]\([^)]*\)|<[^>]+>)/g;
function outsideCode(text, transform) {
  return text.split(protectedInline).map((part,index)=>index%2?part:transform(part)).join('');
}
function breakClauses(text) {
  return outsideCode(text,part=>part.replace(/；\s*/g,'<br>'));
}
function clauses(text) {
  const result=[];
  let current='';
  for(const [index,part] of text.split(protectedInline).entries()) {
    if(index%2){current+=part;continue;}
    for(const char of part){
      if(char==='；'||char==='。'){
        if(current.trim())result.push(current.trim().replace(/[。]+$/,'')+'。');
        current='';
      }else current+=char;
    }
  }
  if(current.trim())result.push(current.trim());
  return result;
}
export function formatGuideCopy(source) {
  const lines=source.replace(/\r\n?/g,'\n').split('\n');
  const output=[];
  let fence='';
  const structural=line=>/^\s*(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|\||>|<|```|~~~)/.test(line);
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    const marker=/^\s*(`{3,}|~{3,})/.exec(line);
    if(marker){
      if(!fence)fence=marker[1][0];else if(fence===marker[1][0])fence='';
      output.push(line);continue;
    }
    if(fence||!line.trim()||/^\s*(?:#{1,6}\s|<)/.test(line)){output.push(line);continue;}
    if(/^\s*(?:\||[-*+]\s|\d+[.)]\s|>)/.test(line)){
      output.push(breakClauses(line));continue;
    }
    const paragraph=[line];
    while(i+1<lines.length&&lines[i+1].trim()&&!structural(lines[i+1]))paragraph.push(lines[++i]);
    const text=paragraph.join(' ');
    const plain=outsideCode(text,part=>part).replace(protectedInline,'');
    if(plain.includes('；')||(plain.length>150&&(plain.match(/。/g)||[]).length>2)){
      const points=clauses(text);
      if(points.length>1){output.push(...points.map(point=>'- '+point),'');continue;}
    }
    output.push(...paragraph);
  }
  return output.join('\n').replace(/\n*$/, '\n');
}

// English task pages also need rendered clause breaks; code and URLs stay literal.
export function formatEnglishTaskCopy(source){
 let fence='';const output=[];
 for(const line of source.split('\n')){
  const marker=/^\s*(`{3,}|~{3,})/.exec(line);
  if(marker){if(!fence)fence=marker[1][0];else if(fence===marker[1][0])fence='';output.push(line);continue;}
  if(fence||!line.trim()||/^\s*(?:#{1,6}\s|<)/.test(line)){output.push(line);continue;}
  if(/^\s*(?:\||[-*+]\s|\d+[.)]\s|>)/.test(line)){
   output.push(outsideCode(line,part=>part.replace(/;\s*/g,'<br>')));continue;
  }
  const split=outsideCode(line,part=>part.replace(/;\s*/g,'\u0001')).split('\u0001');
  if(split.length>1)output.push(...split.map(part=>'- '+part.trim()));else output.push(line);
 }
 return output.join('\n');
}
