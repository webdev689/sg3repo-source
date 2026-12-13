// Third person's aiming view, placed by hand in the testground as No Shores' test ground places it: how far right of
// the head the camera stands (left of it below zero), how far behind and above, and how far it zooms. The panel
// keeps the place in the browser and shows its numbers to copy into the game's own; it can hold the camera in the
// aiming view while they are set.

/** Where third person's aiming camera stands about the head (metres) and how far it zooms. */
export interface AimPlace {
  readonly shoulder: number;
  readonly back: number;
  readonly up: number;
  readonly thirdZoom: number;
}

/** No Shores' place (`AIM` in its player camera), which the owner approved. */
export const AIM_PLACE: AimPlace = { shoulder: 0.8, back: 3, up: 0.25, thirdZoom: 1.3 };

/** Each number the panel sets: its name, its label, and its least and most (No Shores' panel's). */
export const AIM_SLIDERS = [
  ['shoulder', 'Right of the head (m)', -1.5, 1.5],
  ['back', 'Behind the head (m)', 0, 4],
  ['up', 'Above the head (m)', -0.5, 1.5],
  ['thirdZoom', 'Zoom', 1, 2.5],
] as const;

/** The place kept as `text`, each number held to its slider's range; No Shores' own where a number is missing. */
export function aimPlaceOf(text: string | null): AimPlace {
  let kept: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(text ?? 'null');
    if (parsed && typeof parsed === 'object') kept = parsed as Record<string, unknown>;
  } catch {
    // Text that is not a place leaves No Shores' own.
  }
  const place: Record<string, number> = { ...AIM_PLACE };
  for (const [key, , least, most] of AIM_SLIDERS) {
    const value = kept[key];
    if (typeof value === 'number' && Number.isFinite(value)) place[key] = Math.min(most, Math.max(least, value));
  }
  return place as unknown as AimPlace;
}

/** The place's numbers as a line to copy. */
export const aimLine = (place: AimPlace): string =>
  `shoulder: ${place.shoulder}, back: ${place.back}, up: ${place.up}, thirdZoom: ${place.thirdZoom}`;
