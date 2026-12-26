// What is struck and rung: the album's felted piano, drums and cymbals, as the Iron Vow's theme has them
// (tools/stargrim/vesselTheme.cjs.in), and the planets' own bells, glass, bars and plucked strings, each a body whose
// partials die away at their own speed.
import { type Chance, close, filter, noise, RATE, scale, silence, type Stereo, strength, TAU } from './sound.ts';

/** Adds one partial that dies away in `lasts` seconds to both sides. */
function ring(out: Stereo, pitch: number, lasts: number, phase: number, toLeft: number, toRight: number): void {
  const [left, right] = out,
    damp = Math.exp(-1 / (RATE * lasts)),
    turn = (TAU * pitch) / RATE,
    step = 2 * damp * Math.cos(turn),
    fall = damp * damp,
    count = Math.min(left.length, Math.round(RATE * lasts * 8));
  let [now, before] = [Math.sin(phase), Math.sin(phase - turn) / damp];
  for (let i = 0; i < count; i++) {
    left[i]! += now * toLeft;
    right[i]! += now * toRight;
    const after = step * now - before * fall;
    before = now;
    now = after;
  }
}
const sides = (pan: number) => [Math.sqrt((1 - pan) / 2), Math.sqrt((1 + pan) / 2)] as const;
const near = (pan: number, level: number, chance: Chance) =>
  Math.min(0.9, Math.max(-0.9, pan + level * (2 * chance() - 1)));

/** A felted piano's note: three strings that beat against one another. */
function piano(tone: number, held: number, pan: number, chance: Chance): Stereo {
  const out = silence(Math.round(Math.min(held + 0.46, 5.24) * RATE)),
    decay = Math.min(held * 0.7 + 0.16, 2.2) * Math.min(1.3, (261.6 / tone) ** 0.28);
  // The three strings start at the same hammer. Their phases drift apart only as the note rings.
  // With an independent phase for every string the fundamental could cancel on a single note.
  const strikePoint = 0.347 + 0.036 * chance(),
    damping = 0.77 + 0.06 * chance(),
    stiffness = 0.000055 * Math.min(3, Math.max(0.65, tone / 300));
  for (let n = 1; n <= 22; n++) {
    const partial = tone * n * Math.sqrt(1 + stiffness * n * n);
    if (partial > 0.4 * RATE) break;
    const light = 1 / (1 + (partial / 2280) ** 2);
    const touch = n === 1 ? 1 : (0.54 + Math.abs(Math.sin(n * strikePoint))) / n ** 1.56;
    const weight = touch * light * (0.92 + 0.16 * chance()),
      lasts = (decay * 1.33) / (1 + n * 0.15 + 0.022 * n * n),
      phase = (0.5 - chance()) * damping;
    for (const detune of [0, -0.00087, 0.00107]) {
      const [toLeft, toRight] = sides(near(pan, 0.13, chance));
      ring(out, partial * (1 + detune), lasts, phase + chance() * 0.17, weight * toLeft, weight * toRight);
    }
  }
  // A softer second decay, spread across the soundboard. The felt strike stays close to the player.
  ring(out, tone * 1.00013, decay * 2.3, 0.39, 0.31, 0.27);
  ring(out, tone * 2.0006, decay * 1.75, 0.24, 0.095, 0.127);
  for (const side of out) for (let i = 0; i < side.length; i++) side[i]! *= 1 - Math.exp(-i / RATE / 0.013);
  scale(out, 0.95 / strength(out, Math.round(0.14 * RATE)));
  const felt = noise(chance, Math.min(out[0].length, Math.round(0.23 * RATE)), 172, 1220),
    [toLeft, toRight] = sides(pan);
  for (let i = 0; i < felt.length; i++) {
    const knock = 0.11 * felt[i]! * Math.exp(-i / RATE / 0.021) * (1 - Math.exp(-i / RATE / 0.001));
    out[0][i]! += knock * toLeft;
    out[1][i]! += knock * toRight;
  }
  return close(out, 0.29);
}

