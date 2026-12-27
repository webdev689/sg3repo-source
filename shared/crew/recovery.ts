// Only the mission room can deliver these manifests to the accounts. A carried serial is a reference to its
// existing record. Only field serials become new items, and every weapon keeps the roll that was inspected.
import type { Archetype } from '../armory.ts';
import { type CargoSlot, materialLimit, salvage, validGrid } from '../cargo.ts';
import { materials, validStack } from './cargo.ts';
import { type Parcel, stacked } from './fieldCargo.ts';
import { gunRecord } from './marketWeapon.ts';
import { deployed as flown, storeGun, type Roster } from './recruitRoster.ts';
import type { Sent, Sortie } from './sortie.ts';
import { crewLabel as label, crewRow as row } from './starfarer.ts';
import { forfeitGun, gunItem, isStock, loadAboard, removeGun, saveGrids, storageOf, stowStock } from './storage.ts';
import { FRAMES, makeRoom } from './weaponFind.ts';

export interface ReturnedPack {
  readonly id: string;
  /** The gun in hand at departure. Older rooms reported only the pack. */
  readonly equipped?: string;
  readonly deployed: readonly string[];
  /** Material quantities frozen by the room at launch. Older receipts carry serials alone. */
  readonly launchCounts?: Readonly<Record<string, number>>;
  readonly items: readonly CargoSlot[];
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
}
const supplies = ['medkit', 'frag', 'repairTool'];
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
  if (typeof kind !== 'string' || typeof count !== 'number' || count > 65535) return false;
  if (locked !== undefined && typeof locked !== 'boolean') return false;
  const scrap = scrapOf(value.id);
  if (value.found !== undefined) {
    const material = materials.find((key) => key === kind);
    if (
      !material ||
      typeof value.found !== 'number' ||
      !Number.isSafeInteger(value.found) ||
      value.found < 1 ||
      value.found >= count ||
      tier !== 0 ||
      (!scrap && !value.id.startsWith('i'))
    )
      return false;
    if (count > (materialLimit({ kind: material, tier }) ?? 0)) return false;
  }
  if (scrap) return kind === materials[scrap.n];
  if (value.id.startsWith('g')) return kind === 'weapon';
  if (value.id.startsWith('i')) return supplies.includes(kind) || validStack(kind, tier, count);
  if (kind !== 'weapon') return true;
  return (
    typeof value.variant === 'number' &&
    value.variant < FRAMES &&
    row(weapon) &&
    weapon.id === value.id &&
    weapon.tier === value.tier &&
    Array.isArray(weapon.perks) &&
    weapon.perks.length === value.tier &&
    weapon.perks.every((perk: unknown) => row(perk) && label(perk.name))
  );
}

const largest = materialLimit({ kind: 'material', tier: 0 })!;
function validCounts(value: unknown, deployed: readonly string[]): value is Record<string, number> {
  return (
    row(value) &&
    Object.entries(value).every(
      ([id, count]) =>
        id.startsWith('i') &&
        deployed.includes(id) &&
        typeof count === 'number' &&
        Number.isSafeInteger(count) &&
        count >= 1 &&
        count <= largest,
    )
  );
}

/** A report has at most one pack per own pad, room for at most a Large pack, and each serial at most once. */
export function returnedPacks(raw: unknown, team: readonly Sent[]): ReturnedPack[] | null {
  if (!Array.isArray(raw) || raw.length > team.length) return null;
  const packs: ReturnedPack[] = [];
  const ids = new Set<string>();
  const old = new Set<string>();
  const guns = new Set<string>();
  const seen = new Set<string>();
  for (const entry of raw as unknown[]) {
    if (!row(entry) || !label(entry.id) || !Array.isArray(entry.items) || !Array.isArray(entry.deployed)) return null;
    const { id } = entry;
    const sent = team.find((each) => each.id === id);
    // Armory reports and pack manifests can each name the gun. Either is enough, but they must agree.
    if (entry.equipped !== undefined && sent?.gun !== undefined && sent.gun !== entry.equipped) return null;
    const equipped = entry.equipped === undefined ? sent?.gun : entry.equipped;
    if (equipped !== undefined) {
      if (!serial(equipped) || !equipped.startsWith('g') || guns.has(equipped)) return null;
      guns.add(equipped);
    }
    if (!sent || id.startsWith('other-') || ids.has(id) || entry.items.length > 42 || entry.deployed.length > 42)
      return null;
    if (sent.status === 'left' && entry.items.length) return null;
    ids.add(id);
    const deployed = entry.deployed as unknown[],
      items = entry.items as unknown[];
    if (!deployed.every(serial) || !items.every(validSlot) || !validGrid({ width: 7, height: 6, items })) return null;
    for (const serial of deployed) {
      if (old.has(serial)) return null;
      old.add(serial);
    }
    for (const slot of items) {
      if (seen.has(slot.id)) return null;
      seen.add(slot.id);
    }
    const { launchCounts } = entry;
    if (launchCounts !== undefined && !validCounts(launchCounts, deployed)) return null;
    packs.push({ id, items, deployed, ...(equipped && { equipped }), ...(launchCounts && { launchCounts }) });
  }
  // Each local pad must account for its own pack, and a gun cannot launch in two places.
  if (team.some(({ id }) => !id.startsWith('other-') && !ids.has(id))) return null;
  for (const gun of guns) if (old.has(gun)) return null;
  for (const id of seen) {
    if (!fromField(id) && !old.has(id)) return null;
    const burned = scrapOf(id)?.serial;
    if (burned !== undefined && (!old.has(burned) || seen.has(burned))) return null;
  }
  return packs;
}

