import { deckOver } from './decks.ts';
import type { FieldWear } from './fieldDamage.ts';

/** Only an authored overhead slab can shelter the eye. Query intact pieces at the point
 * of each nearby flake too, leaving weather visible through openings and outside doors. */
export function shelterAt(damage?: Pick<FieldWear, 'parts' | 'stands'>) {
  const roofs = damage?.parts.filter((p) => p.ceiling || p.kind === 'deck');
  if (!damage || !roofs?.length) return;
  const top = deckOver(roofs, (p) => damage.stands(p));
  return (x: number, y: number, z: number) => (top(x, z) ?? -Infinity) > y;
}
