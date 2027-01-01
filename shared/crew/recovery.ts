// Only the mission room can deliver these manifests to the accounts. A carried serial is a reference to its
// existing record. Only field serials become new items, and every weapon keeps the roll that was inspected.
import { isMovingSkin, type Archetype } from '../armory.ts';
import {
  type CargoSlot,
  firstFit,
  isSupplyKind,
  materialLimit,
  salvage,
  stackLimit,
  validGrid,
  validLegacyGrid,
} from '../cargo.ts';
import { currencyStackLimit, isCurrency } from '../loot.ts';
import { isPart, isReward, materials, slots, STACK_MOST, validStack, vessel } from './cargo.ts';
import { isMelee, soundMelee } from './melee.ts';
import { isProtection, protectionSlot, wornHold } from './protection.ts';
import { type Parcel, stacked } from './fieldCargo.ts';
import { bearLosses, type Down, fatesOf, hasPart, type Lost, onePart, partsOn } from './losses.ts';
import { weaponMark } from './weaponNames.ts';
import { gunRecord } from './marketWeapon.ts';
import { deployed as flown, storeGun, type Roster } from './recruitRoster.ts';
import type { Sent, Sortie } from './sortie.ts';
import { crewLabel as label, crewRow as row } from './starfarer.ts';
import {
  forfeitGun,
  gunItem,
  isStock,
  loadAboard,
  removeGun,
  saveGrids,
  type Storage,
  storageOf,
  stowStock,
} from './storage.ts';
import { settleSupplies } from './supplyTrace.ts';
import { FRAMES, makeRoom } from './weaponFind.ts';

export interface ReturnedPack {
  readonly id: string;
  /** The gun in hand at departure. Older rooms reported only the pack. */
  readonly equipped?: string;
  readonly secondary?: string;
  readonly deployed: readonly string[];
  readonly items: readonly CargoSlot[];
  /** All of it as it was at departure. Older rooms reported only the serials. */
  readonly down?: readonly Down[];
}
/** What a mission added to the vessel. */
export interface Recovered {
  readonly weapons: readonly {
    readonly variant: number;
    readonly tier: number;
    readonly archetype?: Archetype;
    /** There was no room for it, nor a plainer spare to make some, so it was broken down. */
    readonly converted?: boolean;
  }[];
  readonly loot: readonly Parcel[];
  /** The rarities of the guns broken down to make room. */
  readonly recycled: readonly number[];
  /** What did not come back, as much of each as was lost. */
  readonly lost: readonly Lost[];
}
const serial = (id: unknown): id is string => label(id) && /^[gi][a-z0-9]+$/.test(id);
const fromField = (id: string) => id.startsWith('field-');
/** What a gun or supply brought down was broken into, by the place of its material and the serial it was. */
const scrapOf = (id: string) => {
  const scrap = /^field-scrap([012])-(.+)$/.exec(id);
  return scrap && { n: Number(scrap[1]), serial: scrap[2]! };
};

