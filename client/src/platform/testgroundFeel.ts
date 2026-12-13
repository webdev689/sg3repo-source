// The testground's attack feel, as No Shores' test ground tries it: each effect laid over the swings and shots
// switched on or off and set stronger or weaker from the panel, kept in the browser, with its numbers shown to copy.
// The effects a blow must meet a foe to show (the hit-stop, the weapon's glow surging) wait for the fight.

/** Each effect on or off, and its sliders: 1 each as made. */
export interface Feel {
  readonly arc: boolean;
  readonly arcBrightness: number;
  readonly arcTrail: number;
  readonly kick: boolean;
  readonly kickStrength: number;
  readonly lunge: boolean;
  readonly lungeDistance: number;
  readonly light: boolean;
}

/** The feel as made: what the testground starts from. */
export const FEEL: Feel = {
  arc: true,
  arcBrightness: 1,
  arcTrail: 1,
  kick: true,
  kickStrength: 1,
  lunge: true,
  lungeDistance: 1,
  light: true,
};

type Switch = 'arc' | 'kick' | 'lunge' | 'light';
export type Slider = Exclude<keyof Feel, Switch>;

/** Each effect: its switch and name, and its sliders' names, labels, least and most (No Shores' panel's). */
export const EFFECTS: readonly (readonly [Switch, string, readonly (readonly [Slider, string, number, number])[]])[] = [
  [
    'arc',
    'Swing arc',
    [
      ['arcBrightness', 'Brightness', 0, 2],
      ['arcTrail', 'Trail', 0.25, 2.5],
    ],
  ],
  ['kick', 'Camera kick', [['kickStrength', 'Strength', 0, 2.5]]],
  ['lunge', 'Lunge', [['lungeDistance', 'Distance', 0, 2.5]]],
  ['light', 'Light', []],
];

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
      : sliders.length === 0
        ? `${label}: on`
        : `${label}: ${sliders.map(([key, slider]) => `${slider.toLowerCase()} ${feel[key]}`).join(', ')}`,
  ).join('; ');
