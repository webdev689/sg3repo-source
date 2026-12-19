// Radio and identity portraits only. The actor and the officer carry Commander v5's own head.
import { rig, skins } from './atlas.ts';
import { hairs, machine, mix, style, suits } from './look.ts';
import type { Config, Hair, Look, Ramp } from './look.ts';
import { canvas, draw, slot } from './pen.ts';
import type { Slot } from './pen.ts';
import { expression } from './speech.ts';
import { ramp, sat } from './timing.ts';

/** The head's surface, 56×56, and its context: each picture paints its head here, then copies it out. */
// prettier-ignore
export const c=canvas(56,56),ctx=c.getContext('2d')!;
const [r, l, p] = draw(ctx);
// prettier-ignore
const faceLayer=canvas(56,56),fg=faceLayer.getContext("2d")!,tools=draw(fg);
ctx.imageSmoothingEnabled = false;
// prettier-ignore
const mirror=(fn:(i:number)=>void)=>{for(let i=0;i<2;i++){ctx.save();if(i){ctx.translate(56,0);ctx.scale(-1,1)}fn(i);ctx.restore()}};
// prettier-ignore
function collar(o:Look,a:Ramp,s:Ramp,h:Hair){
 const [ink,dark,base,edge,light,badge,metal]=a
 mirror(i=>{
  p(ink,0,48,7,44,13,43,15,35,22,32,28,32,28,58,0,58)
  p(base,0,49,8,45,16,44,16,36,23,34,28,34,28,58,0,58)
  p(edge,0,50,7,46,12,46,9,52,0,54)
  p(dark,0,54,9,52,8,58,0,58)
  l(i?edge:light,0,49,8,45);r(light,7,45,6);r(light,2,50,2)
  p(ink,8,57,12,44,18,42,26,48,27,58)
  p(dark,10,57,13,45,17,44,22,47,20,58)
  l(base,13,45,11,53);l(base,17,45,15,55);r(ink,12,49,5,4);r(light,12,49,5);r(edge,13,51,3)
  p(ink,14,36,19,33,27,37,28,54,21,51,15,44)
  p(base,15,36,20,34,23,39,26,50,22,49,16,43)
  p(edge,15,36,18,35,21,43,22,48,16,43)
  l(light,15,36,17,43);l(ink,16,40,19,40);r(badge,18,42,2,2);r(metal,18,42)
  if(o.officer){r(badge,4,48,7);r(badge,2,50,8);r(metal,6,48,4)}
  else if(o.outfit===4){
   // Dust-softened shirt seams and two overlapping folds of the recruit's scarf.
   p(ink,15,41,19,41,24,45,28,47,28,55,23,53,18,48)
   p('#473228',16,42,20,42,27,47,28,52,23,50,19,47)
   l('#84593c',18,43,26,48);l('#674532',23,50,27,52)
   if(i){
    p(ink,4,47,9,45,25,55,22,58,13,57);p(badge,6,47,9,46,22,54,19,56,14,55)
    l(dark,12,50,19,54);l(metal,9,46,15,50);r(ink,11,49,3,1)
   }else{
    p(dark,0,49,4,47,10,49,8,54,0,55);l(base,2,49,7,50)
    r(edge,1,53,2);r(edge,5,52,2);r(edge,7,51)
   }
  }
  else if(o.outfit===0){r(badge,1,51,8,2);r(metal,5,51,2)}
  else if(o.outfit===1){r(badge,6,47,1,5);if(i){l(badge,26,52,24,56);l(metal,27,52,25,56)}}
  else {l(badge,18,51,24,55);l(metal,18,52,25,56);l(badge,2,50,9,47)}
 })
 p(s[1],20,30,36,30,36,40,32,45,28,47,23,44,20,39)
 p(s[2],21,34,27,38,29,46,24,43,21,39)
 l(s[3],21,35,23,41)
 r(ink,26,50,4,7);r(edge,27,51,2,5);r(metal,27,51,2)
 if(o.hair===4){p(h[0],11,24,18,22,21,37,17,45,16,40,12,38,13,34);p(h[2],13,27,18,26,18,37,17,41,14,34);l(h[3],14,28,16,37)}
 if(o.hair===5)mirror(_i=>{p(h[0],13,16,19,20,21,37,19,40,13,38,11,34);p(h[1],14,24,17,26,18,38,14,37);l(h[2],14,27,15,34)})
}
/** Paints the face of the look `o` onto the head's surface, `t` seconds into `act` (see `expression`). */
// prettier-ignore
export function face(o:Look,s:Ramp,h:Hair,t:number,talk:boolean,act?:string,mask=0,spoken?:number){
 const [r,l,p]=tools
 const mirror=(fn:(i:number)=>void)=>{for(let i=0;i<2;i++){fg.save();if(i){fg.translate(56,0);fg.scale(-1,1)}fn(i);fg.restore()}}
 fg.clearRect(0,0,56,56)
 const [outline,deep,shadow,shade,base,lit,high]=s
 const cold=mix(shadow,'#293046',.32),half=mix(shade,base,.52),blush=mix(base,'#9e4640',.28)
 const {mouth:rest,blink,gaze,down,brow}=expression(t,talk,act,mask)
 const mouth=spoken??rest
 const open=mouth===3?2:mouth===4?1:mouth
 // Planes run from a warm upper-left key to deep cool reflected shadow.
 mirror(i=>{
  p(outline,15,14,19,8,24,6,28,6,28,40,24,40,16,32,15,26)
  p(i?cold:shade,16,14,19,9,24,7,28,7,28,39,24,39,17,31)
  p(deep,13,20,16,20,18,28,15,27,13,24);r(i?shade:base,14,21,2,3);r(high,14,21)
 })
 p(base,17,14,21,10,32,9,38,14,37,29,31,37,24,37,18,32)
 p(lit,18,13,25,9,32,11,34,17,27,19,18,18)
 p(high,20,14,24,11,28,12,29,15,22,16)
 p(half,32,10,37,13,39,21,35,18)
 p(shade,35,16,39,17,39,26,36,31,32,33,32,28)
 p(high,17,22,21,24,24,24,22,27,18,27)
 p(blush,18,27,22,27,20,29,18,29)
 p(half,17,27,19,30,23,28,21,33,23,36,18,31)
 p(lit,29,23,35,24,34,27,32,27);r(base,36,23,2)
 l(half,24,28,22,31);l(shadow,32,29,34,33)
 p(shade,30,34,33,33,31,37,29,37)
 p(shadow,25,34,31,34,29,36,26,36)
 r(lit,25,36,4);r(base,26,37,4)
 // Eye sockets, brows, narrow catchlights. Soft stubble stays behind the mouth.
 mirror(i=>{
  p(i?cold:shadow,17,18,22,17,27,20,26,23,23,22,19,23)
  r(i?shade:base,19,19,4);r(deep,21,23,4)
  p(h[0],17,19,19,17,22,17,27,19,26,21,22,19)
  r(h[2],19,17,3);r(h[1],22,18,2)
  r(outline,19,20,6);r(outline,20,21,5);r(outline,24,22,2)
  if(!blink){
   r(i?'#978678':'#c5af94',20,21,5)
   const x=22+(i?-gaze:gaze)
   r('#17191a',x-1,20,3,2);r('#82745a',x,21)
   r(i?'#baa78c':'#fbecce',x,20)
  } else {r(shade,20,20,5);r(deep,19,21,6)}
  l(half,21,23,24,24)
 })
 // Bridge and tip
 p(half,28,19,31,23,31,27,28,28);r(lit,27,20,1,5);r(high,26,24,1,3);r(lit,27,25,2,2)
 l(half,26,23,25,26);r(deep,25,27,2);r(deep,29,27,2);r(shadow,27,28,2);r(blush,26,26,3)
 if(o.officer){l(shadow,35,14,33,19);l(high,34,14,32,20);l(shade,33,22,31,25);r(lit,32,23);r(shade,19,16,5);r(base,22,15,7);l(shadow,17,23,19,24)}
 if(o.face===1){
  // A lifted brow, wider orbit and smaller nose.
  mirror(i=>{
   r(i?shade:lit,18,17,7,2);l(h[1],18,18,21,16);l(h[1],21,16,25,18)
   r(i?shadow:base,18,19,8);r(outline,18,20,7);r(outline,18,19,2)
   if(!blink){
    r(i?'#b9a68e':'#f0d9b7',20,21,5,2)
    const id=21+(i?-gaze:gaze)
    r('#1a181d',id,20,3,3);r('#7e8065',id+1,22);r('#eae5c9',id,21)
    l(deep,19,21,20,22);r(shade,22,23,2)
   }
   r(blush,18,26,4);r(blush,19,27,4);r(lit,20,25,2)
  })
  r(half,25,27,6);r(deep,26,27);r(deep,29,27);r(blush,27,28,2)
 }else if(o.face===2){
  mirror(_i=>{r(h[1],18,18,7);r(h[1],21,19,6);r(half,19,23,4);l(shadow,19,25,22,26);r(lit,19,24,2)})
  r(high,26,24,2,2);r(half,30,25,2,2);r(deep,24,27,3);r(deep,29,27,3)
  l(shadow,21,15,27,14);r(half,28,14,4)
 }else if(o.face===3){
  mirror(i=>{
   r(blush,18,26,4,2);r(i?base:lit,18,25,4);r(i?shadow:shade,19,27);r(shadow,22,26);r(shade,21,28)
   r(half,24,25);r(blush,23,27);r(shadow,20,25)
   l(h[1],19,17,23,17);r(h[1],18,18)
   if(!blink){r('#312119',22,21,2,2);r('#ddd8b7',21,21);r('#a88a50',23,22)}
  })
 }
 // Secondary expression strokes live above the face variants and beneath
 // the headset. Raising one brow uses its own mask to keep the scar visible.
 if(brow||down)mirror(i=>{
  if((brow>0&&brow!==2)||brow===2&&!i){
   const v=brow===3?2:1
   r(i?shade:lit,17,17,9,2)
   r(i?cold:shadow,18,19,9)
   l(h[0],17,18-v,20,16-v);l(h[1],20,16-v,25,18-v)
   l(h[1],18,18-v,21,16-v);l(h[0],21,17-v,26,19-v)
   l(h[2],20,16-v,23,17-v);r(h[1],24,18-v,2)
   r(i?shade:half,20,19,4)
   if(brow===3){l(half,22,13,25,14);r(shadow,25,15,2)}
  }else if(brow<0){
   l(h[0],18,18,26,20);l(h[1],20,18,26,19)
   r(deep,24,19,2);l(shadow,25,16,26,18)
   l(shadow,19,24,22,25);l(half,20,25,22,26)
  }
  if(down&&!blink){
   r(i?shade:half,19,20,6);r(deep,19,21,6);r(deep,21,22,4)
   const x=22+(i?-gaze:gaze)
   r(i?'#826753':'#a7886b',20,21,5);r('#181514',x-1,21,3,2);r(i?'#cbb190':'#f8e3bc',x,21)
  }
 })
 const full=o.beard>=4
 if(o.beard===1||full){
  const stubble=o.beard===1
  const k=stubble?[mix(deep,h[1],.25),mix(shadow,h[2],.28),mix(half,h[3],.21),mix(base,h[3],.28)]:h
  mirror(i=>{
   const y=o.beard===5?42:39
   p(k[0],16,23,18,24,19,28,23,31,25,34,28,34,28,y,24,y,17,y-7)
   p(k[1],17,25,19,28,23,31,26,34,28,34,28,y-1,24,y-1,18,y-8)
   p(k[2],18,27,20,30,23,31,25,35,28,35,28,y-2,24,y-2,19,y-8)
   if(!i){l(k[3],20,31,22,35);r(k[3],24,36,2);r(k[3],18,28)}
   l(k[1],21,30,24,35);r(k[1],22,35,1,2);r(k[1],25,37,1,2)
   if(o.beard===5){l(k[3],25,36,26,39);r(k[2],23,39);r(k[3],20,33)}
  })
 }
 if(o.beard>=2){
  mirror(_i=>{
   p(h[1],22,30,26,28,28,29,28,31,24,31,21,34)
   l(h[3],23,30,26,29);r(h[2],23,31)
   if(o.beard===3){p(h[1],22,31,24,31,24,34,28,34,28,40,25,40,22,37);p(h[2],23,34,28,35,28,39,25,38);r(h[3],24,35,1,2)}
  })
 }
 r(deep,23,31,10);r(outline,25,31,6);r(shadow,23,32);r(shadow,32,32)
 if(open){r('#1d1113',24,32,8,open);if(open===2)r('#b69e8e',25,32,6)}
 if(mouth===3){
  r(shadow,23,31,10,3);r(outline,26,31,4,3)
  r('#291618',27,32,2,2);r(blush,26,34,4)
 }else if(mouth===4){
  r('#c9b29b',24,31,8);r('#2c191a',24,32,8)
  r(shadow,23,32);r(shadow,32,32)
 }
 if(brow===-1&&!open){l(shadow,23,32,25,31);l(shadow,30,31,32,32)}
 r(blush,25,32+open,5);r(lit,25,32+open,3)
 if(o.face===1){
  const lip=mix(base,'#953941',.54)
  r(lip,24,30,3);r(lip,28,30,3);r(lip,24,32+open,7);r(mix(lip,high,.6),25,32+open,3)
 }
 // Sharpen the bridge, lower eyelid and temple. Keep the planes anchored
 // to the native expression layer so the portrait and figure match exactly.
 const warm=mix(lit,'#fff3d2',.22), bounce=mix(shadow,'#526e8b',.34)
 l(cold,35,26,36,23);r(bounce,37,24,1,3);r(shade,36,27)
 r(half,29,16,2);r(base,32,16);r(deep,31,27)
 if(o.face!==1){
  r(warm,26,25);r(high,27,26);r(shadow,28,27)
  r(mix(lit,base,.52),26,21);r(lit,27,23);r(cold,30,24,1,2)
  l(deep,18,20,20,20);r(bounce,37,21)
 }
 if(!blink){
  r(half,18,23);r(lit,19,23);r(cold,34,23,2)
  if(!down){r(shade,19,22);r(shadow,24,22);r(cold,36,22)}
 }
 if(o.beard===1){
  for(const [u,v] of [[20,30],[22,33],[21,31],[23,35],[27,36],[32,35],[35,31],[36,30],[31,36]]){
   r(mix(shadow,h[1],.35),u!,v!)
  }
 }
 if(o.officer){
  // Venn's broken brow, fatigue lines and irregular clipped beard.
  l(cold,35,13,34,16);l(warm,34,13,33,16);r(cold,34,17,1,1)
  r(half,34,18);r(lit,33,18);l(half,32,23,31,25);r(lit,32,23)
  r(half,20,14,4);r(half,25,13,5);r(high,23,15,4)
  l(shadow,19,24,22,25);r(high,19,25,2);l(shade,21,27,23,26)
  r(mix(deep,bounce,.34),26,18,1,2);r(lit,27,18)
  r(bounce,34,24,2);r(cold,34,25,2);l(cold,32,28,34,26)
  l(deep,23,28,21,30);l(high,20,30,22,28)
  l(h[1],33,31,36,28);l(h[2],34,31,36,29)
  l(h[3],18,29,20,32);r(h[4],18,29);r(h[3],19,33,1,2)
  r(h[1],20,34);l(h[3],20,35,22,37);r(h[4],21,35)
  l(h[1],23,35,24,39);l(h[3],21,32,24,36);r(h[2],22,35)
  l(h[3],24,35,25,38);r(h[4],25,37);r(h[3],28,39,1,2)
  l(h[1],31,36,30,39);l(h[3],32,36,31,38);r(h[2],30,34)
  r(h[3],35,32);r(h[1],33,35,1,2);r(h[2],35,35);r(h[1],28,37,1,2)
  l(h[4],23,30,25,29);r(h[3],26,29);r(h[2],29,29,2)
  if(!open){r(half,24,31,2);r(deep,31,31);r(cold,25,33,5);r(h[3],26,34,3)}
  if(brow===-1&&!open){r(deep,23,32,2);r(deep,31,32,2)}
 }

 // Pivot the lower jaw with the open vowel.
 if(open===2){
  if(o.beard===5){r(h[0],24,42,8);r(h[2],26,41,4);r(h[3],26,40,2)}
 }
 for(let y=6;y<=43;y++){
  const n=o.face===1?-Math.round(2*ramp(y,23,32)):o.face===2?Math.round(2*ramp(y,24,31)):o.face===3?Math.round(2*Math.sin(Math.PI*sat((y-19)/22))):0
  if(n===0)ctx.drawImage(faceLayer,10,y,36,1,10,y,36,1)
  else{
   // Reshape only the outer cheek. The mouth still occupies its registration.
   ctx.drawImage(faceLayer,10,y,13,1,10-n,y,13+n,1)
   ctx.drawImage(faceLayer,23,y,10,1,23,y,10,1)
   ctx.drawImage(faceLayer,33,y,13,1,33,y,13+n,1)
  }
 }
};
/** Paints the hair of the look `o` onto the head's surface. */
// prettier-ignore
export function haircut(o:Look,h:Hair,s:Ramp){
 const [ink,low,base,bright,high]=h
 if(o.hair===0){p(mix(s[3],low,.18),16,17,16,13,21,8,25,7,32,7,38,12,39,17,36,14,34,11,23,10,20,13);l(s[6],19,12,23,8);return}
 p(ink,14,19,14,11,18,6,25,4,32,4,39,8,41,13,41,21,38,22,37,14,32,11,22,12,18,14,17,21)
 p(low,15,17,15,11,19,7,26,5,31,5,38,8,40,14,40,19,38,18,37,13,33,10,22,11,17,14)
 if(o.hair===1){
  p(ink,13,15,13,10,16,8,15,7,24,3,33,3,37,6,34,12,27,12,19,15,16,15,16,19)
  p(base,14,13,15,10,24,5,31,4,35,6,32,10,23,11,17,14)
  p(bright,16,10,22,6,28,5,33,5,27,8,21,9)
  l(high,19,8,24,6);l(bright,22,10,29,8);l(low,24,9,30,7);l(bright,36,8,39,12)
  r(base,15,14,2,3);r(high,16,11,3)
 }else if(o.hair===2){
  p(ink,12,16,11,11,14,9,13,7,20,3,24,4,27,2,35,4,36,6,40,6,43,14,41,17,36,14,31,15,28,13,21,15,18,14)
  for(let y=5;y<=13;y+=3)for(let x=13;x<41;x+=4){
   const u=x+(y%4===0?2:0)
   if(y===5&&(u<19||u>34)||y===8&&(u<14||u>39))continue
   const shade=(x+y)%3===0,v=y+Math.round(Math.sin(x*17+y*5))
   r(low,u,v,3,3);r(base,u-1,v,3,2);r(shade?base:bright,u,v-1,2);if(!shade&&u<29)r(high,u-1,v)
  }
 }else if(o.hair===3){
  p(ink,14,12,16,8,20,7,19,4,26,4,31,2,35,4,38,4,37,10,34,13,30,11,23,12,22,14,17,14)
  p(base,15,11,21,8,21,5,27,5,31,3,35,5,37,5,35,10,28,10,20,13,21,11)
  p(bright,18,11,24,6,32,4,29,7,24,8,22,10)
  l(high,20,10,25,6);l(bright,29,9,33,6);l(high,31,8,34,6)
  l(s[2],38,13,38,17);r(s[4],39,15,1,3);r(s[4],16,14,1,3)
 }else if(o.hair===4){
  p(ink,11,12,12,7,16,5,21,5,24,8,18,15,13,15)
  r(base,13,8,4,5);r(bright,13,8,4);l(high,14,7,17,6)
  p(base,15,13,18,8,25,5,32,5,37,8,39,14,32,10,25,11,22,10)
  l(bright,16,11,24,6);l(high,19,10,25,7);l(bright,27,8,32,6);l(bright,33,8,36,10)
  l(low,18,13,17,19);l(ink,17,18,19,24)
 }else{
  p(ink,11,29,12,11,17,7,26,3,32,4,40,8,43,16,44,34,41,38,39,23,35,15,32,10,25,17,22,17,18,20,19,16,16,19,15,30)
  p(base,12,27,13,12,18,8,24,5,32,5,29,11,20,17,21,14,15,17,14,30)
  p(bright,13,16,14,12,18,9,25,6,29,6,24,10,21,10,16,15);l(high,14,14,19,9)
  p(base,33,6,39,9,42,17,42,34,40,26,38,16);l(bright,36,9,40,15);r(bright,41,20,1,9)
 }
 if(o.hair===3&&o.officer){
  // Cropped sides, swept-back grey strands and separate eyebrow scar.
  l(ink,16,13,22,11);l(low,16,11,20,9);l(base,25,9,32,5)
  l(high,17,11,22,8);l(bright,21,8,24,6);l(high,23,5,27,4)
  l(low,23,11,30,8);r(bright,20,11,3);l(bright,30,10,34,7)
  l(low,35,10,36,8);r(high,32,7,2);r(low,28,4,2);r(base,37,10)
  r(bright,38,12);r(base,38,14,1,2);r(bright,16,14,1,3)
  r(low,17,15,1,2);r(ink,36,11,1,2);r(low,33,10,2)
 }else if(o.hair===1){
  l(low,15,13,21,10);l(bright,16,12,21,9);r(high,17,10);r(low,21,7)
  l(low,25,10,30,8);r(bright,30,5,2);l(high,24,5,27,4)
  l(base,33,10,36,7);l(bright,36,9,38,13);r(base,16,13,2,2)
 }

};
/** Paints the headset of the look `o` onto the head's surface, its lamp lit while `talk`. */
// prettier-ignore
export function radio(o:Look,t:number,talk:boolean){
 const [ink,deep,base,lit,high,brass,signal]=machine
 const lamp=talk&&Math.floor(t*9)%3!==1?'#eafff4':talk?'#67b9ba':'#4b999b'
 const big=o.headset===2
 mirror(i=>{
  if(o.headset===0||o.headset===1&&i===0){
   if(!i||o.headset===1)return
   r(ink,12,21,4,6);r(lit,13,21,2,4);r(lamp,13,22,1,2);r(brass,14,25)
   l(base,13,26,15,32);l(ink,15,32,18,36);return
  }
  const x=big?8:10
  p(ink,x,19,x+3,16,15,16,17,19,17,27,14,30,x+2,30,x,28)
  r(deep,x+1,20,15-x,8);r(base,x+1,19,14-x,7);r(lit,x+2,17,13-x,2)
  r(ink,x+2,21,12-x,5);r(lit,x+1,21,1,5);r(high,x+1,20);r(brass,x+1,27,2)
  r(lamp,x+2,22,1,3);r(ink,15,19,1,8)
  r(high,x+2,18,2);r(lit,x+1,28,3);r(deep,x+2,26,3)
  r(brass,x+1,26);r(high,x+1,19)
  if(big){
   r(lit,13,21,1,5);r(deep,13,22,1,3)
   r(high,12,20,2);r(ink,14,20,1,7)
   if(talk){r('#63c3ba',11,24);r('#5ea59c',11,23)}
  }
  if(big){r(lit,11,14,3,3);r(high,12,14,1,4);l(ink,12,14,16,8);l(lit,11,14,15,8);r(high,11,15);r(ink,14,10,1,5)}
  if(big){
   // Radial ear seal, exposed hinge and the copper spring contact.
   p(ink,9,19,11,17,15,17,16,21,15,26,12,28,9,26)
   p(base,10,19,11,18,14,18,15,21,14,26,11,26,10,25)
   l(i?lit:high,10,20,11,18);r(high,12,18,2)
   r(deep,10,21,5,4);r(ink,11,21,3,5);r(lit,9,23,1,2)
   r(lamp,11,22,1,3);r(talk?'#7adaa9':base,12,23)
   r(lit,13,22,1,3);r(ink,12,25,2);r(brass,10,26,2)
   r(brass,12,15,2);r(deep,13,16,2);r(high,12,15)
   r(ink,9,27,6);r(lit,10,28,3);r(high,11,28);r(deep,15,21,1,5)
   if(i){r(brass,10,16,1,2);r(lit,8,17,2);r(deep,9,18)}
  }

  if(i&&o.headset!==0){
   r(ink,x+1,10,2,9);r(lit,x+1,10,1,8);r(high,x+1,10);r(lamp,x+1,13)
   l(ink,12,29,16,32);l(ink,12,30,16,33);l(high,12,29,16,32);r(ink,16,32,6,2);r(lit,16,32,5)
   r(ink,19,30,4,5);r(base,19,31,4,3);r(high,20,31,2);r(lamp,21,32,1,2)
   r(lit,19,34,3);r(ink,20,32,1,2);r(high,15,31)
  }
 })
 if(o.headset===3){
  r('#304054',31,19,10,5);r(ink,30,18,11);r(high,31,18,5);r(ink,31,24,9)
  r('#567782',31,19,5,1);r('#1f333e',34,21,6,2);r(signal,32,21,4);r('#3a9ead',32,22,2);r(lamp,38,20,1,3)
 }
};
/** Carry the commander's cap into the photo at portrait scale using its original front stamp. */
function cap(id: number) {
  const rows = rig.caps[id]![0]!;
  const dx = (x: number) => Math.round(28 + (x - 48.5) * 2.5);
  rows.forEach((row, j) => {
    const left = Number(row.slice(0, 2));
    for (let i = 2; i < row.length; i++) {
      const ink = rig.ink[row[i]!]!,
        x = left + i - 2;
      r(
        `rgb(${ink & 255},${(ink >> 8) & 255},${(ink >> 16) & 255})`,
        dx(x),
        17 - 2 * (rows.length - j),
        dx(x + 1) - dx(x),
        2,
      );
    }
  });
}

