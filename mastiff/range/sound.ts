import {motorsHeard,gearBeds} from '../../client/src/game/motorTrack.ts';
import {mastiffSounds} from '../../client/src/page/mastiffSound.ts';
import {effectGain} from '../../client/src/page/soundMeasure.ts';
import {soundOf,takesOf} from '../../client/src/platform/soundSheet.ts';
import {builtLoop} from '../../client/src/page/vehicleLoops.ts';

export function audioSet(ctx,bytes){
 const bank=mastiffSounds(ctx,bytes);
 const servo=builtLoop(ctx,'called.servo');
 if(servo)bank.set('called.servo',servo);
 const count={};
 function pick(voice){
  const line=soundOf(voice);
  const ids=takesOf(line);
  const i=count[voice]||0;count[voice]=i+1;
  const id=ids[i%ids.length]||voice;
  const sample=bank.get(id);
  if(!sample)return;
  return {id,buffer:sample.buffer,scale:effectGain(voice,sample)};
 }
 return {pick,bank};
}

// The same vehicle cues as the game. Only range-specific target impacts and the dry click need a local substitute.
export function listen(run,last,events,play,hold){
 const actor=run.vehicles[0],previous=last?.vehicles[0];
 if(!actor||!actor.running||actor.wrecked!==null){hold([]);return}
 const beds=gearBeds(actor,previous,run.t-(last?.t??run.t),1,0);
 hold(beds);
 if(!previous)return;
 for(const {voice,gain=1,rate=1,after=0} of motorsHeard(run,last,events,()=>({far:0,pan:0}))){
  if(voice.startsWith('mastiff.'))play(voice,gain,rate,voice==='mastiff.step'?(rate<1?-.24:.24):0,after);
  if(voice==='called.ram'||voice==='called.knock')play('mastiff.touch',gain*.53,1.18,.13,after);
 }
 const shots=events.filter(e=>e.kind==='fx'&&e.name==='mastiffShot');
 // Offline replay snapshots carry the same ammo delta even without a live event list.
 const fired=shots.length||Math.max(0,(last.ride?.rounds?.[0]||0)-(run.ride?.rounds?.[0]??Infinity));
 for(let n=0;n<Math.min(fired,3);n++)play('mastiffShot',1,1+.015*Math.sin(actor.turret.spent||run.t*37),.1,n/12);
 if(events.some(e=>e.kind==='fx'&&e.name==='dryClick'))play('mastiff.lock',.53,1.32,.11,0);
 const parts=run.land?.parts??[], before=last.land?.parts??[];
 for(const bay of parts)if(bay.hp===0&&before.find(p=>p.id===bay.id)?.hp!==0)play('mastiff.touch',.39,1.51,-.08,.048);
}

export class RangeMix {
 ctx;bus;set;enabled=true;running=false;loops=new Map();voices=new Set();last;previousTime=0;delays=new Map();
 enter(){
  if(!this.enabled)return;
  try{
   if(!this.ctx){
    const ctx=this.ctx=new AudioContext({latencyHint:'interactive'});
    const bytes=Uint8Array.from(atob(document.getElementById('mastiff-sound').textContent.trim()),c=>c.charCodeAt(0));
    this.set=audioSet(ctx,bytes.buffer);
    const guard=ctx.createDynamicsCompressor();
    guard.threshold.value=-9;guard.knee.value=7;guard.ratio.value=7;guard.attack.value=.003;guard.release.value=.125;
    this.bus=ctx.createGain();this.bus.gain.value=1.83;this.bus.connect(guard).connect(ctx.destination);
   }
   this.ctx.resume().catch(()=>this.failure());
  }catch(e){console.warn(e);this.failure()}
 }
 failure(){this.enabled=false;this.stop();document.getElementById('audio').textContent='No audio'}
 setOn(value){this.enabled=value;if(value)this.enter();else this.stop()}
 stop(){
  this.running=false;this.last=undefined;this.previousTime=0;this.delays.clear();
  for(const v of this.voices)this.end(v);this.loops.clear();
 }
 end(v){
  if(v.end)return;
  v.end=true;const t=this.ctx.currentTime;
  v.amp.gain.cancelScheduledValues(t);v.amp.gain.setTargetAtTime(0,t,.01);
  v.s.stop(t+.056)
 }
 make(voice,gain,rate,pan,after=0,loop=false){
  const ctx=this.ctx;
  if(!ctx||!this.set||this.voices.size>=38)return;
  const take=this.set.pick(voice);if(!take)return;
  const s=ctx.createBufferSource(),amp=ctx.createGain(),side=ctx.createStereoPanner();
  s.buffer=take.buffer;s.loop=loop;s.playbackRate.value=rate;side.pan.value=pan;
  s.connect(amp).connect(side).connect(this.bus);
  const time=ctx.currentTime+.009+after;
  let at=time;
  if(!loop){
    const gap=voice==='mastiffShot'?.078:voice==='mastiff.step'?.142:.035;
    at=Math.max(time,(this.delays.get(voice)??-1)+gap);
    if(at-time>.21){s.disconnect();amp.disconnect();side.disconnect();return}
    this.delays.set(voice,at);
  }
  amp.gain.value=loop?0:take.scale*gain;
  const v={s,amp,side,scale:take.scale};this.voices.add(v);
  s.onended=()=>{s.disconnect();amp.disconnect();side.disconnect();this.voices.delete(v)};
  s.start(at);return v;
 }
 frame(run,events=[]){
  if(!this.enabled||!this.ctx||this.ctx.state==='closed'||document.hidden)return;
  if(run===this.last)return;
  const t=this.ctx.currentTime;
  const last=this.last;this.last=run;
  listen(run,last,events,(...v)=>this.make(...v),beds=>{
   for(const [id,loop] of this.loops)if(!beds.some(b=>b.id===id)){this.end(loop);this.loops.delete(id)}
   for(const b of beds){
     let v=this.loops.get(b.id);
     if(!v){
       v=this.make(b.voice,b.gain,b.rate,b.pan,0,true);
       if(!v)continue;this.loops.set(b.id,v);
     }
     if(t-this.previousTime>.016||!this.running){
      v.amp.gain.setTargetAtTime(v.scale*b.gain,t,.051);
      v.s.playbackRate.setTargetAtTime(b.rate,t,.073);
     }
   }
  });
  if(t-this.previousTime>.016)this.previousTime=t;
  this.running=true;
 }
}
