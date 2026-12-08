// Shared reader structure. Technical topic bodies remain platform-owned sources.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {deviceUpgradeContent} from './device_upgrade_content.mjs';
import {topicBodies,bootOverview,toolTopicPages,marked} from './guide_topic_content.mjs';
import {readerPages} from './guide_reader_content.mjs';
import {prepareLanguageShell} from './guide_localization.mjs';
import {guideEntryHints,chapterPlatformLinks} from './guide_entry_content.mjs';
import {rl78PortingContent} from './rl78_porting_content.mjs';
import {flashWorkshop} from './flash_workshop_content.mjs';
// A fresh Windows checkout may use CRLF; chapter separators are parsed as LF.
const read=p=>readFile(p,'utf8').then(s=>s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'));
export async function bootloaderNavigation(tool,web,output,rhBodies,rlBodies={}){
  const project=output;
  output=(path,text)=>{
    if(path.endsWith('.html')){
      const route=path.slice(web.length+1).replaceAll('\\','/');
      const [site,...parts]=route.split('/');
      text=prepareLanguageShell(text,site,parts.join('/').replace(/\.html$/,'.md'));
    }
    return project(path,text);
  };
  const upgrades = await deviceUpgradeContent(tool);
  await upgrades.measuredAssets(web, output);
  const contract=JSON.parse(await read(join(tool,'scripts/bootloader_guide_contract.json')));
  const layouts=JSON.parse(await read(join(tool,'scripts/web_guide_layout.json')));
  const catalog=JSON.parse(await read(join(tool,'scripts/web_guide_sections.json')));
  const pages=Object.keys(contract);
  const sites=['slide_boot_loader_for_RL78','slide_boot_loader_for_RH850'];
  const intro=await read(join(tool,'docs/RL78_CAN_CHAPTER_INTRO_zh-TW.md'));
  const rhWiring='<!-- RH850_SERIAL_WIRING_BEGIN -->\n'+marked(await read(join(tool,'docs/RH850_ISP_DEVICE_DESIGN_zh-TW.md')),'RH850_SERIAL_WIRING')+'\n<!-- RH850_SERIAL_WIRING_END -->';
  const topics=(page,index,peer)=>{
    const rows=['<!-- BOOTLOADER_TOPICS_BEGIN -->','<details>','<summary>章節與 MCU 系列對照</summary>','',chapterPlatformLinks(page),'','| 章節／規格 | 本頁 | 對照段落 |','| --- | --- | --- |'];
    for(const [label,,rl,rh] of contract[page].topics){
      const ids=[rl,rh];rows.push(`| ${label} | [閱讀](#${ids[index]}) | [${peer.includes('RH850')?'RH850':'RL78'}](../${peer}/${page}.html#${ids[1-index]}) |`);
    }
    rows.push('','</details>','<!-- BOOTLOADER_TOPICS_END -->');return rows.join('\n');
  };
  function toolLinks(){
    const keys=['PUBLIC_RESOURCES','F24_APP_IRQ','COMMON_IMAGE_POLICY','UPDATE_EVIDENCE','FD_UPDATE','FD_TRANSFER','UART_TOOL_GUIDE'];
    let text='<a id="tool-links"></a>\n\n## Tool 與其他操作入口\n\n<a id="共用-tool-操作"></a>\n\n| 操作目的 | 直接入口 |\n| --- | --- |\n| 連接Host與核對BIN | [COM／Host](../slide_simple_renesas_isp_tool/operation.html#tool-operation)／[BIN欄位](../slide_simple_renesas_isp_tool/status-and-reports.html#tool-ui-fields) |\n| 更新Device App | [CAN／CAN FD](../slide_simple_renesas_isp_tool/can-update.html)／[UART／Xmodem／I2C](../slide_simple_renesas_isp_tool/serial-isp.html#serial-device-operation) |\n| 查看更新結果 | [完成提示](../slide_simple_renesas_isp_tool/status-and-reports.html#update-completion)／[HTML報告](../slide_simple_renesas_isp_tool/status-and-reports.html#update-html-report) |\n| 驗證通訊 | [Custom Transfer](../slide_simple_renesas_isp_tool/custom-transfer.html#custom-transfer) |\n| 對照資料流與Flash寫入 | [CAN更新逐層導讀](../slide_simple_renesas_isp_tool/can-protocol.html#can-update-walkthrough) |\n| 更新Host App | [Misc操作](../slide_simple_renesas_isp_tool/host-firmware.html#host-bridge-firmware) |\n';
    for(const key of keys){const c=catalog[key],page=layouts[c.owner].sections[key];text+=`\n<!-- ${key}_BEGIN -->\n<a id="${c.anchor}"></a>\n\n## ${c.title}\n\n[${c.title}](https://released.github.io/${c.owner}/${page}.html#${c.anchor})\n<!-- ${key}_END -->\n`;}
    return text;
  }
  for(const [index,site] of sites.entries()){
    const config=layouts[site],platform=index?'RH850':'RL78',peer=sites[1-index];
    const serialProfiles = upgrades.profiles.filter(profile =>
      profile.platform === platform && ['UART', 'I2C', 'Xmodem'].includes(profile.bus));
    const referenceOnly = index && serialProfiles.length < 3;
    const template=await read(join(web,sites[0],'index.html'));
    const rh=catalog.RH850_DEVICE;
    const rhProjection=`<!-- RH850_DEVICE_BEGIN -->\n<a id="${rh.anchor}"></a>\n\n## ${rh.title}\n\n[${rh.title}](https://released.github.io/${rh.owner}/${rh.entry})\n<!-- RH850_DEVICE_END -->`;
    await output(join(web,site,'index.md'),bootOverview(platform,config,rhProjection));
    const selected={...(index?rhBodies:rlBodies),...readerPages(platform,upgrades)};
    if(!index)selected['serial-device']='<!-- SERIAL_DEVICE_GUIDE_BEGIN -->\n'+marked(await read(join(tool,'docs/ISP_UART_DEVICE_DESIGN_zh-TW.md')),'SERIAL_DEVICE_GUIDE')+'\n<!-- SERIAL_DEVICE_GUIDE_END -->';
    if (referenceOnly) {
      // Keep public protocol references and bookmark targets, not withheld projects.
      const rows = ['<!-- RH850_SERIAL_CHAPTER_BEGIN -->',
        '## 公開範圍與串列協定參考', '',
        'RH850 串列的共用協定由 RL78 章節維護。已公開的配對工程見 [介面索引](index.html#boot-interfaces)。', '', rhWiring, ''];
      for (const profile of serialProfiles) {
        rows.push(`- [${profile.bus} 配對工程與接線](${profile.page}.html#upgrade-${profile.key})`);
      }
      rows.push('');
      for (const [, heading, sharedId, id] of contract['serial-device'].topics) {
        rows.push(`<a id="${id}"></a>`, '', '### ' + heading, '');
        if (id === 'guide-serial-device-4') rows.push('<a id="rh850-serial-sc-roundtrip"></a>', '');
        if (id === 'guide-serial-device-9') rows.push('<a id="rh850-serial-runtime"></a>', '');
        rows.push(id === 'guide-serial-device-1'
          ? '[RH850 接線速查](#rh850-serial-wiring)集中列出 UART／Xmodem、I2C、UART0 Log 與 EVM 切換位置。'
          : id === 'guide-serial-device-9'
          ? '[公開工程與實板紀錄](experiments.html#experiment-scope)。'
          : `[共用契約與說明](../slide_boot_loader_for_RL78/serial-device.html#${sharedId})；實際參數與工程配置依該章列出的平台及配對工程判讀。`, '');
      }
      rows.push('<!-- RH850_SERIAL_CHAPTER_END -->');
      selected['serial-device'] = rows.join('\n');
    }
    for(const page of ['can-device','app-development']){
      if(selected[page])continue;
      const old=await read(join(web,site,page+'.md'));
      const start=/^# [^\n]+\n\s*[^\n]+\n\s*/m.exec(old);
      assert.ok(start,'existing canonical chapter '+page);
      selected[page]=old.slice(start.index+start[0].length)
        .replace(/<!-- BOOTLOADER_TOPICS_BEGIN -->[^]*?<!-- BOOTLOADER_TOPICS_END -->\s*/,'')
        .replace(/\n---\n\n\[上一主題[^]*$/,'');
    }
    if(!index){
      const block='<!-- RL78_CAN_INDEX_BEGIN -->\n'+intro.trim()+'\n<!-- RL78_CAN_INDEX_END -->';
      selected['can-device']=selected['can-device'].includes('<!-- RL78_CAN_INDEX_BEGIN -->')
        ?selected['can-device'].replace(/<!-- RL78_CAN_INDEX_BEGIN -->[^]*?<!-- RL78_CAN_INDEX_END -->/,block)
        :block+'\n\n'+selected['can-device'];
    }
    if(!index)selected.porting=rl78PortingContent(await read(join(tool,'docs/RL78_BOOT_APP_PORTING_GUIDE_zh-TW.md')),upgrades.profiles);
    selected.porting+=await flashWorkshop(tool,platform);
    const expanded=await topicBodies(tool,platform,selected,web,output);
    for(const [i,page] of pages.entries()){
      assert.equal(config.pages[page].title,contract[page].title,'equal chapter title '+site+'/'+page);
      let body;
      if(page==='tool-guides'){body=toolLinks();}
      else if(expanded[page]){body=expanded[page];}
      else {
        let old=await read(join(web,site,page+'.md'));
        old=old.replace(/<!-- GUIDE_ENTRY_HINTS_BEGIN -->[^]*?<!-- GUIDE_ENTRY_HINTS_END -->\s*/g,'');
        old=old.replace(/<!-- BOOTLOADER_TOPICS_BEGIN -->[^]*?<!-- BOOTLOADER_TOPICS_END -->\s*/,'');
        const title=/^# [^\n]+\n\s*/m.exec(old);assert.ok(title);
        body=old.slice(title.index+title[0].length);
        const descriptionEnd=body.indexOf('\n\n');assert.ok(descriptionEnd>=0);
        body=body.slice(descriptionEnd+2);
        const footer=body.lastIndexOf('\n---\n');
        if(footer>=0&&body.slice(footer).includes('[指南入口]'))body=body.slice(0,footer);
        if(page==='can-device'){
          const block='<!-- RL78_CAN_INDEX_BEGIN -->\n'+intro.trim()+'\n<!-- RL78_CAN_INDEX_END -->';
          body=body.includes('<!-- RL78_CAN_INDEX_BEGIN -->')?body.replace(/<!-- RL78_CAN_INDEX_BEGIN -->[^]*?<!-- RL78_CAN_INDEX_END -->/,block):block+'\n\n'+body;
        }
        if(page==='tool-guides'&&!body.includes('<a id="tool-links">'))body='<a id="tool-links"></a>\n\n'+body;
      }
      if (referenceOnly && ['uart-device', 'i2c-device', 'xmodem-device'].includes(page)) {
        const profile = serialProfiles.find(item => item.page === page);
        if (profile) {
          body = body.replaceAll('[RH850 周邊配置](serial-device.html#guide-serial-device-1)',
            `[RH850 ${profile.bus} 工程設定](#upgrade-${profile.key})`);
        } else {
          body = body.replace('本頁提供 RH850 工程與實驗索引。', '此處保留共用協定參考，不列 RH850 配對工程。')
            .replaceAll('[RH850 周邊配置]', '[公開範圍與參考]')
            .replace('RH850 本機硬體錯誤／丟棄／TX 計數飽和於 0xFFFFFFFF；此值不是 Bridge deltas。',
              '[診斷欄位與計數範圍](../slide_boot_loader_for_RL78/uart-device.html#serial-uart-diagnostics)依對應公開工程判讀。');
        }
      }
      if (page === 'porting') {
        const source = await read(join(tool, 'docs', platform === 'RL78'
          ? 'RL78_BOOT_APP_PORTING_GUIDE_zh-TW.md' : 'RH850_BOOT_APP_PORTING_GUIDE_zh-TW.md'));
        const pattern = /<!-- PROJECT_INTEGRATION_BEGIN -->[^]*?<!-- PROJECT_INTEGRATION_END -->/;
        assert.match(body, pattern, 'Existing integration section ' + platform);
        assert.match(source, pattern, 'Canonical integration section ' + platform);
        body = body.replace(pattern, source.match(pattern)[0]);
      }
      body = body.replace(/<!-- GUIDE_ENTRY_HINTS_BEGIN -->[^]*?<!-- GUIDE_ENTRY_HINTS_END -->\s*/g, '');
      body = body.replace(/<!-- DEVICE_UPGRADE_PATHS_BEGIN -->[^]*?<!-- DEVICE_UPGRADE_PATHS_END -->\s*/g, '');
      body = body.replace(/<!-- MODEL_DETAILS_BEGIN -->[^]*?<!-- MODEL_DETAILS_END -->\s*/g, '');
      const upgradeBody = upgrades.chapter(platform, page,'index');
      if (upgradeBody) body = upgradeBody.trim() + '\n\n' + body.trim() + '\n\n<!-- MODEL_DETAILS_BEGIN -->\n' +
        upgrades.profiles.filter(profile=>profile.platform===platform&&profile.page===page).map(profile=>profile.body).join('\n\n')+'\n<!-- MODEL_DETAILS_END -->';
      const previous=pages[i-1],next=pages[i+1];
      const footer=[previous?`[上一主題：${contract[previous].title}](${previous}.html)`:null,'[指南入口](index.html)',next?`[下一主題：${contract[next].title}](${next}.html)`:null].filter(Boolean).join(' · ');
      const wiringEntry=index&&['uart-device','i2c-device','xmodem-device'].includes(page)
        ? `**接線速查：** [${page==='i2c-device'?'I2C':'UART／Xmodem'} 資料腳位](serial-device.html#rh850-${page==='i2c-device'?'i2c':'uart'}-wiring) · [UART0 Log](serial-device.html#rh850-uart0-wiring)\n\n` : '';
      const hints=['porting','app-development','can-device','can-fd-device','i2c-device','uart-device','xmodem-device'].includes(page)?guideEntryHints(platform)+'\n\n':'';
      const md=`[知識庫首頁](https://released.github.io/) · [${platform} Bootloader](index.html)\n\n<a id="article_top"></a>\n\n# ${contract[page].title}\n\n${config.pages[page].description}\n\n${hints}${wiringEntry}${topics(page,index,peer)}\n\n${body.trim()}\n\n---\n\n${footer}\n`;
      await output(join(web,site,page+'.md'),md);
    }
    for(const page of ['index',...pages]){
      let html=template.replaceAll('RL78 Bootloader',platform+' Bootloader').replace('>RL78</span>','>'+platform+'</span>');
      html=html.replace(/<title>[^]*?<\/title>/,`<title>${config.pages[page].title}｜${platform} Bootloader</title>`)
        .replace(/<meta name="description" content="[^"]*">/,`<meta name="description" content="${config.pages[page].description}">`);
      if(page!=='index')html=html.replace('<body for="html-export"',`<body for="html-export" data-markdown="${page}.md"`)
        .replaceAll('href="index.md"',`href="${page}.md"`).replaceAll('>index.md</a>',`>${page}.md</a>`);
      await output(join(web,site,page+'.html'),html);
    }
  }
  await toolTopicPages(tool,web,output,layouts.slide_simple_renesas_isp_tool);
}
