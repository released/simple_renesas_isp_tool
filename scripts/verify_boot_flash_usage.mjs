import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

export async function verifyBootFlashUsage(tool,web){
  const data=JSON.parse(await readFile(join(tool,'docs/data/boot_flash_usage.json'),'utf8'));
  assert.equal(data.schema,1);assert.equal(data.units,'bytes');assert.equal(data.rows.length,23);
  assert.equal(new Set(data.rows.map(row=>row.key)).size,23);
  const old=JSON.parse(await readFile(join(tool,'docs/data/device_upgrade_paths.json'),'utf8'));
  for(const platform of ['RL78','RH850','RA6']){
    const site=join(web,'slide_boot_loader_for_'+platform),rows=data.rows.filter(row=>row.platform===platform);
    const published=JSON.parse(await readFile(join(site,'data/boot_flash_usage.json'),'utf8'));
    assert.deepEqual(published,{schema:1,units:'bytes',platform,rows},'exact portable footprint data '+platform);
    for(const suffix of ['', '.en']){
      const architecture=await readFile(join(site,'architecture'+suffix+'.md'),'utf8');
      assert.equal((architecture.match(/id="boot-flash-usage"/g)||[]).length,1,'one calculation owner '+platform);
      for(const row of rows){
        const page=platform==='RA6'?row.interface.toLowerCase()+'-device':old.find(p=>p.key===row.key).page;
        const text=await readFile(join(site,page+suffix+'.md'),'utf8');
        const lines=text.split('\n');
        const projects=lines.flatMap((line,index)=>/^\| Boot (?:工程|project) \|/.test(line)&&line.includes('`'+row.project+'`')?[index]:[]);
        if(platform!=='RA6')assert.equal(projects.length,1,'one model Boot project '+row.key+suffix);
        const line=platform==='RA6'?lines.find(line=>line.startsWith('| Boot Flash ')):lines[projects[0]+1];
        assert.ok(line,'model Boot footprint '+row.key+suffix);
        const values=['load_section_bytes','occupied_address_span_bytes','reserved_bytes','contiguous_tail_free_bytes'];
        assert.deepEqual([...line.matchAll(/`([\d,]+)`/g)].map(match=>Number(match[1].replaceAll(',',''))),values.map(name=>row[name]),'exact model values '+row.key+suffix);
        assert.equal((line.match(/<br>/g)||[]).length,3,'rendered breaks '+row.key+suffix);
        assert.ok(row.load_section_bytes<=row.occupied_address_span_bytes&&row.occupied_address_span_bytes+row.contiguous_tail_free_bytes===row.reserved_bytes);
      }
    }
    assert.ok(!/[A-Za-z]:[\\/]|_Avery|SourceCode|COM\d+/.test(JSON.stringify(published)),'portable footprint provenance');
  }
  return 23;
}
