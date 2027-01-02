import { gainOf, selected, soundOf, takesOf } from '../platform/soundSheet.ts';
import { armoryEvent } from './armorySound.ts';
import type { AudioBank, Sample } from './audioBank.ts';
import { quickened } from './quickened.ts';
import type { Takes } from './scoreTables.ts';

/** Keep rate, random take trim and sample gain with their recording. Both paths still use the live event's pace
 *  and distance. A replacement must never pick up a slow pitch that was specific to the old recording. */
export function eventTake(
  audio: BaseAudioContext,
  bank: AudioBank,
  takes: Takes,
  name: string,
  pace: number,
  gain: number,
) {
  const line = soundOf(name);
  const choice = selected(name);
  const picked = choice && bank.peek(choice);
  const ids = picked ? [] : takesOf(line);
  const fallback = bank.take(name, takes.next(name, ids), ids);
  if (!choice && !fallback) return;
  const cached = picked || (fallback ? bank.peek(fallback) : undefined);
  // An old take plays at once, and still asks for the approved one: a bank that failed may be back.
  if (choice && cached && !picked) void bank.approved(choice);
  const read = async () => {
    if (!fallback) return bank.buffer(choice!).catch(() => undefined);
    return (choice && (await bank.approved(choice))) || bank.buffer(fallback);
  };
  const play = (sample: Sample) => {
    const weapon = armoryEvent(name);
    const trim = !sample.approved && fallback ? (line.takes?.[ids.indexOf(fallback)] ?? 0) : 0;
    return {
      ...sample,
      buffer: weapon ? quickened(audio, sample.buffer, pace) : sample.buffer,
      rate: sample.rate * (sample.approved ? 1 : (line.rate ?? 1)) * (weapon ? 1 : pace),
      route: (sample.route ?? sample.gain) * gain * gainOf(trim),
    };
  };
  return { cached, read, play };
}
