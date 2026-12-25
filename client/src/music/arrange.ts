// The planet's music given to its players: what each does under the tune and round it, as the soundtrack's own pieces
// are arranged. It comes in layers that all fit one another, so the game can bring the pulse and the drums in under the
// same tune the moment something happens, and take them out again (`page/planetScore.ts`). `render.ts` plays it.
import {
  type Chord,
  chanceFor,
  kept,
  LAYERS,
  type Line,
  type Note,
  onto,
  PARTS,
  partBeats,
  type Phrase,
  phraseOf,
  placed,
  sentence,
  under,
  voiced,
} from './compose.ts';
import { type Chance, pick } from './sound.ts';
import { isBody } from './struck.ts';
import { noteAt, type Player, spread, type Theme } from './theme.ts';

type Write = (note: Partial<Note> & Pick<Note, 'player' | 'at' | 'beats' | 'level'>) => void;
/** The marks of `pattern` that are played, each with the beat of the bar it falls on. */
const marks = (pattern: string, grain: number) =>
  [...pattern].flatMap((mark, i) => (mark === '.' ? [] : [{ at: i / grain, leant: mark === 'X', index: i }]));

/** How far each bar of a phrase stands up: it grows to the sixth and lets go. */
const ARC = [0.74, 0.8, 0.88, 0.94, 1, 1.08, 1.04, 0.86] as const;
/** How many beats the chord of `bar` is held from there: two bars where it stays, 0 where it was held already. */
function lasting(chords: readonly Chord[], bar: number): 0 | 4 | 8 {
  const same = (other: number) => chords[other]?.root === chords[bar]!.root;
  let since = 0;
  while (same(bar - since - 1)) since++;
  if (since % 2) return 0;
  return same(bar + 1) ? 8 : 4;
}
/** The chord's four notes a turning figure goes through, from its bass up. */
const turning = (theme: Theme, { root }: Chord, voices: readonly number[]) => [
  kept('bass', noteAt(theme, root)) + 12,
  kept('bow', noteAt(theme, root + 4) - 12),
  voices[1]!,
  voices[2] ?? voices[1]!,
];
/** Notes that turn through a chord: a letter of `turn` for each of its four every `step` beats, a capital leant on. */
function drive(
  write: Write,
  player: Player,
  start: number,
  notes: readonly number[],
  turn: string,
  step: number,
  level: number,
): void {
  for (const [k, letter] of [...turn].entries()) {
    if (letter === '.') continue;
    const leant = letter < 'a',
      voice = 'abcd'.indexOf(letter.toLowerCase());
    write({
      player,
      at: start + k * step,
      // What is plucked or struck rings on, but not over the next chord; what is bowed is let go before the next.
      beats:
        player === 'piano' || isBody(player)
          ? Math.min(1.4, 4.2 - k * step)
          : (leant ? 0.82 : 0.56) * Math.min(step, 0.5),
      note: kept(player, notes[voice]!),
      level: level * (leant ? 1 : 0.62),
      pan: voice % 2 ? 0.34 : -0.34,
      swell: 0,
    });
  }
}
/** The turns a bar of a figure may take, two that answer each other, where three lie over a beat and where two do. */
const QUIET: Readonly<Record<Theme['grain'], readonly (readonly [string, string])[]>> = {
  3: [
    ['A..b..c..b..', 'A..c..d..b..'],
    ['A.b..c..d.b.', 'A.c..d..c.b.'],
    ['A..bc.d..cb.', 'A..cd.b..dc.'],
  ],
  4: [
    ['A.b.c.b.', 'A.c.d.b.'],
    ['A.bc.b.d', 'A.cd.c.b'],
    ['A..b.cd.', 'A..c.db.'],
  ],
};
const DRIVEN: Readonly<Record<Theme['grain'], readonly [string, string]>> = {
  3: ['AbcAbcAbcDcb', 'AbaCbaAbaDcb'],
  4: ['AabaCabaBabaCaba', 'AabaCabaDcbaCaba'],
};
const NEARING = { 3: 'A.ab.ac.ab.d', 4: 'A.a.b.a.c.a.b.d.' } as const;

