// A pause reads the current run. The grid shows the field pack on foot and the
// secured stacks aboard the vessel. Quantities stay in the mission's two ledgers.
import { plainText } from './starfarerService.ts';
import { carriedItem } from './itemInspection.ts';
import {
  lootColor,
  lootIcon,
  lootName,
  lootTier,
  type DropKind,
  type LootBalance,
  type LootItem,
} from '../platform/loot.ts';
import { medpatchLimit, medpatchPercent, medpatchStacks } from '../platform/supplyGrades.ts';
import type { Item } from './pauseInventory.ts';

import { full, shortCount } from './quantity.ts';
export { shortCount };

/** Show the two resources first, then Medpatches from highest to lowest grade. */
export function recovered(balance: LootBalance, secured: boolean): Item[] {
  const entries: Item[] = [];
  function stack(item: LootItem, suffix = '', copies = 1) {
    const { kind, tier, count } = item;
    if (!count) return;
    const group = lootName(item);
    const gear = kind === 'medkit';
    const label = gear ? 'Utility' : 'Currency';
    const pips = gear ? '<i></i>'.repeat(tier + 1) : '';
    entries.push({
      id: 'Loot' + kind + tier + suffix,
      ...(copies > 1 && { stacks: copies }),
      ...(!secured && { inspection: carriedItem(kind, count * copies, gear ? tier : undefined) }),
      name: gear ? lootTier(tier) + ' ' + group : group,
      group,
      label,
      art: `<i class="pLoot" aria-hidden="true" style="color:${lootColor(item)}">${lootIcon(item)}${pips}</i>`,
      available: true,
      // A grouped slot still reports units, just like its inspection and the equipment strip.
      count: String(count * copies),
      detail: gear
        ? copies > 1
          ? `${full(count * copies)} · ${full(copies)} stacks of ${count} · ${medpatchPercent(tier)}% max HP · ${secured ? 'Secured' : 'Carried'}`
          : `Utility × ${count}/${medpatchLimit} · ${medpatchPercent(tier)}% max HP · ${secured ? 'Secured' : 'Carried'}`
        : secured
          ? 'Secured'
          : 'Carried',
    });
  }
  stack({ kind: 'credits', tier: 0, count: balance.credits });
  stack({ kind: 'alloy', tier: 0, count: balance.alloy });
  for (const { tier, count, index, copies } of medpatchStacks(balance.medkit)) {
    stack({ kind: 'medkit', tier, count }, index ? '-' + index : '', copies);
  }
  return entries;
}

/** A debrief can be reopened. These quantities are the balance, never a second award. */
export const securedSummary = ({ credits, alloy, medkit }: LootBalance, vessel: string): string =>
  lootList(`Secured aboard ${plainText(vessel)}`, { credits, alloy, medkit: medkit.reduce((a, b) => a + b, 0) });

/** How much there is of each, under its heading; nothing where there is none of any. */
export function lootList(heading: string, counts: Partial<Record<DropKind, number>>): string {
  const lines = Object.entries(counts).map(([kind, count]) => {
    const item = { kind: kind as DropKind, tier: 0 };
    return count ? `<li>${lootIcon(item)}${lootName(item)} <strong>${full(count)}</strong></li>` : '';
  });
  return lines.some(Boolean) ? `<div class="pRecovered">${heading}<ul>${lines.join('')}</ul></div>` : '';
}
