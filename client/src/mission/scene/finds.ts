// What lies on a mission's ground to take home: drawn as what falls in the field is, with a light to know it by, and
// what the player is told of it.
import { contents } from '../../../../shared/crew/fieldCargo.ts';
import { itemName, isPart, isSkin } from '../../../../shared/crew/cargo.ts';
import { lootTier } from '../../../../shared/loot.ts';
import type { Finds, FoundThing } from '../../rules/operation.ts';
import { type FieldDrop, lootColor } from '../loot.ts';
import { lootName } from '../../platform/loot.ts';
import { g, near, prefs, run } from './frame.ts';
import { grade } from './level.ts';
import type { Place } from './sortieTasks.ts';
import { drawFieldLoot } from './worldLoot.ts';

/** Nothing of one is drawn from further than this, metres. */
const seen = 160;
const kinds = ['alloy', 'shards', 'weapon'] as const;
const words = ({ kind, count }: Pick<FoundThing, 'kind' | 'count'>) =>
  kind === 'weapon' ? 'weapon case' : `${count} ${lootName({ kind, tier: 0 })}`;

/** What taking the one nearest `p` is called: the rules offer no other. */
export function takes({ x, z }: Place, finds: Finds['finds']): string {
  const away = (one: FoundThing) => Math.hypot(one.x - x, one.z - z),
    left = finds.filter(({ taken }) => taken === null);
  if (!left.length) return '';
  const nearest = left.reduce((one, other) => (away(other) < away(one) ? other : one));
  const label = 'Take ' + words(nearest);
  if (nearest.seed === undefined) return label;
  // One wrist line. Keep rare finds legible on touch screens and show the whole manifest aboard.
  const parcels = contents({ kind: nearest.kind, seed: nearest.seed });
  const best =
    parcels.find(({ item }) => isSkin(item)) ??
    parcels.find(({ item }) => isPart(item)) ??
    parcels.find(({ item }) => item === 'anomalous') ??
    parcels[0];
  if (!best) return label;
  const { item, tier, count } = best;
  const itemLabel = (isPart(item) ? lootTier(tier) + ' ' : '') + itemName(item) + (isSkin(item) ? ' skin' : '');
  const more = parcels.length - 1;
  return label + ' · ' + itemLabel + (count > 1 ? ' ×' + count : '') + (more ? ' +' + more : '');
}

/** What the player has found, alone and with the squad, for the wrist; nothing until they have. */
export function foundLine({ finds, credits }: Finds): string {
  const found = kinds.flatMap((kind) => {
    const count = finds.reduce((sum, one) => sum + (one.kind === kind && one.taken !== null ? one.count : 0), 0);
    return count ? [words({ kind, count })] : [];
  });
  if (credits) found.unshift(`${credits} ${lootName({ kind: 'credits', tier: 0 })}`);
  return found.length ? `Found: ${found.join(', ')}` : '';
}

/** Those still lying there, near enough to be seen. */
export function drawFinds(finds: Finds['finds']) {
  const lying = finds.flatMap(({ kind, count, x, z, taken }, id): FieldDrop[] =>
    taken === null && near(x, z) < seen
      ? [{ id, kind, tier: 0, count, x, y: grade(x, z), z, fromX: x, fromZ: z, born: -9 }]
      : [],
  );
  drawFieldLoot(g, lying, run.t, prefs.steady, grade);
  for (const drop of lying) g.glow(drop.x, drop.y + 0.5, drop.z, 0.9, lootColor(drop), 0.5);
}
