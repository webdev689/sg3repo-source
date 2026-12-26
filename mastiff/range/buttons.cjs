const fs = require('fs'), esbuild=require('../../node_modules/esbuild');
const code = fs.readFileSync('app.ts','utf8');
const test=`
import assert from 'node:assert/strict';
import fs from 'node:fs';
const listeners = new Map(), elementMap=new Map();
function addEventListener(id,fn){listeners.set(id,fn)}
const matchMedia=()=>({matches:false})
const document={
 body:{className:''},addEventListener,
 querySelector(){return null},getElementById(id){
  if(!elementMap.has(id)) elementMap.set(id,{
   classList:{add(){},remove(){}},setAttribute(k,v){this[k]=v},setPointerCapture(){},
   textContent:'',getContext(){return {setTransform(){}}},
   style:{setProperty(k,v){this[k]=v}},pause(){}
  })
  return elementMap.get(id)
 }
}
`+code.slice(0,code.indexOf('async function start()'))+`
wasm=await WebAssembly.compile(fs.readFileSync('../../generated/wasm/mission.wasm'));
ready=true;show('inspect')
function press(code,repeat=false){listeners.get('keydown')({code,repeat,preventDefault(){}})}
function lift(code){listeners.get('keyup')({code})}
const states=new Set()
function tick(n){ for(let i=0;i<n;i++){
 advance(1/60);const run=mission.state();panels(run,run.vehicles[0]);states.add($('status').textContent)
}}
function touch(id,pointerId){$(id).onpointerdown({pointerId,preventDefault(){}})}
function release(pointerId){released({type:'pointerup',pointerId})}
for(const how of ['keyboard','touch']){
 for(const view of ['inspect','pilot']){
  show(view);reset();states.clear();tick(2);assert.equal($('status').textContent,'Ready')
  if(how==='keyboard'){press('KeyW');press('ShiftLeft')}else touch('run',1)
  tick(52);assert.equal($('status').textContent,'Sprinting')
  if(how==='keyboard'){press('Space');lift('Space')}else {touch('boost',2);release(2)}
  tick(20);assert.equal($('status').textContent,'Ascent')
  if(how==='keyboard'){lift('KeyW');lift('ShiftLeft')}else release(1)
  tick(80);assert.equal($('status').textContent,'Landing');assert.notEqual($('boost').textContent,'Boost')
  if(how==='keyboard'){press('KeyC')}else touch('brace',3)
  tick(210);assert.equal($('status').textContent,'Braced');assert.equal($('boost').textContent,'Boost')
  if(how==='keyboard'){press('KeyF');lift('KeyF')}else {touch('fire',4);release(4)}
  tick(3);assert.equal($('ammo').textContent,'239')
  for (const key of ['Ready','Sprinting','Charging','Ascent','Descent','Landing','Braced']) assert(states.has(key))
  console.log(how,view,[...states].join(' '),'OK')
 }
}
$('shake').onclick();assert(steady)
reset();
press('KeyF')
let low=0,empty=0
for(let i=0;i<3350;i++){
 tick(1)
 if($('belt').textContent==='Low ammo'&&!low)low=+$('ammo').textContent
 if($('belt').textContent==='EMPTY')empty++
}
assert.equal(low,48);assert(empty>300);assert.equal($('ammo').textContent,'0');assert.equal($('fire').textContent,'Dry');
for(const rank of [1,2,3,4]){
 activeRank=rank;
 reset();tick(2);
 const state=mission.state();
 const vehicle=state.vehicles[0],clock=state.brought.find(s=>s.id==='mastiff');
 console.log('rank',rank,vehicle.hp,vehicle.full,state.ride.rounds,clock);
 const cap=rank>2?360:240,wait=rank===4?270:360;
 assert.equal(vehicle.hp,rank===1?460:575);
 assert.deepEqual(state.ride.rounds,[cap,cap]);assert.equal(clock.left,2);
 assert(clock.wait>wait-7&&clock.wait<wait-5);
}
press('KeyF');let warn=0;
for(let i=0;i<4900;i++){
 tick(1)
 if($('belt').textContent==='Low ammo'&&!warn)warn=+$('ammo').textContent;
}
assert.equal(warn,72);assert.equal($('ammo').textContent,'0');assert.equal($('fire').textContent,'Dry');
console.log('Top rank low ammo',warn,'then fully empty');
console.log('Base belt crosses into reserve at',low,'remains empty over',empty,'ticks')

`;
esbuild.build({plugins:[{name:'range-tree',setup(build){build.onResolve({filter:/^\..*\.ts$/},a=>({path:require('path').resolve(a.resolveDir,a.path),sideEffects:false}))}}],stdin:{contents:test,resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'esm',outfile:'buttons.mjs'})
