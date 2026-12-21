// A pause reads the current run. The grid shows the field pack on foot and the
// secured stacks aboard Iron Vow. Quantities stay in the mission's two ledgers.
import { commandFunds, type CommandRecord } from '../platform/commandRecord.ts';
import {
  type CommandBank,
  currencies,
  lootColor,
  lootIcon,
  lootName,
  lootTier,
  type LootBalance,
  type LootHaul,
  type LootItem,
} from '../platform/loot.ts';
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
  function stack(item: LootItem) {
    const { kind, tier, count } = item;
    if (!count) return;
    const group = lootName(item);
    const gear = kind === 'medkit';
    const label = { credits: 'Currency', alloy: 'Material', medkit: 'Utility' }[kind];
    const pips = gear ? '<i></i>'.repeat(tier + 1) : '';
    entries.push({
      id: 'Loot' + kind + tier,
      name: gear ? lootTier(tier) + ' ' + group : group,
      group,
      label,
      art: `<i class="pLoot" aria-hidden="true" style="color:${lootColor(item)}">${lootIcon(item)}${pips}</i>`,
      available: true,
      count: String(count),
      detail: `${label} × ${full(count)} · ${secured ? 'Secured' : 'Carried'}`,
    });
  }
  stack({ kind: 'credits', tier: 0, count: balance.credits });
  stack({ kind: 'alloy', tier: 0, count: balance.alloy });
  for (let tier = 4; tier >= 0; tier--) {
    stack({ kind: 'medkit', tier, count: balance.medkit[tier] ?? 0 });
  }
  return entries;
}

export function wallet(
  haul: LootHaul | undefined,
  secured: boolean,
  record: CommandRecord | null = null,
  commandBank?: CommandBank,
): string {
  const saved = commandFunds(record, haul?.bank ?? commandBank);
  const rows = currencies.map((kind) => {
    const item = { kind, tier: 0 };
    const bank = saved[kind] === null ? '—' : full(saved[kind]);
    const field = kind === 'shards' ? '—' : full(haul?.field[kind] ?? 0);
    return `<tr><th scope="row">${lootIcon(item)}${lootName(item)}</th><td>${bank}</td>${secured ? '' : `<td>${field}</td>`}</tr>`;
  });
  return `<table class="pWallet" aria-label="Wallet"><thead><tr><th scope="col">Wallet</th><th scope="col">Secured</th>${secured ? '' : '<th scope="col">Carried</th>'}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

/** A debrief can be reopened. These quantities are the balance, never a second award. */
export function securedSummary(bank: LootBalance): string {
  const lines = ([...currencies, 'medkit'] as const)
    .map((kind) => {
      const item = { kind, tier: 0 };
      const count = kind === 'medkit' ? bank.medkit.reduce((a, b) => a + b, 0) : bank[kind];
      return count ? `<li>${lootIcon(item)}${lootName(item)} <strong>${full(count)}</strong></li>` : '';
    })
    .join('');
  return lines ? `<div class="pRecovered">Secured aboard Iron Vow<ul>${lines}</ul></div>` : '';
}
