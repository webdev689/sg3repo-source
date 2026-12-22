import { plainText } from './starfarerService.ts';
import { carriedItem } from './itemInspection.ts';
// A pause reads the current run. The grid shows the field pack on foot and the
// secured stacks aboard the vessel. Quantities stay in the mission's two ledgers.
import {
  currencies,
  lootColor,
  lootIcon,
  lootName,
  lootTier,
  type LootBalance,
  type LootItem,
} from '../platform/loot.ts';
import { medpatchLimit, medpatchPercent, medpatchStacks } from '../platform/supplyGrades.ts';
import type { Item } from './pauseInventory.ts';

const full = (n: number) => n.toLocaleString('en-US');

/** At most five characters in a slot. The inspector, accessible name and wallet keep the exact count. */
export function shortCount(value: string): string {
  if (value.length <= 5 || !/^\d+$/.test(value)) return value;
  const n = Number(value);
  const index = n >= 1e9 ? 3 : n >= 1e6 ? 2 : 1;
  const scaled = Math.floor((n * 10) / 1000 ** index) / 10;
  return (scaled >= 100 ? Math.floor(scaled) : scaled) + ['', 'K', 'M', 'B'][index]!;
}

/** Show the two resources first, then Medpatches from highest to lowest grade. */
export function recovered(balance: LootBalance, secured: boolean): Item[] {
  const entries: Item[] = [];
  function stack(item: LootItem, suffix = '', copies = 1) {
    const { kind, tier, count } = item;
    if (!count) return;
    const group = lootName(item);
    const gear = kind === 'medkit';
    const label = { credits: 'Currency', alloy: 'Material', medkit: 'Utility' }[kind];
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
      count: copies > 1 ? shortCount(String(copies)) + '×' + medpatchLimit : String(count),
      detail: gear
        ? `Utility × ${count}/${medpatchLimit} · ${medpatchPercent(tier)}% max HP · ${copies > 1 ? full(copies) + ' stacks · ' : ''}${secured ? 'Secured' : 'Carried'}`
        : `${label} × ${full(count)} · ${secured ? 'Secured' : 'Carried'}`,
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
export function securedSummary(bank: LootBalance, vessel: string): string {
  const lines = ([...currencies, 'medkit'] as const)
    .map((kind) => {
      const item = { kind, tier: 0 };
      const count = kind === 'medkit' ? bank.medkit.reduce((a, b) => a + b, 0) : bank[kind];
      return count ? `<li>${lootIcon(item)}${lootName(item)} <strong>${full(count)}</strong></li>` : '';
    })
    .join('');
  return lines ? `<div class="pRecovered">Secured aboard ${plainText(vessel)}<ul>${lines}</ul></div>` : '';
}
