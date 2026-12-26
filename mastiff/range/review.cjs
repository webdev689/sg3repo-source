const assert=require('node:assert/strict');
(async()=>{const b=await require('./browser.cjs')();try{
const p=await b.newPage({viewport:{width:1280,height:860},hasTouch:true,isMobile:true,deviceScaleFactor:1});
let errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message.slice(0,150))});
p.on('console',m=>console.log(m.type(),m.text().slice(0,95)));
p.setDefaultTimeout(15000);
await p.addInitScript(()=>Object.defineProperty(navigator,'gpu',{get:()=>undefined}));
await p.goto(require('node:url').pathToFileURL('../Stargrim-Mastiff-R4.html').href,{waitUntil:'domcontentloaded'});
const at=k=>p.locator('#'+k);
await at('book').tap();
const snap=async(id)=>{
 console.log(id,await p.evaluate(()=>[innerWidth,document.body.scrollWidth,document.getElementById('balance').scrollWidth,document.getElementById('balanceScroll').scrollWidth,document.getElementById('piece-mastiff')?.innerText]));
 await p.screenshot({path:id+'.png'})};
await snap('comparison');
assert.equal(await p.locator('.entry').count(),18);
assert(await at('tryRank').isHidden());
await p.setViewportSize({width:390,height:844});
await p.locator('#ranks button').last().tap();
await at('group').selectOption('vehicles');
await snap('mobile');
assert.equal(await p.locator('.entry').count(),6);
assert.match(await at('piece-mastiff').innerText(),/360 rounds/);
await at('group').selectOption('equipment');assert.match(await at('piece-pack').innerText(),/17 loads/);
await at('length').selectOption('20');await at('mod').selectOption('3');
await at('group').selectOption('airstrikes');assert.match(await at('piece-artillery').innerText(),/108 s rearm/);await snap('air');
await p.setViewportSize({width:844,height:390});await snap('wide');
await p.setViewportSize({width:320,height:568});await snap('narrow');
await at('done').tap();assert(await at('balance').isHidden());assert(!errors.length);
}finally{await b.close()}})()
