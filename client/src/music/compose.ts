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
  /** Semitones to the previous pitch in a connected line. */
  readonly fromPitch?: number;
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
// The first eight bars are how we recognise the ground. The tonic, pace, scale and tune still belong
// to the planet, and the following phrases take the mission's progressions. Each step is valid in both
// scales of that ground, including a true fifth over the bass.
const OPENING: Readonly<Record<Theme['ground'], readonly number[]>> = {
  spore: [0, 0, 3, 3, 6, 3, 0, 0],
  frost: [0, 0, 2, 2, 3, 3, 0, 0],
  cinder: [0, 0, 5, 5, 3, 5, 0, 0],
  ocean: [0, 0, 1, 1, 4, 1, 0, 0],
  desert: [0, 0, 1, 0, 3, 3, 1, 0],
  crystal: [0, 0, 5, 5, 4, 4, 5, 0],
  storm: [0, 0, 3, 5, 4, 5, 4, 0],
};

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
    roots = !index ? OPENING[theme.ground] : slow ? first.flatMap((root) => [root, root]) : [...first, ...second],
    colour = pick(chance, [6, 6, 1, 7]);
  const says = sayer(own, index);
  return {
    // Two-bar holds end as open triads, leaving the colour to the moving line.
    chords: roots.map((root, bar) => chordOn(theme, root, bar >= 6 ? 7 : colour)),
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
/** Four two-bar phrases. Negative lengths are breaths. The planet supplies the first call and the note
 *  it turns on. The family shapes the reply, the high point and the descent. */
type Word = readonly [step: number, length: number];
type Verse = readonly (readonly Word[])[];
// prettier-ignore
function verse(theme: Theme, { steps }: Tune, climbs: number): Verse {
  const [start, leap, turn] = steps as readonly [number, number, number, ...number[]],
    crest = 6 + climbs,
    echo = steps[3]!,
    low = steps[4]!,
    rest = 0;
  switch (theme.ground) {
    case 'spore':
      return [
        [[start, 2], [leap, 2/3], [turn, 4/3], [3, 2], [2, 4/3]],
        [[rest,-2/3], [4, 2], [echo, 2/3], [low, 2/3], [1, 3]],
        [[2, 4/3], [4, 2/3], [crest, 2], [7, 2], [5, 4/3]],
        [[4, 2], [2, 4/3], [1, 2/3], [0, 3]],
      ];
    case 'frost':
      return [
        [[start, 2.5], [leap, 1], [turn, 0.5], [2, 2.5]],
        [[rest,-1], [4, 1.5], [3, 0.5], [echo, 1], [0, 3]],
        [[4, 2.5], [crest, 1.5], [6, 2], [4, 1.5]],
        [[rest,-0.5], [2, 1], [4, 1.5], [1, 1], [0, 3.5]],
      ];
    case 'cinder':
      return [
        [[rest,-0.5], [start, 1], [leap, 2.5], [turn, 1], [4, 2]],
        [[3, 3], [low, 0.5], [0, 0.5], [echo, 2.5]],
        [[rest,-0.5], [4, 1], [crest, 2.5], [6, 1], [4, 2]],
        [[2, 3], [1, 1], [0, 3.5]],
      ];
    case 'ocean':
      return [
        [[start, 8/3], [leap, 2/3], [turn, 2/3], [2, 3]],
        [[echo, 4/3], [4, 2], [3, 2/3], [1, 8/3]],
        [[rest,-2/3], [4, 2], [crest, 4/3], [5, 8/3], [4, 2/3]],
        [[3, 4/3], [2, 2], [1, 2/3], [0, 3]],
      ];
    case 'desert':
      return [
        [[start, 3], [leap, 0.75], [turn, 0.25], [1, 1.5], [0, 1]],
        [[rest,-1], [echo, 1], [3, 2], [low, 0.5], [2, 2.5]],
        [[4, 3], [crest, 0.75], [5, 0.25], [4, 2.5]],
        [[rest,-1], [3, 1], [1, 2], [0, 3]],
      ];
    case 'crystal':
      return [
        [[rest,-2/3], [start, 4/3], [leap, 2], [turn, 2/3], [2, 2]],
        [[4, 2], [echo, 2], [low, 8/3]],
        [[rest,-2/3], [4, 4/3], [crest, 2], [5, 2/3], [4, 2]],
        [[2, 2], [1, 2], [0, 3]],
      ];
    case 'storm':
      return [
        [[start, 1.5], [leap, 2.5], [turn, 1.5], [4, 0.5], [2, 1.5]],
        [[rest,-0.5], [3, 1.5], [4, 1.5], [low, 0.5], [echo, 2]],
        [[4, 1.5], [crest, 2.5], [5, 1.5], [4, 0.5], [3, 1]],
        [[4, 1.5], [2, 2], [1, 0.5], [0, 3]],
      ];
  }
}

/** Keep passing notes short. A held note follows the chord, tied to the next where the harmony permits. */
export function sentence(theme: Theme, { chords, tune, climbs }: Pick<Phrase, 'chords' | 'tune' | 'climbs'>): Line {
  const line: { at: number; beats: number; step: number }[] = [];
  for (const [index, words] of verse(theme, tune, climbs).entries()) {
    let beat = 8 * index;
    for (const [degree, length] of words) {
      const start = beat;
      beat += Math.abs(length);
      if (length < 0) continue;
      // Break a held note at a change of harmony only if it no longer fits. A tied common tone is
      // more convincing than a second attack, especially at the top of the call.
      let onset = start;
      while (onset < beat - 1e-6) {
        const bar = Math.floor((onset + 1e-6) / 4),
          chord = chords[bar]!,
          end = Math.min(beat, 4 * bar + 4),
          rubs = chord.notes.some((each) => [1, 11].includes(apart(theme, each, degree))),
          last = line.at(-1),
          step =
            onset > start && last && inChord(chord, last.step)
              ? last.step
              : length > 1 || (length > 0.6 && rubs)
                ? onto(chord, degree)
                : degree;
        if (last && last.step === step && Math.abs(last.at + last.beats - onset) < 1e-5 && end - last.at < 5)
          last.beats = end - last.at;
        else line.push({ at: onset, beats: end - onset, step });
        onset = end;
      }
    }
  }
  return line;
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

/** Keep the answer under the tune even after the players take their octaves. Find one octave for a whole line,
 *  including the turn where the tune changes hands. A cello may need the basses beneath it, a flute the strings. */
export function duet(
  theme: Theme,
  line: Line,
  answer: Line,
  first: Player,
  second: Player,
  others: readonly Player[],
): { firstMove: number; secondMove: number; player: Player; answerMove: number } {
  const pitches = (notes: Line) => notes.map(({ step }) => noteAt(theme, step)),
    opening = pitches(line.filter(({ at }) => at < 16)),
    ending = pitches(line.filter(({ at }) => at >= 16)),
    lower = pitches(answer);
  // A player favours the middle of their reach. Going far outside it costs more than giving another the line.
  const cost = (player: Player, notes: number[], move: number) => {
    const [low, high] = REACH[player],
      middle = (low + high) / 2;
    let sum = 0;
    for (const pitch of notes) {
      const note = pitch + move;
      sum += 0.08 * (note - middle) ** 2 + 2 * Math.max(0, low - note, note - high) ** 2;
    }
    return sum / notes.length;
  };
  let best = Infinity,
    pair = { firstMove: 0, secondMove: 0, player: others[0]!, answerMove: 0 };
  for (const firstMove of [-24, -12, 0, 12])
    for (const secondMove of first === second ? [firstMove] : [-24, -12, 0, 12]) {
      const lead = cost(first, opening, firstMove) + cost(second, ending, secondMove);
      if (lead >= best) continue;
      // The two lines are already separated in scale steps. Keep that interval or widen it by an octave.
      const together = Math.min(firstMove, secondMove);
      for (const answerMove of [together, together - 12])
        for (const [index, player] of others.entries()) {
          const gap = (firstMove + secondMove - 2 * answerMove) / 12,
            total = lead + cost(player, lower, answerMove) + 1.6 * index + 1.5 * gap;
          if (total < best) {
            best = total;
            pair = { firstMove, secondMove, player, answerMove };
          }
        }
    }
  return pair;
}

/** Four voices for each chord. Choose the whole voicing together. Placing the third voice too high used to leave
 *  the fourth with no pitch, including when another instrument was meant to play that note. */
export function voiced(theme: Theme, chords: readonly Chord[], low: number, high: number): number[][] {
  let last = [low + 3, low + 10, low + 15, low + 20];
  return chords.map((chord) => {
    const open: number[] = [];
    for (let step = chord.root - 14; step < chord.root + 21; step++) {
      const note = noteAt(theme, step);
      if (note >= low && note <= high && chord.notes.some((each) => (step - each) % 7 === 0)) open.push(note);
    }
    const colours = new Set(open.map((note) => note % 12)).size,
      held: number[] = [];
    let best = Infinity,
      chosen: number[] = [];
    const tryNext = (start: number, cost: number, distinct: number) => {
      if (cost >= best || distinct + 4 - held.length < colours) return;
      if (held.length === 4) {
        best = cost;
        chosen = held.slice();
        return;
      }
      const below = held.at(-1) ?? -Infinity;
      for (let i = start; i <= open.length - (4 - held.length); i++) {
        const note = open[i]!;
        if (note - below < (below < 55 ? 5 : 2)) continue;
        const fresh = !held.some((each) => (each - note) % 12 === 0),
          move = note - last[held.length]!;
        held.push(note);
        tryNext(i + 1, cost + move * move, distinct + Number(fresh));
        held.pop();
      }
    };
    tryNext(0, 0, 0);
    if (!chosen.length) throw new Error('No room for four voices in the chord');
    last = chosen;
    return chosen;
  });
}
