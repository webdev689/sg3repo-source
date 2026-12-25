// The mouth of whoever speaks, over a line's own time.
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
