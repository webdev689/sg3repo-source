// The short pieces a mission's moments are told by: a job begun, a part of it done, a job done, the way out. Each is
// the planet's own tune in its own key, on its own instruments, so it is heard as part of the music that is playing.
import type { Ground } from '../platform/planetMusic.ts';
import type { Note } from './compose.ts';
import type { Renderer } from './render.ts';
import { mastered } from './render.ts';
import type { Stereo } from './sound.ts';
import { noteAt, type Player, type Theme } from './theme.ts';

/** Each sting, by the name the sound sheet has it by (`platform/sounds.json`). */
export const STINGS = [
  'job.start',
  'job.step',
  'job.done',
  'job.all',
  'exit.call',
  'exit.here',
  'wave',
  'mission.won',
  'mission.lost',
  'air.singLow',
  'air.singMid',
  'air.singHigh',
] as const;
export type Sting = (typeof STINGS)[number];

type Write = (
  player: Note['player'],
  at: number,
  beats: number,
  step: number,
  level: number,
  more?: Partial<Note>,
) => void;

/** The bright, open chord a job is done on: no third, so it is glad in any scale. */
const OPEN = [0, 4, 7, 11] as const;

const rung = (write: Write, step: number) => {
  write('glass', 0, 6, step, 0.2);
  write('glass', 0.5, 5, step + 4, 0.09, { pan: 0.4 });
  write('bell', 1.25, 5, step + 7, 0.05, { pan: -0.4 });
  write('breath', 0, 5, step, 0.05, { swell: 2 });
};

