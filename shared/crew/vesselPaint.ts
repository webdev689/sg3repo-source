import { factions } from './portrait.ts';

// The orbital wire packs four patterns of twelve colors. Keep the same pilot's paint
// in a public berth, an escort formation and the Members list.
export function commanderPaint(value: number, foundry: (typeof factions)[number]) {
  const seed = value >>> 0;
  const color = seed % 3 ? factions.indexOf(foundry) : (seed >>> 8) % 12;
  return color + 12 * ((seed >>> 16) % 4);
}