function validSlot(value: unknown): value is CargoSlot {
  if (!row(value) || !label(value.id) || !(serial(value.id) || fromField(value.id))) return false;
  const { kind, count, tier, locked, weapon } = value;
  if (
    typeof kind !== 'string' ||
    typeof count !== 'number' ||
    count > (isCurrency(kind) ? currencyStackLimit : STACK_MOST)
  )
    return false;
  if (isMelee(kind) && !soundMelee(value)) return false;
  // An issued tin can travel in a pack, but the mission cannot create one or top it up.
  const issued = isReward(kind) || isMovingSkin(kind);
  if (fromField(value.id) && (issued || (value.plus !== undefined && value.plus !== 0))) return false;
  if (locked !== undefined && typeof locked !== 'boolean') return false;
  // A room that started before a stack limit shrank still reports its larger stacks. `recover` splits or stows them.
  if (validStack(kind, tier, count) && count > (materialLimit({ kind, tier: tier as number }) ?? STACK_MOST))
    return false;
  const scrap = scrapOf(value.id);
  if (value.found !== undefined) {
    if (
      issued ||
      !(isSupplyKind(kind) || validStack(kind, tier, count)) ||
      typeof value.found !== 'number' ||
      !Number.isSafeInteger(value.found) ||
      value.found < 1 ||
      value.found >= count ||
      typeof tier !== 'number' ||
      (!scrap && !value.id.startsWith('i'))
    )
      return false;
  }
  if (scrap) return kind === materials[scrap.n];
  if (value.id.startsWith('g')) return kind === 'weapon';
  if (value.id.startsWith('i')) return isSupplyKind(kind) || validStack(kind, tier, count);
  if (kind !== 'weapon') return true;
  return (
    typeof value.variant === 'number' &&
    Number.isInteger(value.variant) &&
    value.variant >= 0 &&
    value.variant < FRAMES &&
    row(weapon) &&
    weapon.id === value.id &&
    weapon.tier === value.tier &&
    Array.isArray(weapon.perks) &&
    weapon.perks.length === value.tier &&
    weapon.perks.every((perk: unknown) => row(perk) && label(perk.name))
  );
}

function validDown(value: unknown): value is Down {
  if (!validSlot(value)) return false;
  const { id, count, tier, parts = [] } = value as CargoSlot & { readonly parts?: unknown };
  const gun = id.startsWith('g');
  if (!Number.isInteger(count) || count < 1 || (gun && count !== 1)) return false;
  if (!Number.isInteger(tier) || tier < 0 || tier > 4 || !Array.isArray(parts)) return false;
  if (parts.length > (gun ? Object.keys(slots).length : 0)) return false;
  return parts.every((part: unknown) => row(part) && isPart(part.item) && validStack(part.item, part.tier, 1));
}

