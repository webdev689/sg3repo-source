// What a crew face does over time: the mouth shapes of the officer's two lines at the transmat, the second line's
// branch on the recovered tags, and the blinks, glances and brows of every face.

import { blurbPlan, type Grain } from '../../platform/blurbPlan.ts';

let phrase = '';
let span = 0;
let pulses: Grain[] = [];

/** The radio portrait and level bars follow the same syllables, even with sound off.
 *  The clock is relative to the line. No audio or timer runs in the game worker. */
export function radioMouth(text: string, duration: number, elapsed: number) {
  if (phrase !== text || Math.abs(duration - span) > 1e-6) {
    phrase = text;
    span = duration;
    pulses = blurbPlan({ speaker: 'Venn', channel: 'radio', text, duration }).grains;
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

/** A spoken beat: its start and end, seconds, and the mouth shapes it steps through, evenly. */
type Beat = readonly [number, number, string];

// Mouth slots: seal, narrow, open, rounded, teeth. The two on-deck lines
// share subtitle times with the mission script. Each beat ends in silence.
// prettier-ignore
const lines:readonly Beat[]=[
 [.40,1.03,'1421410'],                   // Easy.
 [1.38,1.87,'121041'], [1.90,2.37,'1211'],  // Let me get a
 [2.40,2.77,'1331'], [2.79,3.32,'241330'],  // look at you.
];
// The field receiver presents the recovered identities in squad order. Keep
// the first line identical across every route. Only the second line branches.
/** How many of the three tags `mask` holds. */
// prettier-ignore
export function countTags(mask:number){return (mask&1)+((mask>>1)&1)+((mask>>2)&1)};
// One track for each identity mask. Leave time for the officer to read the
// names in hand and for the survivor to look up before the question.
// prettier-ignore
const responses: readonly (readonly Beat[])[] = [
  [ // Sit down. Take a breath. Who was with you when the line went dead?
    [4.39,5.07,'4142310'], [5.42,6.37,'4211021410'],
    [6.89,7.46,'331324'], [7.48,7.96,'414330'], [8.02,8.54,'321141'],
    [8.57,8.92,'121'], [8.95,9.64,'3214210'],
  ],
  [ // Iles. When you’re ready, show me where you found the tag.
    [4.39,4.85,'21410'], [5.57,6.62,'321331421410'],
    [6.99,7.52,'430041'], [7.56,8.15,'321331'], [8.20,8.79,'423141'], [8.86,9.34,'4210'],
  ],
  [ // Okafor. Was that the last voice you heard on the net?
    [4.39,5.12,'33121431'], [5.89,6.67,'32442141'], [6.72,7.57,'124431140'],
    [7.63,8.30,'331214'], [8.35,9.27,'314141210'],
  ],
  [ // Iles and Okafor. Where did you last see Reyes?
    [4.39,4.79,'2140'], [4.83,5.06,'21'], [5.1,5.82,'33121431'],
    [6.48,7.41,'321414330'], [7.49,8.11,'124411'], [8.19,8.95,'1421410'],
  ],
  [ // Reyes. I’ll take the tag to the family myself.
    [4.39,5.05,'1421410'], [5.96,6.82,'211421411'], [6.87,7.44,'421133'],
    [7.49,8.55,'4142041410'], [8.66,9.43,'02121410'],
  ],
  [ // Iles and Reyes. When did you last hear from Okafor?
    [4.39,4.79,'2140'], [4.83,5.06,'21'], [5.1,5.76,'1421410'],
    [6.43,7.36,'321414330'], [7.41,8.39,'1244121430'], [8.51,9.31,'331214310'],
  ],
  [ // Okafor and Reyes. When did you last see Iles?
    [4.39,5.10,'33121431'], [5.14,5.37,'21'], [5.41,6.07,'1421410'],
    [6.78,7.69,'321414330'], [7.76,8.44,'124411'], [8.58,9.05,'21410'],
  ],
  [ // Iles. Okafor. Reyes. I’ll tell their families myself.
    [4.39,4.77,'2140'], [5.07,5.74,'33121431'], [6.05,6.65,'1421410'],
    [7.18,7.48,'211'], [7.48,7.83,'421'], [7.84,8.09,'411'],
    [8.11,8.84,'42041410'], [8.92,9.61,'02121410'],
  ],
];

const track = (t: number, mask: number) => (t < 4.3 ? lines : responses[mask & 7]!);

/** The same performance for the voice. Seconds run from the caption's start instead of the start of the shot. */
export function meetingBeats(t: number, mask: number): readonly Beat[] {
  const origin = t < 4.3 ? 0.36 : 4.3;
  return track(t, mask).map(([start, end, frames]) => [start - origin, end - origin, frames]);
}

/** The officer’s mouth shape at a given meeting time. */
export function delivery(t: number, mask = 0): number {
  for (const [start, end, frames] of track(t, mask)) {
    if (t >= start && t < end) return Number(frames[Math.floor(((t - start) * frames.length) / (end - start))]);
  }
  return 0;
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
