// What the sound bench (bench.ts) plays and measure.ts measures: the opening film's score, and the game's own score
// told what the game tells it, at the rules' own cadences: a walking step every 0.46 s and a running one every 0.31 s
// (crates/mission/src/tick.rs), and the Crimson's round every 0.32 s and its reload (crates/mission/src/tables.rs).

/** What a moment tells the game's score, by its commands (`ScoreCommand`, client/src/platform/messages.ts): of the
 *  rescue, the phase its pose has come to, which the bench places. */
export type Told =
  | { readonly kind: 'cue'; readonly name: string }
  | { readonly kind: 'rescue'; readonly phase: 'find' | 'lift' | 'carry' | 'lower' | 'blast' | 'aid' | 'revive' }
  | {
      readonly kind: 'fx';
      readonly voice: string;
      readonly pan: number;
      readonly gain?: number;
      readonly at?: readonly [number, number];
    }
  | { readonly kind: 'ear'; readonly ear: { readonly x: number; readonly z: number; readonly yaw: number } };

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
/** An enemy's sound, `x` metres east and `z` south of where the player stood. */
const foe = (voice: string, x: number, z: number): Told => ({ kind: 'fx', voice, pan: 0, at: [x, z] });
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
  // Enemies round a player facing north, each near and then far, and a Flicker's charge as the player turns past it.
  foes: {
    seconds: 16,
    at: [
      [0, cue('hunt')],
      [1, foe('husk', -2.5, -1)],
      [3, foe('husk', -30, -12)],
      [5, foe('dorsetShot', 8, -8)],
      [7, foe('dorsetShot', 48, -48)],
      [9, foe('flickerCharge', 12, -9)],
      ...[...Array(12).keys()].map((step): [number, Told] => [
        9 + step / 10,
        { kind: 'ear', ear: { x: 0, z: 0, yaw: step / 6 } },
      ]),
      [11, { kind: 'ear', ear: { x: 0, z: 0, yaw: 0 } }],
      [11.5, foe('bwWindup', 0, -14)],
      [13, foe('bwSlam', 0, -9)],
    ],
  },
  // Close to death among the Lattice, by the client's own moments (client/src/game/momentTrack.ts).
  brink: {
    seconds: 18,
    at: [
      [0, cue('hunt')],
      ...every('foe.huskStep', 1, 9, 0.62),
      ...every('foe.skitterRun', 2, 9, 0.7),
      ...every('foe.bulwarkStep', 9, 14, 1.1),
      ...every('plasma', 3, 8, 0.32),
      ...every('fight.near', 4.1, 12, 1.7),
      ...every('fight.low', 6, 15, 1.24),
      [15.2, effect('fight.defeat')],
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
  rescue: {
    seconds: 29,
    at: [
      [0, cue('triage')],
      [0.5, { kind: 'rescue', phase: 'find' }],
      [8, { kind: 'rescue', phase: 'lift' }],
      [10.1, { kind: 'rescue', phase: 'carry' }],
      [16, { kind: 'rescue', phase: 'lower' }],
      [18, { kind: 'rescue', phase: 'blast' }],
      [22, { kind: 'rescue', phase: 'aid' }],
      [25.5, { kind: 'rescue', phase: 'revive' }],
    ],
  },
  bulwark: {
    seconds: 46,
    at: [
      [0, cue('hunt')],
      [9.7, cue('bulwark')],
      [9.7, effect('awakening')],
      [10.82, effect('roar')],
      [13, effect('bwWindup')],
      [14, effect('bwSlam')],
      ...every('plasma', 16, 26, 0.32),
      [27, effect('bwDeath')],
      [31.4, cue('release')],
    ],
  },
};

/** Each effect the rules and the score name, but the soldiers' falls and Fletcher's pass, which play by their own
 *  paths, most of the armory's, and `magout`, `husk`, `down` and `skitterDown`, which are not measured yet: each heard
 *  alone, as the rules ask it, for this long. Of the armory's, those the owner's recordings play in, and the blade's
 *  heavy strike. */
export const EFFECT_SECONDS = 4;
// prettier-ignore
export const EFFECTS = [
  'alarm', 'auto', 'awakening', 'beam', 'beaconDraw', 'beaconDrop', 'beaconLock', 'bladeDrawCrimson',
  'bladeHeavyCrimson', 'bladeImpactCrimson', 'bladeSheatheCrimson', 'blast', 'blindTap', 'boot', 'buzz',
  'bwCrack', 'bwDeath', 'bwDeathR', 'bwHatch', 'bwHit', 'bwOpen', 'bwRage', 'bwSeed', 'bwSlam', 'bwWindup', 'clear',
  'cloth', 'comm', 'convoy', 'crack', 'dash', 'deploy', 'doorBreak', 'doorHit1', 'doorHit2', 'doorHit3', 'doorHit4',
  'doorHit5', 'doorRush', 'dorsetReload', 'dorsetShot', 'ductLeft', 'ductRight', 'equip', 'fireBreacher0',
  'fireLongwatch0', 'fireMarshal0', 'flesh', 'fragBurst',
  'fragDraw', 'fragHit', 'fragRelease', 'gate', 'gatling', 'gun', 'hatchDrag', 'heal', 'hit', 'hullFlex', 'landing',
  'lock', 'looseGlass', 'nestRustle', 'plasma', 'reloadCrimson', 'reloadDorset', 'reloadGatling', 'reloadJovian',
  'reloadMarshal0', 'reloadSentry0',
  'reloadSaturnian', 'ricochet', 'rise', 'roar', 'rupture', 'scrape', 'skitter', 'step', 'supply', 'tag1',
  'tag2', 'tag3', 'throw', 'transmat', 'trauma', 'ventEast', 'ventWest', 'weak', 'wireSnap',
  'court.hold', 'court.step', 'court.ward', 'fight.defeat', 'fight.low', 'fight.near', 'fight.pick', 'fight.ready',
  'foe.bulwarkStep', 'foe.huskStep', 'foe.skitterRun', 'foe.soldierStep', 'loot.land', 'move.crouch',
  'flickerIdle', 'flickerCharge', 'flickerFire', 'flickerShift', 'flickerHurt', 'flickerStun', 'flickerDeath',
] as const;
