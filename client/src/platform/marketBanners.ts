// Original Pause v2 ID order, livery row and tint. Only the owner’s grants can extend the starter collection.
export const presets = [
  ['Oathwing', 0, '#263b58'],
  ['Nightwatch', 1, '#572132'],
  ['Eclipse', 4, '#45316a'],
  ['Spire', 6, '#134550'],
  ['Iron Helm', 5, '#64311f'],
  ['Lantern', 0, '#263b58'],
  ['Anchor', 2, '#153a76'],
  ['Wyrm', 5, '#64311f'],
  ['Mars Anvil', 1, '#572132'],
  ['Jovian Exchange', 2, '#153a76'],
  ['Common Harvest', 3, '#174938'],
  ['Twin Vigil', 4, '#45316a'],
  ['White Hart', 7, '#33404e'],
  ['Crossblades', 1, '#572132'],
  ['Night Moth', 8, '#631f46'],
  ['Last Hour', 0, '#263b58'],
] as const;

export function presetId(id = 0) {
  return Number.isInteger(id) && id > 0 && id < presets.length ? id : 0;
}
export function bannerIds(earned?: readonly number[]) {
  const ids = new Set([0]);
  if (Array.isArray(earned)) for (const id of earned) if (typeof id === 'number' && presetId(id)) ids.add(id);
  return ids;
}
