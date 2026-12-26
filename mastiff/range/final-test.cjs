const url=require('node:url').pathToFileURL('../Stargrim-Mastiff-R4.html').href;
(async()=>{const b=await require('./browser.cjs')();
try{
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});p.on('console',m=>console.log(m.type(),m.text().slice(0,240)));p.on('pageerror',e=>console.log('error',e.message.slice(0,250)));
p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))console.log('request',r.url().slice(0,135))});
p.setDefaultTimeout(85000);
const snap=async name=>{console.log(name,await p.evaluate(()=>[document.body.scrollWidth,innerWidth,innerHeight,...['status','ammo','value','info'].map(k=>document.getElementById(k).textContent)]));await p.screenshot({path:name+'.png'})};
const state=(id,v)=>p.waitForFunction(([i,s])=>document.getElementById(i).textContent===s,[id,v]);
const tap=id=>p.locator('#'+id).tap();
await p.addInitScript(()=>{
 window.takes=[];
 const original=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...args){
   window.takes.push({len:this.buffer?.length,rate:this.buffer?.sampleRate,loop:this.loop,state:this.context.state,at:this.context.currentTime});
   return original.apply(this,args)
 };
});
await p.goto(url,{waitUntil:'domcontentloaded'});await state('status','Ready');await snap('mobile1');
await tap('fire');await state('ammo','239');await state('audio','Sound on');
console.log('First shot',await p.evaluate(()=>window.takes));
await tap('audio');await state('audio','Muted');await tap('audio');await state('audio','Sound on');
await tap('book');await p.locator('#ranks button').last().tap();
await p.waitForFunction(()=>document.querySelectorAll('.entry').length===18);
await snap('introBalance');
await tap('tryRank');await state('info','0 / 10 down');await state('ammo','360');await tap('fire');await state('ammo','359');
await tap('book');await tap('done');await state('ammo','359');await tap('reset');await state('ammo','360');await p.setViewportSize({width:844,height:390});await snap('finalPilot');
await tap('film');await p.waitForFunction(()=>document.querySelector('video').currentTime>.18);console.log('MP4 muted',await p.evaluate(()=>document.querySelector('video').muted))
}finally{await b.close()}})()
