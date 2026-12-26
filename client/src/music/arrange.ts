// The planet's music given to its players: what each does under the tune and round it, as the soundtrack's own pieces
// are arranged. It comes in layers that all fit one another, so the game can bring the pulse and the drums in under the
// same tune the moment something happens, and take them out again (`page/planetScore.ts`). `render.ts` plays it.
import {
  type Chord,
  chanceFor,
  duet,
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
import { noteAt, type Player, type Theme } from './theme.ts';

type Write = (note: Partial<Note> & Pick<Note, 'player' | 'at' | 'beats' | 'level'>) => void;
/** The marks of `pattern` that are played, each with the beat of the bar it falls on. */
const marks = (pattern: string, grain: number) =>
  [...pattern].flatMap((mark, i) => (mark === '.' ? [] : [{ at: i / grain, leant: mark === 'X', index: i }]));

/** How far each bar of a phrase stands up: it grows to the sixth and lets go. */
const ARC = [0.74, 0.8, 0.88, 0.94, 1, 1.08, 1.04, 0.86] as const;
/** How many beats the chord of `bar` is held from there: two bars where it stays, 0 where it was held already. */
function lasting(chords: readonly Chord[], bar: number): 0 | 4 | 8 {
  const same = (other: number) => chords[other]?.notes.every((step, index) => step === chords[bar]!.notes[index]);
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
// Four voices per chord as in drive(). Each pair of bars has a question and an answer. The pulse adds
// movement between the mover's notes. In a fight the bows take that rhythm up, leaving gaps for the drums.
interface Figures {
  readonly quiet: readonly [string, string];
  readonly close: string;
  readonly fight: readonly [string, string];
  readonly out: readonly [string, string];
  /** Two bars of bass drum and an answering stick. Hits are on the same grid as the strings. */
  readonly beat: readonly [string, string];
}
// prettier-ignore
const FIGURES: Readonly<Record<Theme['ground'], Figures>> = {
  // Interlocking groups of three and two. The skin trails the second triplet.
  spore: { quiet: ['A..b.c..a.b.', '..C.b.A..c.b'], close: 'A..b..C.b..a',
    fight: ['A.b.Ac..A.bc', 'A..c.bA.b.C.'], out: ['..C..d.B.c..', '.C..b..D..b.'],
    beat: ['K...t.K..s..', 'K.t..s..K..s'] },
  // Wide gaps after the downbeat. Answer from the basses as the piano decays.
  frost: { quiet: ['A..b.c.b', '.C..a.bc'], close: 'A.....b.A....b..',
    fight: ['A...b.a.C.b...a.', 'A..b..c.A...b.a.'], out: ['....D..c..B...d.', '..C.d.....B...c.'],
    beat: ['K.......T.....s.', 'K.....k...t.S...'] },
  // An anvil on three, three and two eighths, then a heavy half-time answer.
  cinder: { quiet: ['A..B.a.c', 'A.b.c..b'], close: 'A..a..B.....c.a.',
    fight: ['A.a...B.a...C.b.', 'A.a.Ba..C...b.a.'], out: ['....C...d.B...c.', '...B..c...D..c..'],
    beat: ['K.....S.....T..s', 'K....t..S....s..'] },
  // The oars lean on the long side of each triplet and drift over the next beat.
  ocean: { quiet: ['A.b..cD..cb.', '..C.b.a..b.c'], close: 'A.b..cA....b',
    fight: ['A.b..cD.b..c', 'A..b.cB..c.b'], out: ['.D..c..C..b.', '..C.b..B..d.'],
    beat: ['K....t..S...', 'K..t..K....s'] },
  // Plucked double strokes answer a sustained reed.
  desert: { quiet: ['A.bc..b.', '.B..c.ba'], close: 'A..b.a...B..ca..',
    fight: ['A..b.a..B..c.a.b', 'A.b..a.C..b.A..a'], out: ['..D...c..B....d.', '...C..d..B...c..'],
    beat: ['K..s...T..k..s..', 'K....s..T..s..k.'] },
  // Ring beyond the beat. The answering figure falls where the glass first rang.
  crystal: { quiet: ['.A..c..b..d.', 'C..b..a..c.b'], close: '..A..b..C.b.',
    fight: ['A..b.A..c.b.', 'A.b..C.b..A.'], out: ['.D..c..B...c', '...C..d..B.b'],
    beat: ['K....k.T....', 'K...t..S..t.'] },
  // The run gathers an extra short bow each time through the second bar.
  storm: { quiet: ['A.b.a.Cb', 'A..b.cba'], close: 'A.a..b.A..c...ba',
    fight: ['A.baC.a.B..aCab.', 'A.b.Cab.A.baC.ba'], out: ['..D...c...B....d', '...D...c..C..b..'],
    beat: ['K..kS...K.t.S..s', 'K...S.k..t..S.k.'] },
};

/** The quiet's floor: five notes of the chord held, a figure that turns through them, and a second section's breath. */
function bed(write: Write, theme: Theme, phrase: Phrase, chance: Chance): void {
  const voices = voiced(theme, phrase.chords, 50, 76),
    alone = phrase.says === 'nobody',
    figures = FIGURES[theme.ground],
    [one, two] = figures.quiet,
    reverse = chance() < 0.35 && phrase.says !== 'lead',
    lends = theme.bed === 'choir' ? 'strings' : 'choir';
  for (let bar = 0; bar < phrase.chords.length; bar++) {
    const chord = phrase.chords[bar]!,
      [start, arc] = [4 * bar, ARC[bar]!],
      four = turning(theme, chord, voices[bar]!);
    drive(
      write,
      theme.mover,
      start,
      four,
      (bar % 2 === 1) !== reverse ? two : one,
      theme.grain === 3 ? 1 / 3 : 0.5,
      (bar % 2 ? 0.077 : 0.1) * arc * (theme.mover === theme.lead || theme.mover === 'glass' ? 0.57 : 1),
    );
    // Bows join the figure as the phrase climbs.
    if (bar > 3 && theme.mover !== 'bow' && bar !== 7)
      drive(write, 'bow', start, four, figures.close, 1 / theme.grain, 0.064 * arc);
    const beats = lasting(phrase.chords, bar);
    if (!beats) continue;
    write({
      player: 'sub',
      at: start,
      beats: beats - 0.1,
      note: kept('sub', noteAt(theme, chord.root)),
      level: 0.21 * arc,
    });
    const low = kept('bass', noteAt(theme, chord.root));
    write({ player: 'bass', at: start, beats, note: low, level: 0.17 * arc, pan: 0.1, swell: 0.55 });
    // Basses give way to the open fifth. The lower strings take a second bow as the held chord swells.
    for (const [beat, degree] of [
      [0.08, 7],
      [2.25, 12],
      [beats - 1.4, 7],
    ] as const)
      write({
        player: theme.ground === 'cinder' ? 'brass' : 'cello',
        at: start + beat,
        beats: Math.min(2.6, beats - beat),
        note: low + degree,
        level: (degree === 12 ? 0.084 : 0.074) * arc,
        pan: 0.18,
        swell: 0.4,
      });
    for (const [voice, note] of voices[bar]!.entries()) {
      const pan = [0.24, -0.28, 0.14, -0.36][voice]!,
        level = (0.116 - 0.013 * voice) * arc * (bar === 0 && !alone ? 0.82 : 1);
      write({ player: theme.bed, at: start + 0.06 * voice, beats, note, level, pan, swell: 1.1 });
    }
    // Another section lends its breath to the middle of it, and to the top where nobody has the tune.
    for (const [k, note] of (alone ? voices[bar]!.slice(-2) : [voices[bar]!.at(-2)!]).entries())
      write({
        ...{ player: lends, at: start + 0.4 + 0.3 * k, beats: beats - 0.8, note, level: 0.062 * arc },
        ...{ pan: k ? -0.3 : 0.26, swell: 0.7 },
      });
  }
}

/** Who can hold a note and lean on it. */
const HOLDS: readonly Player[] = ['strings', 'horn', 'choir', 'brass', 'cello', 'breath'];

function tuneOf(write: Write, theme: Theme, phrase: Phrase, chance: Chance): void {
  const line = sentence(theme, phrase),
    voices = voiced(theme, phrase.chords, 50, 76);
  const sing = (player: Player, notes: Line, level: number, pan: number, octave?: number) => {
    if (!notes.length) return;
    const pitches = notes.map(({ step }) => noteAt(theme, step)),
      move = octave ?? placed(player, pitches.reduce((sum, note) => sum + note, 0) / pitches.length);
    for (const [i, { at, beats }] of notes.entries()) {
      const previous = notes[i - 1],
        next = notes[i + 1],
        connected = HOLDS.includes(player) && previous && Math.abs(at - previous.at - previous.beats) < 1e-5,
        leads = next && Math.abs(next.at - at - beats) < 1e-5,
        // The bow leaves the string before a breath. In a slur the release overlaps the next attack.
        length = HOLDS.includes(player) && leads ? beats * 0.985 : beats * 0.91,
        shape = (beats < 1 ? 0.79 : leads ? 1.08 : 0.91) * (0.4 + 0.6 * ARC[Math.floor(at / 4)]!);
      write({
        player,
        at,
        beats: length,
        note: pitches[i]! + move,
        pan,
        level: level * shape,
        swell: leads ? 0.47 : -0.27,
        ...(connected && { fromPitch: pitches[i - 1]! - pitches[i]! }),
      });
    }
  };
  const { says } = phrase,
    turns = says === 'both',
    first = says === 'reply' ? theme.reply : theme.lead,
    second = turns ? theme.reply : first,
    [before, after] = [line.filter(({ at }) => at < 16), line.filter(({ at }) => at >= 16)];
  if (says !== 'nobody') {
    const others = ([theme.reply, theme.lead, 'cello', 'horn', 'strings', 'brass', 'bass'] as const).filter(
        (player) => player !== first && player !== second && (HOLDS.includes(player) || player === 'bass'),
      ),
      answer = under(phrase, line),
      pair = duet(theme, line, answer, first, second, others);
    sing(first, before, 0.36, -0.14, pair.firstMove);
    sing(second, after, 0.36, turns ? 0.2 : -0.14, pair.secondMove);
    sing(pair.player, answer, 0.135, 0.3, pair.answerMove);
    if (chance() < 0.58) {
      const high = (['strings', 'breath', 'choir'] as const).find((name) => name !== second && name !== pair.player)!;
      sing(
        high,
        after.filter(({ at }) => at < 24),
        0.099,
        -0.34,
      );
    }
    // A piano's left hand keeps its fifths under it.
    for (let bar = 0; bar < 8; bar++)
      if ((bar < 4 ? first : second) === 'piano')
        for (const step of [0, 4])
          write({
            ...{ player: 'piano', at: 4 * bar + 0.03 * step, beats: 3.9, pan: 0.06, level: 0.074 * ARC[bar]! },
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
  // Use the upper instrument in pairs, letting the exposed solo speak first. Low open strings take the
  // remaining answers, keeping a little counter-motion in the bars without a solo.
  for (let bar = 0; bar < 8; bar++) {
    const bright = bar % 2 === 1 && (bar === 5 || phrase.glints || chance() < 0.4),
      call = theme.grain === 3 ? 8 / 3 : 2.5;
    if (bright) {
      const high = theme.glint === 'bell' || theme.glint === 'glass';
      for (const [offset, voice] of [
        [call, 2],
        [call + 2 / theme.grain, 1],
      ] as const)
        write({
          player: theme.glint,
          at: 4 * bar + offset,
          beats: 4.12 - offset,
          note: kept(theme.glint, voices[bar]![voice]! + (high ? 0 : 12)),
          level: (high ? 0.037 : 0.05) * ARC[bar]! * (voice === 2 ? 1 : 0.64),
          pan: bar === 5 ? -0.39 : 0.39,
        });
    }
    if (!bright || says === 'nobody')
      for (const [offset, voice] of [
        [0.5, 1],
        [call, 0],
      ] as const)
        write({
          player: theme.ground === 'cinder' ? 'brass' : 'cello',
          at: 4 * bar + offset,
          beats: 1.23,
          note: kept('cello', voices[bar]![voice]! - 12),
          level: (says === 'nobody' ? 0.072 : 0.046) * ARC[bar]!,
          pan: -0.28,
          swell: 0.48,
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
      // Shorten the answer on alternate bars. Keep the planet's own accented notes.
      if (!leant && (bar + k) % 3 === 1) continue;
      const step = k === 0 ? root : notes[turns[k % 4]!]!;
      write({
        ...{ player: pulse, at: start + at, beats: leant ? 0.42 : 0.3, note: kept(pulse, noteAt(theme, step) - 12) },
        ...{
          level: (leant ? 0.215 : 0.105) * (pulse === 'glass' ? 0.52 : 1) * (0.92 + 0.16 * chance()),
          pan: k % 2 ? 0.34 : -0.34,
          swell: 0,
        },
      });
    }
    if (pulse !== 'bow')
      drive(
        write,
        'bow',
        start,
        turning(theme, chord, voices[bar]!),
        FIGURES[theme.ground].close,
        1 / grain,
        0.14 * arc,
      );
    const held = lasting(phrase.chords, bar);
    if (held)
      write({
        ...{ player: 'brass', at: start, beats: held - 0.3, note: kept('bass', noteAt(theme, root)) + 12 },
        ...{ level: 0.075 * arc, pan: 0.12, swell: 1.4 },
      });
    for (const { at, leant, index } of beats)
      if (leant || index % grain === 0) {
        const down = at === 0 && bar % 4 === 0;
        write({ player: drums[0], at: start + at, beats: 1, level: down ? 0.28 : leant ? 0.24 : 0.14, pan: -0.1 });
      }
    // A low double beat under the approaching squad. Its answer follows the local rhythm.
    if (drums[0] !== 'kick') {
      const answers = bar % 2 ? 2 + 2 / grain : 2 / grain;
      write({ player: 'kick', at: start, beats: 1, level: 0.23 * arc });
      write({ player: 'kick', at: start + answers, beats: 1, level: 0.14 * arc });
    }
    if (bar % 2) write({ player: drums[1], at: start + 4 - 1 / grain, beats: 1, level: 0.105, pan: 0.34 });
  }
}

/** A fight alternates its own two-bar rhythm with the accents of the planet's seeded beat, then turns
 *  through a fill that leaves the downbeat free. */
function drumsOf(write: Write, theme: Theme, bar: number, arc: number, fill: number): void {
  const { grain, ground, drums } = theme,
    start = 4 * bar,
    rhythm = FIGURES[ground].beat[bar % 2]!,
    end = 4 * grain - fill;
  for (const { at, leant, index } of marks(theme.beatOf, grain))
    if (index < end && (leant || rhythm[index] === '.'))
      write({ player: 'war', at: start + at, beats: 1, level: (leant ? 0.49 : 0.26) * arc, pan: -0.07 });
  for (const [i, mark] of [...rhythm].entries()) {
    if (i >= end || mark === '.') continue;
    const key = mark.toLowerCase(),
      player = key === 'k' ? 'kick' : key === 't' ? 'tom' : drums[1] === 'pin' ? 'skin' : drums[1],
      strong = mark !== key;
    write({
      player,
      at: start + i / grain,
      beats: 1,
      level: (strong ? 0.298 : 0.157) * arc,
      pan: key === 'k' ? 0 : 0.22,
    });
  }
  for (let i = 0; i < fill; i++) {
    const progress = i / fill;
    write({
      player: 'tom',
      at: start + (end + i) / grain,
      beats: 1,
      level: (i % 2 ? 0.13 : 0.19) + 0.15 * progress,
      pan: 0.38 - 0.76 * progress,
    });
  }
}

/** The fight: the great drums on the planet's own beat, bows that drive through the chord, brass that strikes and then
 *  walks, and the horns with the tune, strings over them and voices as it climbs. */
function fightOf(write: Write, theme: Theme, phrase: Phrase, chance: Chance): void {
  const { grain } = theme,
    beats = marks(theme.beatOf, grain),
    fill = pick(chance, [grain, grain + 1, 2 * grain]),
    voices = voiced(theme, phrase.chords, 50, 76),
    high = voiced(theme, phrase.chords, 62, 86);
  for (let bar = 0; bar < 8; bar++) {
    const chord = phrase.chords[bar]!,
      { root, notes } = chord,
      [start, arc] = [4 * bar, 0.4 + 0.6 * ARC[bar]!],
      climbs = bar > 3;
    drumsOf(write, theme, bar, arc, bar === 3 ? grain : bar === 7 ? fill : 0);
    const four = turning(theme, chord, voices[bar]!);
    drive(write, 'bow', start, four, FIGURES[theme.ground].fight[bar % 2]!, 1 / grain, 0.285 * arc);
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
    // Let the horn carry the line over the first downbeat, with a string answer in the second half.
    // Once the brass starts to walk, the strings take over the full bar.
    const [low, mid, top] = high[bar]!.slice(1) as [number, number, number];
    for (const [from, held, note] of bar % 2
      ? ([
          [0, 1 + 2 / grain, low],
          [1 + 2 / grain, 1 - 2 / grain, mid],
          [2, bar === 7 ? 1 : 2, top],
        ] as const)
      : ([
          [0, 2, top],
          [2, 2, mid],
        ] as const))
      if (climbs || from > 0)
        write({
          player: 'strings',
          at: start + from,
          beats: 0.97 * held,
          note,
          level: (climbs ? 0.153 : 0.105) * arc,
          pan: -0.3,
          swell: 0.7,
        });
    if (climbs)
      for (const [k, note] of high[bar]!.slice(0, 2).entries())
        write({ player: 'choir', at: start, beats: 3.95, note, level: 0.09 * arc, pan: k ? -0.2 : 0.3, swell: 0.6 });
  }
  // The horn opens in half time. When the strings lift, the horn recalls the planet's closing phrase,
  // sitting on the chord instead of the passing notes that belong to a quiet passage.
  const { tune, chords } = phrase,
    line: { at: number; beats: number; step: number }[] = [];
  let beat = 0;
  for (const [i, step] of tune.steps.entries()) {
    const ends = Math.min(15.4, beat + 2 * tune.beats[i]!);
    while (beat < ends - 1e-6) {
      const bar = Math.floor(beat / 4 + 1e-6),
        next = Math.min(ends, 4 * bar + 4),
        sung = onto(chords[bar]!, step),
        before = line.at(-1);
      if (before?.step === sung && before.beats < 4) before.beats += next - beat;
      else line.push({ at: beat, beats: next - beat, step: sung });
      beat = next;
    }
  }
  for (const note of sentence(theme, phrase)) {
    if (note.at < 16) continue;
    const step = onto(chords[Math.floor(note.at / 4 + 1e-6)]!, note.step),
      before = line.at(-1);
    if (before?.step === step && Math.abs(before.at + before.beats - note.at) < 1e-5) before.beats += note.beats;
    else line.push({ ...note, step });
  }
  const pitches = line.map(({ step }) => noteAt(theme, step)),
    move = placed('horn', pitches.reduce((sum, note) => sum + note, 0) / pitches.length);
  for (const [i, { at, beats }] of line.entries()) {
    const previous = line[i - 1],
      linked = previous && Math.abs(previous.at + previous.beats - at) < 1e-5;
    write({
      ...{ player: 'horn', at, beats: beats * 0.97, note: pitches[i]! + move },
      ...{ level: at < 16 ? 0.395 : 0.42, pan: 0.14, swell: 0.48 },
      ...(linked && { fromPitch: pitches[i - 1]! - pitches[i]! }),
    });
  }
  // Hold back the cymbals for a change of player. No wash of noise at every part boundary.
  if (phrase.says === 'both') write({ player: 'crash', at: 16, beats: 3, level: 0.035, pan: 0.24 });
  write({ player: 'impact', at: 0, beats: 1, level: 0.34 });
  write({ player: 'roll', at: 14, beats: 2, level: 0.05, pan: -0.2 });
  if (phrase.says === 'reply') write({ player: 'wash', at: 30, beats: 2, level: 0.03, pan: 0.28 });
}

/** The way out. Give the choir a rising answer above the strings and the drums the spaces the fight leaves open. */
function lastOf(write: Write, theme: Theme, phrase: Phrase): void {
  const { grain } = theme,
    voices = voiced(theme, phrase.chords, 64, 88);
  for (let bar = 0; bar < 8; bar++) {
    const { root } = phrase.chords[bar]!,
      start = 4 * bar,
      arc = ARC[bar]!,
      chord = voices[bar]!;
    if (bar % 4 === 0)
      write({
        player: 'bell',
        at: start,
        beats: 3,
        note: kept('bell', noteAt(theme, root)),
        level: 0.071 * arc,
        pan: 0.25,
      });
    for (const [k, note] of chord.slice(0, 2).entries())
      write({
        ...{ player: 'choir', at: start + 0.04 * k, beats: 3.9, note, level: 0.13 * arc },
        ...{ pan: k ? -0.3 : 0.3, swell: 0.9 },
      });
    const lifts = bar % 2 === 1;
    write({ player: 'choir', at: start, beats: lifts ? 1.9 : 3.9, note: chord[2]!, level: 0.13 * arc, swell: 0.9 });
    if (lifts) write({ player: 'choir', at: start + 2, beats: 1.85, note: chord[3]!, level: 0.14 * arc, swell: 0.6 });
    // A bowed ostinato answers the offbeats, rather than doubling each stroke of the fighting strings.
    const answer = FIGURES[theme.ground].out[bar % 2]!;
    drive(write, 'bow', start, chord, answer, 1 / grain, 0.174 * arc);
    // Echo just the leap and turn of the planet's tune in the lower strings. Use the same bow through
    // the turn, reserving the full tune for the end of the mission.
    const step = theme.tune.steps[bar % 4 === 3 ? 0 : bar % 4]!,
      pitch = kept('cello', noteAt(theme, onto(phrase.chords[bar]!, step)) - 12);
    write({
      player: 'cello',
      at: start,
      beats: bar % 2 ? 2.85 : 3.85,
      note: pitch,
      level: 0.2 * arc,
      pan: -0.16,
      swell: 0.86,
    });
    for (const hit of [1, 3])
      write({ player: 'kick', at: start + hit, beats: 1, level: (hit === 1 ? 0.245 : 0.18) * arc });
    if (bar === 7) write({ player: 'roll', at: start + 2, beats: 2, level: 0.06, pan: 0.2 });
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
