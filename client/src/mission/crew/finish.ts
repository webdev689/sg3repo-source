// The figure's dressing: trousers, boots, kneepads, breastplate, belt and pouches painted in each bone's own frame
// over the sampled cloth, the comms head pasted on, the jointed arms, and the wreck's light over all of it.

import { skins } from './atlas.ts';
import { c, ctx, face, haircut, radio } from './head.ts';
import { hairs, suits } from './look.ts';
import type { Look } from './look.ts';
import { draw } from './pen.ts';
import type { Pen, Poly, Rect } from './pen.ts';
import { ramp, sat } from './timing.ts';

/** A leg of the rig: its side (-1 left, 1 right), hip, knee and ankle, in the crop's logical pixels. */
export type Leg = [side: number, x: number, y: number, kx: number, ky: number, ax: number];

/** An arm of the rig: its side, shoulder, elbow and wrist, in the crop's logical pixels. */
export type Arm = [s: number, sx: number, sy: number, ex: number, ey: number, wx: number, wy: number];

// Project painted panels in each bone's local frame. Inverse-sampled native
// cloth remains visible between panels. Geometry snaps to the output grid.
/** Dresses and lights the figure on `g` whose cloth `body` has sampled, posed by its rig. */
// prettier-ignore
export function finishBody(g:Pen,o:Look,t:number,rise:boolean,talk:boolean,legs:readonly Leg[],arms:readonly Arm[],cx:number,cy:number,hx:number,hy:number,headX:number,headY:number,tuck:number){
 const [R,L,P]=draw(g)
 const slot=o.officer?4:o.outfit,A=suits[slot]!,S=skins[o.skin]!,H=hairs[o.color]!
 const [ink,dark,cloth,plate,light,trim,gilt]=A
 const black='#090c10',coal='#161b21',steel='#364047',nickel='#727d7e',gold='#ba9664'
 const pants=([A,[black,'#171a21','#292c35','#3a404c','#585e65'],[black,'#1b191d','#302d32','#403b42','#5f585a'],[black,'#20212a','#34353e','#4b4e5f','#6c7184'],A] as const)[slot]!
 const grid=(u:number)=>Math.round(u*3+1)
 function rig(x:number,y:number,u:number,v:number,len:number,sign=1):[Rect,Poly,Poly]{
  const d=Math.max(.01,Math.hypot(v-y,u-x)),a=(u-x)/d,b=(v-y)/d,k=d*3/len
  const point=(i:number,j:number)=>[Math.round(x*3+1+i*b*sign+j*a*k),Math.round(y*3+1-i*a*sign+j*b*k)]
  const path=(paint:Poly,col:string,q:number[])=>{
   const points:number[]=[]
   for(let i=0;i<q.length;i+=2)points.push(...point(q[i]!,q[i+1]!))
   paint(col,...points)
  }
  const l=(col:string,...q:number[])=>path(L,col,q),p=(col:string,...q:number[])=>path(P,col,q)
  const r=(col:string,i:number,j:number,w=1,h=1)=>p(col,i,j,i+w,j,i+w,j+h,i,j+h)
  return [r,l,p]
 }
 // Load-bearing trouser folds bridge the upper thighs in every stance.
 {
  const [x,y]=[grid(hx),grid(hy)]
  P(pants[0],x-22,y-3,x+21,y-3,x+18,y+10,x+8,y+13,x+3,y+8,x-5,y+10,x-15,y+13)
  P(pants[2],x-19,y+1,x+19,y+1,x+14,y+11,x+4,y+8,x,y+6,x-12,y+11)
  L(pants[1],x,y+2,x+2,y+7)
 }
 for(const [side,x,y,kx,ky,ax] of legs){
  const [base,low,mid,high,edge]=pants
  const [r,l,p]=rig(x,y,kx,ky,39,side)
  // Two folds converge on the inner knee. Pocket lid and keeper ride on the thigh.
  p(low,-10,2,10,2,11,9,9,31,6,37,-9,35)
  p(mid,-7,6,6,3,8,23,3,31,-7,34,-9,22)
  p(high,-4,10,5,6,3,15,-6,19);l(edge,-5,13,0,11)
  p(high,-6,21,3,18,-1,23,-6,26);l(high,-5,27,3,24)
  l(base,5,19,-3,21);l(base,4,27,-1,32)
  r(base,-8,12,18,4);r(low,-6,13,15,2);r(edge,-4,13,3)
  p(base,3,8,12,8,13,24,8,27,3,26)
  r(mid,4,10,7,14);r(high,4,9,7,5);r(edge,4,9,6)
  r(low,6,12,3,11);r(base,6,15,4,4);r(nickel,7,16,2)
  l(high,4,23,7,24)
  const [b,f,q]=rig(ax,55,ax,63,24,side)
  q(black,-6,-3,5,-3,6,12,12,16,12,22,9,26,-7,26,-8,17,-6,14)
  q(ink,-5,2,4,3,5,13,10,17,10,20,-6,20,-4,14)
  q(cloth,-3,8,0,10,1,13,8,17,6,19,-4,19)
  f(plate,-3,16,1,15);f(light,0,16,4,17)
  for(let i=0;i<3;i++)f(steel,-4,6+3*i,2,7+3*i)
  b(coal,-6,21,17);b(steel,-4,21,8);b(nickel,5,21,3)
  b(coal,-6,23,4);b(coal,1,23,7);b(steel,-6,2,8);b(coal,-4,3,6)
  b(steel,-5,7,2);b(steel,-5,10,2);b(steel,-5,13,2)
  b(black,-3,9,3,2);b(steel,-3,9,2)
  for(let j=0;j<3;j++){
   f(coal,-1,6+3*j,3,9+3*j)
   f(plate,-3,8+3*j,1,6+3*j)
   b(nickel,-4,6+3*j);b(coal,1+j*3,23,1,3)
  }
  f(edge,-4,15,-2,14);f(plate,4,17,7,18)
  b(ink,7,20,3);b(steel,-7,18,2)
  r(base,-6,15,3);r(high,-6,16,2)
  l(edge,5,10,9,10);r(mid,8,14,1,2)
  r(high,9,17,2,4);r(low,10,22,1,2)
  r(mid,-4,21,4);l(high,-4,23,0,21)
  r(low,-5,25,3);l(ink,-2,29,1,27)
  const [d,e,m]=rig(kx,ky,ax,55,24,side)
  m(base,-10,-3,8,-6,10,7,7,24,5,27,-7,27,-9,18)
  m(mid,-8,4,8,2,6,21,-6,22);m(high,-7,10,6,7,1,14,-5,16)
  e(edge,-8,15,1,13);e(low,-6,18,5,14);e(high,-4,20,3,18)
  d(base,-8,22,15,4);d(mid,-7,23,11,2)
  const armor=slot===1||slot===2||slot===3
  if(armor){
   m(ink,-8,8,9,6,7,25,4,28,-5,27)
   m(plate,-6,11,6,10,4,24,-3,25);e(light,-5,13,-3,22)
   m(cloth,4,14,3,24,0,25,-1,20)
  }
  m(black,-11,-4,-7,-9,6,-9,10,-5,9,6,4,11,-7,10,-11,5)
  m(cloth,-9,-4,-6,-7,5,-7,8,-4,7,5,3,9,-6,8,-9,4)
  m(plate,-8,-3,-5,-6,5,-6,6,-2,3,3,-7,5)
  e(light,-7,-4,4,-6);e(light,-8,-2,-8,2)
  e(dark,-5,5,5,3);e(ink,-4,7,2,6)
  d(gilt,-6,-4,3);d(nickel,6,2)
  e(low,3,-4,5,-1);e(cloth,2,-3,4,0)
  e(light,-6,-1,-3,-3);d(cloth,-6,0,2)
  d(dark,0,5,4);d(light,1,4,3);d(low,-5,3,2)
  e(dark,-5,-1,-2,1);e(plate,-4,-1,1,-2)
  e(ink,-5,4,3,2);e(light,-3,3,1,2)
  d(nickel,-4,-4,2);d(steel,5,-4,2)
  d(gilt,-6,3);d(plate,5,-1,1,3)
  e(base,-3,16,3,15);e(high,-2,17,0,16)
  e(ink,-5,20,3,18);d(edge,-5,19,2)
  d(ink,-6,5,2);d(ink,4,4,2);d(edge,-6,5);d(edge,4,4)
 }
 // Breastplate, webbing and segmented collar.
 {
  const [r,l,p]=rig(cx,cy,hx,hy,45)
  p(ink,-27,-3,-17,-8,16,-8,28,0,20,37,-22,37)
  p(cloth,-24,0,-15,-6,15,-6,24,-1,16,35,-19,36)
  p(plate,-14,7,14,7,12,17,0,24,-13,18)
  p(cloth,-11,14,5,10,16,9,12,21,0,26,-11,20)
  l(light,-12,8,0,10);l(dark,-9,17,0,23)
  l(dark,0,23,10,17)
  if(slot===0){
   r(ink,-7,10,14,5);r(trim,-6,11,12,3);r('#bd6556',-6,11,7);r(gilt,2,11,3)
   l(plate,2,20,9,16)
  }else if(slot===1){
   p(trim,-6,8,1,8,2,15,13,19,11,23,-6,17);l(gilt,-5,9,-5,15);l(gilt,-4,16,10,21)
  }else{
   for(const sign of [-1,1]){
    p(trim,0,19,12*sign,11,12*sign,16,0,24)
    l(gilt,0,19,11*sign,12)
   }
  }
  for(let i=0;i<3;i++){
   r(ink,-14,25+5*i,28,5)
   r(cloth,-13,26+5*i,26,3);r(plate,-10,26+5*i,16)
  }
  // Vertical sternum inset, service rivets and ripped corner paint.
  l(ink,-10,13,-10,18);l(plate,-9,15,-9,18)
  l(light,-7,16,-3,16);r(plate,-5,17,4)
  r(dark,7,11,3);r(plate,7,12,2)
  r(ink,-9,20,2);r(light,-9,20);r(ink,8,20,2)
  r(dark,3,25,5);r(plate,4,24,3)
  l(ink,-12,23,-3,27);l(plate,-12,22,-3,26)
  l(ink,12,23,3,27);l(plate,12,22,3,26)
  const nx=grid(headX),ny=grid(headY),sx=grid(cx),sy=grid(cy)
  P(black,nx-9,ny+5,nx+9,ny+5,sx+11,sy-4,sx,sy+6,sx-10,sy-4)
  P(S[1],nx-8,ny+7,nx+8,ny+7,sx+8,sy-4,sx,sy+3,sx-9,sy-5)
  P(S[2],nx-7,ny+8,nx-4,ny+10,sx-3,sy-1,sx-8,sy-6)
  for(const s of [-1,1]){
   const [a,b,f]=rig(cx,cy,hx,hy,45,s)
   f(black,9,-7,19,-8,22,1,19,34,10,34,13,8)
   f(dark,11,-6,18,-6,20,2,18,31,12,31,15,7)
   b(plate,17,-5,18,9);b(cloth,14,6,14,24)
   a(ink,11,7,11,8);a(steel,12,8,9,6);a(nickel,12,8,8)
   a(black,13,9,7,3);a(cloth,14,10,5)
   a(ink,12,18,8,4);a(plate,13,19,6);a(gold,14,19,3)
   f(ink,0,3,9,-11,16,-11,16,-1,4,8,0,8)
   f(plate,1,2,10,-9,14,-9,14,-1,3,6)
   f(cloth,9,0,13,-5,12,-1,5,5);b(light,2,5,11,-4)
   a(trim,11,-4,3,2);a(gilt,11,-4)
  }
  r(ink,-3,4,6,5);r(steel,-2,4,4,4);r(gilt,-1,5,2)
 }
 // A stitched seam and magnetic couplings hold the service pouch and
 // ripcord. Keep material wear expressed in each piece's own coordinates.
 {
  const [r,l]=rig(cx,cy,hx,hy,45)
  l(light,-12,10,-11,15);l(ink,11,10,10,15)
  r(ink,-8,21,2);r(light,-8,21)
  l(plate,-6,23,-2,25);r(light,-6,23)
  r(light,4,14);r(plate,5,13,2)
  l(dark,4,21,9,19);l(gilt,7,19,8,19)
  for(let j=0;j<2;j++){
   const v=25+j*5
   l(ink,-5,v,5,v);r(dark,-4,v+1,9,2)
   r(plate,-2,v+1,4);r(light,-3,v+1,1)
   r(ink,8,v+2,2);r(plate,7,v+2)
  }
  for(const side of [-1,1]){
   const [r,l]=rig(cx,cy,hx,hy,45,side)
   r(nickel,13,13,3);r(dark,15,8,1,4)
   r(steel,13,15,5);r(ink,12,16,7)
   l(steel,12,24,18,24);r(ink,13,25,6,2)
   r(light,13,24,2);r(gold,15,19)
   l(steel,20,14,20,20);r(dark,16,22,2)
   r(ink,12,19,2);r(nickel,13,20,1,1)
  }
  // The inlaid field badge has a scuffed brass edge on the key side.
  if(slot===0){
   r('#b06650',-5,12,6);r(ink,-3,11);r(dark,3,13,3)
   l(light,1,19,4,17);r(trim,5,16)
  }
 }
 // Belt stays registered to the pelvis as the upper body lifts away.
 for(const side of [-1,1]){
  const [r]=rig(hx,hy,hx,hy+1,3,side)
  r(black,0,-8,22,13);r(dark,0,-4,20,6);r(cloth,1,-4,18)
  for(let j=0;j<2;j++){
   const x=5+j*9
   r(ink,x,-13,10,14);r(cloth,x+1,-12,8,11);r(plate,x+1,-12,8,5)
   r(light,x+1,-12,6);r(dark,x+2,-8,6,2);r(ink,x+4,-9,3,6);r(nickel,x+4,-8,2)
   r(plate,x+1,-3,2)
  }
  r(black,0,-6,6,9);r(steel,0,-5,5,7);r(nickel,0,-5,5);r(ink,0,-3,3,3)
  r(gold,0,-3,2,2)
 }
 // Emergency seal pouch and compact beacon carrier attach to the hip.
 for(const s of [-1,1]){
  const [r,l,p]=rig(hx,hy,hx,hy+1,3,s)
  r(ink,6,-7,7);r(plate,7,-6,2)
  r(black,8,-9,3,5);r(nickel,8,-8,3);r(steel,8,-6,2)
  l(plate,7,-3,11,-2);r(light,6,-12,3)
  l(ink,14,-8,20,-8);r(black,15,-1,6,2)
  r(steel,3,-4,1,4);r(nickel,4,-4,1,3);r(light,4,-5)
  if(s>0){
   p(black,15,-10,17,-13,21,-13,23,-11,23,0,20,3,16,2)
   r(steel,16,-10,6,10);r(black,17,-9,4,8)
   r(nickel,16,-11,5,2);r(plate,16,-4,6,2)
   r('#85c3c4',18,-8,1,3);r('#81a5a2',19,-7,1)
   r(steel,18,0,3);r(nickel,16,-2,1,3)
  }else{
   r(trim,15,-11,6,2);r(gilt,15,-11,3)
   r(dark,19,-10,2);r(steel,15,-5,1,4)
  }
 }
 // Head is the exact comms render, excluding its independent jacket.
 ctx.clearRect(0,0,56,56)
 const clock=talk?t:t%5
 face(o,S,H,clock,talk,rise&&t<4.77?'wake':'idle');haircut(o,H,S);radio(o,clock,talk)
 const headAt=grid(headX),headLevel=grid(headY)-21
 const dip=Math.round(tuck*1.1)
 g.imageSmoothingEnabled=false
 // Keep exact one-pixel comms features so eyes, lamp and mic remain legible.
 if(o.headset!==0){
  const a=headAt+14,b=headLevel+28,x=grid(cx)+18,y=grid(cy)+6
  L(black,a,b,a+5,b+4);L(black,a+5,b+4,x+4,y-8);L(black,x+4,y-8,x,y)
  L(steel,a+1,b,a+6,b+4);L(steel,a+6,b+4,x+5,y-8)
  R(black,x-2,y-2,5,5);R(nickel,x-1,y-1,3,2);R('#68a6ad',x,y,2)
 }
 g.drawImage(c,5,0,46,44,headAt-23,headLevel,46,44-dip)
 // Jointed arms. Far wrist precedes the near hand at the compression wrap.
 for(const [s,sx,sy,ex,ey,wx,wy] of arms){
  {
  const [,l,p]=rig(sx,sy,ex,ey,24,s)
  p(black,-8,-4,1,-8,9,-3,11,8,8,26,-7,28,-10,14)
  p(dark,-7,-3,3,-5,8,1,7,22,0,26,-6,20)
  p(cloth,-6,13,7,8,7,15,0,18,-5,17)
  l(plate,-3,16,6,13);l(plate,-2,20,6,16)
  }
  // A floating pauldron follows the yoke while the upper arm hinges inside.
  const [r,l,p]=rig(sx,sy,sx+(ex-sx)*.34,sy+8.3,24,s)
  p(ink,-9,-6,-5,-10,4,-9,11,-4,12,8,6,13,-7,13,-10,8)
  p(cloth,-8,-5,-4,-8,3,-7,9,-3,10,7,5,11,-6,11,-8,7)
  p(plate,-8,-3,-4,-8,4,-6,9,-2,9,4,0,7,-7,6)
  l(light,-7,-4,-4,-7);l(light,-4,-7,4,-6);l(light,-7,4,1,3)
  if(s>0||slot!==0){
   r(trim,-6,1,15,4);r(gilt,-4,1,5);r(dark,-5,5,11)
   if(o.officer)r(trim,-5,-3,12,2)
  }else{r(trim,-6,10,14,4);r('#bc6a5a',1,10,6)}
  p(cloth,-7,3,-1,5,9,1,9,4,2,7,-6,7)
  l(dark,-4,9,6,7);l(plate,-3,10,5,9)
  r(light,-4,-6,4);r(light,5,-4,2)
  r(ink,-5,6,2,2);r(nickel,-5,6)
  r(ink,6,6,2,2);r(nickel,6,6)
  l(cloth,2,-5,0,-3);l(light,2,-4,1,-3)
  r(plate,-3,8,2)
  if(s>0){l(trim,-5,2,6,1);l(gilt,-2,1,1,1)}
  else if(slot===0){l(plate,-3,0,3,-1);r(light,-5,-2,2);l(gilt,-5,-7,-2,-8)}
  l(dark,-8,-1,-3,-5);l(light,-7,-3,-5,-5)
  r(gilt,-6,-5,2);r(light,2,-5,2)
  l(ink,-3,8,6,6);l(plate,-4,9,3,8)
  r(dark,5,-2,2);r(gilt,5,-3,1);r(nickel,-6,6)
  l(light,-3,0,0,-1);r(cloth,-1,-1)
  r(ink,6,4,2,2);r(light,6,4)
  if(slot===1){
   l(gilt,-6,1,-5,5);l(trim,-5,5,-3,7)
   r(plate,2,5,4,2);r(ink,3,5,2)
  }else if(slot===2){
   l(trim,-7,-4,1,-6);r(light,-2,-3,4)
   l(ink,-6,7,1,8);l(gilt,-5,6,1,7)
  }else if(slot===3){
   r(light,-6,-3,8,2);r(trim,-5,-4,6)
   l(ink,-5,5,0,6);l(gilt,-5,6,-1,7)
  }
  const [a,b,f]=rig(ex,ey,wx,wy,30,s)
  const bare=slot===0,V=bare?S:[ink,black,dark,cloth,plate,light,gilt]
  f(V[0],-6,-3,4,-4,8,1,7,10,5,27,-5,27,-8,9)
  f(V[2],-5,-2,4,-2,6,4,5,12,3,24,-4,23,-7,8)
  f(V[4],-5,0,3,-1,4,8,1,21,-3,21,-6,9)
  f(V[5],-4,3,1,2,2,8,-2,19,-4,13);b(V[6],-4,5,-3,11)
  b(V[3],4,8,2,18);b(V[1],5,9,4,14)
  if(!bare){a(dark,-6,6,12,3);a(light,-5,6,8);a(ink,-5,16,11,3);a(plate,-4,17,7)}
  if(bare){
   b(V[3],2,1,4,6);b(V[6],-3,1,-2,4)
   b(V[2],-5,14,-2,19);b(V[5],-3,10,-2,12)
   b(V[3],-3,4,-1,4);b(V[6],-3,10,-2,11)
   a(V[3],1,12,2,2)
  }else{
   b(light,-5,3,0,2);b(cloth,1,9,3,14)
   a(black,1,8,2,2);a(plate,1,8)
  }
  if(s>0&&rise&&t<3.43){
   b('#451b21',-4,17,2,13);b('#942e21',-3,17,2,14);b('#8b4032',0,15,-1,19)
   a('#cb6b4a',0,14,2)
  }
  if(s>0&&((rise&&t>3.43)||!rise&&!o.officer)){
   const on=rise&&t>=3.56&&t<4.25
   a('#514d49',-6,12,12,7)
   a(on?'#e6ce9a':'#a79478',-5,13,10,4);b('#6d5a49',-6,16,4,13)
   b('#d2b287',-5,14,0,12);b('#bba78e',-2,16,4,13)
   b('#665445',-2,17,4,14);b('#443830',2,17,5,16)
   a('#81412b',-4,15,2);a('#6c3326',-3,14)
   if(on){
    const moment=ramp(t,3.55,3.89)*(1-ramp(t,4.06,4.26))
    a(moment>.55?'#fff1bf':'#dec18d',-2,12,4,6)
    a(moment>.55?'#fffad6':'#ecd4a6',-5,14,10,2)
    a('#fffceb',-1,14,2,2)
   }
  }
  a(black,-6,21,12,9);a(steel,-5,22,10,5);a(coal,-3,23,8,3);a(nickel,-4,22,5)
  if(s>0)a('#77b9b4',-2,23,3,2)
  // Knuckle plates and curled fingertips. Thumb follows the inner radius.
  f(black,-6,28,4,27,6,31,6,38,3,41,-4,41,-6,37)
  f(steel,-5,29,3,29,5,32,4,37,-4,36)
  f(coal,-4,30,2,30,4,34,-4,34)
  // The fingers fan out before each sweep, then curl to press the strip.
  const open=s<0&&rise&&t>2.03&&t<2.89
  const point=s<0&&rise&&t>3.4&&t<4.36||s>0&&talk&&t%4.4>1.68&&t%4.4<2.85
  for(let j=0;j<4;j++){
   const x=-5+j*3,y=35+Number(j===1||j===2)
   const length=open?[5,6,5,3][j]!:point&&j===0?7:3
   a(black,x-1,y-1,3,length+2)
   a(nickel,x,32,2);a(bare?S[3]:steel,x,y,2,length)
   a(bare?S[5]:light,x,y,2,2)
   a(coal,x,33,2);a(steel,x,34)
   a(s<0&&bare?S[6]:nickel,x,32)
   if(length>4)a(bare?S[4]:nickel,x,y+3,2,1)
  }
  f(black,-5,29,-8,33,-8,36,-5,38,-3,34)
  b(bare?S[5]:nickel,-6,32,-6,35)
 }
 if(rise){
  for(let j=0;j<2;j++)for(let i=0;i<9;i++){
   const q=t-(2.31+j*.34+i*.016)
   if(q>0&&q<.57){
    const x=grid(31+q*(6+(i*17)%22)),y=grid(18+q*((i*13)%23-16)+q*q*80)
    R(q<.25?'#bfa578':'#836e5b',x,y,i%2+1,2)
   }
  }
 }
 // The wreck has a cold edge light from the open corridor. Restrict it to
 // exposed silhouettes, leaving the native face and comms LEDs unchanged.
 const pixels=g.getImageData(0,0,144,192),d=pixels.data
 const f=rise?.07+.93*ramp(t,.05,1.74):1
 const xMid=grid(cx),headFloor=headLevel+44
 for(let j=0;j<192;j++)for(let i=0;i<144;i++){
  const k=4*(144*j+i)
  if(!d[k+3])continue
  const rim=i>0&&j>0&&(!d[k-1]||!d[k+3-576])
  const visor=j<headFloor&&i>headAt-21&&i<headAt+21
  const grade=visor?1:(i<xMid-17?1.06:i<xMid+8?1:i<xMid+23?.94:.85)*(j>162?.87:j>129?.92:1)
  const edge=rim?(i<xMid?1:.31)*(j>166?.43:1):0
  const reflected=i<143&&!d[k+7]&&i>xMid+18?1:0
  const top=j>1&&!d[k-1149]
  const v=visor?0:top&&i<xMid?.52:i>xMid+22&&j<100?.16:0
  const warm=rise?sat(1-Math.abs(3.91-t)/.36)*sat(1-((i-84)**2+(j-86)**2)/405):0
  const fall=rise&&t<2?Math.round((1-ramp(t,.82,1.72))*15):0
  const crest=!visor&&j<108&&j>47?.27*sat(1-Math.abs((i*.44+j-67-fall)-42)/7):0
  const bronze=reflected*(j<110?1:.58)
  d[k]=Math.round((d[k]!*grade+edge*28+bronze*59+v*19+warm*49+crest*22)*f+7*(1-f))
  d[k+1]=Math.round((d[k+1]!*grade+edge*52+bronze*18+warm*33+v*15+crest*33)*f+11*(1-f))
  d[k+2]=Math.round((d[k+2]!*grade+edge*73+bronze*13+warm*12+v*23+crest*48+(i>xMid+13&&!visor?6:0))*f+15*(1-f))
 }
 g.putImageData(pixels,0,0)
};
