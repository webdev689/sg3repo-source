// The officer at the transmat, 112×112: his armour, the chest relay or the field receiver with the recovered tags,
// and the comms head pasted on, all lit by the bridge.

import { skins } from './atlas.ts';
import { c, ctx, face, haircut, radio } from './head.ts';
import { commander, hairs } from './look.ts';
import { canvas, draw } from './pen.ts';
import { countTags, delivery } from './speech.ts';
import { keys, ramp, sat } from './timing.ts';

// Venn at the transmat. This is a separate close lens. The head is
// assembled with the radio call's exact face, headset and hair layers.
// prettier-ignore
const closeLens=canvas(112,112),closeContext=closeLens.getContext('2d')!;
closeContext.imageSmoothingEnabled = false;
let closeTime = -1,
  closeMask = -1;
/** The officer's close-up, 112×112, `seconds` into the meeting (0 to 10), with the tags of the three-bit `tagMask`
 *  recovered: one canvas, repainted on the next call. */
// prettier-ignore
export function meet(seconds=0,tagMask=0){
 const t=Math.max(0,Math.floor(seconds*16)/16),mask=tagMask&7
 if(t===closeTime&&mask===closeMask)return closeLens
 closeTime=t;closeMask=mask
 const g=closeContext,[r,l,p]=draw(g)
 const [ink,dark,base,plate,edge,bright,light]=['#070c10','#101820','#1b2831','#2a3b49','#3f5665','#68818b','#a3b4b1']
 const [rust,bronze,gold,glint]=['#503b2b','#916443','#c5995e','#eed29a']
 const mirror=(fn:(i:number)=>void)=>{for(let i=0;i<2;i++){g.save();if(i){g.translate(112,0);g.scale(-1,1)}fn(i);g.restore()}}
 const o=commander,h=hairs[o.color]!,s=skins[o.skin]!
 const count=countTags(mask),talk=delivery(t,mask)!==0
 const head=[
  [0,-2,2,.6],[.56,-1,0,.3],[1.00,0,-1,0],[1.24,0,1,0],
  [1.82,1,0,0],[2.23,2,1,-.35],[2.9,3,3,-1],[3.28,3,3,-1],[3.56,1.3,1,-.54]
 ]
 const acts=[
  [[3.82,0,0,-.25],[4.17,0,-1,0],[4.71,0,0,0],[5.38,-1,2,.82],
   [5.85,-1,0,.27],[6.23,-1,-1,0],[6.85,-3,0,1],[7.34,-4,1,1.25],
   [7.62,-4,1,1.25],[8.08,0,-1,0],[8.47,0,1,0],[8.95,1,2,-.22],
   [9.54,0,0,0],[10,0,0,0]],
  [[3.89,0,0,.18],[4.22,-2,2,.65],[4.7,-3,4,1],[5.28,-3,3,1.05],
   [5.92,-3,4,.9],[6.24,-3,4,.72],[6.57,-2,1,.42],[6.93,0,-1,.32],
   [7.39,0,1,0],[7.79,1,0,-.25],[8.32,1,0,-.12],[8.71,0,1,.26],
   [9.22,0,0,.26],[9.52,0,-1,.19],[10,0,0,0]],
  [[3.96,0,1,.48],[4.42,-3,4,.86],[4.82,-3,3,.9],[5.27,-2,3,.81],
   [5.61,1,1,0],[5.94,3,0,-.82],[6.7,4,0,-1.12],[7.1,2,-1,-.53],
   [7.35,1,0,-.1],[7.79,0,0,0],[8.29,0,-1,.17],[8.84,0,0,.4],
   [9.29,0,1,.2],[9.62,0,0,.24],[10,1,0,.22]],
  [[3.98,-1,1,.48],[4.32,-2,3,.82],[4.74,-3,4,1],[5.21,-3,3,.87],
   [5.59,-2,4,.68],[6.13,-2,3,.53],[6.6,-1,4,.24],[7.03,-1,4,.24],
   [7.48,0,0,.08],[7.95,0,-1,0],[8.43,0,0,.13],[9.06,0,-1,0],
   [9.48,0,1,0],[10,0,3,0]]
 ]
 const [x,y,roll]=keys<[number,number,number]>(t,head.concat(acts[count]!))
 const breathe=Math.round(Math.sin(t*2.67)*.82)
 const gesture=count?ramp(t,3.60,4.52)*(1-ramp(t,[0,6.26,5.34,6.91][count]!,[0,7.27,6.5,8.16][count]!)):ramp(t,4.9,5.85)*(1-ramp(t,6.76,7.42))
 const lean=Math.round(x*.48),rise=Math.round(gesture*2)

 g.clearRect(0,0,112,112)
 g.save();g.translate(lean,breathe)
 // Tall environmental seal behind the head. Recess the neck in warm shadow.
 p(ink,27,57,33,40,45,37,67,37,79,40,85,57,96,66,94,116,18,116,16,65)
 p(plate,31,54,35,41,48,39,64,39,77,41,81,54,73,70,39,70)
 p(dark,35,48,43,41,69,41,77,48,69,62,43,62)
 p(s[1],46,34,65,34,66,51,59,57,52,57,45,51)
 p(s[2],45,42,51,46,56,55,51,54,46,50)
 l(s[3],46,45,49,51)
 // Distinct upper arm, underarm and segmented pauldron.
 mirror(i=>{
  const key=i?edge:bright,rim=i?bright:light
  g.save();g.translate(0,i?0:-rise)
  p(ink,8,67,22,57,35,66,31,95,27,117,4,117,2,102,5,90,4,79)
  p(dark,10,69,24,64,32,74,27,108,23,117,5,117,4,103)
  p(plate,7,80,19,78,23,90,17,103,18,117,5,117,4,104)
  p(base,16,80,24,77,24,91,17,94,20,97,9,102,14,95,5,96,11,91)
  l(edge,6,90,14,87);l(dark,6,92,15,90);l(ink,14,98,20,94);l(edge,4,102,12,100)
  p(ink,4,100,16,99,22,102,20,107,3,110)
  p(base,5,101,16,100,21,102,19,105,4,108)
  r(edge,6,102,5);r(key,13,101,2);r(ink,11,102,6,4);r(plate,12,103,4,2)
  // The upper arm remains behind the torso. Shoulder guards articulate separately.
  p(ink,4,77,5,63,12,56,29,51,35,63,29,84,9,86)
  p(base,5,75,6,64,14,57,26,54,32,65,28,82,10,84)
  p(plate,6,76,7,65,15,59,26,55,29,66,25,78,9,80)
  p(edge,7,70,8,64,15,58,26,55,28,60,19,62,12,69)
  p(key,8,65,13,58,24,55,25,58,16,60,13,65)
  l(rim,7,64,13,58);l(rim,13,58,24,55);l(key,6,66,6,74)
  l(dark,12,70,19,64);l(dark,19,64,25,63)
  p(ink,6,75,25,70,27,76,10,81)
  p(bronze,7,75,25,71,26,74,9,79)
  l(gold,8,75,22,72);r(glint,10,75,3)
  l(edge,10,82,24,79);r(ink,11,67,2,2);r(rim,11,67)
  r(ink,19,58,2,2);r(key,19,58)
  l(key,11,71,15,70);r(rim,12,71)
  g.restore()
 })
 // Carapace, cloth gussets and flexible lower plates.
 mirror(i=>{
  const key=i?edge:bright,rim=i?bright:light
  p(ink,20,63,29,50,42,49,56,57,56,119,24,119,24,96,19,77)
  p(base,21,65,31,52,40,52,56,60,56,118,26,118,26,91)
  for(let j=0;j<3;j++){
   p(ink,25,88+j*8,56,92+j*7,56,100+j*7,29,98+j*8)
   p(plate,27,89+j*8,55,94+j*7,55,99+j*7,30,96+j*8)
   l(edge,31,95+j*8,47,97+j*7)
  }
  p(ink,27,72,38,59,56,62,56,99,49,99,28,91)
  p(plate,30,74,40,61,56,64,56,96,48,96,30,89)
  p(edge,32,74,40,62,56,65,56,78,34,81)
  p(i?plate:edge,31,80,55,79,55,90,48,91,32,86)
  l(key,39,64,53,67);l(dark,36,77,54,77);l(key,36,78,52,78)
  p(dark,32,83,48,88,55,88,55,94,48,94,32,88)
  // The officer's single brass V echoes the full body chest piece.
  p(bronze,33,83,56,91,56,94,33,86)
  l(gold,33,83,55,91);l(glint,33,83,41,86);l(rust,35,87,53,94)
  // Load straps with mechanical keepers.
  p(ink,22,58,28,49,39,48,40,60,35,74,35,101,24,101,25,82,23,71)
  p(base,24,59,29,50,37,50,38,59,33,75,33,96,26,96,27,82)
  p(plate,25,59,30,50,34,50,30,74,28,75)
  l(key,25,57,29,51);l(dark,29,62,29,73);l(edge,32,62,31,70)
  r(ink,25,61,12,8);r(edge,26,62,10,6);r(key,26,62,9);r(dark,27,63,8,3)
  r(plate,28,63,6,2);r(rim,27,67,3);r(ink,27,73,6,3);r(plate,28,73,4)
  r(ink,25,80,9,7);r(plate,26,81,7,5);r(key,26,81,6);r(base,27,83,5,2)
  r(ink,26,90,6,2);r(edge,27,90,4)
  // Double rank bars fixed to the shoulder yoke.
  p(ink,13,56,26,51,29,54,16,61)
  l(glint,14,56,26,52);l(bronze,15,57,26,53)
  l(gold,16,59,25,56);l(bronze,17,60,24,58)
  // High collar.
  p(ink,31,45,36,40,42,41,47,50,56,57,56,68,45,65,36,57)
  p(plate,33,46,36,42,40,42,45,53,55,58,55,65,46,63,38,56)
  p(edge,34,46,36,42,39,43,40,51,45,59,38,55)
  l(rim,33,45,36,42);l(key,33,46,38,55)
  l(ink,38,51,47,61);l(bronze,40,51,42,55);l(gold,39,51,41,55)
  l(key,45,58,52,62);r(dark,36,47,2,2);r(bright,36,47)
  p(ink,22,96,33,95,38,100,37,114,23,114)
  r(plate,24,98,11,12);r(base,25,101,9,9);r(key,25,98,8)
  r(ink,27,102,4,5);r(bronze,28,102,2,3)
 })
 r(ink,53,59,6,15);r(plate,54,60,4,10);r(light,54,60,3)
 r(gold,55,62,2,3);r(ink,55,68,2,9);r(dark,55,79,2,8)
 // Service ribbons and recessed socket on opposite sides.
 r(ink,62,69,13,7);r(plate,63,70,11,5)
 ;[gold,'#883b31',bright,bronze].forEach((v,i)=>r(v,63+i*3,70,2,3))
 r(glint,63,70);r(light,69,70);r(dark,64,74,9)
 r(ink,37,68,12,8);r(base,38,69,10,6);r(edge,38,69,10)
 r(dark,39,70,8,4);r('#69a7ad',40,71,2);r(plate,43,71,3)
 for(let j=0;j<3;j++)r(edge,40+j*2,73)
 // Fold shadows, stamped corners, a spent clasp and restrained seam wear.
 mirror(i=>{
  const rim=i?plate:edge
  p(ink,6,86,18,84,21,87,20,94,12,97,5,95)
  p(base,7,87,17,85,20,88,19,93,12,96,6,94)
  p(dark,8,88,16,86,18,89,17,92,12,95,7,93)
  l(rim,7,87,17,85);l(plate,6,94,11,96)
  if(!i){
   l(bronze,8,90,12,92);l(gold,12,92,17,88)
   l(edge,8,92,12,94);l(edge,12,94,17,90)
   r(glint,12,89,1,2)
  }else for(let k=0;k<3;k++)l(edge,8,89+2*k,16,87+2*k)
  r(bright,28,75,3);l(ink,27,77,32,77)
  r(ink,26,87,7);r(edge,26,88,7)
  r(dark,36,83,2,2);r(bright,36,83);r(plate,37,84)
  l(base,38,79,44,80);l(rim,40,80,45,81)
  r(edge,44,82,3);r(bright,48,80)
  l(base,46,97,52,99)
  r(dark,44,65,1,3);r(bright,45,66)
  l(edge,29,54,26,60)
  l(dark,15,79,19,78);r(dark,20,77)
  r(bright,12,61);r(plate,14,60)
  l(rim,20,65,26,64)
  r(dark,9,71);r(base,15,69,2)
 })
 p(plate,44,47,44,53,55,59,51,59,44,55)
 l(bronze,73,80,76,77);r(gold,75,77);r(bright,71,83)
 l(base,40,79,42,76);r(plate,43,75)
 l(edge,70,53,76,47);l(bright,73,50,74,49)
 r('#86d8d0',40,71,gesture>.78?5:1)
 // Stamped trim, pitch seams, two woven harnesses and clasp wear.
 mirror(i=>{
  const rim=i?edge:bright,key=i?bright:light
  l(base,7,73,13,67);l(rim,8,71,11,68);r(key,9,66)
  l(dark,15,67,21,62);l(plate,16,67,22,63)
  l(ink,17,70,20,67);l(rim,17,71,21,68)
  r(key,13,60,2);l(base,17,60,22,58)
  r(ink,8,73,2,2);r(key,8,73);r(bronze,19,73,1,2)
  l(plate,10,80,18,78);r(rust,13,76,2)
  r(base,16,74,2);r(bright,17,75);r(rim,21,74)
  for(let n=0;n<3;n++){l(dark,27,54+n*3,31,55+n*3);r(edge,29,54+n*3)}
  l(rim,26,61,29,58);r(key,32,62,2);r(ink,27,64,5)
  r(plate,26,69,7);r(ink,31,68,1,4);r(rim,27,70,2)
  r(rim,26,79,6);r(ink,27,82,5);r(edge,27,85,4);r(rim,28,85)
  r(bronze,29,84,2);r(key,26,81);r(edge,26,91,2)
  l(plate,26,95,31,95);r(rim,29,96,4)
  l(rim,35,49,40,57);l(plate,41,56,48,61);l(dark,37,46,41,55)
  l(key,43,58,47,60);r(glint,40,53)
  l(base,43,63,51,66);r(ink,50,66,2,2);r(rim,50,66)
  l(ink,35,79,47,82);l(rim,38,81,45,83)
  l(dark,43,84,53,87);l(plate,45,85,51,87)
  r(ink,51,88,2,2);r(rim,51,88)
  l(base,37,90,47,94);r(plate,44,92,2);r(ink,43,91)
  r(rust,45,89,2);r(bright,46,88);r(plate,43,87,2)
  r(rim,37,85,2);r(rim,43,84);r(rim,49,87)
  l(ink,31,102,35,99);r(edge,35,102,2)
  for(let n=0;n<3;n++)l(edge,37,101+n*6,47,103+n*6)
 })
 // Raised copper latch and the recessed seal beneath the chin.
 r(ink,52,63,8,4);r(plate,53,64,6,2)
 r(bronze,54,64,4,2);r(gold,54,64,3);r(glint,54,64)
 r(plate,55,69,1,7);r(bright,55,70,1,3);r(ink,55,74,2,1)
 r(edge,53,72,1,5);r(base,57,74,1,3)
 l(dark,46,48,54,53);l(ink,47,48,54,52)
 l(ink,55,52,63,49);l(ink,64,49,66,45)
 l(bronze,66,54,70,50)
 r(ink,42,63,2,2);r(bright,42,63);r(ink,68,61,2,2);r(edge,68,61)
 // Reader carrier at the hip. One empty pocket as soon as it's lifted.
 p(ink,20,105,22,98,35,97,40,105,38,116,20,116)
 p(base,21,105,23,99,34,99,38,104,36,114,22,114)
 r(ink,23,101,12,5);r(edge,23,100,11);l(plate,22,106,36,107)
 r(plate,24,107,11);r(ink,28,106,3,4);r(gold,28,106,2)
 if(!count||gesture<.03){r(bright,24,100,10);r(plate,24,101,10,3);r(dark,26,102,6);r(bronze,26,102,2)}

 // A short loop of armored headset cable enters the chest jack.
 const cable:[number,number][]=[[38+Math.round(x),33+Math.round(y)],[37,39],[30,44],[29,49],[32,54],[36,58],[37,65],[40,68]]
 for(let j=1;j<cable.length;j++){
  const [a,b]=cable[j-1]!,[d,e]=cable[j]!
  l(ink,a,b,d,e);l(ink,a+1,b,d+1,e);l(bright,a,b,d,e)
 }
 g.restore()
 ctx.clearRect(0,0,56,56)
 face(o,s,h,t,talk,'meet',mask);haircut(o,h,s);radio(o,t,talk)
 const dx=28+Math.round(x),dy=7+Math.round(y)+breathe
 for(let j=0;j<46;j++){
  const shift=Math.round((j-31)*roll*.049)
  g.drawImage(c,0,j,56,1,dx+shift,dy+j,56,1)
 }
 // Venn depresses the chest relay while checking for the missing team.
 if(!count&&gesture>0){
  const k=Math.round(28*(1-gesture)),z=Math.round(46*(1-gesture))
  g.save();g.translate(-k+lean,z+breathe)
  p(ink,2,112,12,96,26,86,33,80,37,79,44,87,33,101,27,116,1,116)
  p(plate,4,112,14,96,29,86,34,83,41,87,31,101,25,115)
  p(edge,7,109,13,97,26,89,28,94,18,106)
  l(light,7,106,14,96);l(bright,14,96,26,88)
  p(ink,22,89,31,84,40,94,34,101)
  p(base,24,89,30,85,38,94,34,98)
  l(bronze,25,89,34,97);l(gold,24,89,32,96)
  p(ink,28,85,30,78,36,72,41,69,45,69,46,72,42,77,47,78,49,82,45,89,38,93)
  p(plate,30,84,32,78,37,73,42,70,44,71,39,78,46,79,47,82,44,88,38,91)
  l(bright,31,79,37,73);l(light,37,73,41,70)
  l(dark,35,79,41,73);r(bright,40,71,3)
  for(let j=0;j<3;j++){
   l(ink,37,78+j*3,45-j,78+j*3);l(edge,36,79+j*3,44-j,79+j*3)
   r(bright,37,79+j*3,2)
  }
  p(base,30,84,34,78,38,82,36,89);l(edge,31,83,34,79)
  p(ink,31,84,34,80,37,83,35,88,32,87)
  p(edge,32,84,34,82,36,83,34,87)
  l(bright,32,84,34,82);l(dark,34,86,35,84)
  l(plate,9,108,14,100);l(edge,14,101,19,95)
  l(dark,9,111,21,99);l(bright,10,111,19,102)
  l(base,20,107,27,97);l(ink,20,106,26,97)
  l(light,16,96,21,93);r(light,33,82)
  l(ink,37,76,41,72);l(gold,36,76,39,73)
  if(gesture>.94){
   r('#83ddd0',40,72,2);r('#cfe8dc',41,71)
   if(t>5.9&&t<6.22){r('#83ddd0',39,69);r('#ecf6df',42,70,2)}
  }
  g.restore()
 }
 // Confirm a received identity on the lead-lined reader. Its three inlaid
 // slots correspond to Iles, Okafor and Reyes, in that order. The receiver
 // comes out of the left breast pocket. The rail remains strapped to the wrist.
 if(count&&gesture>0){
  const k=Math.round(18*(1-gesture)),z=Math.round(58*(1-gesture))
  const click=ramp(t,4.31,4.55)*(1-ramp(t,4.61,4.82))
  const at=Math.round(Math.sin(t*3.8)*gesture)
  g.save();g.translate(-k+lean,z+breathe+at)
  // Forearm, independent cuff and cuff light.
  p(ink,1,116,7,98,16,88,24,81,29,80,43,91,31,111,28,116)
  p(plate,4,115,9,98,17,90,24,84,38,92,25,115)
  p(edge,7,111,10,98,19,89,23,88,17,100,12,108)
  p(base,10,115,22,97,32,93,32,97,24,115)
  l(light,9,99,17,90);l(bright,10,103,12,99);l(edge,14,110,22,99)
  l(edge,17,112,23,102);l(dark,17,108,24,100)
  p(ink,15,90,25,79,42,91,34,103)
  p(plate,18,89,25,81,39,92,33,100)
  l(ink,23,85,37,96);l(gold,22,86,35,97);l(glint,22,86,27,90)
  l(edge,19,91,30,99);l(light,19,91,23,94);r(bronze,27,100,2)
  l(ink,20,98,23,95);r(bright,20,96,2)
  // Thumb side of the glove curves behind the receiver.
  p(ink,22,83,25,73,27,67,30,64,34,66,42,70,45,87,37,94,30,91)
  p(base,24,82,26,73,28,68,30,66,36,71,43,80,41,87,36,92)
  p(edge,25,80,28,69,30,67,34,73,30,83)
  l(light,26,73,29,67);l(plate,26,79,28,73)
  // The tag's face is turned toward Venn. A three-slot ID repeater and
  // raised ribs on the back stay visible to the recruit.
  g.save();g.translate(0,Math.round(click))
  p(ink,29,59,32,55,46,55,50,59,51,77,47,82,33,82,29,79)
  p(edge,30,60,33,56,45,56,49,60,49,77,46,80,33,80,30,78)
  p(plate,31,60,34,57,44,57,48,60,48,76,45,79,34,79,31,77)
  p(dark,33,61,36,58,44,58,47,61,47,75,44,78,33,78)
  l(light,30,61,33,57);r(light,33,56,10);l(bright,44,56,48,60)
  l(bright,30,61,30,75);r(ink,34,59,11,3);r(bronze,36,59,7);r(glint,36,59,3)
  r(ink,33,63,14,8);r(edge,33,70,13);r(plate,34,72,10,2)
  for(let id=0;id<3;id++){
   const lit=(mask&1<<id)&&t>=4.31+.125*id,focus=lit&&Math.abs(t-4.52-.125*id)<.21
   const ix=34+id*4
   r(lit?'#286363':base,ix,64,3,5)
   r(lit?focus?'#ffedac':'#87dfd0':edge,ix+1,64,1,4)
   if(lit)r(focus?'#fffbdb':'#d3fff2',ix,65,3)
   l(bright,ix,72,ix+1,73)
  }
  r(ink,32,74,2,2);r(bright,32,74);r(ink,46,60,2,2);r(bright,46,60)
  l(base,32,62,31,70);r(bronze,31,69,1,5);l(edge,40,75,45,75)
  g.restore()
  // Four curled fingers hold the bottom and leading edge. The thumb
  // presses a side detent before the signal confirmation reaches the face.
  for(let j=0;j<4;j++){
   const ix=45-Math.floor(j*j*.8),iy=69+j*4
   p(ink,ix,iy+1,ix+4,iy-1,ix+7,iy+1,ix+6,iy+5,ix,iy+6,ix-1,iy+2)
   p(plate,ix+1,iy+1,ix+5,iy,ix+6,iy+2,ix+5,iy+4,ix+1,iy+4)
   r(edge,ix+1,iy+1,4,2);r(bright,ix+1,iy+1,3);r(base,ix+4,iy+2,2)
   r(ink,ix,iy+4,3);r(plate,ix,iy+2,1,2)
  }
  const pressed=Math.round(2*click)
  p(ink,24,76,26,68,30+pressed,63,33+pressed,64,33+pressed,69,30,78,29,82,26,82)
  p(plate,25,76,27,69,30+pressed,65,32+pressed,66,31,72,29,79,27,80)
  l(bright,26,73,30+pressed,65);l(light,28,68,30+pressed,65)
  l(dark,28,69,32+pressed,71);l(bright,28,71,31,73)
  p(ink,26,82,30,75,36,76,40,81,39,90,34,90)
  p(edge,28,82,31,77,35,78,38,82,37,88,34,88)
  p(plate,31,81,36,80,37,84,34,87)
  l(bright,28,82,31,77);l(light,31,77,34,78);l(ink,30,83,35,87)
  l(bronze,30,82,33,85);r(gold,30,82,2)
  g.restore()
 }

 // Keel's overhead lanterns catch the tempered edges. Three logical
 // light planes preserve the palette instead of softening the pixel grid.
 const rgba=g.getImageData(0,0,112,112),d=rgba.data
 // Rim bounce from transmat below, cool key above, molten amber return
 // from the deck at right. Test the silhouette in four directions in the
 // original alpha buffer. Keep brightness changes tied to local surfaces.
 const fadePad=1-ramp(t,.08,1.72)
 const held=count?gesture*ramp(t,4.3,4.64):0
 const pressX=40+lean,pressY=66+breathe
 for(let j=0;j<112;j++)for(let i=0;i<112;i++){
  const k=(112*j+i)*4
  if(!d[k+3])continue
  const px=i-lean,py=j-breathe
  const inHead=j<dy+43&&i>dx+6&&i<dx+50
  const left=i>0&&!d[k-1],right=i<111&&!d[k+7]
  const top=j>0&&!d[k-445],top2=j>1&&!d[k-893]
  const light=px<28?1.04:px<56?1:px<78?.89:.74
  const bottom=j>104?.68:j>97?.77:j>81?.92:1
  const steel=d[k+2]!>d[k]!,dark=d[k+1]!<35
  const shadow=!inHead&&Math.abs(px-56)<14&&py<60&&py>43
  const flicker=sat(1-Math.abs((px-.36*py+Math.round(t*5)+10)%58-27)/4)
  const spec=steel&&!inHead&&d[k+1]!>79?flicker:0
  const f=light*bottom*(shadow?.71:1)
  const fill=steel?px<36?1.04:px<56?1:.88:.97
  const rim=((left||top)&&px<60?1:top2&&px<44?.31:0)*(inHead?.69:1)
  const amber=(right&&px>62?1:top2&&px>70?.29:0)
  const blue=Math.round(sat(1-((pressX-i)**2+(pressY-j)**2)/520)*held*4)*.25
  const reflected=fadePad*(.5+.5*sat((py-22)/52))*(dark?.51:1)
  const terminal=steel&&px<32&&py<90&&!inHead?4:0
  d[k]=Math.round(d[k]!*f*fill+rim*24+amber*68+spec*16+reflected*17+blue*7)
  d[k+1]=Math.round(d[k+1]!*f+rim*49+amber*31+spec*18+reflected*37+blue*29+terminal)
  d[k+2]=Math.round(d[k+2]!*f+rim*68+amber*18+spec*21+reflected*42+blue*31+terminal*2+(px>62&&j<84?3:0))
 }

 g.putImageData(rgba,0,0)
 return closeLens
};