/** The quiet's floor: five notes of the chord held, a figure that turns through them, and breath over the top. */
function bed(write: Write, theme: Theme, phrase: Phrase, chance: Chance): void {
  const voices = voiced(theme, phrase.chords, 50, 76),
    alone = phrase.says === 'nobody',
    [one, two] = pick(chance, QUIET[theme.grain]),
    lends = theme.bed === 'choir' ? 'strings' : 'choir';
  for (let bar = 0; bar < phrase.chords.length; bar++) {
    const chord = phrase.chords[bar]!,
      [start, arc] = [4 * bar, ARC[bar]!],
      four = turning(theme, chord, voices[bar]!);
    drive(write, theme.mover, start, four, bar % 2 ? two : one, theme.grain === 3 ? 1 / 3 : 0.5, 0.15 * arc);
    // Bows join the figure as the phrase climbs.
    if (bar > 3 && theme.mover !== 'bow')
      drive(write, 'bow', start, four, bar % 2 ? one : two, theme.grain === 3 ? 1 / 3 : 0.5, 0.085 * arc);
    const beats = lasting(phrase.chords, bar);
    if (!beats) continue;
    write({ player: 'sub', at: start, beats: beats - 0.1, note: kept('sub', noteAt(theme, chord.root)), level: 0.2 });
    const low = kept('bass', noteAt(theme, chord.root));
    write({ player: 'bass', at: start, beats, note: low, level: 0.12 * arc, pan: 0.1, swell: 0.6 });
    for (const [voice, note] of voices[bar]!.entries()) {
      const pan = [0.24, -0.28, 0.14, -0.36][voice]!,
        level = (0.11 - 0.008 * voice) * arc;
      write({ player: theme.bed, at: start + 0.06 * voice, beats, note, level, pan, swell: 1.1 });
    }
    // Another section lends its breath to the middle of it, and to the top where nobody has the tune.
    for (const [k, note] of (alone ? voices[bar]!.slice(-2) : [voices[bar]!.at(-2)!]).entries())
      write({
        ...{ player: lends, at: start + 0.4 + 0.3 * k, beats: beats - 0.8, note, level: 0.062 * arc },
        ...{ pan: k ? -0.3 : 0.26, swell: 0.7 },
      });
    if (chance() < 0.45)
      write({ player: 'air', at: start, beats: beats + 1, level: 0.022, pan: 1.2 * (chance() - 0.5) });
  }
  // A cymbal breathes in before the phrase turns, and before it ends.
  write({ player: 'wash', at: 11.5, beats: 4.4, level: 0.018, pan: -0.3 });
  write({ player: 'wash', at: 26, beats: 6, level: 0.03, pan: 0.3 });
}

/** Who can hold a note and lean on it. */
const HOLDS: readonly Player[] = ['strings', 'horn', 'choir', 'brass', 'cello', 'breath'];

