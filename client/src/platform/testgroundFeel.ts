// The testground's attack feel, as No Shores' test ground tries it: each effect laid over the swings and shots
// switched on or off and set stronger or weaker from the panel, kept in the browser, with its numbers shown to copy.
// The effects a blow or a shot must meet a foe to show (the hit-stop, the weapon's glow surging, the hit marker) wait
// for the fight, and the light the brightest effects cast round them waits for a light layer of the testground's own.

/** Each effect on or off, and its sliders: 1 each as made. The swings' effects are No Shores'; the shots' are No
 *  Shores' (the rifle's rise, the muzzle's flash, sparks and ground light, the tracer, and where it stops the star,
 *  the dust and chips and the hole) with the owner's shooting feel laid over them (the view's kick and shake, the
 *  rifle's punch, the crosshair's bloom, the flash's light on the hands, the muzzle's glow, the bolt, and where it
 *  stops the sparks and the scorch). */
export interface Feel {
  readonly arc: boolean;
  readonly arcBrightness: number;
  readonly arcTrail: number;
  readonly kick: boolean;
  readonly kickStrength: number;
  readonly lunge: boolean;
  readonly lungeDistance: number;
  readonly viewKick: boolean;
  readonly viewKickStrength: number;
  readonly viewKickSide: number;
  readonly viewKickSpeed: number;
  readonly shake: boolean;
  readonly shakeStrength: number;
  readonly shakeLength: number;
  readonly rise: boolean;
  readonly riseStrength: number;
  readonly punch: boolean;
  readonly punchStrength: number;
  readonly bloom: boolean;
  readonly bloomSpread: number;
  readonly bloomSettle: number;
  readonly lit: boolean;
  readonly litLift: number;
  readonly litTint: number;
  readonly glow: boolean;
  readonly glowSize: number;
  readonly flash: boolean;
  readonly flashSize: number;
  readonly flashBrightness: number;
  readonly sparks: boolean;
  readonly sparksSpeed: number;
  readonly pool: boolean;
  readonly poolBrightness: number;
  readonly bolt: boolean;
  readonly boltWidth: number;
  readonly boltLinger: number;
  readonly tracer: boolean;
  readonly tracerBrightness: number;
  readonly tracerStreak: number;
  readonly tracerLinger: number;
  readonly burst: boolean;
  readonly burstSpeed: number;
  readonly star: boolean;
  readonly starSize: number;
  readonly thrown: boolean;
  readonly thrownSpeed: number;
  readonly scorch: boolean;
  readonly scorchLinger: number;
  readonly holes: boolean;
  readonly holesLinger: number;
}

type Switch =
  | 'arc'
  | 'kick'
  | 'lunge'
  | 'viewKick'
  | 'shake'
  | 'rise'
  | 'punch'
  | 'bloom'
  | 'lit'
  | 'glow'
  | 'flash'
  | 'sparks'
  | 'pool'
  | 'bolt'
  | 'tracer'
  | 'burst'
  | 'star'
  | 'thrown'
  | 'scorch'
  | 'holes';
export type Slider = Exclude<keyof Feel, Switch>;
/** An effect: its switch and name, and its sliders' names, labels, least and most. */
export type Effect = readonly [Switch, string, readonly (readonly [Slider, string, number, number])[]];

/** The ranges No Shores' panel gives: a brightness from none to twice, a length from a quarter to two and a half
 *  times, a strength from none to two and a half times. */
const BRIGHTNESS = [0, 2] as const;
const LENGTH = [0.25, 2.5] as const;
const STRENGTH = [0, 2.5] as const;

