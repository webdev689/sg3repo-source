// What a planet's music says, eight bars at a time and never the same eight twice: which chords, who says the tune and
// how, and what goes under it. `arrange.ts` gives it to the players.
import { chanceOf, pick, type Chance, seedOf } from './sound.ts';
import type { SectionName } from './sections.ts';
import type { StruckName } from './struck.ts';
import { MOVES, noteAt, type Player, type Theme, type Tune } from './theme.ts';

/** The layers, quietest first: what is always there, the tune, the pulse of a place that is held, the fight, and what
 *  is added while the way out is waited for. */
export const LAYERS = ['bed', 'tune', 'pulse', 'fight', 'last'] as const;
export type Layer = (typeof LAYERS)[number];

/** One note or blow. */
export interface Note {
  readonly layer: Layer;
  readonly player: SectionName | StruckName;
  /** The beat it falls on, from the part's first, and the beats it is held. */
  readonly at: number;
  readonly beats: number;
  /** Its pitch as a key's number, where the player has pitches. */
  readonly note: number;
  readonly level: number;
  readonly pan: number;
  /** How much it grows as it is held. */
  readonly swell: number;
}

/** Bars in a part, which is what is played at a time, and parts in a phrase. */
export const BARS = 4;
export const PARTS = 2;
export const partBeats = 4 * BARS;

/** The chord on the step `root`, as steps of the scale: its three notes, and the one that colours it. */
export interface Chord {
  readonly root: number;
  readonly notes: readonly number[];
}
const triad = (root: number) => [root, root + 2, root + 4];
/** Half steps from `low` up to `high`, whatever octave each is in. */
const apart = (theme: Theme, low: number, high: number) =>
  (((noteAt(theme, high) - noteAt(theme, low)) % 12) + 12) % 12;
/** The chord on `root`, coloured by the note `colour` steps up, or by its second, where that lies easy against the rest
 *  of it: a half step over or under one of them grates, with so many players holding them. */
function chordOn(theme: Theme, root: number, colour: number): Chord {
  const easy = [colour, 1, 7].find((up) =>
    triad(root).every((step) => ![1, 11].includes(apart(theme, step, root + up))),
  )!;
  return { root, notes: [...triad(root), root + easy] };
}
const inChord = ({ notes }: Chord, step: number) => notes.slice(0, 3).some((each) => (step - each) % 7 === 0);
/** The chord's note nearest to `step`, under it where two are as near. */
export function onto(chord: Chord, step: number): number {
  for (const apart of [0, -1, 1, -2, 2]) if (inChord(chord, step + apart)) return step + apart;
  return step;
}

/** What eight bars are made of. */
export interface Phrase {
  /** Each bar's chord. */
  readonly chords: readonly Chord[];
  /** Who has the tune: whoever leads, whoever answers, both in turn, or nobody. */
  readonly says: 'lead' | 'reply' | 'both' | 'nobody';
  readonly tune: Tune;
  /** How many steps higher the tune is said again. */
  readonly climbs: number;
  readonly glints: boolean;
}

export const chanceFor = (theme: Theme, index: number, name: string): Chance => {
  const chance = chanceOf(seedOf(theme.seed + 7919 * index, name));
  for (let i = 0; i < 4; i++) chance();
  return chance;
};
/** Says who has the tune in each phrase, so that no one has it three times running and there is room between. */
function sayer(theme: Theme, index: number): Phrase['says'] {
  if (index === 0) return 'lead';
  const order = ['nobody', 'reply', 'lead', 'both', 'nobody', 'lead', 'reply', 'both'] as const;
  const turn = chanceFor(theme, Math.floor((index - 1) / order.length), 'order')();
  return order[(index - 1 + Math.floor(turn * 3) * 2) % order.length]!;
}
/** The phrase `index` of a mission's music, `seed` telling one mission on the planet from another. */
export function phraseOf(theme: Theme, seed: number, index: number): Phrase {
  const own = { ...theme, seed: (theme.seed ^ seed) >>> 0 },
    chance = chanceFor(own, index, 'phrase'),
    moves = MOVES[theme.scale],
    // Each phrase takes chords the one before it did not.
    // The first sets out from home.
    from = moves.findIndex(([root]) => !root) + Math.floor(chanceFor(own, 0, 'moves')() * 2),
    first = moves[(from + index) % moves.length]!,
    second = moves[(from + index + 1 + Math.floor(chance() * (moves.length - 2))) % moves.length]!,
    // Some hold each chord for two bars, which breathes; some move every bar.
    slow = index % 3 !== 1,
    roots = slow ? first.flatMap((root) => [root, root]) : [...first, ...second],
    colour = pick(chance, [6, 6, 1, 7]);
  const says = sayer(own, index);
  return {
    chords: roots.map((root) => chordOn(theme, root, colour)),
    says,
    tune: says === 'reply' ? theme.answer : theme.tune,
    climbs: pick(chance, [1, 1, 2, -1]),
    glints: says === 'nobody' || chance() < 0.45,
  };
}

/** Where each player sings best: the lowest and the highest note. */
// prettier-ignore
const REACH: Readonly<Record<Player, readonly [number, number]>> = {
  strings: [60, 82], horn: [50, 69], choir: [57, 77], brass: [41, 62], bow: [48, 74], sub: [26, 40], cello: [43, 65],
  breath: [65, 86], piano: [50, 84], bell: [62, 84], glass: [67, 91], bar: [55, 81], harp: [52, 81], gong: [38, 57], bass: [36, 47],
};
/** `note` moved by octaves until `player` can sing it, and its whole phrase with it: `middle` is the phrase's. */
export function placed(player: Player, middle: number): number {
  const [low, high] = REACH[player],
    want = (low + high) / 2;
  return 12 * Math.round((want - middle) / 12);
}
export const kept = (player: Player, note: number): number => {
  const [low, high] = REACH[player];
  let start = note;
  while (start < low) start += 12;
  while (start > high) start -= 12;
  return start;
};

