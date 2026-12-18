// A crew member's standing figure, 144×192: the native uniform crop, cut into rigid parts and inverse-sampled along
// a two-legged, two-armed rig, then dressed and lit by `finishBody`. Every clock samples at 16 frames a second.

import { native } from './atlas.ts';
import { finishBody } from './finish.ts';
import { ctx } from './head.ts';
import type { Arm, Leg } from './finish.ts';
import { style } from './look.ts';
import type { Config, Look } from './look.ts';
import { canvas, slot } from './pen.ts';
import type { Slot } from './pen.ts';
import { keys, ramp } from './timing.ts';

const bodies = new Map<string, Slot>();
const pieceCache = new Map<string, Int32Array>();
// prettier-ignore
function wardrobe(o:Look){
 const key=JSON.stringify(o)
 if(pieceCache.has(key))return pieceCache.get(key)!
 const src=new Int32Array(96*80).fill(-1)
 const rgb=(x:number,y:number)=>{
  const n=(x+y*192)*4,a=native!
  return a[n+3]?a[n]!<<16|a[n+1]!<<8|a[n+2]!:-1
 }
 const set=(x:number,y:number,v:number)=>src[x+96*y]=v
 for(let y=16;y<72;y++)for(let x=32;x<64;x++){
  const u=o.skin*32+x-32
  let v=rgb(u,56*o.outfit+y-16)
  if(o.officer&&y>=24&&v!==-1){
   const gray=Math.floor((v>>16)*.25+((v>>8)&255)*.62+(v&255)*.13)
   v=gray>165?0xc5a172:Math.floor(gray*.75)<<16|Math.floor(gray*.94)<<8|Math.floor(gray*1.04)
  }
  set(x,y,v)
 }
 if(pieceCache.size>=12)pieceCache.delete(pieceCache.keys().next().value!)
 pieceCache.set(key,src)
 return src
}
const stride = 144;
// prettier-ignore
const frame=ctx.createImageData(stride,192),blank=canvas(stride,192);
// prettier-ignore
const pixel=(x:number,y:number,v:number)=>{
 x=Math.round(3*x);y=Math.round(3*y)
 if((x|y)<0||x>=stride||y>=192||v<0)return
 const i=(stride*y+x)*4,d=frame.data
 d[i]=v>>16;d[i+1]=(v>>8)&255;d[i+2]=v&255;d[i+3]=255
};
/** A crew member's figure for the look `config`, `time` seconds into `action`: `'rise'`, the five-second wake-up,
 *  `'talk'`, the officer's gestures, or else standing idle. The feet stand on the bottom row, the pivot at 72,192. A
 *  blank canvas until the atlas is `ready`. */
