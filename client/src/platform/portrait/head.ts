// The field, identity and radio portraits share a 56 px canvas. World actors use their own rig.
import { rig, skins } from './atlas.ts';
import { courtCut, defaults, hairs, machine, mix, style, suits } from '../../../../shared/crew/look.ts';
import type { Config, Hair, Look, Ramp } from '../../../../shared/crew/look.ts';
import type { Sigil } from '../../../../shared/union/types.ts';
import { embroideryOf } from '../uniformIdentity.ts';
import { unionInks } from '../unionCoat.ts';
import { coarsen, eye } from './coarse.ts';
import { draw, slot } from './pen.ts';
import type { Pen, Rect, Slot } from './pen.ts';
import { injury, portraitMood, type Condition, type PortraitMood } from './portraitMood.ts';
import { expression } from './expression.ts';

const faces = new Map<string, Slot>();
type Brush = ReturnType<typeof draw>;

// Shoulders stay in place when the head dips. Use the uniform's silhouette and insignia
// to identify it even when the canvas is reduced to the small radio inset.
// prettier-ignore
function collar(g: Pen, brush: Brush, o: Look, s: Ramp, h: Hair, crest?: Sigil) {
 const [r, , p]=brush, [ink,dark,base,edge,light,badge,metal]=(suits[o.outfit]??suits[defaults.outfit]!);
 const union=crest&&unionInks(crest);
 const field=o.outfit===defaults.outfit||o.outfit>=suits.length, fleet=o.outfit===0;
 if(o.hair===5) {
  p(h[0],11,20,22,20,22,47,8,48,13,35);
  p(h[2],13,22,17,23,16,39,11,43,15,33);
 }
 r(s[1],18,29,20,22);
 p(s[3],19,32,35,34,31,41,26,47,19,42);
 for (const right of [false,true]) {
  g.save();
  if(right){g.translate(56,0);g.scale(-1,1)}
  p(ink,-1,48,7,43,12,42,14,34,18,33,20,38,28,46,28,57,-1,57);
  p(dark,-1,50,9,44,14,43,15,36,18,36,20,41,28,48,28,57,-1,57);
  p(right?dark:base,0,50,10,45,15,44,14,50,10,56,0,56);
  p(right?base:edge,0,50,10,45,15,44,13,47,0,52);
  p(right?dark:base,15,42,16,35,19,35,20,41,27,48,26,51);
  if(union){
   // The cape falls from a stand collar and opens on the plastron, each edge in the sigil's metal.
   const {cape,inlay,metal:[dim,lit]}=union;
   const braid=right?dim!:lit!;
   p(cape[right?0:1]!,0,50,10,44,14,43,20,47,20,57,0,57);
   p(cape[right?1:2]!,0,50,10,44,14,43,15,45,10,47,0,53);
   p(inlay,0,54,12,48,14,48,8,56,0,56);
   p(ink,12,44,16,44,22,50,22,56,14,56);
   p(cape[0]!,18,47,28,51,28,57,18,57);
   p(braid,14,42,17,42,28,49,28,51,16,46);
   r(braid,6,44,8,2);r(braid,14,46,2,2);
   r(braid,16,50,2,2);
  }else if(o.outfit===courtCut.breach){
   // Rescue webbing and its reflector run over the shoulder.
   p(badge,7,45,15,42,21,56,13,56);
   p(ink,9,46,11,45,17,56,15,56);
   p(metal,11,47,16,46,17,49,12,50);
   r(metal,0,53,9,2);
  }else if(o.outfit===courtCut.guard){
   p(badge,0,49,10,44,14,45,6,50,0,52);
   p(metal,1,49,9,45,12,45,5,49);
   p(ink,15,42,17,36,20,42,28,47,26,51);
   r(badge,18,42,2,2);
  }else if(o.outfit===courtCut.reach){
   p(badge,0,50,13,43,16,37,19,41,28,47,28,51,14,48,5,55,0,55);
   p(right?edge:metal,0,50,14,43,12,46,0,53);
   p(edge,16,38,20,42,28,47,26,47,16,42);
  }else if(o.outfit===courtCut.scout){
   p(badge,10,44,15,34,20,41,28,46,28,55,15,48);
   p(metal,11,44,15,40,28,46,28,48,17,45);
   p(ink,13,45,22,50,28,51,27,53);
  }else if(field) {
   p(ink,10,45,15,43,18,48,15,56,9,56,12,49);
   p(right?base:edge,11,45,14,44,17,49,14,56,11,56,14,49);
   r(ink,10,50,7,4);r(right?edge:light,11,51,5,1);
  } else if(fleet) {
   p(badge,1,49,10,45,13,46,5,50);
   r(metal,17,39,2,2);
   r(base,13,49,3,7);
  } else {
   p(edge,11,44,16,43,24,49,20,55);
   p(light,12,43,16,42,24,49,21,49);
  }
  g.restore();
 }
 if(union){
  r(ink,24,50,8,6);
  r(union.metal[0]!,26,50,4,6);
  r(union.device,26,50,4,2);
  r(union.cape[1]!,26,52,4,2);
 }else if(o.outfit===courtCut.breach){
  p(badge,16,41,28,45,40,41,38,47,28,51,18,47);
  r(ink,27,48,2,8);
 }else if(o.outfit===courtCut.guard){
  p(metal,9,46,14,45,31,56,22,56);
  p(badge,14,45,17,45,34,56,31,56);
  r(badge,35,50,6,2);
 }else if(o.outfit===courtCut.reach){
  p(metal,25,48,31,48,28,54);
  r(badge,27,53,2,3);
 }else if(o.outfit===courtCut.scout){
  p(badge,13,45,38,50,22,56,14,56,19,51);
  p(metal,15,46,32,50,22,50);
  p(dark,42,46,47,47,36,56,29,56);
 }else if(field) {
  p(ink,15,40,28,45,40,40,38,47,27,54,16,48);
  p(badge,16,41,28,46,39,41,37,46,28,51,17,46);
  p(edge,16,41,31,47,26,47,17,44);
 } else r(badge,27,48,2,8);
}

