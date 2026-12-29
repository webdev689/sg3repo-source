// The portrait, the deck actor and every level bar sample one clock. Effects consume
// time without adding mouth movement. A change of actor invalidates even identical text.
import { isDirected, timeline } from '../../platform/directions.ts';
import { blurbPlan, type Grain } from '../../platform/blurbPlan.ts';
import { callPlan } from '../../platform/callPlan.ts';
import type { BlurbLine } from '../../platform/messages.ts';

let cached: BlurbLine | undefined;
let pulses: Grain[] = [];

function mouthTrack(line: BlurbLine): Grain[] {
  if (!line.script) return line.duration >= 0.02 && /[\p{L}\p{N}]/u.test(line.text) ? blurbPlan(line).grains : [];
  // dialogueVoice plans each spoken segment independently. Old face tracks belong
  // to the entire clip and must never override individual words or silent directions.
  const { speaker, channel, identity, mood, take } = line;
  return timeline(line.script, line.alias || 'Four', Math.min(12, line.duration)).flatMap((part): Grain[] => {
    if (part.kind === 'fx') return [];
    if (part.kind === 'name') {
      const { units, duration, natural } = callPlan(part.text, part.seconds);
      const scale = duration / natural;
      return units.flatMap(({ id, start, end }) => {
        if ('|pbm'.includes(id)) return [];
        const vowel = 'uUOHwW'.includes(id) ? 3 : 'eiIEy'.includes(id) ? 4 : 'aAY'.includes(id) ? 2 : 1;
        return [{ begin: part.start + start * scale, length: (end - start) * scale, vowel, end: '' }];
      });
    }
    if (part.seconds < 0.02) return [];
    return blurbPlan({
      speaker,
      channel,
      text: part.text,
      duration: part.seconds,
      ...(identity && { identity }),
      ...(mood && { mood }),
      ...(take && { take }),
    }).grains.map((p) => ({
      ...p,
      begin: p.begin + part.start,
    }));
  });
}

export function mouthOf(line: BlurbLine, elapsed: number) {
  if (!Number.isFinite(line.duration) || !(elapsed >= 0 && elapsed < Math.min(12, line.duration))) return 0;
  if (
    !cached ||
    cached.text !== line.text ||
    cached.script !== line.script ||
    cached.speaker !== line.speaker ||
    cached.identity !== line.identity ||
    cached.take !== line.take ||
    cached.mood !== line.mood ||
    cached.beats !== line.beats ||
    cached.alias !== line.alias ||
    Math.abs(line.duration - cached.duration) > 1e-6
  ) {
    cached = line;
    pulses = mouthTrack(line);
  }
  for (const p of pulses) {
    if (elapsed < p.begin) break;
    if (elapsed < p.begin + p.length) return p.vowel;
  }
  return 0;
}

/** Plain radio cues in the opening are Venn's. A full cast line uses mouthOf. */
export function radioMouth(text: string, duration: number, elapsed: number, alias = 'Four') {
  return mouthOf(
    { text, duration, alias, speaker: 'Venn', channel: 'radio', ...(isDirected(text) && { script: text }) },
    elapsed,
  );
}
