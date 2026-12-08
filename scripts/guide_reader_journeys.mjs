// Bounded reader tasks shared by source checks and actual browser navigation.
export function readerJourneys(profiles) {
  const rl = '/slide_boot_loader_for_RL78/';
  const rh = '/slide_boot_loader_for_RH850/';
  const tool = '/slide_simple_renesas_isp_tool/';
  const cases = [
    {id:'F01', goal:'ISP lifecycle', steps:[tool,rl+'architecture.html'], terms:['Boot','App','Host'], diagram:true},
    {id:'F02', goal:'RL78 lifecycle', steps:[rl,rl+'architecture.html'], terms:['RAM','Metadata','IRQ'], diagram:true},
    {id:'F03', goal:'RH850 lifecycle and differences', steps:[rh,rh+'architecture.html',rl+'architecture.html#boot-app-handoff'], intermediate:['EBASE','INTBP','ECC','FCL'], terms:['ENTER','CRC'], diagram:true}
  ];
  const packets = [
    ['CAN','reference.html#guide-reference-10',['control','raw','Response']],
    ['I2C','i2c-device.html#i2c-protocol',['7-bit','CRC32']],
    ['UART','serial-protocol.html#guide-serial-device-5',['CRC32','payload']],
    ['Xmodem','xmodem-device.html#xmodem-protocol',['CRC16','EOT']],
    ['CAN FD','can-fd-device.html#can-fd-wire-format',['BEGIN','DATA','COMMIT','DLC']]
  ];
  packets.forEach(([bus,target,terms],i)=>cases.push({id:'P0'+(i+1),goal:bus+' packet format',steps:[tool,rl+'protocols.html',rl+target],terms}));
  const operations = [['CAN','can-update'],['CAN FD','can-fd'],['I2C','i2c'],['UART','uart'],['Xmodem','xmodem']];
  operations.forEach(([bus,page],i)=>cases.push({id:'O0'+(i+1),goal:bus+' Tool operation',steps:[tool,tool+page+'.html'],terms:[bus,'Tool']}));
  const order = ['f13-can','f13-i2c','f13-uart','f13-xmodem','f24-can','f24-can-fd','f24-i2c','f24-uart','f24-xmodem','g16-i2c','g16-uart','g16-xmodem','g22-i2c','g22-uart','g22-xmodem','rh850-can','rh850-can-fd','rh850-i2c','rh850-uart','rh850-xmodem'];
  for (const [i,key] of order.entries()) {
    const profile = profiles.find(item=>item.key===key);
    if(!profile)throw Error('Missing explicitly selected reader case '+key);
    const site=profile.platform==='RL78'?rl:rh;
    cases.push({id:'M'+String(i+1).padStart(2,'0'),goal:profile.model+' '+profile.bus,steps:[site,site+'examples.html#device-upgrade-paths',site+profile.page+'.html#upgrade-'+key],terms:[profile.part,profile.boot,profile.app],model:profile});
  }
  return cases;
}

export function readerSupportJourneys() {
  const rl='/slide_boot_loader_for_RL78/',rh='/slide_boot_loader_for_RH850/',tool='/slide_simple_renesas_isp_tool/';
  return [
    {id:'D01',goal:'RL78 CAN FD block flow',steps:[rl,rl+'can-fd-device.html#guide-can-device-8'],terms:['BEGIN','COMMIT','Flash'],diagram:true},
    {id:'D02',goal:'RH850 CAN FD boot flow',steps:[rh,rh+'can-device.html#guide-can-device-4'],terms:['EBASE','INTBP','START','CRC'],diagram:true},
    {id:'S01',goal:'RL78 porting start',steps:[rl,rl+'porting.html#porting-start'],terms:['custom_func.c','Flash','Transfer']},
    {id:'S02',goal:'RH850 porting start',steps:[rh,rh+'porting.html#porting-start'],terms:['FCL','ECC','EBASE','INTBP']},
    {id:'S03',goal:'Update result and warnings',steps:[tool,tool+'update-results.html'],terms:['APP_READY','WARNING','CRC']},
    ...[
      ['F13','P74','P75','P15','P16'],['F24','P74','P75','P15','P16'],
      ['G16','P11','P10','P03','P04'],['G22','P00','P01','P12','P11']
    ].map(([model,...pins],i)=>({id:'W0'+(i+1),goal:model+' wiring',steps:[rl,rl+'examples.html#example-wiring',tool+'serial-wiring.html#serial-rl78-wiring'],terms:[model,...pins],wiringModel:model})),
    {id:'W05',goal:'RH850 board wiring',steps:[rh,rh+'examples.html#example-wiring',rh+'serial-device.html#rh850-uart-wiring'],terms:['P74','P75','P0_4','P0_5','J21','3–4','5–6']}
  ];
}
