// The hall every planet's music is heard in: the album's, as the Iron Vow's theme has it
// (tools/stargrim/vesselTheme.cjs.in), a few early reflections and then a tail whose top falls away first. It is laid
// on by the spectrum, a whole part of the music at a time, and at half the rate of the rest: nothing it answers with is
// high enough to need more.
import { chanceOf, filter, RATE, scale, strength, type Stereo } from './sound.ts';

/** Turns lists of one length, a power of two, into their spectra. */
class Spectrum {
  readonly size: number;
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;

  constructor(size: number) {
    this.size = size;
    this.cos = new Float64Array(size / 2);
    this.sin = new Float64Array(size / 2);
    for (let i = 0; i < size / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / size);
      this.sin[i] = Math.sin((2 * Math.PI * i) / size);
    }
  }

  /** The spectrum of `real` and `other`, in place; with the two swapped, the way back, `size` times too loud. */
  turn(real: Float64Array, other: Float64Array): void {
    const { size, cos, sin } = this;
    for (let i = 1, j = 0; i < size; i++) {
      let bit = size >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j |= bit;
      if (i >= j) continue;
      const [x, y] = [real[i]!, other[i]!];
      real[i] = real[j]!;
      other[i] = other[j]!;
      real[j] = x;
      other[j] = y;
    }
    for (let span = 2; span <= size; span *= 2) {
      const [half, step] = [span / 2, size / span];
      for (let from = 0; from < size; from += span)
        for (let k = 0, a = from, n = 0; k < half; k++, a++, n += step) {
          const b = a + half,
            x = real[b]! * cos[n]! + other[b]! * sin[n]!,
            y = other[b]! * cos[n]! - real[b]! * sin[n]!;
          real[b] = real[a]! - x;
          other[b] = other[a]! - y;
          real[a]! += x;
          other[a]! += y;
        }
    }
  }
}

/** Seconds until the tail has died away. */
export const TAIL = 2.6;

/** What the hall gives one ear of a single clap. */
function echo(side: number): Float32Array {
  const chance = chanceOf(0xa11 + side),
    count = Math.round(TAIL * RATE),
    tail = new Float32Array(count);
  for (const [top, time, level] of [
    [1000, 1, 1],
    [2900, 0.73, 0.73],
    [8500, 0.45, 0.33],
  ] as const) {
    const wave = new Float32Array(count);
    for (let i = 0; i < count; i++) wave[i] = 2 * chance() - 1;
    filter(wave, top);
    for (let i = 0; i < count; i++) tail[i]! += wave[i]! * Math.exp((-i / RATE) * (6.9077 / (TAIL * time))) * level;
  }
  for (let i = 0; i < count; i++) tail[i]! *= 1 - Math.exp(-i / RATE / 0.036);
  filter(tail, 135, true);
  scale([tail], 0.905 / (strength([tail]) * Math.sqrt(count)));
  for (const [i, level] of [0.31, -0.156, 0.216, -0.137, 0.12, 0.087, 0.049].entries())
    tail[Math.round((0.008 + 0.0097 * i + 0.005 * chance()) * RATE)]! += level;
  return tail;
}
/** How long after a sound the hall answers, seconds. */
const LATE = 0.023;
/** The highest it answers, hertz, under half of its own rate. */
const TOP = 0.2 * RATE;

/** Every other sample of `wave`, with what they cannot hold taken out first. */
function halved(wave: Float32Array): Float32Array {
  const soft = filter(filter(wave.slice(), TOP), TOP),
    out = new Float32Array(Math.ceil(wave.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = soft[2 * i]!;
  return out;
}
/** Adds to `to` what `wave` is at the full rate, `level` times as loud. */
function doubled(wave: Float64Array, to: Float32Array, level: number): void {
  const whole = new Float32Array(Math.min(to.length, 2 * wave.length));
  for (let i = 0; i < whole.length; i++) {
    const start = i >> 1;
    whole[i] = i % 2 ? (wave[start]! + (wave[start + 1] ?? 0)) / 2 : wave[start]!;
  }
  filter(whole, TOP);
  for (let i = 0; i < whole.length; i++) to[i]! += level * whole[i]!;
}

/** The hall for sounds of up to `count` samples, its tail included. */
export class Hall {
  private readonly spectrum: Spectrum;
  private readonly answers: readonly { real: Float64Array; other: Float64Array }[];

  constructor(count: number) {
    const size = 2 ** Math.ceil(Math.log2(count / 2));
    this.spectrum = new Spectrum(size);
    this.answers = [0, 1].map((side) => {
      const [real, other] = [new Float64Array(size), new Float64Array(size)];
      // At half the rate a sum has half as many parts: each counts twice.
      real.set(
        halved(echo(side)).map((value) => 2 * value),
        Math.round((LATE * RATE) / 2),
      );
      this.spectrum.turn(real, other);
      return { real, other };
    });
  }

  /** Adds to `dry` what the hall answers `sent` with, `level` times as loud. */
  into(dry: Stereo, sent: Stereo, level: number): void {
    const { size } = this.spectrum,
      [first, second] = sent.map(halved) as [Float32Array, Float32Array],
      count = Math.min(size, first.length);
    // Each ear hears the whole stage, and more of its own side. Both ears go through in one turn: the left as the real
    // part and the right as the other, which the two answers' spectra are taken apart for.
    const [real, other] = [new Float64Array(size), new Float64Array(size)];
    for (let i = 0; i < count; i++) {
      const both = 0.34 * (first[i]! + second[i]!);
      real[i] = both + 0.32 * first[i]!;
      other[i] = both + 0.32 * second[i]!;
    }
    this.spectrum.turn(real, other);
    const [toLeft, toRight] = this.answers as [(typeof this.answers)[number], (typeof this.answers)[number]],
      [madeReal, madeOther] = [new Float64Array(size), new Float64Array(size)];
    for (let i = 0; i < size; i++) {
      const j = (size - i) & (size - 1),
        leftReal = (real[i]! + real[j]!) / 2,
        leftOther = (other[i]! - other[j]!) / 2,
        rightReal = (other[i]! + other[j]!) / 2,
        rightOther = (real[j]! - real[i]!) / 2,
        oneReal = leftReal * toLeft.real[i]! - leftOther * toLeft.other[i]!,
        oneOther = leftReal * toLeft.other[i]! + leftOther * toLeft.real[i]!,
        twoReal = rightReal * toRight.real[i]! - rightOther * toRight.other[i]!,
        twoOther = rightReal * toRight.other[i]! + rightOther * toRight.real[i]!;
      madeReal[i] = oneReal - twoOther;
      madeOther[i] = oneOther + twoReal;
    }
    this.spectrum.turn(madeOther, madeReal);
    doubled(madeReal, dry[0], level / size);
    doubled(madeOther, dry[1], level / size);
  }
}
