import { drill } from '../range/drill.ts';
import fs from 'node:fs';
let model=await WebAssembly.compile(fs.readFileSync('../../generated/wasm/mission.wasm'));
let data=[];
for(let trial=0;trial<3;trial++){
 const game=drill(model,false);
 let last=false,upper=0;
 for(let i=0;i<300;i++){
  const sprint=i>=17&&i<(trial===1?212:207);
  game.tick({look:[0,(trial===1?-.163:-.046)],z:sprint?1:0,sprint,acts:i===104?['jump']:[],fire:trial===2&&i>=165&&i<265,brake:i>=222});
  game.events();
  const state=game.state();
  if(!state.ride)throw Error('missing pilot');
  let me=state.vehicles[0],r=me.roam;upper=Math.max(upper,me.y-30);
  if(!trial&&(i%20===0||!!r.contact!==last||i===109||i===110||i===199))console.log(i,me.z,me.speed,me.y-30,r.vy,r.contact,r.windup,r.impact,r.jet,me.hp);
  last=!!r.contact;
  data.push(state)
 }
 if(upper<3.6)throw Error('no jump');
}
fs.writeFileSync('run.json',JSON.stringify(data))
