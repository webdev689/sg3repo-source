// A supply can be merged at another console while a mission is out. Each joined portion
// describes separate units, plus any serials they passed through before reaching this pile.
import { isSupplyKind, type CargoGrid, type CargoSlot } from '../cargo.ts';
import type { Fate, Lost } from './losses.ts';
import type { Supply } from './storage.ts';

export interface Portion {
  from: string;
  count: number;
  via?: string[];
}

const path = ({ from, via = [] }: Portion) => [from, ...via];

export function validPortions(portions: Portion[], id: string, serial: number, count: number) {
  if (!Array.isArray(portions)) return false;
  const seen = new Set<string>();
  for (const part of portions) {
    if (!part || (part.via !== undefined && !Array.isArray(part.via))) return false;
    const sources = path(part);
    if (
      !Number.isSafeInteger(part.count) ||
      part.count <= 0 ||
      part.count > count ||
      sources.includes(id) ||
      new Set(sources).size !== sources.length ||
      sources.some(
        (from) => typeof from !== 'string' || !/^i[a-z0-9]+$/.test(from) || parseInt(from.slice(1), 36) > serial,
      )
    )
      return false;
    const key = sources.join('/');
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

/** Losses from a serial consume its own units first. The remaining portions cannot exceed the stack. */
export function keptPortions(parts: readonly Portion[] = [], count: number) {
  const kept: Portion[] = [];
  for (const part of parts) {
    if (!count) break;
    const take = Math.min(count, part.count);
    if (take) kept.push({ ...part, count: take });
    count -= take;
  }
  return kept;
}

export function supplyTrace(goods: readonly Supply[] = []) {
  const trace = new Map<string, Portion[]>();
  for (const { id, joined, count } of goods) if (joined) trace.set(id, keptPortions(joined, count));
  return trace;
}
export type SupplyTrace = ReturnType<typeof supplyTrace>;

/** Move a physical quantity once, even through a chain of merges. A split cannot send the
 * same three slots' worth of several independent donors to one three-unit stack. */
export function transferSupply(trace: SupplyTrace, from: string, to: string, amount: number) {
  const received = trace.get(to) ?? [];
  const append = (count: number, via: string[]) => {
    const sources = via.filter((id) => id !== to);
    sources.push(from);
    const key = sources.join('/');
    const same = received.find((part) => path(part).join('/') === key);
    if (same) same.count += count;
    else received.push({ from: sources[0]!, count, ...(sources.length > 1 && { via: sources.slice(1) }) });
  };
  const parts = trace.get(from) ?? [];
  for (const part of parts) {
    if (!amount) break;
    const sent = Math.min(amount, part.count);
    append(sent, path(part));
    part.count -= sent;
    amount -= sent;
  }
  if (amount) append(amount, []);
  trace.set(
    from,
    parts.filter((part) => part.count),
  );
  trace.set(to, received);
}

/** A manual transfer or unload can top up several stacks and then split into a new serial. */
export function traceMove(trace: SupplyTrace, item: CargoSlot, before: CargoGrid, after: CargoGrid) {
  if (!isSupplyKind(item.kind)) return;
  const old = new Map(before.items.map((slot) => [slot.id, slot.count]));
  for (const slot of after.items) {
    if (slot.id === item.id) continue;
    const added = slot.count - (old.get(slot.id) ?? 0);
    if (added > 0) transferSupply(trace, item.id, slot.id, added);
  }
}

export function shortfall({ id, count, back }: Fate, already: readonly Lost[]) {
  const gone = already.reduce((sum, one) => sum + (one.id === id && one.of - one.count < count ? one.count : 0), 0);
  return Math.max(0, count - Math.max(back, gone));
}

interface Claim {
  id: string;
  lost: boolean;
}

/** After a chain of splits and merges, several deployed serials can refer to one physical
 * portion of a stack. Match each quantity once, moving an earlier claim to another eligible
 * portion when it would otherwise block a loss. Even a legacy bulk stack moves in batches. */
export function settleSupplies(goods: Supply[], fates: ReadonlyMap<string, Fate>, already: readonly Lost[]) {
  const supplies = [...fates.values()].filter((fate) => isSupplyKind(fate.kind));
  const remaining = new Map<string, number>();
  const balance = new Map<string, number>();
  if (!supplies.length) return { remaining, balance };
  const lots = goods.flatMap((stack) => {
    if (!isSupplyKind(stack.kind)) return [];
    const parts = keptPortions(stack.joined, stack.count);
    if (parts.length) stack.joined = parts;
    const own = stack.count - parts.reduce((sum, part) => sum + part.count, 0);
    return [undefined, ...parts]
      .map((part) => ({
        stack,
        part,
        free: part?.count ?? own,
        claims: new Map<Claim, number>(),
      }))
      .filter((lot) => lot.free);
  });
  const choices = new Map(
    supplies.map(({ id, kind, tier }) => {
      const matching = lots.filter(
        ({ stack, part }) =>
          stack.kind === kind &&
          stack.tier === tier &&
          (stack.id === id || (part && (part.from === id || part.via?.includes(id)))),
      );
      const priority = ({ stack, part }: (typeof lots)[number]) =>
        stack.id === id ? Number(!!part) : 2 + Number(!!stack.locked);
      return [id, matching.sort((a, b) => priority(a) - priority(b))] as const;
    }),
  );
  const place = (claim: Claim, wanted: number, seen: Set<string>): number => {
    if (seen.has(claim.id)) return 0;
    seen.add(claim.id);
    const options = choices.get(claim.id)!;
    for (const lot of options)
      if (lot.free) {
        const count = Math.min(wanted, lot.free);
        lot.free -= count;
        lot.claims.set(claim, (lot.claims.get(claim) ?? 0) + count);
        return count;
      }
    for (const { claims } of options)
      for (const [other, held] of claims) {
        const count = place(other, Math.min(held, wanted), seen);
        if (!count) continue;
        if (held === count) claims.delete(other);
        else claims.set(other, held - count);
        claims.set(claim, (claims.get(claim) ?? 0) + count);
        return count;
      }
    return 0;
  };
  // Reserve returns before losses. Material for a field dismantle cancels against the
  // value of units already dismantled at another desk before the report arrived.
  for (const lost of [false, true])
    for (const fate of supplies) {
      const count = lost ? shortfall(fate, already) : fate.back;
      const claim = { id: fate.id, lost };
      let left = count;
      while (left) {
        const placed = place(claim, left, new Set());
        if (!placed) break;
        left -= placed;
      }
      if (lost) balance.set(fate.id, Math.min(count, fate.scraps[0]!) - left);
    }
  for (const { stack, part, claims } of lots) {
    for (const [claim, used] of claims)
      if (claim.lost) {
        stack.count -= used;
        if (part) part.count -= used;
        remaining.set(stack.id, stack.count);
      }
  }
  return { remaining, balance };
}