function tuneOf(write: Write, theme: Theme, phrase: Phrase, chance: Chance): void {
  const line = sentence(theme, phrase),
    voices = voiced(theme, phrase.chords, 50, 76);
  const sing = (player: Player, notes: Line, level: number, pan: number, higher = 0) => {
    if (!notes.length) return;
    const pitches = notes.map(({ step }) => noteAt(theme, step)),
      move = placed(player, pitches.reduce((sum, note) => sum + note, 0) / pitches.length) + higher;
    for (const [i, { at, beats }] of notes.entries())
      write({
        ...{ player, at, beats: beats * 0.96, note: pitches[i]! + move, pan, swell: 0.6 },
        level: level * (at % 4 ? 0.94 : 1.05) * (0.3 + 0.7 * ARC[Math.floor(at / 4)]!),
      });
  };
  const { says } = phrase,
    turns = says === 'both',
    first = says === 'reply' ? theme.reply : theme.lead,
    second = turns ? theme.reply : first,
    [before, after] = [line.filter(({ at }) => at < 16), line.filter(({ at }) => at >= 16)];
  if (says !== 'nobody') {
    sing(first, before, 0.29, -0.14);
    sing(second, after, 0.29, turns ? 0.2 : -0.14);
    // Another sings under them, and as the phrase stands highest a section takes the tune with them.
    const other = [theme.reply, theme.lead, 'cello' as const, 'horn' as const, 'strings' as const].filter(
      (player) => player !== first && player !== second && HOLDS.includes(player),
    );
    sing(other[0]!, under(phrase, line), 0.17, 0.3);
    if (chance() < 0.75) sing(second === 'strings' ? 'breath' : 'strings', after, 0.12, -0.34);
    // A piano's left hand keeps its fifths under it.
    for (let bar = 0; bar < 8; bar++)
      if ((bar < 4 ? first : second) === 'piano')
        for (const step of [0, 4])
          write({
            ...{ player: 'piano', at: 4 * bar + 0.03 * step, beats: 3.9, pan: 0.06, level: 0.14 * ARC[bar]! },
            note: kept('piano', noteAt(theme, phrase.chords[bar]!.root + step) - 12),
          });
  } else
    // Nobody has it: the end of it is remembered, far off, twice.
    for (const from of [8, 24])
      sing(
        HOLDS.includes(theme.lead) ? theme.lead : 'breath',
        theme.tune.steps.slice(-3).map((step, i) => ({
          at: from + 1.5 * i,
          beats: i < 2 ? 1.5 : 3,
          step: onto(phrase.chords[Math.floor((from + 1.5 * i) / 4)]!, step),
        })),
        0.16,
        from > 8 ? 0.4 : -0.4,
      );
  // A few high notes of the chord turn over it, off the beat, and never the same in two bars.
  for (let bar = 0; bar < 8; bar++)
    for (const [offset, voice] of [
      [0.5, 1],
      [1.5, 3],
      [2.25, 2],
      [3.5, 0],
    ] as const) {
      if (chance() < (phrase.glints ? 0.22 : 0.62)) continue;
      write({
        player: theme.glint,
        at: 4 * bar + (theme.grain === 3 ? Math.round(offset * 3) / 3 : offset),
        beats: Math.min(2.2, 4.2 - offset),
        note: kept(theme.glint, voices[bar]![voice]! + 12),
        level: 0.1 * ARC[bar]! * (0.8 + 0.3 * chance()),
        pan: 0.5 - 0.3 * voice,
      });
    }
}

/** A place that is held: the planet's own beat under its breath, a clock, and a low note that leans. */
function pulseOf(write: Write, theme: Theme, phrase: Phrase, chance: Chance): void {
  const { grain, pulse, drums } = theme,
    run = marks(theme.run, grain),
    beats = marks(theme.beatOf, grain),
    voices = voiced(theme, phrase.chords, 50, 76),
    // How the run turns through the chord: up, down, or rocking.
    turns = pick(chance, [
      [0, 1, 2, 1],
      [0, 2, 1, 2],
      [2, 1, 0, 1],
      [0, 0, 1, 2],
    ] as const);
  for (let bar = 0; bar < 8; bar++) {
    const chord = phrase.chords[bar]!,
      { root, notes } = chord,
      [start, arc] = [4 * bar, ARC[bar]!];
    for (const [k, { at, leant }] of run.entries()) {
      const step = k === 0 ? root : notes[turns[k % 4]!]!;
      write({
        ...{ player: pulse, at: start + at, beats: leant ? 0.42 : 0.3, note: kept(pulse, noteAt(theme, step) - 12) },
        ...{ level: (leant ? 0.19 : 0.115) * (0.92 + 0.16 * chance()), pan: k % 2 ? 0.34 : -0.34, swell: 0 },
      });
    }
    if (pulse !== 'bow')
      drive(write, 'bow', start, turning(theme, chord, voices[bar]!), NEARING[grain], 1 / grain, 0.12 * arc);
    const held = lasting(phrase.chords, bar);
    if (held)
      write({
        ...{ player: 'brass', at: start, beats: held - 0.3, note: kept('bass', noteAt(theme, root)) + 12 },
        ...{ level: 0.075 * arc, pan: 0.12, swell: 1.4 },
      });
    for (const { at, leant, index } of beats)
      if (leant || index % grain === 0)
        write({ player: drums[0], at: start + at, beats: 1, level: leant ? 0.24 : 0.14, pan: -0.1 });
    for (let k = 0; k < 8; k++)
      write({ player: 'pin', at: start + k / 2, beats: 1, level: k % 2 ? 0.03 : 0.05, pan: 0.36 });
    for (const [at, level] of [
      [0, 0.2],
      [2 / grain, 0.11],
      [2, 0.17],
      [2 + 2 / grain, 0.09],
    ] as const)
      write({ player: 'kick', at: start + at, beats: 1, level });
    if (bar % 2) write({ player: drums[1], at: start + 3 + (grain - 1) / grain, beats: 1, level: 0.12, pan: 0.34 });
  }
  write({ player: 'war', at: 0, beats: 1, level: 0.2, pan: -0.08 });
  write({ player: 'war', at: 16, beats: 1, level: 0.2, pan: -0.08 });
}

