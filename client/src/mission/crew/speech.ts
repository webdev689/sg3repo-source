// What a crew face does over time: the mouth shapes of the officer's lines at the debrief, and the
// blinks, glances and brows of every face.

import { debriefing } from '../dialogue.ts';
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

import { expression as idleExpression, type Expression } from '../../platform/portrait/expression.ts';
export type { Expression } from '../../platform/portrait/expression.ts';

/** The officer’s mouth shape at a given meeting time. */
export function delivery(t: number, alias = 'Four'): number {
  const line = debriefing.find(([start, end]) => t >= start && t < end);
  if (!line) return 0;
  const [start, end, , script] = line;
  return radioMouth(script, end - start, t - start, alias);
}
// prettier-ignore
function performance(t:number):Expression{
 const at=(a:number,b:number)=>t>=a&&t<b
 return {
  mouth:delivery(t),
  blink:at(1.06,1.19)||at(3.55,3.69)||at(5.2,5.33)||at(8.1,8.24)||at(10.5,10.64)||at(14.7,14.83)||at(18.12,18.5),
  gaze:at(.25,.69)?-1:at(2.9,3.45)?1:at(5.1,5.8)?-1:at(7.9,9.1)?1:at(12.6,13.7)?-1:0,
  down:at(1.4,2.6)||at(4.5,5.5)||at(9.6,10.9)||at(16.2,16.9),
  brow:at(.27,.92)?1:at(1.4,3.2)?-1:at(5.8,7.6)?2:at(8.4,10.2)?-1:at(11.2,14.2)?-1:at(15.2,16.8)?1:0
 }
}
/** A face's expression `t` seconds in: in the meeting (`act` `'meet'`), waking (`'wake'`), or
 *  else idle, or talking where `talk` is set. */
// prettier-ignore
export function expression(t:number,talk:boolean,act?:string):Expression{
 const at=(a:number,b:number)=>t>=a&&t<b
 if(act==='meet')return performance(t)

 if(act==='wake')return {
  mouth:at(.72,1.19)||at(1.65,1.95)||at(4.22,4.46)?1:0,
  blink:t<.42||at(.58,.71)||at(1.41,1.63)||at(2.38,2.49)||at(4.46,4.60),
  gaze:t<.89?-1:at(1.92,2.84)||at(3.45,4.37)?1:t>4.56?1:0,
  down:t<1.6||at(2.12,2.79)||at(3.23,4.42),
  brow:t<1.73||at(3.47,4.4)?-1:at(1.82,2.2)?1:0
 }
 return idleExpression(t,talk)
};