// Broad value planes share a single light from above left. The jaw silhouette,
// cheek width and chin length belong to the saved face, independent of its pose.
// prettier-ignore
function skull(brush: Brush, o: Look, s: Ramp, h: Hair) {
 const [r, ,p]=brush;
 const [ink,deep,shade,,base,lit]=s;
 const fine=o.face===1, wide=o.face===2, round=o.face===3;
 const w=fine?12:wide||round?14:13, chin=fine?3:wide?7:round?5:4;
 const jaw=wide?13:round?11:fine?8:10, floor=round?38:fine?39:40;
 const left=28-w,right=28+w;
 for(const x of [left-2,right-2]){
  r(ink,x,21,4,6);r(ink,x+1,26,3,2);
  r(x<28?base:shade,x+1,22,2,5);
 }
 function shape(col:string,inset:number){
  const a=left+inset,b=right-inset,y=floor-inset;
  p(col,a,13,a+5,7,23,5,33,5,b-5,7,b,13,b,27,b-1,30,28+jaw-inset,34,28+chin,y,
   28-chin,y,28-jaw+inset,34,a+1,30,a,27);
 }
 shape(ink,0);
 shape(shade,1);
 p(base,left+1,14,20,8,31,7,37,12,36,17,33,20,36,24,34,29,33,34,30,floor-2,24,floor-2,left+2,29);
 p(lit,left+2,16,20,10,28,8,32,11,30,16,24,18,19,18);
 p(lit,left+2,23,24,23,25,26,20,28,left+2,27);
 p(shade,32,25,36,24,34,29,33,30,31,28);
 r(s[6],19,24,4,1);
 p(deep,right-2,16,right-1,16,right-1,27,right-3,31,36,31,38,24);
 const beard=o.beard;
 if (!beard) return;
 if(beard===3 || beard===4 || beard===5 || beard===1){
  const goatee=beard===3,stubble=beard===1,full=beard===5;
  const a=goatee?22:left+1,b=56-a;
  const y=goatee?31:full?23:26;
  const bottom=floor+(full?2:0), edge=stubble?mix(shade,h[1],0.46):h[1];
  p(edge,a,y,22,32,24,34,32,34,34,32,b,y,b,goatee?36:29,goatee?34:28+jaw,35,28+chin,bottom-1,28-chin,bottom-1,goatee?22:28-jaw,35,a,goatee?36:29);
  p(stubble?mix(base,h[1],0.36):h[2],a,y,22,32,25,34,31,34,34,32,31,bottom-3,25,bottom-2,goatee?22:29-jaw,34);
  if(!stubble) {
   r(h[1],26,34,4,2);
   p(h[3],a,y,23,33,25,bottom-3,goatee?22:29-jaw,34);
  }
 }
 if(beard>1){
  p(h[1],20,33,23,29,27,28,32,29,36,33,33,33,31,31,25,31,22,33);
  p(h[2],21,32,24,29,31,29,33,31,26,30);
 }
}

