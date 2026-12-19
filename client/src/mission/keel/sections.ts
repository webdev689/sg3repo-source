// The passage runs through the two bulkheads at z = ±5. The observation
// strip is the last few metres of Operations before the hangar rail.
export const DECK_SECTIONS = ['Command bay', 'Passage', 'Operations', 'Hangar overlook'] as const;
export function deckSection(z: number): (typeof DECK_SECTIONS)[number] {
  if (z < -5.094) return DECK_SECTIONS[0];
  if (z < 5.094) return DECK_SECTIONS[1];
  return z < 17 ? DECK_SECTIONS[2] : DECK_SECTIONS[3];
}
