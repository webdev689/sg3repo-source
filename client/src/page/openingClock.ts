// The opening's clock, in seconds of the film, as ChatGPT's player for it keeps it (opening kit v8, `opening.json`):
// the film plays once, then only its last 14.4 seconds repeat under the title, while the score repeats its own 32
// bars after the film, so the two meet again only every 230.4 seconds. Counted in samples, as the player counts them.

/** The title strikes. */
export const HIT = 68.96;
/** The title takes a start. */
export const READY = 74.4;
/** The picture's loop under the title, from V_LOOP to END. */
export const V_LOOP = 76.8;
export const END = 91.2;
export const PERIOD = END - V_LOOP;
/** How far ahead of its pass the second decoder is readied. */
export const PREROLL = 0.64;
/** The score's own loop: the 32 bars after the film, never the title's strike again. */
export const A_START = END;
export const A_END = 168;
/** The film's last frame, at 25 a second. */
export const FRAMES = 2279;

const CHAPTERS: readonly (readonly [number, string])[] = [
  [0, 'Vestige Studios'],
  [120, 'Sol'],
  [240, 'Mars'],
  [420, 'The loss of Sol'],
  [660, 'The Orion Spur'],
  [930, 'Andromeda'],
  [1200, 'Hyperspace'],
  [1320, 'Three systems'],
  [1500, 'Raum'],
  [1724, 'Stargrim'],
];

/** The picture's passes at the clock's `time`, at `rate` samples a second, and where in the film it shows. */
export function patrol(time: number, rate: number): { loops: number; pos: number } {
  const sample = Math.max(0, Math.round(time * rate));
  const end = Math.round(END * rate);
  const period = Math.round(PERIOD * rate);
  const loops = sample < end ? 0 : 1 + Math.floor((sample - end) / period);
  return { loops, pos: (sample - loops * period) / rate };
}

/** Where in the score the clock's time `t` plays, at `rate` samples a second, with its loop ending at `loopEnd`:
 *  past the loop's end, the matching sample of the loop. */
export function scoreAt(t: number, rate: number, loopEnd: number): number {
  const sample = Math.max(0, Math.round(t * rate));
  const first = Math.round(A_START * rate);
  const end = Math.round(loopEnd * rate);
  return (sample < end ? sample : first + ((sample - first) % (end - first))) / rate;
}

/** The score, as much of an AudioBuffer as the loop's blend reads. */
export interface Score {
  readonly sampleRate: number;
  readonly length: number;
  readonly numberOfChannels: number;
  getChannelData(channel: number): Float32Array;
}

/** Blends the last 60 ms of the score's loop into the first pass's lead-in to its start, so the wrap is the first pass
 *  played on: the master repeats exactly, but Vorbis may end its last packet a little apart. Throws where the score
 *  is too short to hold its loop. */
export function blendLoop(score: Score): void {
  const rate = score.sampleRate;
  const left = Math.round(A_START * rate);
  const right = Math.min(score.length, Math.round(A_END * rate));
  if (right - left < Math.round(76.7 * rate)) throw new Error('Incomplete title score');
  const n = Math.round(0.06 * rate);
  for (let channel = 0; channel < score.numberOfChannels; channel++) {
    const pcm = score.getChannelData(channel);
    for (let i = 0; i < n; i++) {
      const k = right - n + i;
      const t = Math.min(1, (2 * i) / n);
      const eased = t * t * (3 - 2 * t);
      pcm[k] = (1 - eased) * (pcm[k] ?? 0) + eased * (pcm[left - n + i] ?? 0);
    }
  }
}

/** Frame `n` as the review shows it: the chapter it is in, and its time, `mm:ss.hh`. */
export function frameAt(n: number): { section: string; stamp: string } {
  const two = (i: number) => String(i).padStart(2, '0');
  return {
    section: CHAPTERS.filter(([from]) => from <= n).pop()?.[1] ?? '',
    stamp: `${two(Math.floor(n / 1500))}:${two(Math.floor(n / 25) % 60)}.${two(4 * (n % 25))}`,
  };
}