// prettier-ignore
function hair(brush: Brush, o: Look, h: Hair) {
 const [r,,p]=brush, [ink,deep,base,lit]=h;
 if(!o.hair) return;
 const x=o.face===1?16:o.face===0?15:14;
 const y=o.hair===1?6:3;
 p(ink,x-1,21,x-1,12,18,y+2,23,y,34,y,40,y+3,57-x,14,57-x,21,39,21,37,15,33,12,23,12,19,14,17,21);
 p(base,x,18,x,12,19,y+3,23,y+1,32,y+1,35,10,24,11,18,14,17,18);
 p(deep,30,11,36,y+2,55-x,13,55-x,19,39,18,37,13);
 if(o.headset) return;
 switch(o.hair) {
  case 1:
   p(lit,16,13,20,9,24,7,31,7,28,9,21,10);
   p(deep,17,13,19,12,23,10,28,11,33,10,37,12,33,13,30,12,26,13,23,12,18,15,17,20);
   r(base,16,13,1,6);r(ink,31,6,4);r(lit,17,10,3); break;
  case 2:
   p(ink,13,24,12,11,17,6,24,3,34,3,36,7,29,14,21,17,22,14,17,17,16,23);
   p(base,14,20,14,11,21,6,31,4,34,6,28,12,23,15,24,12,17,15);
   p(lit,15,13,19,8,25,6,31,6,26,9,22,9); break;
  case 3:
   r(ink,11,10,6,8);r(ink,14,6,7,8);r(ink,21,3,10,11);r(ink,32,5,9,9);r(ink,38,10,6,9);
   r(base,13,11,6,5);r(base,16,7,9,6);r(base,22,4,8,8);r(base,29,7,7,6);
   r(lit,17,8,5,3);r(lit,23,5,5,3);r(deep,14,15,5,4);r(deep,36,10,5,5);break;
  case 4:
   p(ink,14,16,14,8,20,3,29,2,37,3,42,7,40,12,34,10,25,11,19,14);
   p(base,15,14,16,8,23,4,33,3,40,6,32,7,26,10,21,10);
   p(lit,16,11,22,5,32,4,27,6,23,6);break;
  case 5:
   p(ink,8,20,8,13,13,8,20,8,20,19,14,23);
   p(base,10,19,10,13,15,10,19,10,15,18);r(lit,11,13,2,3);
   p(base,15,15,19,7,27,4,37,7,31,11,25,10,21,13,20,17);
   p(lit,16,13,21,7,27,5,24,8); break;
 }
}

