// How a sound comes across: how long it takes to hit, how long it lasts, and how loud the ear hears it. Two sounds of
// one peak can be 10 dB apart to the ear, as a long crunch is from a tap, so each is weighed as broadcasters weigh
// loudness (ITU-R BS.1770: a filter for the head and the ear's own fall-off, over its loudest 0.4 s).
import { SOUNDS, type Note, type Sound } from '../../client/src/platform/soundSheet.ts';

/** A sound of the sheet with its notes, which the tools have and the built game does not. */
export type Noted = Sound & Note;
export const NOTED = SOUNDS as Readonly<Record<string, Noted>>;

export interface Heard {
  /** Seconds until it first comes within 6 dB of its loudest. */
  readonly hits: number;
  /** Seconds until it has fallen 30 dB under its loudest for good. */
  readonly lasts: number;
  /** How loud its loudest 0.4 s is to the ear, LUFS. */
  readonly heard: number;
}

/** The rate the filter's numbers are for, hertz. */
export const HEARD_RATE = 48_000;
/** The two filters, each b0, b1, b2, a1, a2, from the standard. */
const FILTERS = [
  [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
  [1, -2, 1, -1.99004745483398, 0.99007225036621],
] as const;
const HOP = HEARD_RATE / 100;
/** What silence reads as. */
const QUIET = -120;
const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;

/** Filter a private copy in place. Skip only leading silence and a tail whose power rounds to zero. */
function filtered(wave: Float64Array, [now, one, two, ownOne, ownTwo]: (typeof FILTERS)[number]): Float64Array {
  let start = 0;
  let end = wave.length - 1;
  while (start <= end && wave[start] === 0) start++;
  while (end >= start && wave[end] === 0) end--;
  let [before, earlier, given, last] = [0, 0, 0, 0];
  for (let index = start; index < wave.length; index++) {
    const value = wave[index]!;
    const out = now * value + one * before + two * earlier - ownOne * given - ownTwo * last;
    earlier = before;
    before = value;
    last = given;
    given = out;
    wave[index] = out;
    // Past the last input and its two delays, these stable filters only decay. Avoid subnormal arithmetic.
    if (index > end + 2 && Math.abs(out) < 1e-200 && Math.abs(last) < 1e-200) break;
  }
  return wave;
}

/** Measures `sides`, at HEARD_RATE, from the second `asked` that the sound was asked for. */
export function heardOf(sides: readonly Float32Array[], asked = 0): Heard {
  const first = Math.round(asked * HEARD_RATE);
  // The power of each hundredth of a second, both sides together.
  const power = new Float64Array(Math.max(1, Math.floor(((sides[0]?.length ?? 0) - first) / HOP)));
  for (const side of sides) {
    const wave = FILTERS.reduce(filtered, new Float64Array(side));
    for (let part = 0; part < power.length; part++)
      for (let index = 0; index < HOP; index++) power[part]! += wave[first + part * HOP + index]! ** 2 / HOP;
  }
  const loudest = Math.max(...power);
  if (loudest <= 0) return { hits: 0, lasts: 0, heard: QUIET };
  // The loudest 0.4 s, forty of them.
  let most = 0;
  for (let part = 0; part < power.length; part++)
    most = Math.max(
      most,
      power.slice(part, part + 40).reduce((sum, value) => sum + value, 0),
    );
  return {
    hits: round(power.findIndex((value) => value >= loudest / 4) / 100, 2),
    lasts: round((power.findLastIndex((value) => value >= loudest / 1000) + 1) / 100, 2),
    heard: round(Math.max(QUIET, -0.691 + 10 * Math.log10(most / 40)), 1),
  };
}
