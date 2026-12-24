// What a commander may ask at Sol Court's counters and at their vessel's console, done where their crew is kept: on the
// page for one who plays alone, in the accounts online. Both run the same desks.
import type { CrewOwner } from './crewOwner.ts';
import { gearDesk, type GearOrder } from './gearDesk.ts';
import { counters, type MarketId } from './market.ts';
import { marketDesk, type MarketOrder } from './marketDesk.ts';
import { factions } from './portrait.ts';
import { recruitDesk, type RecruitAction, type RecruitFaction } from './recruitDesk.ts';
import type { RecruitStore } from './recruitSave.ts';
import { crewRow as row } from './starfarer.ts';

export type CrewOrder =
  | {
      readonly desk: 'recruit';
      readonly faction: RecruitFaction;
      readonly action: Exclude<RecruitAction, { kind: 'pledge' }>;
    }
  | { readonly desk: 'market'; readonly id: MarketId; readonly order: MarketOrder }
  | { readonly desk: 'gear'; readonly order: GearOrder };

/** Does `order`. Throws why not, in words for the player. */
export function runOrder(
  open: () => RecruitStore,
  { alias, survivor }: Pick<CrewOwner, 'alias' | 'survivor'>,
  order: CrewOrder,
  now: number,
): void {
  if (order.desk === 'market') marketDesk(open, alias, order.id, now, order.order);
  else if (order.desk === 'gear') gearDesk(open, alias, order.order);
  else recruitDesk(open, alias, order.faction, now, order.action, survivor);
}

/** The order `raw` is, or null where it is none. */
export function orderOf(raw: unknown): CrewOrder | null {
  if (!row(raw)) return null;
  const { desk, faction: asked, id: counter, action, order } = raw;
  if (desk === 'market') {
    const id = counters.find((each) => each === counter);
    if (!id || !row(order)) return null;
    const { revision, key } = order;
    return typeof revision === 'string' && typeof key === 'string' ? { desk, id, order: { revision, key } } : null;
  }
  if (desk === 'gear') {
    if (!row(order)) return null;
    const { revision, id, gun } = order;
    const named = typeof revision === 'string' && typeof id === 'string' && typeof gun === 'string';
    return named ? { desk, order: { revision, id, gun } } : null;
  }
  const faction = factions.find((each) => each === asked);
  if (desk !== 'recruit' || !faction || !row(action)) return null;
  const { kind, revision, id, mode } = action;
  if (typeof revision !== 'string' || typeof id !== 'string') return null;
  if (kind === 'pin') return { desk, faction, action: { kind, revision, id } };
  const paid = (['credits', 'offer', 'replacement'] as const).find((each) => each === mode);
  return kind === 'hire' && paid ? { desk, faction, action: { kind, revision, id, mode: paid } } : null;
}