const whole = ({ item, tier }: Pick<Parcel, 'item' | 'tier'>): Parcel => ({ item, tier, count: 1 });

function fresh(crew: Roster, item: CargoSlot, place: string): CargoSlot | undefined {
  const { kind, count, x, y, turned, locked, tier } = item;
  const location = { x, y, ...(turned && { turned }), ...(locked && { locked }) };
  if (kind === 'weapon' && item.weapon && item.variant !== undefined) {
    const perks = item.weapon.perks.map((perk) => perk.name);
    const id = storeGun(crew, item.variant, `Recovered on ${place}.`, { found: { rarity: tier, perks } });
    const gun = crew.guns.find((gun) => gun.id === id)!;
    if (item.weapon.archetype) gun['archetype'] = item.weapon.archetype;
    if (!gunRecord(gun)) {
      removeGun(crew, id);
      return;
    }
    return { ...gunItem(gun), ...location };
  }
  if (kind === 'frag' || kind === 'repairTool' || kind === 'medkit') {
    crew.itemSerial = (crew.itemSerial ?? 0) + 1;
    return { id: 'i' + crew.itemSerial.toString(36), kind, tier, count, ...location };
  }
  // The accounts have already added Credits, Alloy and Shards to earnings.
  return undefined;
}

/** Account for the serials actually deployed. Changes from another desk never duplicate an item or consume an item
 * added since departure. Only a returning soldier brings their cargo back. */
export function recover(crew: Roster, sortie: Sortie, pending: readonly Sortie[] = []): Recovered {
  const grids = storageOf(crew);
  const own = new Set(flown(crew).map(({ id }) => id));
  const packs = sortie.cargo!.filter(({ id }) => own.has(id));
  const old = new Map<string, CargoSlot>();
  const sent = new Set(packs.flatMap(({ deployed }) => deployed));
  const launched = new Map(packs.flatMap(({ launchCounts }) => (launchCounts ? Object.entries(launchCounts) : [])));
  const equipped = new Set<string>();
  for (const [where, grid] of Object.entries(grids)) {
    for (const item of grid.items) {
      if (!sent.has(item.id)) continue;
      old.set(item.id, item);
      if (where.startsWith('equipped-')) equipped.add(item.id);
    }
    grids[where] = { ...grid, items: grid.items.filter((item) => !sent.has(item.id)) };
  }
  const found: CargoSlot[] = [];
  // The workshop's goods go straight aboard, onto the stacks there.
  const loot: Parcel[] = [];
  const store = (parcel: Parcel, locked = false) => {
    const serial = stowStock(grids, 'vessel', parcel, locked, crew.itemSerial ?? 0);
    if (serial !== (crew.itemSerial ?? 0)) crew.itemSerial = serial;
  };
  const bank = (parcel: Parcel, locked = false) => {
    loot.push(parcel);
    store(parcel, locked);
  };
  for (const { id, items } of packs) {
    if (sortie.team.find((one) => one.id === id)?.status === 'left') continue;
    for (const item of items) {
      const scrap = scrapOf(item.id);
      const before = old.get(item.id);
      // New units sharing a deployed or dismantled serial are earned independently of the old stock.
      const units = item.count - (item.found ?? 0);
      if (item.found && isStock(item)) bank({ item: item.kind, tier: item.tier, count: item.found }, item.locked);
      let after: CargoSlot | undefined;
      if (before) {
        old.delete(item.id);
        // An extracted gun already equipped by another desk stays equipped, never in two places.
        if (equipped.has(item.id)) continue;
        after = {
          ...before,
          // A deployed material stack is indivisible. Another desk may have added stock
          // to that serial while the mission was away. Only consumables can come back lighter.
          count: materialLimit(before) ? before.count : Math.min(before.count, units),
          x: item.x,
          y: item.y,
          turned: !!item.turned,
          locked: !!item.locked,
        };
      } else if (scrap) {
        // A second desk could already have dismantled this exact serial. Never grant its materials twice.
        const broken = old.get(scrap.serial);
        const count = broken ? Math.min(salvage(broken)[scrap.n]!, units) : 0;
        if (count) bank({ item: materials[scrap.n]!, tier: 0, count }, item.locked);
        // Its fittings are not broken down with it. Every breakdown leaves the first of the materials.
        if (broken && !scrap.n) for (const part of Object.values(broken.weapon?.attachments ?? {})) bank(whole(part));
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
      if (next && after.count <= (materialLimit(after) ?? after.count) && validGrid(next)) grids[id] = next;
      else loadAboard(grids, after);
    }
  }
  // Only a serial missing from every returned pack was lost. Retire it, but keep any
  // units added to that stack aboard after takeoff, without paying them as a find.
  for (const item of old.values()) {
    if (item.kind === 'weapon') forfeitGun(crew, item.id);
    else if (materialLimit(item) && isStock(item)) {
      const count = launched.get(item.id);
      if (count !== undefined && item.count > count)
        store({ item: item.kind, tier: item.tier, count: item.count - count }, item.locked);
    }
  }
  saveGrids(crew, grids);
  const stacks = stacked(loot);
  const gone = makeRoom(crew, pending);
  const weapons = found.map(({ id, variant, tier, weapon }) => ({
    ...{ variant: variant!, tier },
    ...(weapon?.archetype && { archetype: weapon.archetype }),
    ...(gone.some((gun) => gun.id === id) && { converted: true }),
  }));
  return { weapons, loot: stacks, recycled: gone.map((gun) => Number(gun['rarity'])) };
}