/** A report has at most one pack per own pad, room for at most a Large pack, and each serial at most once. */
export function returnedPacks(raw: unknown, team: readonly Sent[]): ReturnedPack[] | null {
  if (!Array.isArray(raw) || raw.length > team.length) return null;
  const packs: ReturnedPack[] = [];
  const ids = new Set<string>();
  const old = new Set<string>();
  const guns = new Set<string>();
  const worn = new Set<string>();
  const seen = new Set<string>();
  for (const entry of raw as unknown[]) {
    if (!row(entry) || !label(entry.id) || !Array.isArray(entry.items) || !Array.isArray(entry.deployed)) return null;
    const { id } = entry;
    const sent = team.find((each) => each.id === id);
    // Armory reports and pack manifests can each name the gun. Either is enough, but they must agree.
    if (entry.equipped !== undefined && sent?.gun !== undefined && sent.gun !== entry.equipped) return null;
    const equipped = entry.equipped === undefined ? sent?.gun : entry.equipped;
    const secondary = sent?.secondary;
    if (entry.secondary !== undefined && secondary !== entry.secondary) return null;
    for (const gun of [equipped, secondary]) {
      if (gun === undefined) continue;
      if (!serial(gun) || !gun.startsWith('g') || guns.has(gun)) return null;
      guns.add(gun);
    }
    if (!sent || id.startsWith('other-') || ids.has(id) || entry.items.length > 42 || entry.deployed.length > 42)
      return null;
    if (sent.status === 'left' && entry.items.length) return null;
    ids.add(id);
    const deployed = entry.deployed as unknown[],
      items = entry.items as unknown[];
    if (!deployed.every(serial) || !items.every(validSlot)) return null;
    if (!validLegacyGrid({ width: 7, height: 6, items })) return null;
    for (const serial of deployed) {
      if (old.has(serial)) return null;
      old.add(serial);
    }
    for (const slot of items) {
      if (seen.has(slot.id)) return null;
      seen.add(slot.id);
    }
    const { down } = entry;
    if (down !== undefined) {
      const went = new Set([...deployed, equipped, secondary]);
      if (!Array.isArray(down)) return null;
      const slots = new Set<string>();
      for (const piece of down as unknown[]) {
        if (!validDown(piece)) return null;
        if (piece.worn === undefined) {
          if (!went.delete(piece.id)) return null;
          continue;
        }
        if (piece.worn !== true || !(isProtection(piece.kind) || isMelee(piece.kind)) || !piece.id.startsWith('i'))
          return null;
        const slot = isMelee(piece.kind) ? 'melee' : protectionSlot(piece.kind);
        if (slots.has(slot) || worn.has(piece.id)) return null;
        worn.add(piece.id);
        slots.add(slot);
      }
    }
    packs.push({
      id,
      items,
      deployed,
      ...(serial(equipped) && { equipped }),
      ...(secondary && { secondary }),
      ...(down && { down: down as Down[] }),
    });
  }
  // Each local pad must account for its own pack, and a gun cannot launch in two places.
  if (team.some(({ id }) => !id.startsWith('other-') && !ids.has(id))) return null;
  for (const gun of guns) if (old.has(gun)) return null;
  for (const piece of worn) if (old.has(piece) || seen.has(piece)) return null;
  // New kinds of top-up require a matching departure record, even if another soldier brought them back.
  const sentItems = new Map(packs.flatMap(({ down = [] }) => down.map((item) => [item.id, item] as const)));
  for (const { items } of packs) {
    for (const item of items) {
      const original = sentItems.get(item.id);
      // A packed blade cannot change pattern or grade, even when another soldier carries it home.
      if (
        original &&
        (isMelee(original.kind) || isMelee(item.kind)) &&
        (original.kind !== item.kind || original.tier !== item.tier)
      )
        return null;
      if (!item.found || scrapOf(item.id)) continue;
      if (!original) {
        if (!materialLimit(item)) return null; // A pre-departure-record room could only top up materials.
      } else if (original.kind !== item.kind || original.tier !== item.tier || original.count < item.count - item.found)
        return null;
    }
  }
  for (const id of seen) {
    if (!fromField(id) && !old.has(id)) return null;
    const burned = scrapOf(id)?.serial;
    if (burned !== undefined && (!old.has(burned) || seen.has(burned))) return null;
  }
  return packs;
}

function fresh(crew: Roster, item: CargoSlot, place: string): CargoSlot | undefined {
  const { kind, x, y, turned, locked, tier } = item;
  const location = { x, y, ...(turned && { turned }), ...(locked && { locked }) };
  if (kind === 'weapon' && item.weapon && item.variant !== undefined) {
    const perks = item.weapon.perks.map((perk) => perk.name);
    if (!crew.faction) return;
    const id = storeGun(crew, item.variant, `Recovered on ${place}.`, {
      found: { rarity: tier, perks },
      nameMark: weaponMark(crew.faction, item.variant, 'field', item.id),
    });
    const gun = crew.guns.find((gun) => gun.id === id)!;
    if (item.weapon.archetype) gun['archetype'] = item.weapon.archetype;
    if (!gunRecord(gun)) {
      removeGun(crew, id);
      return;
    }
    return { ...gunItem(gun), ...location };
  }
  // The accounts have already added Credits, Alloy and Shards to earnings.
  return undefined;
}

/** Settle new supplies after losses so a missing deployed serial never consumes a fresh find.
 * Keep the chosen position when there is no compatible stack. A full pack falls back to storage. */