// Work in the left eye's coordinates. Mirror the brush for the right eye,
// keeping the same world-space gaze and allowing a one-sided wince.
// prettier-ignore
function eyes(g:Pen,brush: Brush,o:Look,s:Ramp,h:Hair,mood:PortraitMood,idle:ReturnType<typeof expression>){
 const [r,l,p]=brush;
 const [ink,deep,shade,,base,lit]=s;
 const browInk=o.color>=4?h[2]:h[1];
 const hit=mood==='hit',pain=mood==='wince',low=mood==='wounded',faint=mood==='critical';
 const down=mood==='down',rest=mood==='relief',tired=mood==='winded',aim=mood==='focused';
 for(const right of [false,true]){
  g.save();
  if(right){g.translate(56,0);g.scale(-1,1)}
  const clenched=hit||(pain&&!right);
  const sleepy=tired||faint||down;
  const tension=clenched||pain||aim||low||idle.brow===-1;
  const outer=low&&!right?19:tension?17:sleepy?19:18;
  const inner=hit?21:low&&!right?17:tension?20:sleepy?18:rest?17:19;
  const lift=idle.brow===1||(idle.brow===2&&!right)?1:0;
  const u=outer-lift,v=inner-lift;
  p(right?deep:shade,17,u+1,26,v+1,26,24,21,25,18,23);
  if(!right)r(base,18,21,6,2);
  const shut=idle.blink||down||rest||(low&&!right);
  if(clenched){
   l(ink,18,21,24,22);r(ink,21,22,4);l(deep,19,24,24,22);
   l(lit,18,23,21,23);
  } else if(shut){
   l(deep,18,22,20,23);r(ink,20,23,5);
  } else {
   const y=idle.down||faint?22:21;
   const w=aim||pain||faint||low?1:2;
   const gaze=mood==='ready'?idle.gaze*(right?-1:1):0;
   r(ink,18,y-1,7,1);
   r(right?eye.shaded:eye.lit,19,y,6,w);
   r(eye.pupil,21+gaze,y,3,w);
   r(ink,18,y);
   if(w===2){r(deep,20,y+2,4);r('#93775f',21+gaze,y);}
   if(faint||low)r(deep,20,24,5);
  }
  p(ink,17,u+1,20,u-1,26,v-1,26,v+1,20,u+1);
  p(browInk,17,u+1,20,u-1,26,v-1,26,v,20,u);
  if(o.face===1)l(right?shade:base,20,u-1,25,v-1);
  g.restore();
 }
 // Bridge and nostril in two value steps.
 const n=o.face===2?1:0;
 p(shade,28,20,30,21,31+n,27,28,29,24-n,27,27,26);
 p(lit,27,21,28,21,29,27,25-n,27,27,25);
 r(deep,25-n,27,2+n);r(deep,29,27,2+n);r(shade,27,28,3);r(s[6],26,26,2);
 if(o.officer){l(shade,20,16,22,20);l(lit,20,17,22,21)}
}

// An injury stays in place across repeated hits, even when the expression changes.
// prettier-ignore
function marks([r,,p]: Brush, wound:ReturnType<typeof injury>) {
 if(wound) {
  p('#701d19',16,23,21,25,23,27,19,26,17,26);
  r('#af3c2e',17,24,3);
  if(wound==='critical') {
   r('#761f1c',19,25,2,6);r('#aa3426',19,26,1,4);
   r('#761f1c',20,30,1,3);
   r('#751d18',32,33,2,4);r('#a52d20',32,33,1,3);
  }
 }
}

// prettier-ignore
function mouth(brush:Brush,s:Ramp,o:Look,mood:PortraitMood,shape:number,breath:boolean){
 const [r,l,p]=brush;
 const [ink,deep,shade,,base,lit]=s;
 const lip=o.beard>2?s[2]:s[4];
 const teeth='#ead3ad';
 if(mood==='hit'||mood==='wince'||mood==='wounded'){
  if(mood==='wounded'){
   p(ink,22,33,24,30,28,30,34,32,32,33,27,32,24,33);
   r(teeth,24,31,4);
   r(lip,26,33,5);
   return;
  }
  const wide=mood==='hit';
  if(wide) {
   p(ink,21,34,23,30,32,30,35,34,33,35,24,35);
   r(teeth,24,31,8,1);r('#b79a77',23,32,10);r(teeth,24,33,8);
   r(shade,26,35,5);
  } else{
   p(ink,21,33,23,30,27,30,31,32,34,32,34,34,27,33,22,34);
   r(teeth,23,31,4);r('#c1a082',26,32,3);
   l(deep,21,31,23,29);
  }
  return;
 }
 if(mood==='critical'||mood==='winded'||mood==='down'){
  const open=mood==='down'?1:breath?4:2,wide=mood==='winded'?3:4;
  p(ink,27-wide,33,29-wide,31,27+wide,31,29+wide,33,27+wide,32+open,29-wide,32+open);
  if(open>2)r('#682c27',26,34,4);
  if(mood==='critical')r('#cab192',25,32,4);
  if(mood!=='down')r(lip,26,32+open,4);
  return;
 }
 if(shape){
  const half=shape===3?2:4,depth=shape===1?2:shape===4?3:4;
  r(ink,28-half,31,half*2,depth);
  r(ink,27-half,32,half*2+2,depth-1);
  if(shape===4)r(teeth,25,32,6);
  else if(depth===4)r('#743b32',27,34,3);
  r(lip,26,31+depth,4);
 } else if(mood==='relief'){
  r(ink,24,32,8);r(ink,23,31,2);r(ink,31,31,2);r(lit,26,33,4);
 } else {
  r(ink,24,31,8);r(deep,23,32,2);r(deep,31,32,2);
  if(mood==='focused'){r(deep,22,32,2);r(deep,32,32,2)}
  r(lip,25,32,6);r(shade,26,33,4);
  if(o.beard<2)r(base,25,35,5);
 }
}

