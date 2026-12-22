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
  | { readonly kind: 'ear'; readonly ear: { readonly x: number; readonly z: number; readonly yaw: number } }
  | { readonly kind: 'home'; readonly action: 'transmit' | 'stop' | number }
  | {
      readonly kind: 'blurb';
      readonly line: { speaker: string; text: string; duration: number; channel: 'near' | 'radio' | 'recording' };
    }
  | {
      readonly kind: 'aftermath';
      readonly cue:
        'prepare' | { actor: number; take: string; direction: number; at: readonly [number, number]; gain: number };
    };

export interface Moment {
  /** How long it is heard, seconds. */
  readonly seconds: number;
  /** What the game tells its score, each at its second. */
  readonly at: readonly (readonly [number, Told])[];
  /** The opening film's own score, as the film plays it, in place of the game's. */
  readonly opening?: true;
  /** The survey's flyover too: what the camera passes, as the game follows it (client/src/game/surveyTrack.ts). */
  readonly flyover?: true;
  /** The armoured pass too, from its first engine at this second (client/src/game/pantherTrack.ts). */
  readonly armour?: number;
}

const cue = (name: string): Told => ({ kind: 'cue', name });
const effect = (voice: string, pan = 0): Told => ({ kind: 'fx', voice, pan });
/** An enemy's sound, `x` metres east and `z` south of where the player stood. */
const foe = (voice: string, x: number, z: number): Told => ({ kind: 'fx', voice, pan: 0, at: [x, z] });
const say = (speaker: string, channel: 'near' | 'radio' | 'recording', text: string, duration: number): Told => ({
  kind: 'blurb',
  line: { speaker, channel, text, duration },
});
const fall = (actor: number, take: string, x: number, z: number): Told => ({
  kind: 'aftermath',
  cue: { actor, take, direction: 0, at: [x, z], gain: take === 'wound' ? 0.29 : 0.56 },
});
const home = (action: 'transmit' | 'stop' | number): Told => ({ kind: 'home', action });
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
  vessel: { seconds: 80, at: [[0, cue('vessel')]] },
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
  // Each maker's guns at their own rate, and the reload that follows, over the wreck's fight.
  guns: {
    seconds: 40,
    at: [
      [0, cue('hunt')],
      ...every('plasma', 1, 4, 0.32),
      [4.4, effect('reloadCrimson')],
      ...every('fireClaret0', 8, 10.7, 60 / 780),
      [11, effect('reloadClaret0')],
      ...every('fireWarden0', 14, 17, 60 / 78),
      [17.6, effect('reloadWarden0')],
      ...every('fireThresher0', 21, 24, 60 / 240),
      [24.4, effect('reloadThresher0')],
      ...every('fireSentry0', 28, 30.7, 60 / 780),
      [31, effect('reloadSentry0')],
      ...every('fireMarshal0', 34, 36.5, 60 / 100),
      [37, effect('reloadMarshal0')],
    ],
  },
  // The wreck's door gives way, at the breach's own times (crates/mission/src/contact.rs).
  door: {
    seconds: 14,
    at: [
      [0, cue('signal')],
      [2, effect('ventWest', -0.6)],
      [3.4, effect('ventEast', 0.6)],
      [5.55, effect('doorHit1', -0.2)],
      [6.25, effect('doorHit2', 0.13)],
      [6.58, effect('doorHit3', 0.05)],
      [8.05, effect('doorHit4', -0.14)],
      [8.63, effect('doorHit5', 0.09)],
      [9.2, effect('doorBreak')],
      [9.62, effect('doorRush')],
    ],
  },
  // The relays under fire: soldiers fall near and far while the armour comes in and Fletcher passes over it.
  siege: {
    seconds: 40,
    armour: 4,
    at: [
      [0, { kind: 'aftermath', cue: 'prepare' }],
      [0, cue('siege')],
      ...every('gatling', 2, 6, 0.12),
      [3, foe('dorsetShot', 6, -18)],
      [3.4, foe('dorsetShot', 6, -18)],
      [4.2, fall(1, 'chest', 6, -18)],
      [7, fall(2, 'crawl', -9, -14)],
      [9, foe('dorsetShot', -14, -40)],
      [9.6, fall(3, 'gib', -14, -40)],
      ...every('gatling', 12, 15, 0.12),
      [15.4, fall(4, 'leg', 3, -12)],
    ],
  },
  // Voices: Venn by radio over a fight, a teammate's recorder in the quiet, and Venn aboard over the vessel's theme.
  voices: {
    seconds: 34,
    at: [
      [0, cue('hunt')],
      ...every('plasma', 1, 9, 0.32),
      [3, say('Venn', 'radio', 'Hold the turbine. They are coming through the west duct.', 4)],
      [11, cue('signal')],
      [14, say('Okafor', 'recording', 'We sealed it behind us. Nobody is getting that door open again.', 4.6)],
      [21, cue('vessel')],
      [25, say('Venn', 'near', 'You came back. Take a breath, then tell me what you saw.', 4.4)],
    ],
  },
  // The way home: the flight, aboard, down to Sol Court on foot and back up to the deck.
  homeward: {
    seconds: 64,
    at: [
      [0, cue('sky')],
      [7.3, cue('arrival')],
      [17.7, cue('vessel')],
      [32, home('transmit')],
      [34.2, home(57)],
      ...every('court.step', 38, 48, 0.46),
      [50, home('transmit')],
      [52.2, home('stop')],
      [52.2, cue('vessel')],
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
 *  paths in `siege`: each heard alone, as the rules ask it, for this long. Of each fitted gun its first frame, whose
 *  takes its second plays faster, and of the blade one maker's. */
export const EFFECT_SECONDS = 4;
// prettier-ignore
const GUNS = [
  'Claret', 'Sanguine', 'Rouge', 'Insurgent', 'Carmine', 'Horizon', 'Firmament', 'Oracle', 'Warden', 'Undertow',
  'Furrow', 'Thresher', 'Solstice', 'Sickle', 'Equinox', 'Sentry', 'Barrage', 'Longwatch', 'Breacher', 'Marshal',
];
// prettier-ignore
export const EFFECTS: readonly string[] = [
  ...GUNS.flatMap((gun) => [`fire${gun}0`, `reload${gun}0`]),
  'alarm', 'auto', 'awakening', 'beaconDraw', 'beaconDrop', 'beaconLock', 'beam', 'bladeAerialCrimson',
  'bladeDrawCrimson', 'bladeHeavyCrimson', 'bladeImpactCrimson', 'bladeLight1Crimson', 'bladeLight2Crimson',
  'bladeLight3Crimson', 'bladeQuickCrimson', 'bladeSheatheCrimson', 'bladeSprintCrimson', 'blast', 'blindTap',
  'boot', 'buzz', 'bwCrack', 'bwDeath', 'bwDeathR', 'bwHatch', 'bwHit', 'bwOpen', 'bwRage', 'bwSeed', 'bwSlam',
  'bwWindup', 'clear', 'click', 'cloth', 'comm', 'convoy', 'court.hold', 'court.step', 'court.ward', 'crack',
  'dash', 'deploy', 'doorBreak', 'doorHit1', 'doorHit2', 'doorHit3', 'doorHit4', 'doorHit5', 'doorRush',
  'dorsetReload', 'dorsetShot', 'down', 'ductLeft', 'ductRight', 'equip', 'fight.defeat', 'fight.low', 'fight.near',
  'fight.pick', 'fight.ready', 'flesh', 'flickerCharge', 'flickerDeath', 'flickerFire', 'flickerHurt',
  'flickerIdle', 'flickerShift', 'flickerStun', 'flyby', 'foe.bulwarkStep', 'foe.huskStep', 'foe.skitterRun',
  'foe.soldierStep', 'fragBurst', 'fragDraw', 'fragHit', 'fragRelease', 'gate', 'gatling', 'gun', 'hatchDrag',
  'heal', 'hit', 'hullFlex', 'husk', 'landing', 'lock', 'looseGlass', 'loot.land', 'magout', 'move.crouch',
  'nestRustle', 'plasma', 'reloadCrimson', 'reloadDorset', 'reloadGatling', 'reloadJovian', 'reloadSaturnian',
  'ricochet', 'rise', 'roar', 'rupture', 'scrape', 'skitter', 'skitterDown', 'step', 'supply', 'tag1', 'tag2',
  'tag3', 'throw', 'transmat', 'trauma', 'ventEast', 'ventWest', 'weak', 'wireSnap',
];
