// The words use the game's existing cast. A callsign is articulated locally, with
// exactly the interval reserved by the caption planner. Effects never enter this bus.
import { timeline } from '../platform/directions.ts';
import type { BlurbLine } from '../platform/messages.ts';
import { blurbSamples, speechRate } from './blurbVoice.ts';
import { nameVoice } from './nameVoice.ts';

export function dialogueVoice(line: BlurbLine): Float32Array {
  if (!line.script) return blurbSamples(line);
  const seconds = Number.isFinite(line.duration) ? Math.min(12, Math.max(0, line.duration)) : 0;
  const size = Math.round(seconds * speechRate);
  const data = new Float32Array(size);
  const { speaker, channel, mood, identity, take } = line;
  for (const part of timeline(line.script, line.alias || 'Four', size / speechRate)) {
    if (part.kind === 'fx') continue;
    const start = Math.round(part.start * speechRate);
    const stop = Math.min(size, Math.round((part.start + part.seconds) * speechRate));
    if (stop - start < 4) continue;
    const duration = (stop - start) / speechRate;
    if (part.kind === 'name') {
      const name = nameVoice(part.text, identity ?? speaker, speechRate, duration, mood);
      for (let i = 0; i < name.length; i++) data[start + i] = name[i]! * 0.86;
    } else {
      data.set(
        blurbSamples({
          speaker,
          channel,
          text: part.text,
          duration,
          ...(mood && { mood }),
          ...(identity && { identity }),
          ...(take && { take }),
        }),
        start,
      );
    }
  }
  return data;
}
