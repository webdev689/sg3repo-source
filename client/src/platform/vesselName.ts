// The room stores the final name. Only legacy saves predate the ship registry.
export const DEFAULT_VESSEL = 'Iron Vow';
export const NAME_LIMIT = 20;

// A phone may replace a straight apostrophe or hyphen as the player types.
// Use the room's spelling on both the preview and the confirmed ship.
export function hullLettering(input: string): string {
  return input
    .trim()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2010\u2011]/g, '-');
}

const suggestions = [
  DEFAULT_VESSEL,
  'Last Watch',
  'Mercury Bell',
  'Long Return',
  'Rook',
  'Winter Lantern',
  'Far Meridian',
];

export function nextVessel(input: string): string {
  const index = suggestions.indexOf(hullLettering(input));
  return suggestions[(index + 1) % suggestions.length]!;
}

/** Mirrors commission validation in mission rules, with one actionable message at a time. */
export function vesselError(name: string): string | null {
  if (name.length < 3) return 'Use at least 3 characters.';
  if (name.length > NAME_LIMIT) return 'Use up to ' + NAME_LIMIT + ' characters.';
  if (/[^a-zA-Z0-9 '-]/.test(name)) return 'Use A–Z, 0–9, spaces, hyphens or apostrophes.';
  if (name.includes('  ')) return 'Use one space between words.';
  if (!/^[a-zA-Z0-9].*[a-zA-Z0-9]$/.test(name)) return 'Start and end with a letter or digit.';
  return null;
}

export function validVesselName(name: string): boolean {
  return vesselError(name) === null;
}

export function vesselName(intro?: { readonly vessel: string }): string {
  return !intro ? DEFAULT_VESSEL : validVesselName(intro.vessel) ? intro.vessel : 'Command vessel';
}
