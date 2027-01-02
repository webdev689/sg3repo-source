// A made-up commander, a talk with them and the plainest ear there is, for the tests of how commanders talk and for
// trying them out with no database (`tools/talk/try.ts`).
import type { Ask, Entity, Heard, HeardTurn, Listener, Mark, Moment, Read, Scene, Self } from './types.ts';

export const NOW = Date.UTC(2027, 0, 5, 22, 0);
const HOUR = 3_600_000;

export const commander: Self = {
  id: 'p7',
  name: 'Mara Voss',
  role: 'Gunner',
  faction: 'Crimson',
  union: 'Night Shift',
  ship: 'Slow Apology',
  shipClass: 'Frigate',
  crew: [
    { name: 'Tove', role: 'Medic', missions: 14, healing: false },
    { name: 'Brandt', role: 'Gunner', missions: 9, healing: false },
    { name: 'Ilse', role: 'Scout', missions: 21, healing: true },
  ],
  lost: [{ name: 'Oren', where: 'Ember', at: NOW - 200 * HOUR }],
  flights: [
    { at: NOW - 3 * HOUR, won: true, planet: 'Ember', kind: 'Defense', level: 'Normal', with: ['Rook'] },
    { at: NOW - 27 * HOUR, won: false, planet: 'Thorn', kind: 'Operation', level: 'Hard', with: [], lost: 'Oren' },
  ],
  friends: ['Rook'],
  rivals: [{ name: 'Castell', why: 'left me at the ring' }],
  mentor: 'Halden',
  nerve: 60,
  warmth: 55,
  loyalty: 40,
  mood: 'Steady',
  doing: 'Checking Sol Relay',
  goal: 'Train the crew',
};
export const listener: Listener = { name: 'Juno', faction: 'Crimson', flown: 4, trust: 60, notes: [] };
export const scene: Scene = {
  now: NOW,
  planets: [
    { name: 'Ember', held: { Crimson: 4, Lattice: 2 } },
    { name: 'Thorn', held: { Dorset: 1, Lattice: 5 } },
  ],
  fronts: [{ planet: 'Ember', region: 'Lantern Row', attacker: 'Crimson', defender: 'Lattice', bar: 0.6 }],
};

export const askOf = (line: string, more: Partial<Ask> = {}): Ask => ({
  line,
  past: [],
  self: commander,
  listener,
  scene,
  seed: 1,
  ...more,
});

/** A line heard with no more than its words, and whatever a test says it names. */
export function heardAs(text: string, more: Partial<Heard> = {}): Heard {
  const clean = text.toLowerCase();
  const words = (clean.match(/[\p{L}\p{N}']+/gu) ?? []).map((word) => ({
    raw: word,
    word,
    lemma: word,
    tag: 'noun' as const,
  }));
  return { text, clean, words, entities: [], clauses: [], questions: [], feel: 0, corrects: false, ...more };
}

export const entity = (text: string, kind: Entity['kind'], more: Partial<Entity> = {}): Entity => ({
  text,
  head: text.split(' ').at(-1)!,
  kind,
  from: 0,
  to: 0,
  ...more,
});

/** A turn that was said, the latest a minute before now. */
export const said = (
  whose: 'you' | 'me',
  text: string,
  mark?: Mark,
  heard = heardAs(text),
  reads: Read[] = [],
): HeardTurn => ({
  by: whose,
  text,
  at: NOW - 60_000,
  ...(mark && { mark }),
  heard,
  reads,
});

export const momentAs = (heard: Heard, reads: Read[], past: HeardTurn[] = [], more: Partial<Ask> = {}): Moment => ({
  ask: askOf(heard.text, { past, ...more }),
  heard,
  reads,
  past,
});