/** The fight: the great drums on the planet's own beat, bows that drive through the chord, brass that strikes and then
 *  walks, and the horns with the tune, strings over them and voices as it climbs. */
function fightOf(write: Write, theme: Theme, phrase: Phrase, chance: Chance): void {
  const { grain, drums } = theme,
    parts = 4 * grain,
    beats = marks(theme.beatOf, grain),
    fills = spread(pick(chance, [5, 7]), parts, 2),
    voices = voiced(theme, phrase.chords, 50, 76),
    high = voiced(theme, phrase.chords, 62, 86);
  for (let bar = 0; bar < 8; bar++) {
    const chord = phrase.chords[bar]!,
      { root, notes } = chord,
      [start, arc] = [4 * bar, 0.4 + 0.6 * ARC[bar]!],
      climbs = bar > 3;
    // The great drum on the planet's own beat, and the other between its blows.
    for (const { at: hit, leant } of beats)
      write({ player: 'war', at: start + hit, beats: 1, level: leant ? 0.38 : 0.23, pan: -0.07 });
    for (let i = 0; i < parts; i++)
      if (fills[(i + bar) % parts] && !beats.some(({ index }) => index === i))
        write({
          ...{ player: drums[1] === 'pin' ? 'tom' : drums[1], at: start + i / grain, beats: 1, level: 0.13 },
          pan: i % 2 ? 0.34 : -0.34,
        });
    for (const [hit, level] of [
      [0, 0.2],
      [2 - 2 / grain, 0.13],
      [2, 0.2],
    ] as const)
      write({ player: 'kick', at: start + hit, beats: 1, level });
    for (const [hit, level] of [
      [1, 0.21],
      [2 - 1 / grain, 0.07],
      [3, 0.21],
      [4 - 1 / grain, 0.08],
    ] as const)
      write({ player: 'march', at: start + hit, beats: 1, level, pan: 0.14 });
    for (let i = 0; i < parts; i++)
      write({ player: 'pin', at: start + i / grain, beats: 1, level: i % grain ? 0.026 : 0.055, pan: -0.3 });
    if (bar % 4 === 3)
      for (let i = 0; i < 2 * grain; i++)
        write({
          ...{ player: 'tom', at: start + 2 + i / grain, beats: 1, level: 0.14 + (0.2 * i) / (2 * grain) },
          pan: 0.42 - (0.84 * i) / (2 * grain),
        });
    drive(
      ...([write, 'bow', start, turning(theme, chord, voices[bar]!)] as const),
      ...([DRIVEN[grain][bar % 2]!, 1 / grain, 0.24 * arc] as const),
    );
    // Low brass on the beat's leanings, the bass and its fifth; from the middle on it walks under the tune.
    if (climbs)
      for (const [k, step] of [root, root + (bar % 2 ? 2 : 4)].entries())
        write({
          ...{ player: 'brass', at: start + 2 * k, beats: 1.8, note: kept('brass', noteAt(theme, step) - 12) },
          ...{ level: 0.23 * arc, pan: 0.08, swell: 0.5 },
        });
    else
      for (const { at: hit, leant } of beats.filter(({ leant }, k) => leant || k % 2 === 0))
        for (const step of leant ? [root, root + 4] : [notes[2]! - 7])
          write({
            ...{
              player: 'brass',
              at: start + hit,
              beats: leant ? 0.7 : 0.4,
              note: kept('brass', noteAt(theme, step) - 12),
            },
            ...{ level: leant ? 0.17 : 0.14, pan: 0.1, swell: 0.3 },
          });
    // The strings sing over it, falling and climbing by turns, and the voices fill it as it climbs.
    const [mid, top] = [high[bar]!.at(-2)!, high[bar]!.at(-1)!];
    for (const [at, held, note] of bar % 2
      ? ([
          [0, 1.5, mid],
          [1.5, 0.5, top],
          [2, 2, top],
        ] as const)
      : ([
          [0, 2, top],
          [2, 2, mid],
        ] as const))
      write({ player: 'strings', at: start + at, beats: 0.97 * held, note, level: 0.19 * arc, pan: -0.3, swell: 1 });
    if (climbs)
      for (const [k, note] of high[bar]!.slice(0, 2).entries())
        write({ player: 'choir', at: start, beats: 3.95, note, level: 0.09 * arc, pan: k ? -0.2 : 0.3, swell: 0.6 });
  }
  // The horns say the tune at half its pace, over all of it.
  const { tune, chords } = phrase;
  const line: { at: number; beats: number; step: number }[] = [];
  for (const [from, up] of [
    [0, 0],
    [16, phrase.climbs],
  ] as const) {
    let beat: number = from;
    for (const [i, step] of tune.steps.entries()) {
      const ends = Math.min(from + 16, beat + 2 * tune.beats[i]!);
      // Held over a bar line, a note goes with the chord where the new one has no room for it.
      for (let at = beat; at < ends - 1e-6;) {
        const bar = Math.floor(at / 4 + 1e-6),
          to = Math.min(ends, 4 * bar + 4),
          sung = onto(chords[bar]!, step + up),
          before = line.at(-1);
        if (at > beat && before?.step === sung) before.beats += to - at;
        else line.push({ at, beats: to - at, step: sung });
        at = to;
      }
      beat = ends;
    }
  }
  const pitches = line.map(({ step }) => noteAt(theme, step)),
    move = placed('horn', pitches.reduce((sum, note) => sum + note, 0) / pitches.length);
  for (const [i, { at, beats }] of line.entries())
    write({
      ...{ player: 'horn', at, beats: beats * 0.93, note: kept('horn', pitches[i]! + move) },
      ...{ level: at < 16 ? 0.29 : 0.32, pan: 0.14, swell: 0.6 },
    });
  write({ player: 'crash', at: 0, beats: 5, level: 0.06, pan: -0.24 });
  write({ player: 'crash', at: 16, beats: 5, level: 0.055, pan: 0.24 });
  write({ player: 'impact', at: 0, beats: 1, level: 0.34 });
  write({ player: 'roll', at: 14, beats: 2, level: 0.05, pan: -0.2 });
  write({ player: 'wash', at: 27, beats: 5, level: 0.055, pan: 0.28 });
}

/** The way out: a bell to each bar, voices that climb, and drums twice as fast. */
function lastOf(write: Write, theme: Theme, phrase: Phrase): void {
  const { grain } = theme,
    voices = voiced(theme, phrase.chords, 64, 88);
  for (let bar = 0; bar < 8; bar++) {
    const { root } = phrase.chords[bar]!,
      start = 4 * bar;
    write({ player: 'bell', at: start, beats: 4, note: kept('bell', noteAt(theme, root)), level: 0.13, pan: 0.25 });
    for (const [k, note] of voices[bar]!.slice(-3).entries())
      write({
        ...{ player: 'choir', at: start + 0.04 * k, beats: 3.9, note, level: 0.13 },
        ...{ pan: [0.3, -0.3, 0]![k]!, swell: 0.9 },
      });
    for (let i = 0; i < 4 * grain; i++) {
      const step = bar % 2 ? root + [0, 2, 4, 7][i % 4]! : root + [0, 4, 2, 4][i % 4]!;
      write({
        ...{ player: 'bow', at: start + i / grain, beats: 0.24, note: kept('bow', noteAt(theme, step)) },
        ...{ level: i % grain ? 0.09 : 0.15, pan: i % 2 ? 0.4 : -0.4 },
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