// prettier-ignore
export function body(config:Config,time=0,action='idle'){
 if(!native)return blank
 const o=style(config)
 const t=Math.max(0,Math.floor(time*16)/16)
 const out=slot(bodies,o,144,192)
 const pose=t+'/'+action
 if(out.pose===pose)return out.c
 out.pose=pose
 const src=wardrobe(o),legs:Leg[]=[],arms:Arm[]=[]
 frame.data.fill(0)
 // Inverse sample each rigid part, allowing only longitudinal foreshortening.
 function part(ax:number,ay:number,bx:number,by:number,x0:number,y0:number,_x1:number,y1:number,mask:(u:number,v:number)=>boolean){
  const dx=bx-ax,dy=by-ay,d=Math.max(1,Math.hypot(dx,dy)),C=dy/d,S=dx/d,f=(y1-y0)/d
  const loX=Math.max(0,Math.floor(Math.min(ax,bx)-13)),hiX=Math.min(47,Math.ceil(Math.max(ax,bx)+13))
  const loY=Math.max(0,Math.floor(Math.min(ay,by)-13)),hiY=Math.min(63,Math.ceil(Math.max(ay,by)+13))
  for(let j=loY*3;j<=hiY*3+2;j++)for(let i=loX*3;i<=hiX*3+2;i++){
   const y=(j-1)/3,x=(i-1)/3
   const u=Math.round(x0+C*(x-ax)-S*(y-ay)),v=Math.round(y0+f*(C*(y-ay)+S*(x-ax)))
   if(u>=32&&u<=63&&v>=11&&v<72&&mask(u,v))pixel(i/3,j/3,src[u+v*96]!)
  }
 }
 // A buckled leg takes the initial weight. Feet briefly shuffle inward on recovery.
 const rise=action==='rise',talk=action==='talk'
 const up=rise?ramp(t,.63,1.94):1
 const brace=rise?ramp(t,.12,.82):1
 const exertion=rise?Math.sin(up*Math.PI):0
 const breathe=(rise?ramp(t,1.7,2.1):1)*Math.sin(t*Math.PI*.8)*.52
 const sway=(rise?ramp(t,3.9,4.83):1)*Math.sin(t*Math.PI*.4)*.39
 const hipX=24-2*(1-up),hipY=34+16*(1-up)
 const chestX=24-6*(1-up)+1.6*exertion+sway
 const chestY=19+19*(1-up)+2*exertion+breathe
 const tuck=(1-brace)*6+2*exertion+(talk&&Math.sin(t*4)>.65?1:0)

 const crouch=1-up
 for(const s of [-1,1]){
  const left=s<0
  const hip=hipX+5*s
  const shift=left?-4*crouch:3*crouch
  const knee=24+s*6+shift+(left?-2:1)*crouch
  const ky=47+crouch*(left?-2:4)
  const ankle=24+s*6+shift
  legs.push([s,hip,hipY,knee,ky,ankle])
  const leg=(x:number,y:number)=>y>=41&&y<=57&&(left?x>=41&&x<=48:x>=49&&x<=55)
  part(hip,hipY,knee,ky,48+s*5,42,48+s*6,55,leg)
  // Boot planted first so the shin overlaps its rim.
  part(ankle,55,ankle,63,48+s*6,63,48+s*6,71,(x:number,y:number)=>y>=61&&(left?x<48:x>48))
  part(knee,ky,ankle,55,48+s*6,55,48+s*6,63,(x:number,y:number)=>y>=53&&y<=64&&(left?x<48:x>=48))
 }
 part(chestX,chestY,hipX,hipY,48,27,48,42,(x:number,y:number)=>{
  if(y<25||y>46)return false
  const span=y<27?8:7
  return Math.abs(x-48)<=span
 })
 const inspecting=rise?ramp(t,3.03,3.61)*(1-ramp(t,4.21,4.61)):0
 const glance=rise?ramp(t,1.9,2.23)*(1-ramp(t,2.65,3.04)):0
 const headX=chestX-1.5*crouch+glance+.72*inspecting
 const headY=chestY-7.15+tuck+1.5*inspecting+.65*glance-(o.officer?.55:0)
 // Wrist targets are absolute in presentation pixels. Outer elbow poles keep
 // forearms articulated while the hand crosses the breastplate.
 const shake=rise?keys<[number]>(t,[[0,0],[2.2,0],[2.32,1],[2.58,0],[2.64,1],[2.83,0]])[0]:0
 const leftArm:readonly [number,number]=rise?keys<[number,number]>(t,[
  [0,9,56],[.43,10,55],[.86,11,53],[1.28,12,47],[1.89,13,37],
  [2.13,23,24],[2.29,31,18],[2.48,22,23],[2.64,31,18],[2.85,21,26],
  [3.04,15,35],[3.36,20,32],[3.68,28,29],[3.91,25,26],[4.18,26,29],[4.39,24,30],[4.76,13,37]
 ]):[13,37]
 const rightArm:readonly [number,number]=rise?keys<[number,number]>(t,[
  [0,15,45],[.46,19,47],[.86,28,53],[1.25,32,48],[1.96,35,37],
  [2.32,34,36],[2.7,35,37],[3,35,36],[3.54,22,29],[4.25,22,29],[4.73,35,37]
 ]):talk?keys<[number,number]>(t%4.4,[[0,35,37],[1.1,35,37],[1.52,28,31],[1.91,27.5,25],[2.21,28,24.6],[2.65,28,25.5],[2.91,28,29],[3.38,35,37]]):[35,37]
 function arm(s:number,hand:readonly [number,number]){
  const left=s<0, sx=chestX+9*s,sy=chestY+(left?0:shake)
  const free=rise?ramp(t,4.72,4.96):1
  const hx=hand[0]+sway*.38*free,hy=hand[1]+breathe*.61*free, dd=Math.hypot(hx-sx,hy-sy),c=Math.max(1,dd)
  const nx=(hx-sx)/c,ny=(hy-sy)/c
  const l1=8,l2=11
  const q=Math.max(0,Math.min(l1,(dd*dd+l1*l1-l2*l2)/(2*c))),pole=Math.sqrt(Math.max(0,l1*l1-q*q))
  const depth=left?1-crouch*.82:1-crouch*.4
  const ex=sx+q*nx+s*pole*ny*depth,ey=sy+q*ny-s*pole*nx
  arms.push([s,sx,sy,ex,ey,hx,hy])
 }
 arm(1,rightArm);arm(-1,leftArm)
 out.draw.putImageData(frame,0,0)
 finishBody(out.draw,o,t,rise,talk,legs,arms,chestX,chestY,hipX,hipY,headX,headY,tuck)
 return out.c
};
