// What the sound bench (bench.ts) plays and measure.ts measures: the opening film's score, and the game's own score
// told what the game tells it, at the rules' own cadences: a walking step every 0.46 s and a running one every 0.31 s
// (crates/mission/src/tick.rs), and the Crimson's round every 0.32 s and its reload (crates/mission/src/tables.rs).
import type { Ground, PlanetMusic } from '../../client/src/platform/planetMusic.ts';
import { SOUNDS, takesOf, type Sound } from '../../client/src/platform/soundSheet.ts';

type Room = 'duct' | 'steel' | 'hold' | 'tunnel' | 'stone' | 'chamber';
type Mood = 'aggressive' | 'panicked' | 'nervous' | 'exhausted' | 'injured' | 'relieved';

/** What a moment tells the game's score, by its commands (`ScoreCommand`, client/src/platform/messages.ts): of the
 *  rescue, the phase its pose has come to, which the bench places. */
export type Told =
  | { readonly kind: 'cue'; readonly name: string }
  | {
      readonly kind: 'crewLine';
      readonly step: 'axis' | 'chase' | 'tank';
      readonly who: string;
      readonly text: string;
      readonly born: number;
      readonly end: number;
    }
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
  | { readonly kind: 'reflections'; readonly mode: Room }
  | {
      readonly kind: 'blurb';
      readonly line: {
        speaker: string;
        identity?: string;
        text: string;
        script?: string;
        duration: number;
        channel: 'near' | 'radio' | 'recording';
        mood?: Mood;
        room?: 'cabin' | 'cavern' | 'helmet';
      };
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
  /** The chase's vehicles too (client/src/game/heldTrack.ts). */
  readonly road?: true;
  /** Films of the finale too, each from its second (client/src/mission/scene/filmSound.ts). */
  readonly films?: readonly (readonly [at: number, step: 'depart' | 'axis' | 'boarding' | 'foundries' | 'meeting'])[];
  /** A commander's calls too, one after another: the Fletcher's, or the vessel's (client/src/game/strikeTrack.ts). */
  readonly calls?: 'jets' | 'vessel';
  /** An ordnance weapon called down, taken and used, with its pack after it (client/src/game/heavyTrack.ts). */
  readonly weapon?: 'Flamethrower' | 'Lobber';
  /** A mission on this planet: its own music and air (client/src/game/airTrack.ts) as the player walks there. */
  readonly planet?: PlanetMusic;
}

const cue = (name: string): Told => ({ kind: 'cue', name });
/** The captions in finale.rs. The game still decides how each line is delivered. */
const crewLine = (
  born: number,
  span: number,
  who: string,
  text: string,
  step: 'axis' | 'chase' | 'tank' = 'axis',
): [number, Told] => [born, { kind: 'crewLine', step, who, text, born, end: born + span }];
const effect = (voice: string, pan = 0): Told => ({ kind: 'fx', voice, pan });
/** An enemy's sound, `x` metres east and `z` south of where the player stood. */
const foe = (voice: string, x: number, z: number): Told => ({ kind: 'fx', voice, pan: 0, at: [x, z] });
const say = (speaker: string, channel: 'near' | 'radio' | 'recording', text: string, duration: number): Told => ({
  kind: 'blurb',
  line: { speaker, channel, text, duration },
});
/** A burst in an Expedition's room and a squad call after it, the player's own or by radio (fieldSpeech.ts). */
const room = (mode: Room, from: number, text: string, mood: Mood, radio?: 'cabin' | 'cavern'): [number, Told][] => [
  [from, { kind: 'reflections', mode }],
  ...every('plasma', from + 0.5, from + 1.4, 0.32),
  [
    from + 1.8,
    {
      kind: 'blurb',
      line: {
        ...{ speaker: 'Rook', identity: 'soldier/31', text, mood, duration: 1.9 },
        ...{ channel: radio ? 'radio' : 'near', room: radio ?? 'helmet' },
      },
    },
  ],
];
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

/** A mission on `id`: the quiet, a place that is held and a job begun there, the fight, the job done, and the way out
 *  called and come. */
const visit = (id: string, ground: Ground): Moment => ({
  seconds: 62,
  at: [
    [0, cue('planet.calm')],
    [16, cue('planet.near')],
    [18, effect('job.start')],
    [26, cue('planet.fight')],
    ...every('plasma', 27, 37, 0.32),
    [36, effect('job.done')],
    [39, cue('planet.near')],
    [44, effect('exit.call')],
    [44, cue('planet.last')],
    [56, effect('exit.here')],
  ],
  planet: { id, ground, seed: 4 },
});

