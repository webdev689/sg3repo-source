// The arithmetic the planets' music is made with: stereo sounds as numbers, seeded chance, filters and pitch. It runs
// in the music's own worker, where nothing plays yet.

/** Samples a second. What the instruments make ends under half of it, and a browser plays it at its own rate. */
export const RATE = 32_000;
export const TAU = 2 * Math.PI;

/** A sound for the left ear and the right. */
export type Stereo = readonly [Float32Array, Float32Array];
export const silence = (count: number): Stereo => [new Float32Array(count), new Float32Array(count)];

/** Even chance from 0 to 1, the same for one seed on every machine. */
export type Chance = () => number;
export function chanceOf(seed: number): Chance {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
}
/** A seed of its own for each `name` under `seed`. */
export function seedOf(seed: number, name: string): number {
  let mixed = seed >>> 0;
  for (const letter of name) mixed = Math.imul(mixed ^ letter.charCodeAt(0), 16777619) >>> 0;
  // The generator above turns its low bits slowly: spread them, or near seeds start alike.
  mixed = Math.imul(mixed ^ (mixed >>> 15), 2246822507) >>> 0;
  return (mixed ^ (mixed >>> 13)) >>> 0;
}
export const pick = <T>(chance: Chance, from: readonly T[]): T => from[Math.floor(chance() * from.length)]!;

/** The pitch of a note, hertz. Middle C is 60. */
export const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12);
export const smooth = (where: number): number => {
  const held = Math.min(1, Math.max(0, where));
  return held * held * (3 - 2 * held);
};

/** How loud `sides` are together over their first `count` samples. */
export function strength(sides: readonly ArrayLike<number>[], count = sides[0]!.length): number {
  let sum = 0;
  const upTo = Math.min(count, sides[0]!.length);
  for (const side of sides) for (let i = 0; i < upTo; i++) sum += side[i]! * side[i]!;
  return Math.sqrt(sum / Math.max(1, upTo * sides.length) + 1e-16);
}
export function scale<Sides extends readonly Float32Array[]>(sides: Sides, level: number): Sides {
  for (const side of sides) for (let i = 0; i < side.length; i++) side[i]! *= level;
  return sides;
}

/** A second-order Butterworth filter over `wave`, in place: it keeps what lies under `pitch`, or over it (`high`). */
export function filter(wave: Float32Array, pitch: number, high = false): Float32Array {
  const turn = (TAU * Math.min(pitch, 0.49 * RATE)) / RATE,
    [cos, alpha] = [Math.cos(turn), Math.sin(turn) / Math.SQRT2],
    middle = high ? -(1 + cos) : 1 - cos,
    whole = 1 + alpha,
    edge = Math.abs(middle) / 2 / whole,
    mid = middle / whole,
    byLast = (2 * cos) / whole,
    byBefore = (alpha - 1) / whole;
  let one = 0,
    two = 0,
    last = 0,
    before = 0;
  for (let i = 0; i < wave.length; i++) {
    const now = wave[i]!,
      made = edge * (now + two) + mid * one + byLast * last + byBefore * before;
    two = one;
    one = now;
    before = last;
    last = made;
    wave[i] = made;
  }
  return wave;
}
/** Noise between two pitches, as loud whatever its band. */
export function noise(chance: Chance, count: number, low: number, high: number): Float32Array {
  const wave = new Float32Array(count);
  for (let i = 0; i < count; i++) wave[i] = 2 * chance() - 1;
  filter(filter(wave, low, true), high);
  return scale([wave] as const, 1 / strength([wave]))[0];
}
/** Falls to nothing over the last `seconds`, so nothing ends in a click. */
export function close<Sides extends readonly Float32Array[]>(sides: Sides, seconds: number): Sides {
  const count = Math.min(sides[0]!.length, Math.round(seconds * RATE));
  for (const side of sides)
    for (let i = 0; i < count; i++) side[side.length - count + i]! *= Math.cos((0.5 * Math.PI * i) / count) ** 2;
  return sides;
}

/** How loud the ear hears `sound`'s loudest second, dB: its deepest notes weighed less and its top more, as the
 *  broadcasters' rule has it (`tools/sound/heard.ts` has the rule itself, at the one rate it is written for). */
export function heard(sound: Stereo): number {
  const hop = RATE / 10,
    power = new Float64Array(Math.ceil(sound[0].length / hop));
  for (const side of sound) {
    const deep = filter(side.slice(), 38, true),
      top = filter(side.slice(), 1500, true);
    for (let i = 0; i < side.length; i++) power[Math.floor(i / hop)]! += (deep[i]! + 0.585 * top[i]!) ** 2 / hop;
  }
  let [most, sum] = [0, 0];
  for (let i = 0; i < power.length; i++) {
    sum += power[i]! - (power[i - 10] ?? 0);
    most = Math.max(most, sum);
  }
  return -0.691 + 10 * Math.log10(most / 10 + 1e-12);
}