function storeSupply(crew: Roster, grids: Storage, who: string, item: CargoSlot) {
  let left = item.count;
  for (const hold of [who, vessel]) {
    const grid = grids[hold];
    if (!grid) continue;
    const limit = stackLimit(item, hold);
    const items = [...grid.items];
    const fill = (slot: CargoSlot, i: number) => {
      if (slot.kind !== item.kind || slot.tier !== item.tier || !!slot.locked !== !!item.locked) return;
      const take = Math.min(left, limit - slot.count);
      if (take <= 0) return;
      items[i] = { ...slot, count: slot.count + take };
      left -= take;
    };
    const original = items.findIndex(({ id }) => id === item.id);
    if (original >= 0) fill(items[original]!, original);
    items.forEach((slot, i) => {
      if (i !== original && left) fill(slot, i);
    });
    grids[hold] = { ...grid, items };
    if (!left) break;
    const serial = (crew.itemSerial ?? 0) + 1;
    const slot = { ...item, id: 'i' + serial.toString(36), count: left };
    if (hold === vessel) loadAboard(grids, slot);
    else {
      if (left > limit) continue;
      const next = { ...grid, items: [...items, slot] };
      const fit = validGrid(next) ? slot : firstFit(grids[hold], slot);
      if (!fit) continue;
      items.push(fit);
    }
    crew.itemSerial = serial;
    break;
  }
}

/** Account for what actually went down. Changes from another desk never duplicate an item, save a lost one or consume
 * what was added since departure. Only a returning soldier brings their cargo back. */
