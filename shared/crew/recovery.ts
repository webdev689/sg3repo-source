// Only the mission room can deliver these manifests to the accounts. A carried serial is a reference to its
// existing record. Only field serials become new items, and every weapon keeps the roll that was inspected.
import { type CargoSlot, salvage, validGrid } from '../cargo.ts';
import { forfeitGun, loadAboard, removeGun, saveGrids, storageOf, gunItem } from './cargo.ts';
import { gunRecord } from './marketWeapon.ts';
import { storeGun, type Roster } from './recruitRoster.ts';
import type { Sent, Sortie } from './sortie.ts';
import { crewLabel as label, crewRow as row } from './starfarer.ts';
import { findFrames } from './weaponFind.ts';

export interface ReturnedPack {
  readonly id: string;
  /** The gun in hand at departure. Older rooms reported only the pack. */
  readonly equipped?: string;
  readonly deployed: readonly string[];
  readonly items: readonly CargoSlot[];
}
const kinds = ['medkit', 'frag', 'repairTool', 'weapon', 'parts', 'credits', 'alloy', 'shards'];
const serial = (id: unknown): id is string => label(id) && /^[gi][a-z0-9]+$/.test(id);
const fromField = (id: string) => id.startsWith('field-');
const scrapPrefix = 'field-scrap-';

function validSlot(value: unknown): value is CargoSlot {
  if (!row(value) || !label(value.id) || !(serial(value.id) || fromField(value.id))) return false;
  const { kind, count, locked, weapon } = value;
  if (typeof kind !== 'string' || !kinds.includes(kind) || typeof count !== 'number' || count > 65535) return false;
  if (locked !== undefined && typeof locked !== 'boolean') return false;
  if (value.id.startsWith(scrapPrefix)) return kind === 'parts';
  if (value.id.startsWith('g')) return kind === 'weapon';
  if (value.id.startsWith('i')) return kind === 'medkit' || kind === 'frag' || kind === 'repairTool';
  if (kind !== 'weapon') return true;
  return (
    typeof value.variant === 'number' &&
    value.variant < findFrames &&
    row(weapon) &&
    weapon.id === value.id &&
    weapon.tier === value.tier &&
    Array.isArray(weapon.perks) &&
    weapon.perks.length === value.tier &&
    weapon.perks.every((perk: unknown) => row(perk) && label(perk.name))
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
    packs.push({ id, items, deployed, ...(equipped && { equipped }) });
  }
  // Each local pad must account for its own pack, and a gun cannot launch in two places.
  if (team.some(({ id }) => !id.startsWith('other-') && !ids.has(id))) return null;
  for (const gun of guns) if (old.has(gun)) return null;
  for (const id of seen) {
    if (!fromField(id) && !old.has(id)) return null;
    if (!id.startsWith(scrapPrefix)) continue;
    const burned = id.slice(scrapPrefix.length);
    if (!old.has(burned) || seen.has(burned)) return null;
  }
  return packs;
}

function fresh(crew: Roster, item: CargoSlot, place: string): CargoSlot | undefined {
  const { kind, count, x, y, turned, locked, tier } = item;
  const location = { x, y, ...(turned && { turned }), ...(locked && { locked }) };
  if (kind === 'weapon' && item.weapon && item.variant !== undefined) {
    const perks = item.weapon.perks.map((perk) => perk.name);
    const id = storeGun(crew, item.variant, `Recovered on ${place}.`, { found: { rarity: tier, perks } });
    const gun = crew.guns.find((gun) => gun.id === id)!;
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
  if (kind === 'parts') crew.salvage = (crew.salvage ?? 0) + count;
  return undefined;
}

/** Account for the serials actually deployed. Changes from another desk never duplicate an item or consume an item
 * added since departure. Only a returning soldier brings their cargo back. */
export function recover(crew: Roster, sortie: Sortie) {
  const { grids } = storageOf(crew);
  const packs = sortie.cargo!.filter(
    ({ id }) => crew.soldiers.some((person) => person.id === id) && Object.hasOwn(grids, id),
  );
  const old = new Map<string, CargoSlot>();
  const sent = new Set(packs.flatMap(({ deployed }) => deployed));
  const equipped = new Set<string>();
  for (const [where, grid] of Object.entries(grids)) {
    for (const item of grid.items) {
      if (!sent.has(item.id)) continue;
      old.set(item.id, item);
      if (where.startsWith('equipped-')) equipped.add(item.id);
    }
    grids[where] = { ...grid, items: grid.items.filter((item) => !sent.has(item.id)) };
  }
  const weapons: { variant: number; tier: number }[] = [];
  for (const { id, items } of packs) {
    if (sortie.team.find((one) => one.id === id)?.status === 'left') continue;
    for (const item of items) {
      const before = old.get(item.id);
      let after: CargoSlot | undefined;
      if (before) {
        old.delete(item.id);
        // An extracted gun already equipped by another desk stays equipped, never in two places.
        if (equipped.has(item.id)) continue;
        after = {
          ...before,
          count: Math.min(before.count, item.count),
          x: item.x,
          y: item.y,
          turned: !!item.turned,
          locked: !!item.locked,
        };
      } else if (item.id.startsWith(scrapPrefix)) {
        // A second desk could already have dismantled this exact serial. Never grant parts twice.
        const material = old.get(item.id.slice(scrapPrefix.length));
        if (material && item.kind === 'parts')
          crew.salvage = (crew.salvage ?? 0) + Math.min(salvage(material), item.count);
      } else if (fromField(item.id)) {
        after = fresh(crew, item, sortie.place);
        if (after?.kind === 'weapon') weapons.push({ variant: after.variant!, tier: after.tier });
      }
      if (!after) continue;
      const grid = grids[id]!;
      const next = { ...grid, items: [...grid.items, after] };
      if (validGrid(next)) grids[id] = next;
      else loadAboard(grids, after);
    }
  }
  for (const item of old.values()) if (item.kind === 'weapon') forfeitGun(crew, item.id);
  saveGrids(crew, grids);
  return weapons;
}
