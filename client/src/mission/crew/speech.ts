// What a crew face does over time: the mouth shapes of the officer's two lines at the transmat, the second line's
// branch on the recovered tags, and the blinks, glances and brows of every face.

import { debrief } from '../dialogue.ts';
import { isDirected, timeline } from '../../platform/directions.ts';
import { blurbPlan, type Grain } from '../../platform/blurbPlan.ts';

let phrase = '';
let pilot = '';
let span = 0;
let pulses: Grain[] = [];

// Prepare a line once. The portrait, the deck actor and every level bar sample
// the same clock. Effects consume time without adding any mouth movement.
function mouthTrack(text: string, duration: number, alias: string): Grain[] {
  const grains = (words: string, seconds: number) =>
    blurbPlan({ speaker: 'Venn', channel: 'radio', text: words, duration: seconds }).grains;
  if (!isDirected(text)) return grains(text, duration);
  return timeline(text, alias, duration).flatMap((part) =>
    part.kind === 'fx'
      ? []
      : grains(part.text, part.seconds).map((pulse) => ({ ...pulse, begin: pulse.begin + part.start })),
  );
}

/** The clock is relative to the line. No audio or timer runs in the game worker. */
export function radioMouth(text: string, duration: number, elapsed: number, alias = 'Four') {
  if (phrase !== text || pilot !== alias || Math.abs(duration - span) > 1e-6) {
    phrase = text;
    span = duration;
    pilot = alias;
    pulses = mouthTrack(text, duration, alias);
  }
  for (const pulse of pulses) {
    if (elapsed < pulse.begin) break;
    if (elapsed < pulse.begin + pulse.length) return pulse.vowel;
  }
  return 0;
}

/** A face's expression at one moment: the mouth shape (0 seal, 1 narrow, 2 open, 3 rounded, 4 teeth), whether
 *  the eyes are shut, the glance (-1 left, 0 ahead, 1 right), whether the eyes look down, and the brow (-1 knit,
 *  0 rest, 1 raised, 2 one raised, 3 raised high). */
export interface Expression {
  mouth: number;
  blink: boolean;
  gaze: number;
  down: boolean;
  brow: number;
}

/** How many of the three tags the mask holds. */
export function countTags(mask: number) {
  return (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
}

/** The officer’s mouth shape at a given meeting time. */
export function delivery(t: number, mask = 0, alias = 'Four'): number {
  const line = debrief(t, mask);
  if (!line) return 0;
  const [start, end, , script] = line;
  return radioMouth(script, end - start, t - start, alias);
}
// prettier-ignore
function performance(t:number,mask:number):Expression{
 const count=countTags(mask)
 const at=(a:number,b:number)=>t>=a&&t<b
 if(count&&t>=3.56){
  const all=count===3,two=count===2
  return {
   mouth:delivery(t,mask),
   blink:at(3.61,3.76)||at(5.88,6.00)||at(6.82,all?7.13:6.96)||all&&at(9.7,10.08),
   gaze:at(3.78,5.12)?-1:at(5.36,5.88)&&all?1:two&&at(5.18,6.8)?1:count===1&&at(6.14,6.78)?-1:0,
   down:at(3.92,all?7.14:two?5.40:6.38)||all&&at(9.62,10.3),
   brow:at(4.18,5.3)?-1:at(5.32,all?6.99:6.33)?2:at(6.39,7.20)?-1:two&&at(7.89,8.48)?3:all?-1:at(7.72,8.81)?1:-1
  }
 }
 return {
  mouth:delivery(t),
  blink:at(1.06,1.19)||at(3.55,3.69)||at(5.31,5.43)||at(7.62,7.78),
  gaze:at(.25,.69)?-1:at(2.06,3.45)?1:at(4.85,5.36)?-1:at(6.53,7.69)?-1:0,
  down:at(2.48,3.52)||at(5.08,5.44),
  brow:at(.27,.92)?1:at(1.64,2.32)?2:at(4.39,5.24)?-1:at(5.48,6.30)?2:at(6.60,7.67)?-1:at(7.86,8.84)?3:at(8.84,10.1)?1:0
 }
}
/** A face's expression `t` seconds in: in the meeting (`act` `'meet'`, with the tags `mask`), waking (`'wake'`), or
 *  else idle, or talking where `talk` is set. */
// prettier-ignore
export function expression(t:number,talk:boolean,act?:string,mask=0):Expression{
 const at=(a:number,b:number)=>t>=a&&t<b
 if(act==='meet')return performance(t,mask)

 if(act==='wake')return {
  mouth:at(.72,1.19)||at(1.65,1.95)||at(4.22,4.46)?1:0,
  blink:t<.42||at(.58,.71)||at(1.41,1.63)||at(2.38,2.49)||at(4.46,4.60),
  gaze:t<.89?-1:at(1.92,2.84)||at(3.45,4.37)?1:t>4.56?1:0,
  down:t<1.6||at(2.12,2.79)||at(3.23,4.42),
  brow:t<1.73||at(3.47,4.4)?-1:at(1.82,2.2)?1:0
 }
 const key=t%5
 return {
  mouth:talk?Number('012104003221041100102314'[Math.floor(t*12)%24]):0,
  blink:(t+.2)%3.96>3.83||t%8.92>8.81,
  gaze:talk?(t%6.3<.74?1:t%6.3>5.3?-1:0):(key<.66||key>4.57?1:key>3.21&&key<3.77?-1:0),
  down:talk&&key>2.24&&key<2.56,
  brow:talk?(key>.6&&key<1.1?2:key>2.18&&key<3?-1:key>3.5&&key<4.4?1:0):0
 }
};