export const MOMENTS: Readonly<Record<string, Moment>> = {
  'planet.spore': visit('briar', 'spore'),
  'planet.frost': visit('tern', 'frost'),
  'planet.cinder': visit('rusk', 'cinder'),
  'planet.ocean': visit('mire', 'ocean'),
  'planet.desert': visit('bastion', 'desert'),
  'planet.crystal': visit('suture', 'crystal'),
  'planet.storm': visit('kestrel', 'storm'),
  // A box refill and a drone launch. Each commits 0.54 s into the raise plus 0.50 s into use.
  fieldUtilities: {
    seconds: 7,
    at: [
      [1, effect('utility.unclip')],
      [2.04, effect('utility.supply')],
      [4, effect('utility.unclip')],
      [5.04, effect('utility.ready')],
    ],
  },
  // The yard: the tool off the ring, the repair, the recruits, and the Panther starting.
  yard: {
    seconds: 24,
    at: [
      [0, cue('mend')],
      [2, foe('deploy', 0, -6)],
      [4, effect('supply')],
      [6, effect('utility.start')],
      [10, foe('arrive', 3, -8)],
      [10.5, foe('arrive', 3, -8)],
      ...every('allyShot', 12, 14, 0.12),
      [17, effect('utility.stop')],
      [17.1, foe('engineStart', 0, -3)],
      [21, effect('board')],
    ],
  },
  // On the road: one Panther closes, warns, fires and is destroyed, and then the Meerkat comes down, wakes, and fires
  // until its breech is hit.
  chase: {
    seconds: 46,
    at: [
      [0, cue('chase')],
      crewLine(1.62, 2.8, 'Kovac', 'Hold on to your helmets!', 'chase'),
      [3, foe('raiderRev', 6, -40)],
      ...every('turretShot', 4, 7.4, 0.13),
      ...every('hullHit', 4.1, 7.4, 0.26).map(([time]): [number, Told] => [time, foe('hullHit', 3, -30)]),
      [5, foe('raiderLay', 3, -30)],
      ...every('raiderShot', 5.95, 6.68, 0.14).map(([time]): [number, Told] => [time, foe('raiderShot', 3, -28)]),
      [7.5, foe('wreck', 3, -26)],
      [10, effect('turretHot')],
      crewLine(10.7, 2.8, 'Adair', 'We’re taking on water!', 'chase'),
      [14, cue('tank')],
      [14, effect('engineFails')],
      crewLine(14, 3.2, 'Adair', 'Shit, we’re losing power.', 'tank'),
      [17.4, foe('dropCall', 16, 49)],
      crewLine(17.4, 2.8, 'Moss', 'We got a Meerkat incoming!', 'tank'),
      [19.79, foe('dropLand', 16, 17)],
      crewLine(20.4, 5.4, 'Venn', 'Wait for it to fire. Its breech opens to load.', 'tank'),
      [20.64, foe('tankWake', 16, 6)],
      [23.7, foe('tankLay', 1, -15)],
      [25.4, foe('cannon', 0, -24)],
      crewLine(25.42, 2.6, 'Moss', 'Breech open! Hit it now!', 'tank'),
      [25.6, foe('shellBurst', 4, -4)],
      ...every('turretShot', 26.4, 29, 0.13),
      ...every('hullHit', 26.5, 28, 0.26).map(([time]): [number, Told] => [time, foe('hullHit', 0, -28)]),
      [28.02, foe('breechShut', 0, -28)],
      ...every('hullGuard', 28.1, 29, 0.13).map(([time]): [number, Told] => [time, foe('hullGuard', 0, -28)]),
      [34, foe('ram', -3, -4)],
      [37, foe('spoiled', 0, -26)],
      [40, foe('wreck', 0, -26)],
      crewLine(40, 3.4, 'Moss', 'We’re in the clear boys!', 'tank'),
    ],
    road: true,
  },
  // The drive out of the yard; the whole film of the Axis; and the vessel, from the dead to the last order.
  depart: { seconds: 14, at: [[0, cue('depart')]], films: [[0, 'depart']] },
  axis: { seconds: 57, at: [[0, cue('axis')]], films: [[0, 'axis']] },
  // Measure the eight spoken lines against the same scene without speech. Venn's last two break up in static.
  axisCrew: {
    seconds: 57,
    at: [
      [0, cue('axis')],
      crewLine(1.2, 3.2, 'Kovac', 'Alright, everyone out.'),
      crewLine(6.4, 3.8, 'Venn', 'You’re all clear. Let’s get you boys home.'),
      crewLine(11.8, 3.4, 'Adair', 'What the hell is Dorset’s problem?'),
      crewLine(17, 3, 'Venn', 'Abnormal readings. Stand by.'),
      crewLine(21.4, 2.6, 'Moss', 'Guys.. what is that?'),
      crewLine(28.6, 2.2, 'Kovac', 'RUN!'),
      crewLine(38.4, 3.6, 'Venn', '*radio static* team? *radio static* report'),
      crewLine(50.2, 3.4, 'Venn', '*radio static* team? *radio static* report'),
    ],
    films: [[0, 'axis']],
  },
  boarding: {
    seconds: 50,
    at: [
      [0, cue('elegy')],
      [42, cue('vessel')],
    ],
    films: [[0, 'boarding']],
  },
  foundries: {
    seconds: 45,
    at: [
      [0, cue('terms')],
      [34, cue('vessel')],
    ],
    films: [
      [0, 'foundries'],
      [34, 'meeting'],
    ],
  },
  // Each music of the finale giving way to the next, as its steps do.
  finale: {
    seconds: 74,
    at: [
      [0, cue('siege')],
      [6.3, cue('mend')],
      [14.1, cue('depart')],
      [27.1, cue('chase')],
      [37.5, cue('tank')],
      [46.9, cue('axis')],
      [55.2, cue('elegy')],
      [64.7, cue('vessel')],
    ],
  },
  // The film and then its title loop once through, as the film's score file holds them.
  opening: { seconds: 168, at: [], opening: true },
  title: { seconds: 40, at: [[0, cue('title')]] },
  pumps: { seconds: 24, at: [[0, cue('pumps')]] },
  quarantine: { seconds: 24, at: [[0, cue('quarantine')]] },
  walk: { seconds: 20, at: [[0, cue('wreck')], ...every('step', 2, 20, 0.46)] },
  // Out on the flats: a walk, a run, a run under fire and one soldier's steps close by, over the wind and the music.
  outside: {
    seconds: 20,
    at: [
      [0, cue('sky')],
      ...every('step', 1.5, 7, 0.46),
      ...every('step', 7, 16, 0.31),
      ...every('plasma', 11, 14, 0.32),
      ...every('foe.soldierStep', 16.5, 19, 0.46),
    ],
  },
  // Three jumps into the boost: the jets fire just after the feet leave and the feet land 1.1 s after that
  // (crates/mission/src/traversal/flight.rs), the last landing hard.
  boost: {
    seconds: 14,
    at: [
      [0, cue('sky')],
      ...every('step', 1, 2.2, 0.31),
      ...[2.5, 6, 9.5].flatMap((from): [number, Told][] => [
        [from, effect('boot')],
        [from + 0.2, effect('dash')],
        [from + 1.3, effect('landing')],
        ...every('step', from + 1.7, from + 3.1, 0.31),
      ]),
    ],
  },
  // Each of the four rooms for longer than its music, a take of 19 or 38 s, to hear what is left after it.
  survey: { seconds: 45, at: [[0, cue('survey')]], flyover: true },
  gallery: { seconds: 45, at: [[0, cue('wreck')]] },
  vault: { seconds: 45, at: [[0, cue('release')]] },
  vessel: { seconds: 120, at: [[0, cue('vessel')]] },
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
  // An Expedition's six rooms, each with its own echoes (client/src/page/shiftAcoustics.ts), and a call in each.
  expedition: {
    seconds: 26,
    at: [
      [0, cue('wreck')],
      ...room('duct', 1, 'Too close! Shift fire!', 'aggressive'),
      ...room('steel', 5, 'Man down!', 'panicked', 'cabin'),
      ...room('hold', 9, 'I’m running low.', 'nervous'),
      ...room('tunnel', 13, 'I’ve got you. Hold on.', 'exhausted', 'cavern'),
      ...room('stone', 17, 'I’m up. Thank you.', 'injured'),
      ...room('chamber', 21, 'God, my hands are shaking.', 'relieved', 'cavern'),
    ],
  },
  // The way home: the flight, aboard, down to Sol Court on foot and back up to the deck.
  homeward: {
    seconds: 64,
    at: [
      [0, cue('sky')],
      [7.3, cue('elegy')],
      [17.7, cue('vessel')],
      [32, home('transmit')],
      [34.2, home(57)],
      ...every('court.step', 38, 48, 0.46),
      [50, home('transmit')],
      [52.2, home('stop')],
      [52.2, cue('vessel')],
    ],
  },
  // A Husk and then a Skitterling come, call, are shot, strike and fall, and then a pack of both.
  lattice: {
    seconds: 27,
    at: [
      [0, cue('signal')],
      [1, foe('foe.huskCall', -7, -9)],
      ...every('foe.huskStep', 2, 5.5, 0.62),
      [3.6, foe('foe.huskCall', -3, -6)],
      [5.8, foe('husk', -1, -2)],
      ...every('plasma', 6.8, 8.6, 0.32),
      ...[6.8, 7.44, 8.08].map((second): [number, Told] => [second, foe('foe.huskHurt', -1, -4)]),
      [8.4, foe('down', -1, -4)],
      [10.4, foe('foe.skitterCall', 7, -8)],
      ...every('foe.skitterRun', 11, 13.4, 0.5),
      [12, foe('foe.skitterCall', 4, -5)],
      [13.6, foe('skitter', 1, -2)],
      ...every('plasma', 14.4, 15.4, 0.32),
      ...[14.4, 15.04].map((second): [number, Told] => [second, foe('foe.skitterHurt', 1, -3)]),
      [15.36, foe('skitterDown', 1, -3)],
      [17.2, foe('foe.huskCall', -6, -7)],
      [17.9, foe('foe.skitterCall', 5, -8)],
      ...every('foe.huskStep', 18, 23, 0.55),
      [18.8, foe('husk', -2, -3)],
      [19.6, foe('skitter', 2, -3)],
      ...every('plasma', 20, 24.6, 0.32),
      [20.4, foe('foe.huskHurt', -2, -4)],
      [21, foe('husk', 1, -3)],
      [21.7, foe('down', -2, -4)],
      [22.3, foe('skitter', -2, -2)],
      [22.9, foe('skitterDown', -2, -3)],
      [23.4, foe('foe.huskHurt', 1, -3)],
      [24.2, foe('down', 1, -3)],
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
  airstrikes: { seconds: 20, at: [[0, cue('signal')]], calls: 'jets' },
  orbital: { seconds: 60, at: [[0, cue('signal')]], calls: 'vessel' },
  flamethrower: { seconds: 22, at: [[0, cue('signal')]], weapon: 'Flamethrower' },
  lobber: { seconds: 22, at: [[0, cue('signal')]], weapon: 'Lobber' },
  bulwark: {
    seconds: 46,
    at: [
      [0, cue('signal')],
      [3, cue('bulwark')],
      [3, effect('awakening')],
      [4.12, effect('roar')],
      ...every('foe.bulwarkStep', 7, 9.5, 1.1),
      [10, foe('bwWindup', 0, -9)],
      [11.4, foe('bwSlam', 0, -5)],
      ...every('plasma', 13, 18, 0.32),
      ...every('bwHit', 13.05, 18, 0.32),
      [18.1, foe('bwCrack', 0, -8)],
      [18.6, foe('bwOpen', 0, -8)],
      [18.7, foe('bwRage', 0, -8)],
      [22, foe('bwSeed', 0, -8)],
      [24, foe('bwHatch', -3, -6)],
      [24.6, foe('husk', -3, -5)],
      [26, foe('bwWindup', 0, -8)],
      [27.4, foe('bwSlam', 0, -4)],
      ...every('plasma', 29, 32, 0.32),
      ...every('bwHit', 29.05, 32, 0.32),
      [32.4, effect('bwDeath')],
      [37, cue('release')],
    ],
  },
};

/** Each sound of the sheet, heard alone for this long, but those that play by a path of their own: Fletcher's pass in
 *  `siege`, the flight's in `survey`, the field tools' and the menus'. Of the blade one maker's. */
export const EFFECT_SECONDS = 6;
const ELSEWHERE = /^(?:utility\.|menu\.|court\.(?:buy|refuse)$|(?:panthers|strafe|survey)$)/;
/** The seconds a shell is heard coming in, and until the jet is overhead: the two sounds of a strike that lead up to
 *  something. */
export const STRIKE_AFTER: Readonly<Record<string, number>> = { 'strike.whistle': 1.15, 'strike.flyby': 1.68 };
/** What the game asks for the sheet's sound `name` by. */
export const asked = (name: string): string => (name.startsWith('blade') ? name + 'Crimson' : name);
export const EFFECTS: readonly string[] = Object.keys(SOUNDS).filter((name) => !ELSEWHERE.test(name));
/** Each of them and each of its takes: the name it is measured by, the sound's, and which take it is. */
export const TAKES: readonly (readonly [key: string, name: string, take: number])[] = EFFECTS.flatMap((name) =>
  [...(SOUNDS[name]!.sfx === undefined ? (SOUNDS[name]!.takes ?? [0]) : [0]).keys()].map(
    (take) => [take ? `${name}.${take + 1}` : name, name, take] as const,
  ),
);
/** The sheet's line for the sound `name` as if its one take were the `take`th. */
export function onlyTake(name: string, take: number): Sound {
  const { takes, ...line } = SOUNDS[name]!;
  if (line.sfx !== undefined) return SOUNDS[name]!;
  return takes ? { ...line, recording: takesOf(SOUNDS[name]!)[take]!, level: line.level + takes[take]! } : line;
}