/** A line of a tune: each note's beat, length and step. */
export type Line = readonly { readonly at: number; readonly beats: number; readonly step: number }[];
/** Eight bars of tune as a sentence is made: said, said again a little higher, pressed on in pieces, and closed. */
export function sentence(theme: Theme, { chords, tune, climbs }: Pick<Phrase, 'chords' | 'tune' | 'climbs'>): Line {
  const line: { at: number; beats: number; step: number }[] = [];
  const say = (from: number, steps: readonly number[], beats: readonly number[], up: number) => {
    let beat = from;
    for (const [i, step] of steps.entries()) {
      const lasts = beats[i]!,
        // A note held over a bar line belongs to the bar that hears most of it.
        chord = chords[Math.min(chords.length - 1, Math.floor((beat + lasts / 2) / 4 + 1e-6))]!,
        made = step + up,
        // What is leant on, or held, belongs to the chord; what passes by only to the scale, if it is gone soon or
        // does not rub against the chord from a half step over it.
        rubs = lasts >= 1 && triad(chord.root).some((each) => apart(theme, each, made) === 1),
        leant = Math.abs(beat % 2) < 1e-6 || lasts >= 1.5 || rubs;
      line.push({ at: beat, beats: lasts, step: leant ? onto(chord, made) : made });
      beat += lasts;
    }
  };
  const [opening, rhythm] = [tune.steps.slice(0, 3), tune.beats.slice(0, 3)];
  say(0, tune.steps, tune.beats, 0);
  say(8, tune.steps, tune.beats, climbs);
  say(16, opening, rhythm, climbs + 1);
  say(20, opening, rhythm, climbs + 2);
  say(24, [tune.steps[1]!, tune.steps[2]!, 1], [2, 1, 1], 0);
  // It closes on the chord it has come to, and leaves the rest of the bar open.
  const home = onto(chords[7]!, 0);
  line.push({ at: 28, beats: 3, step: home });
  // A leap is a seventh at the most, and what is said again within a bar is held instead.
  const sung: { at: number; beats: number; step: number }[] = [];
  for (const note of line) {
    const before = sung.at(-1),
      leap = before ? note.step - before.step : 0,
      step = Math.abs(leap) > 6 ? note.step - 7 * Math.sign(leap) : note.step;
    if (before?.step === step && note.at % 4 > 1e-6) before.beats += note.beats;
    else sung.push({ ...note, step });
  }
  return sung;
}

/** A second voice for the tune `line`: it holds notes of the chord under it, moves as little as it can, and walks where
 *  two of its notes leave a step between them. It waits a bar for the tune to begin. */
export function under({ chords }: Pick<Phrase, 'chords'>, line: Line): Line {
  const held: { at: number; beats: number; step: number }[] = [];
  for (let half = 2; half < 15; half++) {
    const from = 2 * half,
      chord = chords[Math.floor(half / 2)]!,
      heard = line.filter((note) => note.at < from + 2 && note.at + note.beats > from),
      last = held.at(-1)?.step,
      top = heard.length ? Math.min(...heard.map(({ step }) => step)) : (last ?? 5) + 4;
    let [best, least] = [top - 4, Infinity];
    for (let step = top - 9; step <= top - 2; step++) {
      const cost = Math.abs(step - (last ?? top - 4)) + (step === last ? 1.5 : 0);
      if (inChord(chord, step) && cost < least) [best, least] = [step, cost];
    }
    held.push({ at: from, beats: half === 14 ? 3 : 2, step: best });
  }
  return held.flatMap((note, i) => {
    const next = held[i + 1];
    if (!next || Math.abs(next.step - note.step) !== 2) return [note];
    return [
      { ...note, beats: 4 / 3 },
      { at: note.at + 4 / 3, beats: 2 / 3, step: (note.step + next.step) / 2 },
    ];
  });
}

/** Four voices for each chord, each moving as little as it can from the chord before. */
export function voiced(theme: Theme, chords: readonly Chord[], low: number, high: number): number[][] {
  let last: number[] = [];
  return chords.map((chord) => {
    const open: number[] = [];
    for (let step = chord.root - 14; step < chord.root + 21; step++) {
      const note = noteAt(theme, step);
      if (note >= low && note <= high && chord.notes.some((each) => (step - each) % 7 === 0)) open.push(note);
    }
    const want = last.length ? last : [low + 3, low + 10, low + 15, low + 20],
      made: number[] = [];
    for (const [voice, was] of want.entries()) {
      const under = made.at(-1) ?? -Infinity,
        // Low notes stand a fourth apart at least, or they growl.
        gap = under < 55 ? 5 : 2,
        fits = open.filter((note) => note >= under + gap);
      if (!fits.length) continue;
      // The first voice of all may take any note; those above it look for one the chord still lacks.
      const lacks = (note: number) => (made.some((each) => (each - note) % 12 === 0) ? 3.5 : 0);
      made.push(
        fits.reduce((best, note) => {
          const cost = (each: number) => Math.abs(each - was) + lacks(each) + (voice === 0 ? 0 : 0.01 * each);
          return cost(note) < cost(best) ? note : best;
        }),
      );
    }
    last = made.length === want.length ? made : last.length ? last : made;
    return made;
  });
}