/** The bodies that ring: each partial's pitch over the note's, its weight, and how long it lasts over the longest. */
interface Body {
  readonly modes: readonly (readonly [over: number, weight: number, lasts: number])[];
  /** Seconds the longest partial takes to die away at middle C, and how much of that is lost with each octave up. */
  readonly rings: number;
  readonly falls: number;
  /** The blow: how loud, and between which pitches. */
  readonly blow: readonly [level: number, low: number, high: number];
}
// prettier-ignore
export const BODIES = {
  // A tower bell, its hum an octave under and its minor third.
  bell: { modes: [[0.5, 0.42, 1], [1, 1, 0.72], [1.19, 0.18, 0.55], [1.5, 0.3, 0.42], [2, 0.34, 0.36], [2.51, 0.24, 0.24],
    [2.66, 0.18, 0.2], [3.01, 0.2, 0.17], [4.1, 0.12, 0.1]], rings: 2.6, falls: 0.42, blow: [0.037, 660, 3500] },
  // A rubbed glass, struck softly: near pure, with a beat in it.
  glass: { modes: [[1, 1, 1], [1.0036, 0.62, 0.9], [2.32, 0.1, 0.5], [4.25, 0.061, 0.28], [6.63, 0.024, 0.16]],
    rings: 2.1, falls: 0.36, blow: [0.017, 1200, 5300] },
  // A wooden bar over a pipe.
  bar: { modes: [[1, 1, 1], [2.002, 0.09, 0.6], [3.93, 0.34, 0.22], [9.24, 0.14, 0.09]],
    rings: 0.42, falls: 0.5, blow: [0.13, 420, 2600] },
  // A plucked string, bright for a moment.
  harp: { modes: [[1, 1, 1], [2.003, 0.44, 0.72], [3.008, 0.24, 0.52], [4.02, 0.135, 0.4], [5.04, 0.17, 0.3],
    [6.07, 0.12, 0.24], [7.1, 0.08, 0.19], [8.14, 0.05, 0.15]], rings: 1.15, falls: 0.45, blow: [0.05, 480, 3000] },
  // A bronze plate, which never settles on one pitch.
  gong: { modes: [[1, 1, 1], [1.48, 0.7, 0.86], [1.93, 0.62, 0.77], [2.61, 0.6, 0.6], [3.37, 0.42, 0.48],
    [4.19, 0.33, 0.36], [5.43, 0.26, 0.25], [6.8, 0.17, 0.18]], rings: 3.4, falls: 0.3, blow: [0.04, 180, 1400] },
} as const satisfies Record<string, Body>;
export type BodyName = keyof typeof BODIES;

/** A ringing body struck at `tone` hertz, damped once it has been held. */
function struck(kind: BodyName, tone: number, held: number, pan: number, chance: Chance): Stereo {
  const { modes, rings, falls, blow }: Body = BODIES[kind],
    longest = rings * 2 ** (-falls * Math.log2(tone / 261.6)),
    out = silence(Math.round(Math.min(held + 0.5, longest * 5, 6) * RATE));
  for (const [over, weight, lasts] of modes) {
    const pitch = tone * over * (1 + 0.0012 * (2 * chance() - 1));
    if (pitch > 0.45 * RATE) continue;
    const loud = weight * (0.82 + 0.36 * chance()),
      [toLeft, toRight] = sides(near(pan, 0.3, chance));
    ring(out, pitch, longest * lasts, chance() * 0.4, loud * toLeft, loud * toRight);
  }
  const [level, low, high] = blow,
    tap = noise(chance, Math.min(out[0].length, Math.round(0.12 * RATE)), low, high),
    [toLeft, toRight] = sides(pan);
  scale(out, 0.95 / strength(out, Math.round(0.14 * RATE)));
  for (let i = 0; i < tap.length; i++) {
    const knock = level * 4 * tap[i]! * Math.exp(-i / RATE / 0.012);
    out[0][i]! += knock * toLeft;
    out[1][i]! += knock * toRight;
  }
  const rise = Math.min(out[0].length, kind === 'glass' ? 1056 : kind === 'bell' ? 350 : 92);
  for (const side of out) for (let i = 0; i < rise; i++) side[i]! *= 0.5 - 0.5 * Math.cos((Math.PI * i) / rise);
  return close(out, Math.min(0.45, held * 0.5));
}

/** The drums: how long they last, their pitch, and how long they ring. */
// prettier-ignore
export const DRUMS = {
  war: [1.72, 54, 0.343], tom: [1.02, 92, 0.208], rim: [0.43, 295, 0.085], kick: [0.71, 52, 0.148],
  pin: [0.19, 844, 0.031], march: [0.34, 154, 0.088], impact: [2.33, 44, 0.503], skin: [0.62, 138, 0.13],
} as const;
export type DrumName = keyof typeof DRUMS;
/** A shell's partials over its pitch, each with its weight. */
// prettier-ignore
const SHELL = [[1, 1], [1.53, 0.57], [2.093, 0.33], [2.33, 0.25], [2.72, 0.22], [3.89, 0.19], [5.92, 0.115], [8.3, 0.06]] as const;

