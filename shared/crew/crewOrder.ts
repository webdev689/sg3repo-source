// What a commander may ask at Sol Court's counters and at their vessel's console, done where their crew is kept: on the
// page for one who plays alone, in the accounts online. Both run the same desks.
import { cargoOrder } from '../cargo.ts';
import type { CrewOwner } from './crewOwner.ts';
import { claimMastery, gearDesk, type GearOrder, type MasteryOrder } from './gearDesk.ts';
import { isMelee } from './melee.ts';
import { counters, type MarketId } from './market.ts';
import { marketDesk, type MarketOrder } from './marketDesk.ts';
import { factions } from './portrait.ts';
import { quarters, type QuartersOrder } from './quarters.ts';
import { recruitDesk, type RecruitAction, type RecruitFaction } from './recruitDesk.ts';
import type { RecruitStore } from './recruitSave.ts';
import { crewRow as row } from './starfarer.ts';
import { isThrowable, isUtility } from './supplies.ts';
import { workshopDesk, workshopOrder, type WorkshopOrder } from './workshop.ts';
import { drills } from './training.ts';

export type CrewOrder =
  | { readonly desk: 'workshop'; readonly order: WorkshopOrder }
  | { readonly desk: 'recruit'; readonly faction: RecruitFaction; readonly action: RecruitAction }
  | { readonly desk: 'market'; readonly id: MarketId; readonly order: MarketOrder }
  | { readonly desk: 'gear'; readonly order: GearOrder }
  | { readonly desk: 'mastery'; readonly order: MasteryOrder }
  | { readonly desk: 'quarters'; readonly order: QuartersOrder };

/** Does `order`. Throws why not, in words for the player. */
export function runOrder(
  open: () => RecruitStore,
  { alias, survivor }: Pick<CrewOwner, 'alias' | 'survivor'>,
  order: CrewOrder,
  now: number,
): void {
  if (order.desk === 'market') {
    if (!counters.includes(order.id)) throw Error('Choose a current Sol Court vendor.');
    marketDesk(open, alias, order.id, now, order.order);
  } else if (order.desk === 'workshop') workshopDesk(open, alias, order.order);
  else if (order.desk === 'gear') gearDesk(open, alias, order.order);
  else if (order.desk === 'mastery') claimMastery(open, alias, order.order);
  else if (order.desk === 'quarters') quarters(open, alias, order.order);
  else recruitDesk(open, alias, order.faction, now, order.action, survivor);
}

function quartersOrder(order: Record<string, unknown>): QuartersOrder | null {
  const { kind, revision, id, mentor, fallen, drills: asked } = order;
  if (typeof revision !== 'string' || typeof id !== 'string') return null;
  if (kind === 'mentor' && typeof mentor === 'string') return { kind, revision, id, mentor };
  if (kind === 'reply' && typeof fallen === 'string') return { kind, revision, id, fallen };
  if (kind !== 'train' || !Array.isArray(asked) || asked.length > drills.length) return null;
  const chosen = asked.flatMap((each) => drills.find((drill) => drill === each) ?? []);
  return chosen.length === asked.length ? { kind, revision, id, drills: chosen } : null;
}

/** The order `raw` is, or null where it is none. */
export function orderOf(raw: unknown): CrewOrder | null {
  if (!row(raw)) return null;
  const { desk, faction: asked, id: counter, action, order } = raw;
  if (desk === 'market') {
    const id = counters.find((each) => each === counter);
    if (!id || !row(order)) return null;
    const { revision, key, quantity } = order;
    if (typeof revision !== 'string' || typeof key !== 'string') return null;
    if (quantity === undefined) return { desk, id, order: { revision, key } };
    if (!key.startsWith('sale/') || typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 1)
      return null;
    return { desk, id, order: { revision, key, quantity } };
  }
  if (desk === 'workshop') {
    const asked = row(order) && workshopOrder(order);
    return asked ? { desk, order: asked } : null;
  }
  if (desk === 'gear') {
    if (!row(order)) return null;
    const { revision, id, gun, slot, utility, throwable, melee } = order;
    if (typeof revision !== 'string' || typeof id !== 'string') return null;
    const keys = ['gun', 'utility', 'throwable', 'cargo', 'protection', 'melee', 'organize'];
    if (keys.filter((key) => key in order).length !== 1) return null;
    if ('organize' in order) {
      const { organize } = order;
      return (organize === 'stack' || organize === 'stow') && Object.keys(order).length === 3
        ? { desk, order: { revision, id, organize } }
        : null;
    }
    if ('melee' in order) {
      if (!isMelee(melee)) return null;
      if (!('item' in order))
        return melee === 'honorblade' && Object.keys(order).length === 3
          ? { desk, order: { revision, id, melee } }
          : null;
      const { item } = order;
      return typeof item === 'string' && /^i[a-z0-9]+$/.test(item) && Object.keys(order).length === 4
        ? { desk, order: { revision, id, melee, item } }
        : null;
    }
    if (slot !== undefined) {
      if (slot === 'secondary' && gun === null) return { desk, order: { revision, id, gun, slot } };
      return (slot === 'primary' || slot === 'secondary') && typeof gun === 'string'
        ? { desk, order: { revision, id, gun, slot } }
        : null;
    }
    if ('protection' in order) {
      const { protection, item } = order;
      if (typeof item !== 'string' || !item || item.length > 256) return null;
      return protection === 'equip' || protection === 'remove' || protection === 'upgrade'
        ? { desk, order: { revision, id, protection, item } }
        : null;
    }
    if ('cargo' in order) {
      const cargo = cargoOrder(order['cargo']);
      return cargo && { desk, order: { revision, id, cargo } };
    }
    if (isUtility(utility)) return { desk, order: { revision, id, utility } };
    if (isThrowable(throwable)) return { desk, order: { revision, id, throwable } };
    return typeof gun === 'string' ? { desk, order: { revision, id, gun } } : null;
  }
  if (desk === 'mastery') {
    if (!row(order)) return null;
    const { revision, variant } = order;
    const known = typeof variant === 'number' && Number.isInteger(variant) && variant >= 0 && variant < 10;
    return typeof revision === 'string' && known ? { desk, order: { revision, variant } } : null;
  }
  if (desk === 'quarters') {
    const wanted = row(order) && quartersOrder(order);
    return wanted ? { desk, order: wanted } : null;
  }
  const faction = factions.find((each) => each === asked);
  if (desk !== 'recruit' || !faction || !row(action)) return null;
  const { kind, revision, id, mode } = action;
  if (kind === 'refresh' && typeof revision === 'string') return { desk, faction, action: { kind, revision } };
  if (typeof revision !== 'string' || typeof id !== 'string') return null;
  if (kind === 'pin') return { desk, faction, action: { kind, revision, id } };
  const paid = (['credits', 'offer', 'replacement'] as const).find((each) => each === mode);
  return kind === 'hire' && paid ? { desk, faction, action: { kind, revision, id, mode: paid } } : null;
}
