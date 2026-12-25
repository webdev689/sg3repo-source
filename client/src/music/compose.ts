// The planet's music written down, eight bars at a time and never the same eight twice: which chords, who says the tune
// and how, and what every player does under it. It comes in layers that all fit one another, so the game can bring the
// pulse and the drums in under the same tune the moment something happens, and take them out again
// (`page/planetScore.ts`). `render.ts` plays what is written here.
import { chanceOf, pick, type Chance, seedOf } from './sound.ts';
import type { SectionName } from './sections.ts';
import { type StruckName } from './struck.ts';
import { MOVES, noteAt, type Player, spread, type Theme, type Tune } from './theme.ts';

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
const PARTS = 2;
export const partBeats = 4 * BARS;

/** The chord on the step `root`, as steps of the scale: its three notes, and the one that colours it. */
interface Chord {
  readonly root: number;
  readonly notes: readonly number[];
}
const triad = (root: number) => [root, root + 2, root + 4];
/** The chord on `root`, coloured by the note `colour` steps up where that lies easy against the rest of it: a half step
 *  over or under one of them grates, but for a bright chord's own seventh. */
function chordOn(theme: Theme, root: number, colour: number): Chord {
  const [first, third] = [noteAt(theme, root), noteAt(theme, root + 2)],
    added = noteAt(theme, root + colour),
    grates = triad(root).some((step) => {
      const apart = (((added - noteAt(theme, step)) % 12) + 12) % 12;
      return apart === 1 || (apart === 11 && !(step === root && third - first === 4));
    });
  return { root, notes: [...triad(root), grates ? root + 7 : root + colour] };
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

const chanceFor = (theme: Theme, index: number, name: string): Chance => {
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
  breath: [65, 86], piano: [50, 84], bell: [62, 84], glass: [67, 91], bar: [55, 81], harp: [52, 81], gong: [38, 57],
};
/** `note` moved by octaves until `player` can sing it, and its whole phrase with it: `middle` is the phrase's. */
function placed(player: Player, middle: number): number {
  const [low, high] = REACH[player],
    want = (low + high) / 2;
  return 12 * Math.round((want - middle) / 12);
}
const kept = (player: Player, note: number): number => {
  const [low, high] = REACH[player];
  let start = note;
  while (start < low) start += 12;
  while (start > high) start -= 12;
  return start;
};

/** A line of a tune: each note's beat, length and step. */
type Line = readonly { readonly at: number; readonly beats: number; readonly step: number }[];
/** Eight bars of tune as a sentence is made: said, said again a little higher, pressed on in pieces, and closed. */
export function sentence({ chords, tune, climbs }: Pick<Phrase, 'chords' | 'tune' | 'climbs'>): Line {
  const line: { at: number; beats: number; step: number }[] = [];
  const say = (from: number, steps: readonly number[], beats: readonly number[], up: number) => {
    let beat = from;
    for (const [i, step] of steps.entries()) {
      const lasts = beats[i]!,
        chord = chords[Math.min(chords.length - 1, Math.floor(beat / 4 + 1e-6))]!,
        // What is leant on, or held, belongs to the chord; what passes by only to the scale.
        leant = Math.abs(beat % 2) < 1e-6 || lasts >= 1.5,
        made = step + up;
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

type Write = (note: Partial<Note> & Pick<Note, 'player' | 'at' | 'beats' | 'level'>) => void;
/** The marks of `pattern` that are played, each with the beat of the bar it falls on. */
const marks = (pattern: string, grain: number) =>
  [...pattern].flatMap((mark, i) => (mark === '.' ? [] : [{ at: i / grain, leant: mark === 'X', index: i }]));

function bed(write: Write, theme: Theme, phrase: Phrase, chance: Chance): void {
  const voices = voiced(theme, phrase.chords, 50, 76),
    high = phrase.says === 'nobody';
  for (let bar = 0; bar < phrase.chords.length; bar++) {
    const chord = phrase.chords[bar]!,
      holds = (other: number) => phrase.chords[other]?.root === chord.root;
    // A chord that stays is held, for two bars at most: then it is breathed again.
    let since = 0;
    while (holds(bar - since - 1)) since++;
    if (since % 2) continue;
    const beats = holds(bar + 1) ? 8 : 4,
      root = kept('sub', noteAt(theme, chord.root));
    write({ player: 'sub', at: 4 * bar, beats: beats - 0.1, note: root, level: 0.3 });
    for (const [voice, note] of voices[bar]!.entries()) {
      const pan = [0.22, -0.26, 0.12, -0.34][voice]!;
      write({
        player: theme.bed,
        at: 4 * bar + 0.06 * voice,
        beats,
        note,
        level: 0.11 - 0.01 * voice,
        pan,
        swell: 1.1,
      });
    }
    // Another section lends its breath to the middle of it, now and then.
    if (chance() < (high ? 0.8 : 0.45)) {
      const lends = theme.bed === 'choir' ? 'strings' : 'choir';
      write({
        player: lends,
        at: 4 * bar + 0.5,
        beats: beats - 0.8,
        note: voices[bar]!.at(-1)!,
        level: 0.055,
        pan: 0.2,
      });
    }
    if (chance() < 0.3) write({ player: 'air', at: 4 * bar, beats: beats + 1, level: 0.024, pan: chance() - 0.5 });
  }
}

function tuneOf(write: Write, theme: Theme, phrase: Phrase, chance: Chance): void {
  const line = sentence(phrase);
  const sing = (player: Player, notes: Line, level: number, pan: number) => {
    if (!notes.length) return;
    const pitches = notes.map(({ step }) => noteAt(theme, step)),
      move = placed(player, pitches.reduce((sum, note) => sum + note, 0) / pitches.length);
    for (const [i, { at, beats }] of notes.entries())
      write({
        player,
        at,
        beats: beats * 0.96,
        note: pitches[i]! + move,
        level: level * (at % 4 ? 0.94 : 1.05),
        pan,
        swell: 0.5,
      });
  };
  const { says } = phrase;
  if (says === 'lead' || says === 'both')
    sing(theme.lead, says === 'both' ? line.filter(({ at }) => at < 16) : line, 0.27, -0.14);
  if (says === 'reply') sing(theme.reply, line, 0.25, 0.2);
  if (says === 'both')
    sing(
      theme.reply,
      line.filter(({ at }) => at >= 16),
      0.25,
      0.2,
    );
  if (!phrase.glints) return;
  // A few high notes of the chord, off the beat, never in every bar.
  for (let bar = 0; bar < 8; bar++) {
    if (chance() < 0.4) continue;
    const { notes } = phrase.chords[bar]!,
      from = Math.floor(chance() * 3);
    for (const [k, part] of [1.5, 2, 3.5].entries()) {
      if (chance() < 0.35) continue;
      const step = notes[(from + k) % notes.length]!,
        start = theme.grain === 3 ? Math.round(part * 3) / 3 : part;
      write({
        player: theme.glint,
        at: 4 * bar + start,
        beats: 2.5,
        note: kept(theme.glint, noteAt(theme, step + 7)),
        level: 0.085 - 0.012 * k,
        pan: 0.42 - 0.3 * k,
      });
    }
  }
}

function pulseOf(write: Write, theme: Theme, phrase: Phrase, chance: Chance): void {
  const { grain, pulse, drums } = theme,
    run = marks(theme.run, grain),
    beats = marks(theme.beatOf, grain),
    // How the run turns through the chord: up, down, or rocking.
    turns = pick(chance, [
      [0, 1, 2, 1],
      [0, 2, 1, 2],
      [2, 1, 0, 1],
      [0, 0, 1, 2],
    ] as const);
  for (let bar = 0; bar < 8; bar++) {
    const { root, notes } = phrase.chords[bar]!;
    for (const [k, { at, leant }] of run.entries()) {
      const step = k === 0 ? root : notes[turns[k % 4]!]!;
      const note = kept(pulse, noteAt(theme, step) - 12);
      const level = (leant ? 0.19 : 0.115) * (0.92 + 0.16 * chance());
      write({
        player: pulse,
        at: 4 * bar + at,
        beats: leant ? 0.42 : 0.3,
        note,
        level,
        pan: k % 2 ? 0.3 : -0.3,
        swell: 0,
      });
    }
    for (const { at, leant, index } of beats)
      if (leant || index % grain === 0)
        write({ player: drums[0], at: 4 * bar + at, beats: 1, level: leant ? 0.24 : 0.14, pan: -0.08 });
    write({ player: 'kick', at: 4 * bar, beats: 1, level: 0.2 });
    write({ player: 'kick', at: 4 * bar + 2 / grain, beats: 1, level: 0.1 });
    if (bar % 2) write({ player: drums[1], at: 4 * bar + 3 + (grain - 1) / grain, beats: 1, level: 0.12, pan: 0.34 });
  }
}

/** Who carries the tune over a fight, and who the drums are. */
function fightOf(write: Write, theme: Theme, phrase: Phrase, chance: Chance): void {
  const { grain, drums } = theme,
    bar16 = 4 * grain,
    beats = marks(theme.beatOf, grain),
    fills = spread(pick(chance, [5, 7]), bar16, 2),
    voices = voiced(theme, phrase.chords, 62, 86);
  for (let bar = 0; bar < 8; bar++) {
    const { root, notes } = phrase.chords[bar]!,
      start = 4 * bar,
      turn = bar % 4 === 3;
    // The great drum on the planet's own beat, and the other between its blows.
    for (const { at: hit, leant } of beats)
      write({ player: 'war', at: start + hit, beats: 1, level: leant ? 0.42 : 0.27, pan: -0.06 });
    for (let i = 0; i < bar16; i++)
      if (fills[(i + bar) % bar16] && !beats.some(({ index }) => index === i))
        write({
          player: drums[1] === 'pin' ? 'tom' : drums[1],
          at: start + i / grain,
          beats: 1,
          level: 0.13,
          pan: i % 2 ? 0.3 : -0.3,
        });
    for (const hit of [1, 3]) write({ player: 'march', at: start + hit, beats: 1, level: 0.16, pan: 0.18 });
    for (let i = 0; i < 4 * (grain === 3 ? 3 : 2); i++)
      write({ player: 'pin', at: start + i / (grain === 3 ? 3 : 2), beats: 1, level: i % 2 ? 0.03 : 0.05, pan: -0.24 });
    if (turn)
      for (let i = 0; i < grain; i++)
        write({ player: 'tom', at: start + 3 + i / grain, beats: 1, level: 0.16 + 0.05 * i, pan: 0.4 - 0.25 * i });
    // Low brass on the beat's leanings, a fifth and an octave under the tune.
    for (const { at: hit, leant } of beats.filter(({ leant }, k) => leant || k % 2 === 0)) {
      const step = leant ? root : notes[2]! - 7;
      write({
        player: 'brass',
        at: start + hit,
        beats: leant ? 0.7 : 0.4,
        note: kept('brass', noteAt(theme, step) - 12),
        level: leant ? 0.21 : 0.14,
        pan: 0.1,
        swell: 0.2,
      });
    }
    // The strings hold the top of the chord, and beat it.
    const top = voices[bar]!.at(-1)!;
    for (let k = 0; k < 4; k++)
      write({
        player: 'strings',
        at: start + k,
        beats: 0.94,
        note: top,
        level: k ? 0.1 : 0.135,
        pan: -0.3,
        swell: 0.7,
      });
  }
  // The horns say the tune at half its pace, over all of it.
  const { tune, chords } = phrase;
  let beat = 0;
  const line: { at: number; beats: number; step: number }[] = [];
  for (const [i, step] of tune.steps.entries()) {
    const lasts = 2 * tune.beats[i]!;
    line.push({ at: beat, beats: lasts, step: onto(chords[Math.min(7, Math.floor(beat / 4 + 1e-6))]!, step) });
    line.push({
      at: beat + 16,
      beats: lasts,
      step: onto(chords[Math.min(7, 4 + Math.floor(beat / 4 + 1e-6))]!, step + phrase.climbs),
    });
    beat += lasts;
  }
  const pitches = line.map(({ step }) => noteAt(theme, step)),
    move = placed('horn', pitches.reduce((sum, note) => sum + note, 0) / pitches.length);
  for (const [i, { at, beats }] of line.entries())
    write({
      player: 'horn',
      at,
      beats: beats * 0.93,
      note: kept('horn', pitches[i]! + move),
      level: 0.27,
      pan: 0.14,
      swell: 0.6,
    });
  write({ player: 'crash', at: 0, beats: 5, level: 0.055, pan: -0.2 });
  write({ player: 'impact', at: 0, beats: 1, level: 0.36 });
  write({ player: 'roll', at: 14, beats: 2, level: 0.05, pan: -0.2 });
  write({ player: 'wash', at: 27, beats: 5, level: 0.05, pan: 0.28 });
}

/** The way out: a bell to each bar, voices that climb, and drums twice as fast. */
function lastOf(write: Write, theme: Theme, phrase: Phrase): void {
  const { grain } = theme,
    voices = voiced(theme, phrase.chords, 64, 88);
  for (let bar = 0; bar < 8; bar++) {
    const { root } = phrase.chords[bar]!,
      start = 4 * bar;
    write({ player: 'bell', at: start, beats: 4, note: kept('bell', noteAt(theme, root)), level: 0.17, pan: 0.25 });
    for (const [k, note] of voices[bar]!.slice(-2).entries())
      write({
        player: 'choir',
        at: start + 0.04 * k,
        beats: 3.9,
        note,
        level: 0.15,
        pan: k ? -0.25 : 0.25,
        swell: 0.9,
      });
    for (let i = 0; i < 4 * grain; i++) {
      const step = bar % 2 ? root + [0, 2, 4, 7][i % 4]! : root + [0, 4, 2, 4][i % 4]!;
      write({
        player: 'bow',
        at: start + i / grain,
        beats: 0.24,
        note: kept('bow', noteAt(theme, step)),
        level: i % grain ? 0.1 : 0.17,
        pan: i % 2 ? 0.34 : -0.34,
      });
      write({ player: 'pin', at: start + i / grain, beats: 1, level: i % grain ? 0.03 : 0.055, pan: 0.3 });
    }
    write({ player: 'kick', at: start, beats: 1, level: 0.3 });
    write({ player: 'kick', at: start + 2, beats: 1, level: 0.24 });
    if (bar % 4 === 3) write({ player: 'roll', at: start + 2, beats: 2, level: 0.06, pan: 0.2 });
  }
}

/** Every note of the part `index` of a mission's music, `last` with the layer only the way out needs. */
export function part(theme: Theme, seed: number, index: number, last = false): Note[] {
  const number = Math.floor(index / PARTS),
    phrase = phraseOf(theme, seed, number),
    from = (index % PARTS) * partBeats,
    notes: Note[] = [];
  for (const layer of LAYERS) {
    if (layer === 'last' && !last) continue;
    const chance = chanceFor({ ...theme, seed: (theme.seed ^ seed) >>> 0 }, number, layer);
    const write: Write = (note) => {
      if (note.at < from - 1e-6 || note.at >= from + partBeats - 1e-6) return;
      notes.push({ layer, note: 0, pan: 0, swell: 0.2, ...note, at: note.at - from });
    };
    if (layer === 'bed') bed(write, theme, phrase, chance);
    else if (layer === 'tune') tuneOf(write, theme, phrase, chance);
    else if (layer === 'pulse') pulseOf(write, theme, phrase, chance);
    else if (layer === 'fight') fightOf(write, theme, phrase, chance);
    else lastOf(write, theme, phrase);
  }
  return notes;
}