const faces = new Map<string, Slot>();
/** The comms portrait of the look `config`, 56×56, `time` seconds in, speaking while `talking`: head and
 *  shoulders on transparency, blinking, glancing, with a transmit lamp. The canvas is kept per look and repainted
 *  on the next call: copy its pixels to keep a frame. */
// prettier-ignore
export function portrait(config:Config,time=0,talking=false,spoken?:number){
 const o=style(config),t=Math.max(0,Math.floor(time*16)/16)
 const out=slot(faces,o,56,56)
 const pose=t*2+(talking?1/16:0)+(spoken===undefined?0:(spoken+1)/128)
 if(out.pose===pose)return out.c
 out.pose=pose
 const h=hairs[o.color]!,s=skins[o.skin]!
 ctx.clearRect(0,0,56,56);ctx.save()
 ctx.translate(0,Math.sin(t*1.88)>.55?1:0)
 const cut={...o,hair:[0,3,1,2,3,4][o.hair]!}
 collar(cut,suits[o.outfit]!,s,h)
 if(talking&&Math.sin(t*4.2)>.55)ctx.translate(0,1)
 face(o,s,h,t,talking,undefined,0,spoken)
 ctx.save()
 ctx.beginPath()
 ctx.rect(0,o.headset?14:o.hair===1?7:0,56,56)
 ctx.clip()
 haircut(cut,h,s)
 ctx.restore()
 if(o.headset)cap(o.headset)
 if(talking)radio({...o,headset:1},t,talking)
 ctx.restore()
 out.draw.putImageData(ctx.getImageData(0,0,56,56),0,0)
 return out.c
};