// prettier-ignore
function radio(brush:Brush,on:boolean) {
 const [r,l]=brush,[ink,dark,base,edge,light,,signal]=machine;
 r(ink,43,11,2,10);r(light,43,11,1,7);
 r(ink,39,18,7,12);r(base,40,19,5,10);r(edge,42,19,3,7);
 r(on?signal:dark,43,21,1,4);
 l(ink,42,29,39,34);l(light,43,29,40,34);
 r(ink,35,34,6,2);r(edge,36,34,4);
 r(ink,33,33,4,4);r(light,34,34,2,2);
}
/** Carry the commander's cap into the photo at portrait scale using its original front stamp. */
function cap(r: Rect, id: number) {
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

/** The returned canvas belongs to this look. Copy it before requesting another pose of the same look. */
export function portrait(config: Config, time = 0, talking = false, spoken?: number, condition?: Condition) {
  const wound = condition ? injury(condition.p.hp, condition.soldier?.maxHp) : null;
  const mood = condition ? portraitMood(condition) : 'ready';
  const o = style(config),
    t = Math.max(0, Math.floor(time * 16) / 16);
  const crest = embroideryOf(config);
  const out = slot(faces, crest ? { ...o, crest } : o, 56, 56);
  const idle = expression(t, talking);
  if (t === 0 && !talking) idle.gaze = 0;
  const speech = spoken ?? idle.mouth;
  const breath = (mood === 'winded' || mood === 'critical') && Math.cos(t * (mood === 'winded' ? 7 : 5)) > 0;
  const lamp = talking && Math.floor(t * 9) % 3 !== 1;
  const dip = t === 0 ? 0 : mood === 'hit' || mood === 'down' ? 2 : mood === 'wince' || mood === 'critical' ? 1 : 0;
  const lift = t !== 0 && (breath || (Math.sin(t * 1.88) > 0.65 && mood === 'ready')) ? 1 : 0;
  const pose = [
    mood,
    wound,
    Number(talking),
    speech,
    +idle.blink,
    idle.gaze,
    +idle.down,
    idle.brow,
    +breath,
    +lamp,
    dip,
    lift,
  ].join('/');
  if (out.pose === pose) return out.c;
  const g = out.draw,
    brush = draw(g);
  const h = hairs[o.color]!,
    s = skins[o.skin]!;
  g.clearRect(0, 0, 56, 56);
  g.save();
  g.translate(0, lift);
  collar(g, brush, o, s, h, crest);
  g.translate(t !== 0 && mood === 'hit' ? -1 : 0, dip);
  skull(brush, o, s, h);
  eyes(g, brush, o, s, h, mood, idle);
  mouth(brush, s, o, mood, speech, breath);
  marks(brush, wound);
  hair(brush, o, h);
  if (o.headset) cap(brush[0], o.headset);
  if (talking) radio(brush, lamp);
  g.restore();
  const picture = g.getImageData(0, 0, 56, 56);
  coarsen(new Uint32Array(picture.data.buffer), 56);
  g.putImageData(picture, 0, 0);
  out.pose = pose;
  return out.c;
}