const written: Readonly<Record<Sting, (write: Write, theme: Theme) => void>> = {
  // A fifth thrown up, over a blow: work begins.
  'job.start': (write, { drums }) => {
    write('horn', 0, 0.45, 0, 0.26);
    write('horn', 0.5, 1.6, 4, 0.3, { swell: 0.6 });
    write('cello', 0.5, 1.5, -7, 0.2);
    write('war', 0, 1, 0, 0.4);
    write(drums[1], 0.25, 1, 0, 0.14, { pan: 0.3 });
    write('war', 0.5, 1, 0, 0.3);
  },
  // Two notes, high and small.
  'job.step': (write, { glint }) => {
    write(glint, 0, 1.4, 4, 0.2);
    write(glint, 0.25, 2, 7, 0.24, { pan: 0.2 });
    write('kick', 0, 1, 0, 0.2);
  },
  // The call's leap, answered at the top.
  'job.done': (write, { glint }) => {
    write('horn', 0, 0.45, 0, 0.27);
    write('horn', 0.5, 0.45, 4, 0.28);
    write('horn', 1, 2.6, 7, 0.32, { swell: 0.8 });
    for (const [k, step] of OPEN.slice(0, 3).entries())
      write('strings', 1, 2.7, step, 0.13, { swell: 1, pan: 0.3 - 0.3 * k });
    for (const [k, step] of [7, 9, 11, 14].entries()) write(glint, 1 + k / 4, 2, step, 0.13, { pan: 0.4 - 0.2 * k });
    write('sub', 1, 2.4, 0, 0.3);
    write('war', 0, 1, 0, 0.3);
    write('impact', 1, 1, 0, 0.34);
    write('crash', 1, 3, 0, 0.04);
  },
  // The whole tune at a run, all of them together.
  'job.all': (write, { glint }) => {
    const run = [
      [0, 0.72, 0],
      [0.75, 0.72, 4],
      [1.5, 0.47, 3],
      [2, 0.47, 2],
      [2.5, 0.47, 4],
      [3, 3.6, 7],
    ] as const;
    for (const [when, beats, step] of run) {
      write('horn', when, beats, step, 0.3, { swell: 0.7 });
      write('strings', when, beats, step + 7, 0.17, { swell: 0.9, pan: -0.25 });
    }
    for (const [when, step] of [
      [0, 0],
      [1.5, -2],
      [3, 0],
    ] as const) {
      write('brass', when, when === 3 ? 3.2 : 1.3, step - 7, 0.24, { pan: 0.1 });
      write('war', when, 1, 0, 0.42);
      write('sub', when, when === 3 ? 3.2 : 1.4, step, 0.3);
    }
    for (const [k, step] of OPEN.entries()) write('choir', 3, 3.5, step, 0.12, { pan: 0.4 - 0.26 * k, swell: 0.9 });
    for (const [k, step] of [7, 9, 11, 14, 16].entries())
      write(glint, 3 + k / 4, 2.4, step, 0.13, { pan: 0.4 - 0.2 * k });
    write('march', 2.5, 1, 0, 0.18);
    write('march', 2.75, 1, 0, 0.22);
    write('impact', 3, 1, 0, 0.45);
    write('crash', 3, 4, 0, 0.055);
  },
  // Low brass on one note, three times, and a bell over it: come and get us.
  'exit.call': (write) => {
    for (const when of [0, 0.5, 1.5]) {
      write('brass', when, when === 1.5 ? 1.6 : 0.4, -7, 0.26);
      write('brass', when, when === 1.5 ? 1.6 : 0.4, -3, 0.17, { pan: 0.25 });
      write('war', when, 1, 0, when ? 0.32 : 0.44);
    }
    write('bell', 0, 3.4, 7, 0.24, { pan: 0.2 });
    write('strings', 1.5, 1.8, 4, 0.14, { swell: 1.4 });
    write('march', 1, 1, 0, 0.16);
    write('march', 1.25, 1, 0, 0.2);
  },
  // Everything runs up to it, and it is there.
  'exit.here': (write, { glint }) => {
    for (const [k, step] of [0, 2, 4, 7, 9, 11].entries())
      write(glint, k / 4, 1.6, step + 7, 0.17, { pan: 0.4 - 0.16 * k });
    for (const [k, step] of OPEN.entries()) write('choir', 1.5, 3, step, 0.14, { pan: 0.4 - 0.26 * k, swell: 0.9 });
    write('horn', 1.5, 2.8, 4, 0.28, { swell: 0.6 });
    write('horn', 1.5, 2.8, 7, 0.24, { pan: -0.2, swell: 0.6 });
    write('sub', 1.5, 2.8, 0, 0.32);
    write('roll', 0, 1.5, 0, 0.05);
    write('impact', 1.5, 1, 0, 0.44);
  },
  // The scale's own bitterest neighbours, struck low: something has been called.
  'wave': (write, theme) => {
    const near = noteAt(theme, 1) - noteAt(theme, 0) === 1 ? 1 : 5;
    for (const step of [0, 4, near]) write('brass', 0, 2.1, step - 7, 0.22, { swell: 1.2, pan: 0.2 - 0.1 * step });
    write('strings', 0, 2.2, near + 7, 0.14, { swell: 1.5, pan: -0.3 });
    write('gong', 0, 3, -7, 0.24);
    write('impact', 0, 1, 0, 0.5);
    for (let k = 0; k < 6; k++) write('tom', 1 + k / 6, 1, 0, 0.14 + 0.05 * k, { pan: 0.4 - 0.16 * k });
    write('war', 2, 1, 0, 0.48);
  },
  'mission.won': (write, { glint, lead }) => {
    const said = [
      [0, 1.4, 0],
      [1.5, 1.4, 4],
      [3, 0.95, 3],
      [4, 0.95, 2],
      [5, 0.95, 4],
      [6, 5, 7],
    ] as const;
    for (const [when, beats, step] of said) {
      write('horn', when, beats, step, 0.3, { swell: 0.7 });
      write(lead, when, beats, step, 0.14, { pan: -0.2, swell: 0.7 });
      write('strings', when, beats, step + 7, 0.15, { pan: -0.3, swell: 0.9 });
    }
    for (const [when, beats, step] of [
      [0, 2.9, 0],
      [3, 2.9, -2],
      [6, 5, 0],
    ] as const) {
      write('brass', when, beats, step - 7, 0.2, { pan: 0.1 });
      write('sub', when, beats, step, 0.32);
      write('war', when, 1, 0, 0.42);
    }
    for (const [k, step] of OPEN.entries()) write('choir', 6, 5, step, 0.13, { pan: 0.4 - 0.26 * k, swell: 0.9 });
    for (const [k, step] of [7, 9, 11, 14, 16, 18].entries())
      write(glint, 6 + k / 4, 3, step, 0.12, { pan: 0.4 - 0.16 * k });
    write('roll', 4, 2, 0, 0.06);
    write('impact', 6, 1, 0, 0.46);
    write('crash', 6, 5, 0, 0.06);
  },
  // A crystal takes the wind and rings: one note of the planet's scale, and its own overtones coming after it.
  'air.singLow': (write) => rung(write, 0),
  'air.singMid': (write) => rung(write, 4),
  'air.singHigh': (write) => rung(write, 9),
  // The tune walks down, and nobody answers.
  'mission.lost': (write, { lead }) => {
    for (const [k, step] of [4, 3, 2, 1].entries()) write(lead, k * 1.5, 1.4, step, 0.25 - 0.02 * k);
    write(lead, 6, 4.5, 0, 0.2);
    write('cello', 0, 5.8, -7, 0.18);
    write('cello', 6, 4.6, -7, 0.2);
    write('choir', 6, 4.5, 2, 0.08);
    write('sub', 0, 5.8, 5, 0.26);
    write('sub', 6, 4.6, 0, 0.3);
    write('gong', 0, 4, -7, 0.2);
    write('kick', 6, 1, 0, 0.3);
  },
};

/** How loud the ear hears each, dB: the page levels them again by the rule every effect is levelled by. */
const HEARD = -20;
/** Where each player sings in a sting: the octaves over the theme's own. */
const OVER: Partial<Record<Player, number>> = {
  bell: 12,
  glass: 12,
  breath: 12,
  bar: 12,
  harp: 12,
  strings: 0,
  sub: -36,
  gong: -12,
};

export function stingNotes(theme: Theme, name: Sting): Note[] {
  const notes: Note[] = [];
  written[name]((player, when, beats, step, level, more) => {
    const over = Object.hasOwn(OVER, player) ? OVER[player as Player]! : 0;
    notes.push({
      layer: 'tune',
      player,
      at: when,
      beats,
      note: noteAt(theme, step) + over,
      level,
      pan: 0,
      swell: 0.3,
      ...more,
    });
  }, theme);
  return notes;
}
/** What the ground `ground` has of them: only a crystal's sings. */
export const stingsOn = (ground: Ground): Sting[] =>
  STINGS.filter((name) => ground === 'crystal' || !name.startsWith('air.'));
/** The sting `name` as the planet's own players play it. */
export function sting(renderer: Renderer, theme: Theme, name: Sting): Stereo {
  const notes = stingNotes(theme, name),
    beats = Math.max(...notes.map(({ at, beats }) => at + Math.min(beats, 4)));
  return mastered(renderer.sound(notes, theme.beat, beats, theme.seed), HEARD, 60);
}
