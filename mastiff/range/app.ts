import {RangeMix} from './sound.ts';
import {beltOf} from '../../client/src/mission/scene/rideHud.ts';
import {MASTIFF_RECHARGE} from '../../client/src/rules/vehicles.ts';
import {renderer} from '../../client/src/mission/render/renderer.ts';
import {drawCalled} from '../../client/src/mission/scene/calledVehicles.ts';
import {setFrame} from '../../client/src/mission/scene/frame.ts';
import {REF_SCREEN} from '../../client/src/mission/scene/screen.ts';
import {rideCamera} from '../../client/src/mission/scene/rideCamera.ts';
import {rng} from '../../client/src/mission/ordnance/kit.ts';
const {sin,cos,atan2,PI,max,min,hypot}=Math;
const y=30,soil=()=>y;
const pad=document.querySelector('canvas');
const field={height:soil,solids:[],stands:()=>false};
const earth=(g)=>{
  const random=rng(116);
  g.box(0,y-1,0,600,2,600,'#282d31');
  for(let x=-18;x<=18;x+=6)for(let z=-21;z<=48;z+=6){
    g.box(x,29.94,z,5.98,.124,5.98,['#32393e','#383d40','#32383c'][Math.floor(random()*3)]);
    for(let s of [-1,1])for(let d of [-1,1])g.box(x+s*2.79,30.006,z+2.8*d,.107,.01,.107,'#43464a');
  }
  for(let j=0;j<9;j++){
    const z=-15+j*6;
    for(let s of [-1,1]){
      g.box(2.99*s,30.007,z,.17,.008,5.99,'#1e2128');
      g.box(3.17*s,30.009,z,.034,.011,5.99,'#8c755b');
      for(let i=-3;i<=3;i++){
        g.box(3*s,30.013,z+i*.88,.139,.009,.064,'#969488');
      }
      g.box(5.86*s,30.018,z,.089,.013,2.6,'#ae9e7c');
      for(let i=0;i<5;i++)g.box(5.4*s,30.02,z+1.6+i*.19,.49,.016,.085,'#9b643b',-.37*s);
    }
  }
  for(let i=0;i<61;i++){
    const a=i/61*PI*2,r=105+random()*30;
    const h=4+random()**2*17;
    const base=[sin(a)*r,28,cos(a)*r];
    const tip=[base[0]+random()*22-11,30+h,base[2]+random()*13-6];
    for(let j=0;j<7;j++){
      const q=(k)=>[base[0]+Math.sin(k*PI*2/7)*38,28,base[2]+Math.cos(k*PI*2/7)*31];
      g.tri(q(j),tip,q(j+1),j%2?'#393a3c':'#45444a');
    }
  }
  for(let i=0;i<2;i++){
    const s=i?1:-1;
    for(let z=-24;z<53;z+=1.2)g.box(s*7.3,y+.008,z,.107,.009,.85,'#b5a578');
    g.box(s*7.55,y+.01,12,.054,.01,76,'#a48954');
    for(let j=0;j<24;j++){
      const z=j*3.32-25,x=s*20;
      g.box(x,y+.465,z,1.86,.98,3.26,'#464849');g.box(x,y+1.14,z,.95,.63,3.26,'#585859');
      g.box(x,y+1.47,z,.98,.052,2.64,j%3?'#a5987a':'#c27336');
    }
  }
  for(let j=0;j<34;j++){
    const a=2*PI*j/34,r=55+random()*15,h=1+random()**2*6;
    const x=sin(a)*r,z=cos(a)*r+10;
    g.box(x,y+h*.5,z,5,h,8,'#363e44',a);
    g.box(x,y+h*.84,z,5.3,.29,8.61,'#777775',a);
    for(let k=0;k<3;k++){
      const q=k-1;
      const plate=(w,d,hue,size,up=0)=>g.box(x-4.014*sin(a)+q*1.38*cos(a),y+h*.55+up,z-4.014*cos(a)-q*1.38*sin(a),w,d,size,hue,a);
      plate(1.13,h*.45,'#1c2224',.11);
      plate(1.03,.089,'#e6914c',.146,h*.15);
    }
    if(j%6===3){
      for(const side of [-1,1]){
        const xx=x+side*2.6;
        g.rod([xx,y,z],[xx,y+18,z],.27,'#303539',6);
        g.rod([xx,y,z],[x,y+15,z+3],.19,'#373c42',5);
        g.box(xx,y+18,z,1.2,1.5,1.4,'#242b33');
        g.glow(xx,y+18.8,z,1.55,'#fa5b39',1);
      }
      for(let k=0;k<4;k++){
        g.rod([x-2.6,y+10+k*2,z],[x+2.6,y+12+k*2,z],.148,'#343639',4);
      }
    }
    if(j%5===1){
      g.box(x,y+h+4,z,.42,9,.42,'#373b3c');
      g.box(x,y+h+8.52,z,3,.57,.52,'#ca9042',a);
      g.glow(x,y+h+8.85,z,1.28,'#f84a21',1);
    }
  }
};
import {drill,targets} from './drill.ts';
import {ballisticSight} from '../../client/src/mission/scene/calledHud.ts';
import {landing} from '../../client/src/mission/vehicles/rounds.ts';
const $=id=>document.getElementById(id);
const ctx=$('hud').getContext('2d');
ctx.setTransform(2,0,0,2,0,0);
const coarse=matchMedia('(pointer:coarse)').matches;
const clamp=(n,a,b)=>max(a,min(b,n));
let stage='inspect',detail=false,available=true,ready=false,mission,wasm,angle=-.77,height=1.88,yaw=0,pitch=-.145;
let jumpTap=false,steady=matchMedia('(prefers-reduced-motion: reduce)').matches;
function setSteady(next){
 steady=next;$('shake').setAttribute('aria-pressed',String(!steady));
 write('shake',steady?'Shake off':'Shake on');
}
let tickBudget=0,last=0,down=new Set(),buttons=new Map(),stickX=0,stickY=0,viewPointer,stickPointer,fireTap=false;
const sessions=new Map();
let destroyed=new Map(),lastHp=new Map(),sparks=new Map();
const write=(id,s)=>{if($(id).textContent!==String(s))$(id).textContent=String(s)};
const mix=new RangeMix();
let activeRank=1;
function audioLabel(){
 const active=mix.enabled&&!!mix.ctx;
 $('audio').setAttribute('aria-pressed',String(active));
 write('audio',active?'Sound on':mix.enabled?'Enable sound':'Muted');
}
function engage(e){
 if($('balance').open||e?.target?.closest?.('#audio, #book')||stage==='film'||!mix.enabled)return;
 mix.enter();audioLabel()
}
$('audio').onclick=()=>{
 mix.setOn(!mix.ctx||!mix.enabled);audioLabel()
}
addEventListener('pointerdown',engage,true);
addEventListener('keydown',engage,true);
audioLabel();
function halt(){
 clear();mix.stop();
 if(document.hidden||stage==='film')$('movie').pause();
}
function clear(){
 down.clear();buttons.clear();viewPointer=undefined;stickPointer=undefined;stickX=stickY=0;fireTap=jumpTap=false;
 $('disk').style.transform='';for (const id of ['fire','brace','run'])$(id).classList.remove('on');
 tickBudget=0;last=0;
}
function focusOn(on){
  detail=on;$('focus').setAttribute('aria-pressed',String(detail));
}
function show(id){
  if(!available&&id!=='film')return;
  if(stage!=='film'&&mission)sessions.set(stage,{mission,yaw,pitch,angle,height,destroyed,lastHp,sparks});
  mix.stop();stage=id;clear();focusOn(false);
  if(id!=='film'&&wasm){
    const saved=sessions.get(id);
    if(saved)({mission,yaw,pitch,angle,height,destroyed,lastHp,sparks}=saved);
    else reset();
  }
  document.body.className=id;
  for(const v of ['inspect','pilot','film'])$(v).setAttribute('aria-pressed',String(v===id));
  const pilot=id==='pilot',movie=id==='film';
  $('movie').hidden=!movie;
  if(movie){
    const video=$('movie');video.muted=!mix.enabled;video.currentTime=0;
    if(!$('balance').open)video.play().catch(()=>{if(!$('balance').open&&stage==='film'){video.muted=true;video.play().catch(()=>{})}});
  }else $('movie').pause();
  write('focus',pilot?'Aim':'Detail');
  write('tips',movie?(available?'Field recording  /  Sprint, booster jump, landing and live fire.':'Use the video controls for sound. Open in a WebGPU browser to pilot the Mastiff.'):pilot?
    (coarse?'Move with the stick. Drag to aim. Hold Run and tap Boost to leap. Brace for tighter fire.':'WASD move · Shift sprint · Space boost · C brace · Drag to aim · Click or F fire · Q zoom'):
    (coarse?'Drag to orbit. Hold Run and tap Boost to leap. Select Detail for a closer look.':'Drag to orbit · Hold Shift to sprint · Space boost · C brace · F fire · R reset'));
}
function reset(){
  if(!wasm)return;
  mix.stop();clear();focusOn(false);destroyed=new Map();lastHp=new Map();sparks=new Map();yaw=0;pitch=-.145;angle=-.77;height=1.88;
  mission=drill(wasm,stage==='pilot',activeRank);
}
for(const id of ['inspect','pilot','film'])$(id).onclick=()=>show(id);
$('focus').onclick=()=>focusOn(!detail);$('reset').onclick=reset;
$('shake').onclick=()=>setSteady(!steady);setSteady(steady);
$('boost').onpointerdown=e=>{e.preventDefault();jumpTap=true};
$('boost').onclick=e=>{if(e.detail===0)jumpTap=true};
addEventListener('blur',halt);
document.addEventListener('visibilitychange',()=>{if(document.hidden)halt()});
addEventListener('pagehide',halt);
let activePage=true;
addEventListener('blur',()=>{activePage=false});
addEventListener('focus',()=>{activePage=true});
addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey)return;
 if($('balance').open||stage==='film'||!ready)return;
 if(/^Key[WASDFQRC]|^Space|^Arrow|^Shift/.test(e.code)){
  if(e.code==='Space'&&document.activeElement?.matches('button'))document.activeElement.blur();
  e.preventDefault();down.add(e.code);
  if(!e.repeat&&e.code==='Space')jumpTap=true;
  if(!e.repeat&&e.code==='KeyF')fireTap=true;
  if(!e.repeat&&e.code==='KeyR')reset();
 }
});
addEventListener('keyup',e=>down.delete(e.code));
$('viewport').oncontextmenu=e=>e.preventDefault();
const held=id=>Array.from(buttons.values()).includes(id);
for(const id of ['fire','brace','run']){
 const btn=$(id);
 btn.onpointerdown=e=>{
  e.preventDefault();btn.setPointerCapture(e.pointerId);
  buttons.set(e.pointerId,id);btn.classList.add('on');if(id==='fire')fireTap=true;
 };
 btn.onclick=e=>{if(e.detail===0&&id==='fire')fireTap=true};
}
function released(e){
 const id=e.pointerId;
 if(buttons.get(id)==='pending'&&e.type==='pointerup')fireTap=true;
 buttons.delete(id);
 if(viewPointer?.id===id)viewPointer=undefined;
 if(stickPointer===id){stickPointer=undefined;stickX=stickY=0;$('disk').style.transform=''}
 for (const name of ['fire','brace','run'])if(!held(name))$(name).classList.remove('on');
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])addEventListener(name,released);
function moveStick(e){
 if(stickPointer!==e.pointerId)return;
 const box=$('stick').getBoundingClientRect(),r=box.width*.38;
 const x=e.clientX-box.left-box.width/2,z=box.top+box.height/2-e.clientY,d=max(r,hypot(x,z));
 stickX=x/d;stickY=z/d;
 $('disk').style.transform='translate('+stickX*r+'px,'+(-stickY*r)+'px)';
}
$('stick').onpointerdown=e=>{e.preventDefault();stickPointer=e.pointerId;$('stick').setPointerCapture(stickPointer);moveStick(e)};
$('stick').onpointermove=moveStick;
$('hud').onpointerdown=e=>{
 if(viewPointer)return;
 e.preventDefault();$('hud').setPointerCapture(e.pointerId);
 viewPointer={id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now()};
 if(stage==='pilot'&&e.pointerType==='mouse'&&e.button===2)buttons.set(e.pointerId,'zoom');
 if(stage==='pilot'&&e.pointerType==='mouse'&&e.button===0)buttons.set(e.pointerId,'pending');
};
$('hud').onpointermove=e=>{
 if(viewPointer?.id!==e.pointerId)return;
 const x=(e.clientX-viewPointer.x)/$('hud').clientWidth,v=(e.clientY-viewPointer.y)/$('hud').clientWidth;
 if(buttons.get(e.pointerId)==='pending'&&hypot(x,v)>.001)buttons.set(e.pointerId,'aiming');
 viewPointer.x=e.clientX;viewPointer.y=e.clientY;
 if(stage==='inspect'){angle-=x*6;height=clamp(height+v*12,.32,7.5)}
 else{const d=detail||held('zoom')||down.has('KeyQ')?1.3:2.8;yaw+=x*d;pitch=clamp(pitch-v*d,-.9,.72)}
};
function advance(dt){
 if(document.hidden||!activePage)return;
 if(viewPointer&&held('pending')&&performance.now()-viewPointer.at>145)buttons.set(viewPointer.id,'fire');
 const key=k=>Number(down.has(k));
 const pilot=stage==='pilot';
 const dir=key('ArrowRight')-key('ArrowLeft'),tilt=key('ArrowUp')-key('ArrowDown');
 if(pilot){yaw+=dt*dir*1.04;pitch=clamp(pitch+tilt*dt*.6,-.9,.72)}
 else{angle+=dir*dt*1.27;height=clamp(height+tilt*dt*2,.32,7.5)}
 if(mix.enabled&&mix.ctx&&!mix.last){const initial=mission.state();if(initial?.ride)mix.frame(initial)}
 tickBudget+=dt*60;
 while(tickBudget>=1){
   const sprint=held('run')||down.has('ShiftLeft')||down.has('ShiftRight');
   const x=clamp(stickX+key('KeyD')-key('KeyA'),-1,1);
   const go=clamp(stickY+key('KeyW')-key('KeyS'),-1,1);
   const z=(!pilot&&sprint||held('run'))&&!x&&!go?1:go;
   mission.tick({look:[yaw,pitch],x,z,aim:pilot&&(detail||held('zoom')||down.has('KeyQ')),sprint,
      ...(jumpTap?{acts:['jump']}:{}),brake:held('brace')||down.has('KeyC'),fire:fireTap||held('fire')||down.has('KeyF')});
   const events=mission.events();
   if(mix.enabled&&mix.ctx){
    const now=mission.state();
    if(now?.ride)mix.frame(now,events)
   }
   fireTap=jumpTap=false;tickBudget-=1;
 }
}
function drawBays(g,run){
 for(const {id,x,y,z,w,h,d} of targets){
  const part=run.land?.parts?.find(p=>p.id===id);
  if(part&&part.hp!==lastHp.get(id)){
    lastHp.set(id,part.hp);sparks.set(id,run.t);if(part.hp===0)destroyed.set(id,run.t);
  }
  if(stage!=='pilot')continue;
  const front=z+d*.5;
  if(sparks.has(id)&&run.t-sparks.get(id)<.36)landing(g,[x,y,front+.25],run.t-sparks.get(id)+.07,true,id,false);
  if(destroyed.has(id)){
    let t=run.t-destroyed.get(id);
    g.box(x,30.045,z,w+.2,.085,d+.18,'#21272b');
    for(let j=0;j<10;j++){
      const off=.75+min(t,.7),a=j*2.39+id;
      const b=max(0,(1.4+.5*sin(j))*t*3-7*t*t);
      g.box(x+sin(a)*off,30.1+b,z+cos(a)*off,.46,.18,.31,j%4?'#383c41':'#bd622b',a+min(t,.7)*4);
    }
    continue;
  }
  g.box(x,y,z,w,h,d,'#262b2e');
  for(const s of [-1,1]){
    g.box(x+s*(w*.5-.12),y,z,.25,h+.05,d+.07,'#675f53');
    g.box(x+s*(w*.5-.15),y+h*.33,z,.32,.3,d+.11,'#ffa04a');
    g.box(x,y,z+s*(d*.5+.02),w-.6,h-.33,.1,'#45484a');
    const end=z+s*(d*.5+.085),r=min(w,h)*.355;
    for(const [i,c] of ['#d86e2e','#212125','#e67f39','#ece1b9'].entries()){
     const q=end+.025*i*s;
     g.rod([x,y,q],[x,y,q+.033*s],r*(1-i*.274),c,16);
    }
  }
  g.box(x,y+h/2+.065,z,w,.14,d,'#ec873d');
 }
}
function panels(run,car){
 const [ammo,capacity]=run.ride.rounds, belt=beltOf(run.ride.rounds);
 write('capacity',capacity);write('belt',belt.label==='LOW'?'Low ammo':belt.label);
 const box=$('rounds');box.className='stat '+(!ammo?'empty':belt.low?'low':'');
 $('beltFill').style.width=(100*ammo/capacity)+'%';
 write('fire',ammo?'Fire':'Dry');
 const heat=clamp(Math.round(car.turret.heat*100),0,100);
 write('ammo',ammo);write('heat',heat+'%');$('gauge').style.width=heat+'%';
 $('gauge').style.background=car.turret.locked?'#ff5d40':heat>68?'#f6a753':'#9fdbd4';
 const {jet=0,windup=0,vy=0,impact=0,contact=1,braced}=car.roam;
 const speed=hypot(car.speed,car.slip);
 const height=Math.max(0,car.y-30);
 write('boost',jet>0?(Math.ceil(jet*10)/10).toFixed(1)+' s':'Boost');
 $('boost').style.setProperty('--ready',clamp(1-jet/MASTIFF_RECHARGE,0,1)*100+'%');
 $('boost').setAttribute('aria-label',jet>0?'Booster charging':'Boost');
 write('status',windup>0?'Charging':!contact?(vy>0?'Ascent':'Descent'):impact>.31?'Landing':!ammo?'Empty · reset':car.turret.locked?'Venting':braced?'Braced':car.braking>.05?'Planting':speed>=7?'Sprinting':speed>.25?'Moving':'Ready');
 const pilot=stage==='pilot';
 write('info',pilot?(destroyed.size===10?'Range clear':destroyed.size+' / 10 down'):(!contact?'+'+height.toFixed(1)+' m':detail?'Forward grip':'Single pilot'));
 const s=speed.toFixed(1)+' <small>M/S</small>';
 if($('value').innerHTML!==s)$('value').innerHTML=s;
}
function unavailable(err){
 if(!available)return;
 console.warn('Range',err?.message??err);
 available=false;ready=false;$('boot').hidden=true;
 $('pilot').hidden=$('inspect').hidden=true;
 show('film');
 if($('balance').open)refresh();
}
async function start(){
 if(!navigator.gpu)throw Error('WebGPU unavailable');
 const adapter=await navigator.gpu.requestAdapter();if(!adapter)throw Error('No adapter');
 const device=await adapter.requestDevice();
 device.lost.then(unavailable);device.onuncapturederror=e=>unavailable(e.error);
 const fallback=adapter.info?.isFallbackAdapter||adapter.isFallbackAdapter||adapter.info?.architecture==='swiftshader';
 const w=pad.width=fallback?640:coarse?896:1152,h=pad.height=w*9/16;
 let surface,present;
 if(fallback){
   const context=pad.getContext('2d');
   const target=device.createTexture({size:[w,h],format:'rgba8unorm',usage:GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
   const buf=device.createBuffer({size:w*h*4,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
   surface=()=>target;
   present=async()=>{
    const encoder=device.createCommandEncoder();
    encoder.copyTextureToBuffer({texture:target},{buffer:buf,bytesPerRow:w*4},[w,h]);
    device.queue.submit([encoder.finish()]);await buf.mapAsync(GPUMapMode.READ);
    context.putImageData(new ImageData(new Uint8ClampedArray(buf.getMappedRange()),w,h),0,0);buf.unmap();
   };
 }else{
   const context=pad.getContext('webgpu');
   context.configure({device,format:navigator.gpu.getPreferredCanvasFormat(),alphaMode:'opaque'});
   surface=()=>context.getCurrentTexture();
 }
 const g=await renderer(device,surface);
 wasm=await WebAssembly.compile(Uint8Array.from(atob($('module').textContent.trim()),c=>c.charCodeAt(0)));
 show(stage);
 const overlay=Object.create(g);overlay.project=(...args)=>{const p=g.project(...args);return {...p,x:p.x*768/w,y:p.y*432/h,k:p.k*768/w}};
 const frame=async now=>{
  if(!available)return;
  try{
   if($('balance').open||stage==='film'||document.hidden){last=0;requestAnimationFrame(frame);return}
   const dt=last?clamp((now-last)*.001,0,.23):0;last=now;advance(dt);
   const current=mission;const run=mission.state();if(!run?.ride){reset();requestAnimationFrame(frame);return}
   const car=run.vehicles[0];
   setFrame({run,field,prefs:{steady,shake:steady?0:1},g,screen:REF_SCREEN,ctx});
   const front=car.turret.yaw,a=front+angle;
   const altitude=max(0,car.y-30);
   const range=detail?5.6:10.4+altitude*.89,look=detail?car.y-30+3.43:2.5+altitude*.64,offset=detail?1.19:.48;
   const x=car.x+offset*sin(front),z=car.z-offset*cos(front),eye=detail?height+1.26+altitude:height+.26*altitude;
   const chase=rideCamera(run,run.ride,steady,soil);
   const cam=stage==='pilot'?chase:{x:x+range*sin(a),y:30+eye,z:z-range*cos(a),yaw:a+PI,pitch:atan2(look-eye,range),fov:detail?.68:.64,roll:(chase.roll??0)*.65};
   g.begin({...cam,skyTime:run.t,atmosphere:{haze:'#7d888b',zenith:'#243545',visibility:116,water:'#4c5a67',front:.53,moons:[{direction:[.56,.24,.79],seed:755422,radius:.11}]}},true);
   g.cache('range',()=>earth(g));drawBays(g,run);drawCalled();g.end();
   if(present)await present();
   if($('balance').open||current!==mission||stage==='film'){requestAnimationFrame(frame);return}
   ctx.clearRect(0,0,768,432);
   if(stage==='pilot'){
    setFrame({run,field,prefs:{steady,shake:steady?0:1},g:overlay,screen:REF_SCREEN,ctx});
    ballisticSight(car,run.ride);
   }
   panels(run,car);$('boot').hidden=true;ready=true;
   requestAnimationFrame(frame);
  }catch(err){console.error(err);unavailable(err)}
 };
 requestAnimationFrame(frame);
}
import {bindBalance} from './balance.ts';
let resumeFilm=false;
const refresh=bindBalance(()=>{
 resumeFilm=stage==='film'&&!$('movie').paused;
 halt();
},()=>{
 if(stage==='film'&&resumeFilm&&!document.hidden)$('movie').play().catch(()=>{});
 resumeFilm=false;last=0;
},rank=>{
 if(!wasm||!available)return;
 resumeFilm=false;
 activeRank=rank;
 sessions.clear();
 mission=undefined;
 show('pilot');
},()=>available&&!!wasm);
start().catch(unavailable).finally(()=>{if($('balance').open)refresh()});