/** The effects in the panel's two groups, the swings' (No Shores' panel's) and the shots'. */
export const GROUPS: readonly (readonly [string, readonly Effect[]])[] = [
  [
    'Swings',
    [
      [
        'arc',
        'Swing arc',
        [
          ['arcBrightness', 'Brightness', ...BRIGHTNESS],
          ['arcTrail', 'Trail', ...LENGTH],
        ],
      ],
      ['kick', 'Camera kick', [['kickStrength', 'Strength', ...STRENGTH]]],
      ['lunge', 'Lunge', [['lungeDistance', 'Distance', ...STRENGTH]]],
    ],
  ],
  [
    'Shots',
    [
      [
        'viewKick',
        'View kick',
        [
          ['viewKickStrength', 'Strength', ...STRENGTH],
          ['viewKickSide', 'Side', ...STRENGTH],
          ['viewKickSpeed', 'Speed', ...LENGTH],
        ],
      ],
      [
        'shake',
        'Shake',
        [
          ['shakeStrength', 'Strength', ...STRENGTH],
          ['shakeLength', 'Length', ...LENGTH],
        ],
      ],
      ['rise', 'Rifle rise', [['riseStrength', 'Strength', ...STRENGTH]]],
      ['punch', 'Rifle punch', [['punchStrength', 'Strength', ...STRENGTH]]],
      [
        'bloom',
        'Crosshair bloom',
        [
          ['bloomSpread', 'Spread', ...STRENGTH],
          ['bloomSettle', 'Settle', ...LENGTH],
        ],
      ],
      [
        'lit',
        'Flash light',
        [
          ['litLift', 'Lift', ...STRENGTH],
          ['litTint', 'Tint', ...BRIGHTNESS],
        ],
      ],
      ['glow', 'Muzzle glow', [['glowSize', 'Size', ...LENGTH]]],
      [
        'flash',
        'Muzzle flash',
        [
          ['flashSize', 'Size', ...LENGTH],
          ['flashBrightness', 'Brightness', ...BRIGHTNESS],
        ],
      ],
      ['sparks', 'Muzzle sparks', [['sparksSpeed', 'Speed', ...LENGTH]]],
      ['pool', 'Ground light', [['poolBrightness', 'Brightness', ...BRIGHTNESS]]],
      [
        'bolt',
        'Bolt',
        [
          ['boltWidth', 'Width', ...LENGTH],
          ['boltLinger', 'Linger', ...LENGTH],
        ],
      ],
      [
        'tracer',
        'Tracer',
        [
          ['tracerBrightness', 'Brightness', ...BRIGHTNESS],
          ['tracerStreak', 'Streak', ...LENGTH],
          ['tracerLinger', 'Linger', ...LENGTH],
        ],
      ],
      ['burst', 'Impact sparks', [['burstSpeed', 'Speed', ...LENGTH]]],
      ['star', 'Impact star', [['starSize', 'Size', ...LENGTH]]],
      ['thrown', 'Dust and chips', [['thrownSpeed', 'Speed', ...LENGTH]]],
      ['scorch', 'Scorch', [['scorchLinger', 'Linger', ...LENGTH]]],
      ['holes', 'Holes', [['holesLinger', 'Linger', ...LENGTH]]],
    ],
  ],
];
/** Every effect, the swings' then the shots'. */
export const EFFECTS: readonly Effect[] = GROUPS.flatMap(([, effects]) => effects);

/** The feel as made, every effect on and every slider 1: what the testground starts from. */
export const FEEL = Object.fromEntries(
  EFFECTS.flatMap(([name, , sliders]) => [[name, true], ...sliders.map(([key]) => [key, 1])]),
) as unknown as Feel;

/** The feel kept as `text`, each number held to its slider's range; as made where anything is missing. */
export function feelOf(text: string | null): Feel {
  let kept: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(text ?? 'null');
    if (parsed && typeof parsed === 'object') kept = parsed as Record<string, unknown>;
  } catch {
    // Text that is not a feel leaves the feel as made.
  }
  const feel: Record<string, number | boolean> = { ...FEEL };
  for (const [name, , sliders] of EFFECTS) {
    if (typeof kept[name] === 'boolean') feel[name] = kept[name];
    for (const [key, , least, most] of sliders) {
      const value = kept[key];
      if (typeof value === 'number' && Number.isFinite(value)) feel[key] = Math.min(most, Math.max(least, value));
    }
  }
  return feel as unknown as Feel;
}

/** The feel's numbers as a line to copy. */
export const feelLine = (feel: Feel): string =>
  EFFECTS.map(([name, label, sliders]) =>
    !feel[name]
      ? `${label}: off`
      : `${label}: ${sliders.map(([key, slider]) => `${slider.toLowerCase()} ${feel[key]}`).join(', ')}`,
  ).join('; ');
