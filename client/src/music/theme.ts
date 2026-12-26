// What makes one planet's music its own. Its ground (the terrain) gives it a scale, a pace, the chords it moves by and
// the instruments that play it; its name, from there, a key, a tune, a beat and a band no other planet has. Every tune
// is a way of saying the score's own five notes, the ones the album is built on: up a fifth, and down by step.
import { chanceOf, pick, type Chance, seedOf } from './sound.ts';
import type { Ground } from '../platform/planetMusic.ts';
import type { SectionName } from './sections.ts';
import type { BodyName, DrumName } from './struck.ts';

/** Who can play a tune or a run of notes. */
export type Player = SectionName | BodyName | 'piano';

/** The seven steps of a scale, in semitones over its first. */
export type Scale = readonly [number, number, number, number, number, number, number];
// prettier-ignore
export const SCALES = {
  dorian: [0, 2, 3, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
  dominant: [0, 1, 4, 5, 7, 8, 10], hollow: [0, 2, 3, 6, 7, 8, 11],
} as const satisfies Record<string, Scale>;
type ScaleName = keyof typeof SCALES;

/** The chords each scale moves by, four at a time: each the step it stands on, counted from 0. None stands on a step
 *  whose fifth is not a true one, which would sound like a mistake held for a bar. */
// prettier-ignore
export const MOVES: Readonly<Record<ScaleName, readonly (readonly [number, number, number, number])[]>> = {
  dorian: [[0, 6, 3, 0], [0, 3, 6, 0], [0, 2, 3, 6], [0, 4, 3, 0], [2, 6, 3, 0], [0, 1, 6, 3]],
  aeolian: [[0, 5, 2, 6], [0, 3, 5, 6], [5, 6, 0, 0], [0, 5, 3, 4], [3, 0, 5, 6], [0, 2, 6, 3]],
  phrygian: [[0, 1, 0, 6], [0, 1, 5, 6], [0, 5, 1, 0], [5, 6, 1, 0], [0, 3, 1, 0]],
  lydian: [[0, 1, 0, 4], [0, 1, 5, 1], [0, 4, 1, 0], [5, 1, 4, 0], [0, 2, 1, 0]],
  mixolydian: [[0, 6, 3, 0], [0, 3, 6, 0], [0, 4, 6, 3], [3, 0, 6, 0], [1, 3, 6, 0]],
  harmonic: [[0, 3, 4, 0], [0, 5, 3, 4], [5, 3, 4, 0], [0, 4, 5, 4], [3, 0, 4, 0]],
  dominant: [[0, 1, 0, 1], [0, 1, 3, 0], [3, 1, 0, 0], [0, 3, 1, 0], [0, 6, 1, 0]],
  hollow: [[0, 5, 0, 4], [0, 4, 5, 4], [5, 4, 0, 0], [0, 5, 4, 0]],
};

interface Kind {
  readonly scales: readonly ScaleName[];
  /** Seconds a beat takes. */
  readonly beat: number;
  /** Who may say the tune, who may answer it, what may glint over it, and who may keep the pulse. */
  readonly leads: readonly Player[];
  readonly replies: readonly Player[];
  readonly glints: readonly BodyName[];
  readonly pulses: readonly Player[];
  /** What turns quietly through the chords while nothing happens. */
  readonly movers: readonly Player[];
  readonly beds: readonly SectionName[];
  /** The drum that says where the beat is, and the one that fills. */
  readonly drums: readonly (readonly [DrumName, DrumName])[];
  /** Three beats to a bar's half where the ground rolls, four where it marches. */
  readonly rolls: boolean;
}
// prettier-ignore
const KINDS: Readonly<Record<Ground, Kind>> = {
  spore: { scales: ['dorian', 'mixolydian'], beat: 0.62, leads: ['breath', 'cello'], replies: ['harp', 'horn'],
    glints: ['bar', 'harp'], pulses: ['bar', 'bow'], movers: ['harp', 'bar'], beds: ['strings', 'choir'],
    drums: [['skin', 'tom'], ['tom', 'rim']], rolls: true },
  frost: { scales: ['aeolian', 'dorian'], beat: 0.7, leads: ['piano', 'strings'], replies: ['cello', 'breath'],
    glints: ['bell', 'glass'], pulses: ['bow', 'piano'], movers: ['piano', 'glass'], beds: ['choir', 'strings'],
    drums: [['kick', 'rim'], ['war', 'pin']], rolls: false },
  cinder: { scales: ['phrygian', 'harmonic'], beat: 0.58, leads: ['horn', 'cello'], replies: ['brass', 'bell'],
    glints: ['gong', 'bell'], pulses: ['bow', 'cello'], movers: ['bow', 'piano'], beds: ['strings', 'choir'],
    drums: [['war', 'tom'], ['war', 'skin']], rolls: false },
  ocean: { scales: ['lydian', 'mixolydian'], beat: 0.66, leads: ['horn', 'breath'], replies: ['cello', 'piano'],
    glints: ['harp', 'glass'], pulses: ['harp', 'piano'], movers: ['harp', 'piano'], beds: ['strings', 'choir'],
    drums: [['kick', 'skin'], ['tom', 'pin']], rolls: true },
  desert: { scales: ['dominant', 'phrygian'], beat: 0.6, leads: ['cello', 'breath'], replies: ['harp', 'horn'],
    glints: ['harp', 'bar'], pulses: ['harp', 'bow'], movers: ['harp', 'bar'], beds: ['strings', 'cello'],
    drums: [['skin', 'rim'], ['skin', 'pin']], rolls: false },
  crystal: { scales: ['hollow', 'lydian'], beat: 0.68, leads: ['glass', 'choir'], replies: ['strings', 'piano'],
    glints: ['glass', 'bell'], pulses: ['glass', 'bow'], movers: ['piano', 'glass'], beds: ['choir', 'strings'],
    drums: [['kick', 'pin'], ['tom', 'pin']], rolls: true },
  storm: { scales: ['harmonic', 'aeolian'], beat: 0.545, leads: ['horn', 'strings'], replies: ['cello', 'choir'],
    glints: ['bell', 'gong'], pulses: ['bow', 'bow'], movers: ['bow', 'piano'], beds: ['strings', 'choir'],
    drums: [['war', 'march'], ['war', 'tom']], rolls: false },
};

/** A tune's shape: the scale's steps it goes by, and how many beats each lasts. Two bars. */
export interface Tune {
  readonly steps: readonly number[];
  readonly beats: readonly number[];
}
/** The score's own notes, as the album has them, and other ways of saying them: every one leaps once and then walks. */
// prettier-ignore
const SHAPES: readonly (readonly number[])[] = [
  [0, 4, 3, 2, 1, 0], [0, 4, 3, 2, 4, 1], [0, 4, 5, 4, 2, 1], [4, 0, 1, 2, 1, 0], [0, 4, 3, 4, 2, 0],
  [2, 0, 4, 3, 2, 1], [0, 4, 6, 4, 3, 2], [4, 7, 6, 4, 3, 4], [0, 3, 2, 4, 3, 0], [0, 2, 4, 3, 1, 0],
];
// prettier-ignore
const EVEN: readonly (readonly number[])[] = [
  [1.5, 1.5, 1, 2, 1, 1], [2, 1, 1, 2, 1, 1], [3, 0.5, 0.5, 2, 1, 1], [1.5, 0.5, 2, 1.5, 0.5, 2],
  [2, 1.5, 0.5, 3, 0.5, 0.5], [1, 1, 2, 1.5, 0.5, 2], [2.5, 0.5, 1, 1, 1, 2],
];
/** The same where three lie over two: each bar is a long and a short of twelve eighths' lilt. */
// prettier-ignore
const LILTING: readonly (readonly number[])[] = [
  [4 / 3, 2 / 3, 2, 4 / 3, 2 / 3, 2], [2, 4 / 3, 2 / 3, 2, 4 / 3, 2 / 3], [4 / 3, 4 / 3, 4 / 3, 2, 4 / 3, 2 / 3],
  [8 / 3, 2 / 3, 2 / 3, 4 / 3, 2 / 3, 2],
];

export interface Theme {
  readonly ground: Ground;
  readonly seed: number;
  /** The note its scale starts on, near the D over middle C the album is in. */
  readonly tonic: number;
  readonly scale: ScaleName;
  readonly beat: number;
  /** How many equal parts it counts a beat in. */
  readonly grain: 3 | 4;
  readonly tune: Tune;
  /** The same notes turned round, for whoever answers. */
  readonly answer: Tune;
  readonly lead: Player;
  readonly reply: Player;
  readonly glint: BodyName;
  readonly pulse: Player;
  readonly mover: Player;
  readonly bed: SectionName;
  readonly drums: readonly [DrumName, DrumName];
  /** Which parts of a bar the pulse and the drums fall on, a mark for each: `X` leant on, `x` played, `.` not. */
  readonly run: string;
  readonly beatOf: string;
}

/** `count` blows spread as evenly as they go over `length` parts, begun `turn` parts in. */
export function spread(count: number, length: number, turn = 0): boolean[] {
  return Array.from({ length }, (_none, i) => (((i + turn) * count) % length) - count < 0);
}
function patternOf(chance: Chance, length: number, blows: readonly number[], grain: number): string {
  const blown = spread(pick(chance, blows), length, 0),
    turn = pick(chance, [0, 0, grain, length / 2]);
  return Array.from({ length }, (_none, i) => {
    const hit = i === 0 || blown[(i + turn) % length]!;
    return hit ? (i % (length / 2) === 0 || (chance() < 0.24 && i % grain !== 0) ? 'X' : 'x') : '.';
  }).join('');
}
/** The tune turned: it walks where the call leapt, and ends where it can go on from. */
function answerTo({ steps, beats }: Tune, chance: Chance): Tune {
  const last = steps.at(-1)!;
  const turned = steps.map((step, i) => (i ? last + (steps[0]! - step) + 4 : 4));
  const settled = turned.map((step) => Math.min(8, Math.max(-1, step)));
  settled[settled.length - 1] = pick(chance, [1, 4, 2]);
  // The two bars change places, so it is not the call's own rhythm again.
  return { steps: settled, beats: [...beats.slice(3), ...beats.slice(0, 3)] };
}

const other = <T>(chance: Chance, from: readonly T[], than: unknown): T => {
  const left = from.filter((each) => each !== than);
  return pick(chance, left.length ? left : from);
};
/** The music of the planet called `id`, whose ground is `ground`: the same each time it is asked for. */
export function themeOf(id: string, ground: Ground): Theme {
  const seed = seedOf(0x57a5, id),
    chance = chanceOf(seed);
  for (let i = 0; i < 5; i++) chance();
  const kind = KINDS[ground],
    grain = kind.rolls ? 3 : 4,
    bar = 4 * grain,
    lead = pick(chance, kind.leads),
    tune: Tune = { steps: pick(chance, SHAPES), beats: pick(chance, kind.rolls ? LILTING : EVEN) };
  return {
    ground,
    seed,
    // A to G sharp, so every tune stays where its instruments sing.
    tonic: 57 + Math.floor(chance() * 12),
    scale: pick(chance, kind.scales),
    beat: Math.round(kind.beat * (0.95 + 0.1 * chance()) * 1000) / 1000,
    grain,
    tune,
    answer: answerTo(tune, chance),
    lead,
    reply: other(chance, kind.replies, lead),
    glint: pick(chance, kind.glints),
    pulse: pick(chance, kind.pulses),
    bed: pick(chance, kind.beds),
    drums: pick(chance, kind.drums),
    run: patternOf(chance, bar, kind.rolls ? [7, 8, 9] : [7, 9, 10, 11], grain),
    beatOf: patternOf(chance, bar, kind.rolls ? [3, 4, 5] : [3, 5, 6, 7], grain),
    mover: pick(chance, kind.movers),
  };
}

/** The note `step` steps up the theme's scale from its tonic. */
export function noteAt({ tonic, scale }: Pick<Theme, 'tonic' | 'scale'>, step: number): number {
  const up = Math.floor(step / 7);
  return tonic + 12 * up + SCALES[scale][step - 7 * up]!;
}
