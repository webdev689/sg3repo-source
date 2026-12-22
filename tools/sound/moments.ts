// What the sound bench (bench.ts) plays and measure.ts measures: the opening film's score, and the game's own score
// told what the game tells it, at the rules' own cadences: a walking step every 0.46 s and a running one every 0.31 s
// (crates/mission/src/tick.rs), and the Crimson's round every 0.32 s and its reload (crates/mission/src/tables.rs).

/** The two of the game's commands to its score (`ScoreCommand`, client/src/platform/messages.ts) a moment tells. */
export type Told =
  | { readonly kind: 'cue'; readonly name: string }
  | { readonly kind: 'fx'; readonly voice: string; readonly pan: number };

export interface Moment {
  /** How long it is heard, seconds. */
  readonly seconds: number;
  /** What the game tells its score, each at its second. */
  readonly at: readonly (readonly [number, Told])[];
  /** The opening film's own score, as the film plays it, in place of the game's. */
  readonly opening?: true;
  /** The survey's flyover too: what the camera passes, as the game follows it (client/src/game/surveyTrack.ts). */
  readonly flyover?: true;
}

const cue = (name: string): Told => ({ kind: 'cue', name });
const effect = (voice: string, pan = 0): Told => ({ kind: 'fx', voice, pan });
/** `voice` every `gap` seconds from `from` up to `to`. */
const every = (voice: string, from: number, to: number, gap: number): [number, Told][] =>
  [...Array(Math.ceil((to - from) / gap)).keys()].map((index) => [
    Math.round((from + index * gap) * 1000) / 1000,
    effect(voice),
  ]);

export const MOMENTS: Readonly<Record<string, Moment>> = {
  // The film and then its title loop once through, as the film's score file holds them.
  opening: { seconds: 168, at: [], opening: true },
  title: { seconds: 40, at: [[0, cue('title')]] },
  pumps: { seconds: 24, at: [[0, cue('pumps')]] },
  quarantine: { seconds: 24, at: [[0, cue('quarantine')]] },
  walk: { seconds: 20, at: [[0, cue('wreck')], ...every('step', 2, 20, 0.46)] },
  // Each of the four rooms for longer than its music, a take of 19 or 38 s, to hear what is left after it.
  survey: { seconds: 45, at: [[0, cue('survey')]], flyover: true },
  gallery: { seconds: 45, at: [[0, cue('wreck')]] },
  vault: { seconds: 45, at: [[0, cue('release')]] },
  bridge: { seconds: 45, at: [[0, cue('arrival')]] },
  sky: { seconds: 45, at: [[0, cue('sky')]] },
  // The gallery's specimen shot: listen for 39 ticks, aim for 69, fire for 41, then shift. Interrupt the next
  // charge under gunfire while there is still time to stop the lock at tick 52.
  flicker: {
    seconds: 10,
    at: [
      [0, cue('hunt')],
      [1, effect('flickerIdle', 0.55)],
      [1.65, effect('flickerCharge', 0.55)],
      [2.8, effect('flickerFire', 0.55)],
      [1 + 149 / 60, effect('flickerShift', 0.55)],
      [4.4, effect('flickerCharge', -0.37)],
      ...every('plasma', 4.5, 5.2, 0.32),
      [4.5, effect('flickerHurt', -0.37)],
      [4.82, effect('flickerHurt', -0.37)],
      [5.14, effect('flickerStun', -0.37)],
      [6, effect('plasma')],
      [6, effect('flickerDeath', -0.37)],
    ],
  },
  fight: {
    seconds: 20,
    at: [
      [0, cue('hunt')],
      ...every('step', 1, 20, 0.31),
      ...every('plasma', 3, 10.6, 0.32),
      [10.8, effect('reloadCrimson')],
      ...every('plasma', 12.6, 17, 0.32),
    ],
  },
  // One music giving way to another, at the times the threat music holds a fight after its last contact: 3.25 s in the
  // wreck and 6.4 s on the flats (client/src/game/threatMusic.ts).
  ambush: {
    seconds: 34,
    at: [[0, cue('signal')], [8.5, cue('hunt')], ...every('plasma', 9, 17, 0.32), [20.3, cue('signal')]],
  },
  passage: {
    seconds: 34,
    at: [[0, cue('pumps')], [7.3, cue('hunt')], ...every('plasma', 8, 14, 0.32), [17.3, cue('pumps')]],
  },
  flats: {
    seconds: 52,
    at: [
      [0, cue('sky')],
      [10.5, cue('siege')],
      ...every('plasma', 11, 17, 0.32),
      [23.4, cue('sky')],
      [29.1, cue('siege')],
      ...every('plasma', 29.5, 35, 0.32),
      [41.4, cue('sky')],
    ],
  },
  bulwark: {
    seconds: 46,
    at: [
      [0, cue('hunt')],
      [9.7, cue('bulwark')],
      [13, effect('bwWindup')],
      [14, effect('bwSlam')],
      ...every('plasma', 16, 26, 0.32),
      [27, effect('bwDeath')],
      [31.4, cue('release')],
    ],
  },
};

/** Each effect the rules and the score name, but the soldiers' falls and Fletcher's pass, which play by their own
 *  paths, the armory's, which play from its own art, and `magout`, `husk`,
 *  `down` and `skitterDown`, which are not measured yet: each heard alone, as the rules ask it, for this long. */
export const EFFECT_SECONDS = 4;
// prettier-ignore
export const EFFECTS = [
  'alarm', 'auto', 'awakening', 'beam', 'beaconDraw', 'beaconDrop', 'beaconLock', 'blast', 'blindTap', 'boot', 'buzz',
  'bwCrack', 'bwDeath', 'bwDeathR', 'bwHatch', 'bwHit', 'bwOpen', 'bwRage', 'bwSeed', 'bwSlam', 'bwWindup', 'clear',
  'cloth', 'comm', 'convoy', 'crack', 'dash', 'deploy', 'doorBreak', 'doorHit1', 'doorHit2', 'doorHit3', 'doorHit4',
  'doorHit5', 'doorRush', 'dorsetReload', 'dorsetShot', 'ductLeft', 'ductRight', 'equip', 'flesh', 'fragBurst',
  'fragDraw', 'fragHit', 'fragRelease', 'gate', 'gatling', 'gun', 'hatchDrag', 'heal', 'hit', 'hullFlex', 'landing',
  'lock', 'looseGlass', 'nestRustle', 'plasma', 'reloadCrimson', 'reloadDorset', 'reloadGatling', 'reloadJovian',
  'reloadSaturnian', 'ricochet', 'rise', 'roar', 'rupture', 'scrape', 'skitter', 'step', 'supply', 'tag1',
  'tag2', 'tag3', 'throw', 'transmat', 'trauma', 'ventEast', 'ventWest', 'weak', 'wireSnap',
  'flickerIdle', 'flickerCharge', 'flickerFire', 'flickerShift', 'flickerHurt', 'flickerStun', 'flickerDeath',
] as const;