export function recover(crew: Roster, sortie: Sortie) {
  const grids = storageOf(crew);
  const own = new Set(flown(crew).map(({ id }) => id));
  const packs = sortie.cargo!.filter(({ id }) => own.has(id));
  const left = new Set(sortie.team.flatMap(({ id, status }) => (status === 'left' ? [id] : [])));
  const fates = fatesOf(packs, left);
  const was = new Map(Object.values(grids).flatMap(({ items }) => items.map((item) => [item.id, item] as const)));
  const already = crew.reports.flatMap(({ lost = [] }) => lost);
  const { remaining, balance } = settleSupplies(crew.goods ?? [], fates, already);
  const old = new Map<string, CargoSlot>();
  const sent = new Set(packs.flatMap(({ deployed }) => deployed));
  // Worn equipment comes home in place, including gear moved at another desk while the squad was out.
  for (const fate of fates.values()) if (fate.worn && !fate.back) sent.add(fate.id);
  const equipped = new Set<string>();
  for (const [where, grid] of Object.entries(grids)) {
    const kept = grid.items.flatMap((item) => {
      const count = remaining.get(item.id);
      return count === undefined ? [item] : count ? [{ ...item, count }] : [];
    });
    for (const item of kept) {
      if (!sent.has(item.id)) continue;
      // All deployed units of this serial are gone. Anything still here was added at another desk.
      if (isSupplyKind(item.kind) && fates.get(item.id)?.back === 0) {
        sent.delete(item.id);
        continue;
      }
      if (wornHold(where) && fates.get(item.id)?.back) {
        sent.delete(item.id);
        continue;
      }
      old.set(item.id, item);
      if (where.startsWith('equipped-')) equipped.add(item.id);
    }
    grids[where] = { ...grid, items: kept.filter((item) => !sent.has(item.id)) };
  }
  const found: CargoSlot[] = [];
  const supplies: [string, CargoSlot][] = [];
  // The workshop's goods go straight aboard, onto the stacks there, each as locked as it was in the field.
  const loot: [Parcel, boolean][] = [];
  const bank = (parcel: Parcel, locked = false) => loot.push([parcel, locked]);
  for (const { id, items } of packs) {
    if (left.has(id)) continue;
    for (const item of items) {
      const scrap = scrapOf(item.id);
      const before = old.get(item.id);
      const went = fates.get(scrap?.serial ?? item.id);
      // A dismantled motor contributes two new Materials for each field unit.
      // The room converts found to Materials before serializing the mixed stack.
      // Bank these before valuing the deployed portion against the original serial.
      const added = item.found ?? 0;
      const units = item.count - added;
      if (added && isStock(item)) bank({ item: item.kind, tier: item.tier, count: added }, item.locked);
      if (isSupplyKind(item.kind)) {
        const count = fromField(item.id) ? item.count : item.found;
        if (count) supplies.push([id, { ...item, count }]);
      }
      let after: CargoSlot | undefined;
      if (before) {
        old.delete(item.id);
        // An extracted gun already equipped by another desk stays equipped, never in two places.
        if (equipped.has(item.id)) continue;
        // Modern reports already settled supplies by serial. Legacy reports give only the return count.
        const count = isSupplyKind(before.kind) && !went ? Math.min(before.count, units) : before.count;
        if (count < 1) continue;
        after = {
          ...before,
          count,
          x: item.x,
          y: item.y,
          turned: !!item.turned,
          locked: !!item.locked,
        };
      } else if (scrap) {
        // A second desk could already have dismantled this exact serial. Never grant its materials twice.
        const broken = old.get(scrap.serial);
        const supply = went && isSupplyKind(went.kind);
        if (supply && scrap.n !== 0) continue;
        const count = supply
          ? Math.max(0, balance.get(went.id) ?? 0)
          : broken
            ? Math.min(salvage(broken)[scrap.n]!, units)
            : 0;
        if (count) bank({ item: materials[scrap.n]!, tier: 0, count }, item.locked);
        // Its fittings are not broken down with it. Every breakdown leaves the first of the materials.
        const parts = scrap.n ? [] : partsOn(broken);
        for (const part of parts) if (!went || hasPart(went.parts ?? [], part)) bank(onePart(part));
      } else if (fromField(item.id) && isStock(item)) {
        bank({ item: item.kind, tier: item.tier, count: item.count }, item.locked);
      } else if (fromField(item.id)) {
        after = fresh(crew, item, sortie.place);
        if (after?.kind === 'weapon') found.push(after);
      }
      if (!after) continue;
      // A loan the faction took back meanwhile has no pack aboard. What they carried goes in the hold.
      const grid = grids[id];
      const next = grid && { ...grid, items: [...grid.items, after] };
      if (next && after.count <= stackLimit(after) && validGrid(next)) grids[id] = next;
      else loadAboard(grids, after);
    }
  }
  for (const item of old.values()) if (item.kind === 'weapon') forfeitGun(crew, item.id);
  saveGrids(crew, grids);
  const lost = bearLosses(crew, fates, was, already, balance);
  if (supplies.length) {
    const kept = storageOf(crew);
    for (const [who, item] of supplies) storeSupply(crew, kept, who, item);
    saveGrids(crew, kept);
  }
  const stacks = stacked(loot.map(([parcel]) => parcel));
  // Apply the ordered shipment to one grid. Rebuilding every soldier and weapon after
  // each parcel makes a single pack cost a dozen full armory reads.
  if (loot.length) {
    const cargo = storageOf(crew);
    let serial = crew.itemSerial ?? 0;
    for (const [parcel, locked] of loot) serial = stowStock(cargo, vessel, parcel, locked, serial);
    if (serial !== (crew.itemSerial ?? 0)) crew.itemSerial = serial;
    saveGrids(crew, cargo);
  }
  return { found, loot: stacks, lost };
}

/** Check capacity only once abandoned weapons are gone and survivors have their replacements.
 * Until then a lost secondary still appears to take a slot needed by an extracted gun. */
export function settleArmory(
  crew: Roster,
  pending: readonly Sortie[],
  { found, loot, lost }: ReturnType<typeof recover>,
): Recovered {
  const gone = makeRoom(crew, pending, new Set(found.map(({ id }) => id)));
  const weapons = found.map(({ id, variant, tier, weapon }) => ({
    ...{ variant: variant!, tier },
    ...(weapon?.archetype && { archetype: weapon.archetype }),
    ...(gone.some((gun) => gun.id === id) && { converted: true }),
  }));
  return { weapons, loot, recycled: gone.map((gun) => Number(gun['rarity'])), lost };
}
