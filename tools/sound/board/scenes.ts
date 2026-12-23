// The sound board's scenes: each a moment of the game (tools/sound/moments.ts), what happens in it by the second, and
// the sounds to set in it.
import type { Kind } from './choices.ts';

export interface Scene {
  /** Its name in the page's address. */
  readonly id: string;
  readonly title: string;
  readonly about: string;
  readonly moment: string;
  readonly marks: readonly (readonly [number, string])[];
  readonly rows: readonly (readonly [Kind, string])[];
}

const sounds = (...names: string[]) => names.map((name) => ['sounds', name] as const);

export const SCENES: readonly Scene[] = [
  {
    id: 'outside',
    title: 'Walk outside',
    about: 'You walk, run and shoot on the flats, then a soldier walks by.',
    moment: 'outside',
    marks: [
      [1.5, 'You walk'],
      [7, 'You run'],
      [11, 'You shoot'],
      [16.5, 'A soldier walks'],
    ],
    rows: [...sounds('step.flats'), ['rooms', 'flats'], ['music', 'sky']],
  },
  {
    id: 'boss',
    title: 'Boss fight',
    about: 'The Bulwark wakes, attacks, opens its core and dies.',
    moment: 'bulwark',
    marks: [
      [3, 'It wakes'],
      [4.1, 'It roars'],
      [10, 'It winds up'],
      [11.4, 'Slam'],
      [13, 'You shoot'],
      [18.7, 'Its core opens'],
      [22, 'It seeds'],
      [26, 'It winds up'],
      [27.4, 'Slam'],
      [32.4, 'It dies'],
    ],
    rows: [
      ...sounds('awakening', 'roar', 'bwWindup', 'bwSlam', 'bwRage', 'bwDeath'),
      ['music', 'bulwark'],
      ...sounds('foe.bulwarkStep', 'bwHit', 'bwCrack', 'bwOpen', 'bwSeed', 'bwHatch'),
    ],
  },
  {
    id: 'lattice',
    title: 'Husks and Skitterlings',
    about: 'A Husk comes at you, then a Skitterling, then a pack of both.',
    moment: 'lattice',
    marks: [
      [1, 'A Husk comes'],
      [5.8, 'It strikes'],
      [6.8, 'You shoot it'],
      [8.4, 'It dies'],
      [10.4, 'A Skitterling comes'],
      [13.6, 'It strikes'],
      [15.3, 'It dies'],
      [17.2, 'A pack'],
    ],
    rows: sounds(
      'foe.huskCall',
      'husk',
      'foe.huskHurt',
      'down',
      'foe.huskStep',
      'foe.skitterCall',
      'skitter',
      'foe.skitterHurt',
      'skitterDown',
      'foe.skitterRun',
    ),
  },
  {
    id: 'flicker',
    title: 'Flicker',
    about: 'A Flicker finds you, charges, fires and blinks away. The second time, you shoot it down.',
    moment: 'flicker',
    marks: [
      [1, 'It listens'],
      [1.65, 'It charges'],
      [2.8, 'It fires'],
      [3.48, 'It blinks away'],
      [4.5, 'You shoot it'],
      [6, 'It shatters'],
    ],
    rows: sounds(
      'flickerIdle',
      'flickerCharge',
      'flickerFire',
      'flickerShift',
      'flickerHurt',
      'flickerStun',
      'flickerDeath',
    ),
  },
  {
    id: 'boost',
    title: 'Boost jump',
    about: 'Three jumps with the boost pack. The marks show when the jets fire and when you land.',
    moment: 'boost',
    marks: [2.5, 6, 9.5].flatMap((from): [number, string][] => [
      [from + 0.2, 'Jets fire'],
      [from + 1.3, 'You land'],
    ]),
    rows: sounds('dash', 'landing', 'boot'),
  },
  {
    id: 'recorder',
    title: 'Recorder',
    about: 'The two recordings with a creature on them.',
    moment: 'recorder',
    marks: [
      [2.2, 'Iles’s recording'],
      [12.7, 'Reyes’s recording'],
    ],
    rows: [
      ['recorded', 'lattice'],
      ['recorded', 'scream'],
      ['recorded', 'screech'],
      ['recorded', 'static'],
    ],
  },
  {
    id: 'wreck',
    title: 'Wreck fight',
    about: 'A fight breaks into the quiet of the wreck, then ends.',
    moment: 'ambush',
    marks: [
      [8.5, 'Enemies close in'],
      [17, 'The last one falls'],
      [20.3, 'The fight is over'],
    ],
    rows: [
      ['music', 'hunt'],
      ['music', 'signal'],
      ['rooms', 'gallery'],
    ],
  },
  {
    id: 'relays',
    title: 'Relay fight',
    about: 'Two fights out on the flats, with quiet between them.',
    moment: 'flats',
    marks: [
      [10.5, 'A fight starts'],
      [23.4, 'It is over'],
      [29.1, 'Another starts'],
      [41.4, 'It is over'],
    ],
    rows: [
      ['music', 'siege'],
      ['music', 'sky'],
      ['rooms', 'flats'],
    ],
  },
];