/** A drum's blow: its shell and skin, the stick, the wood and the air it moves. */
function drum(kind: DrumName, pan: number, chance: Chance): Stereo {
  const [seconds, deep, tail] = DRUMS[kind],
    count = Math.round(seconds * RATE),
    tone = deep * (1 + 0.044 * (2 * chance() - 1)),
    wave = new Float32Array(count);
  for (const [mode, [over, weight]] of SHELL.entries()) {
    const bend = 0.33 / (mode + 1) ** 0.7,
      phase = 0.7 * (2 * chance() - 1);
    for (let i = 0; i < count; i++) {
      const t = i / RATE,
        turned = TAU * over * tone * (t + bend * 0.046 * (1 - Math.exp(-t / 0.046)));
      wave[i]! += weight * Math.sin(turned + phase) * Math.exp((-(1 + 0.52 * mode) * t) / tail);
    }
  }
  const large = kind === 'war' || kind === 'impact' || kind === 'kick',
    stick = noise(chance, count, 640, large ? 2700 : 4340),
    wood = noise(chance, count, 207, 920),
    air = noise(chance, count, 77, 197),
    wire = kind === 'march' ? noise(chance, count, 650, 8000) : null,
    boom = kind === 'impact' ? noise(chance, count, 33, 570) : null;
  for (let i = 0; i < count; i++) {
    const t = i / RATE;
    let value =
      wave[i]! +
      0.13 * stick[i]! * Math.exp(-t / 0.009) +
      0.36 * wood[i]! * Math.exp(-t / 0.018) +
      0.17 * air[i]! * Math.exp(-t / 0.12);
    if (large) {
      // A loaded membrane rebounds into a lower mode. Its first overtone carries through small speakers.
      const turn = TAU * tone * (t * 0.88 + 0.022 * (1 - Math.exp(-t / 0.036)));
      value += (0.83 * Math.sin(turn) + 0.28 * Math.sin(2 * turn + 0.24)) * Math.exp(-t / (tail * 1.24));
      value += 0.27 * air[i]! * Math.exp(-t / 0.089);
    }
    if (wire) value += wire[i]! * 0.72 * Math.exp(-t / 0.043) * (0.83 + 0.17 * Math.sin(TAU * t * 83));
    if (kind === 'pin') value = 0.13 * value + 0.39 * stick[i]! * Math.exp(-t / 0.034);
    if (kind === 'kick')
      value += 1.18 * Math.sin(TAU * tone * (t + 0.037 * (1 - Math.exp(-t / 0.024)))) * Math.exp(-t / 0.133);
    if (boom)
      value +=
        0.24 * boom[i]! * Math.exp(-t / 0.56) +
        0.5 * Math.sin(TAU * 39 * (t + 0.132 * (1 - Math.exp(-t / 0.26)))) * Math.exp(-t / 0.715);
    wave[i] = Math.tanh(value * 0.94) * (1 - Math.exp(-t / 0.0018));
  }
  close([wave], 0.05);
  scale([wave], (0.91 * Math.SQRT2) / strength([wave], Math.round(0.075 * RATE)));
  const [toLeft, toRight] = sides(pan);
  return [wave.map((value) => value * toLeft), wave.map((value) => value * toRight)];
}

/** The sweeps: a cymbal's swell, its crash, a brushed roll, and moving air. Each band's pitches, and one under it. */
// prettier-ignore
export const SWEEPS = {
  wash: [780, 8200, 220, 900, 0.6], crash: [2400, 10400, 710, 3300, 0.27],
  roll: [830, 4600, 180, 640, 0.73], air: [65, 263, 370, 1550, 0.29],
} as const;
export type SweepName = keyof typeof SWEEPS;
const PLATES = [922, 1148, 1754, 2408, 2714, 3337, 3656, 4122, 7400];

function sweep(kind: SweepName, seconds: number, pan: number, chance: Chance): Stereo {
  const count = Math.round(seconds * RATE),
    [low, high, lowUnder, highUnder, depth] = SWEEPS[kind];
  const side = (which: -1 | 1): Float32Array => {
    const wave = noise(chance, count, low, high),
      under = noise(chance, count, lowUnder, highUnder),
      tones = kind === 'crash' ? PLATES.map((pitch) => (TAU * pitch * (0.988 + 0.027 * chance())) / RATE) : [],
      level = Math.sqrt(1 + which * pan);
    for (let i = 0; i < count; i++) {
      const [t, left] = [i / RATE, (count - i) / RATE];
      let value = wave[i]! * (kind === 'roll' ? 0.78 + 0.22 * Math.sin(TAU * t * 15) : 1) + under[i]! * depth;
      for (const tone of tones) value += 0.14 * Math.sin(tone * i) * Math.exp(-t / 1.6);
      if (kind === 'wash') value *= (t / seconds) ** 2.45 * (1 - Math.exp(-left / 0.06));
      else if (kind === 'roll') value *= (t / seconds) ** 1.7 * (1 - Math.exp(-left / 0.027));
      else if (kind === 'crash') value *= (1 - Math.exp(-t / 0.009)) * Math.exp(-t / (seconds * 0.23));
      else value *= Math.sin((Math.PI * t) / seconds) ** 1.6;
      wave[i] = value * level;
    }
    return wave;
  };
  const out = close([side(-1), side(1)] as const, 0.08);
  return scale(out, 1 / strength(out));
}

export type StruckName = 'piano' | BodyName | DrumName | SweepName;
export const isBody = (name: string): name is BodyName => Object.hasOwn(BODIES, name);
export const isDrum = (name: string): name is DrumName => Object.hasOwn(DRUMS, name);

/** `kind` struck, `held` seconds before it is damped, or over which it sweeps. A drum has a pitch of its own. */
export function strike(kind: StruckName, tone: number, held: number, pan: number, chance: Chance): Stereo {
  if (kind === 'piano') return piano(tone, held, pan, chance);
  if (isBody(kind)) return struck(kind, tone, held, pan, chance);
  return isDrum(kind) ? drum(kind, pan, chance) : sweep(kind, held, pan, chance);
}
/** A soft top, for what is heard through something. */
export const dulled = (sound: Stereo, pitch: number): Stereo => {
  for (const side of sound) filter(side, pitch);
  return sound;
};
