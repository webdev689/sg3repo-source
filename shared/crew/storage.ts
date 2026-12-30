// The crew owns one copy of each gun. A grid position just says where its serial lives.
// Older armories and purchases with no position go in the first space aboard.
import {
  breaksDown,
  countsAsGear,
  gearLimit,
  type CargoGrid,
  type CargoItem,
  type CargoOrder,
  type CargoSlot,
  firstFit,
  fitAt,
  canPlace,
  footprint,
  isStock,
  isSupplyKind,
  moveCargo,
  splitBlocked,
  stackLimit,
  salvage,
  type SupplyKind,
  validGrid,
  validLegacyGrid,
} from '../cargo.ts';
import {
  type Address,
  type Cargo,
  isPart,
  isReward,
  type ItemKey,
  materials,
  STACK_MOST,
  type Stack,
  validStack,
  vessel,
} from './cargo.ts';
import { fixedMelee, isMelee, meleeSerial } from './melee.ts';
import { isProtection, protectionCap, protectionSlot, wornSlots, wornHold } from './protection.ts';
import { gunRecord } from './marketWeapon.ts';
import { roll } from './recruitIdentity.ts';
import { aboard, issue, reservedGear, type Roster } from './recruitRoster.ts';
import { crossTrained, type Starfarer, starfarerRecord } from './starfarer.ts';

export { isStock };
const sizes = ['Small', 'Medium', 'Large'] as const;
export function packSize({ seed, traits }: Pick<Starfarer, 'seed' | 'traits'>) {
  const base = Math.floor(roll(seed, 'pack size') * sizes.length);
  const has = (code: string) => Number(traits.some(({ id }) => id === code));
  const size = Math.max(0, Math.min(2, base + has('F5') - has('T5')));
  return { name: sizes[size]!, width: 5 + size, height: 4 + size, modifier: size - base };
}

/** The vessel opens another rack when it has to return an item, even after a full mission. */
const rack = { width: 10, height: 12 };
export const storageLimit = gearLimit;
export interface Position {
  where: string;
  x: number;
  y: number;
  turned?: boolean;
}
/** Something kept aboard or in a pack that is no gun, with no place yet where it has just come in. */
export interface Supply extends Partial<Position> {
  id: string;
  kind: SupplyKind | ItemKey;
  tier: number;
  count: number;
  locked?: boolean;
  plus?: number;
  /** Supply serials absorbed at another desk. Kept in the save, never in field commands or loot. */
  joined?: { from: string; count: number }[];
}
export type Storage = Record<string, CargoGrid>;
/** Gear takes the same allowance in a pack, a mount or a rack. Pooled workshop goods and rewards are exempt. */
export function gearCount(grids: Storage): number {
  let slots = 0;
  for (const { items } of Object.values(grids)) for (const item of items) if (countsAsGear(item.kind)) slots++;
  return slots;
}
export function excessGear(grids: Storage): number {
  return Math.max(0, gearCount(grids) - storageLimit);
}
export type WeaponSlot = 'primary' | 'secondary';
export const equippedKey = (id: string, slot: WeaponSlot = 'primary') =>
  (slot === 'secondary' ? 'equipped-secondary-' : 'equipped-') + id;
type Gun = Roster['guns'][number];

export function gunItem(gun: Gun): CargoItem {
  const weapon = gunRecord(gun);
  return {
    id: gun.id,
    kind: 'weapon',
    count: 1,
    variant: gun.type as number,
    tier: weapon?.tier ?? 0,
    ...(weapon && { weapon }),
    ...(gun.locked && { locked: true }),
  };
}

export function loadAboard(grids: Storage, item: CargoItem) {
  let grid = grids[vessel]!;
  let slot = firstFit(grid, item);
  if (!slot) {
    grid = { ...grid, height: grid.height + rack.height };
    slot = firstFit(grid, item);
  }
  if (!slot) throw Error('Could not stow this item.');
  grids[vessel] = { ...grid, items: [...grid.items, slot] };
}

const intact = (value: unknown) => {
  if (!value) throw Error('Invalid cargo manifest.');
};
const whole = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

/** Collect the positions before checking the space they take. Both current and older crews use the same holds. */
function mappedStorage(crew: Roster) {
  const { goods = [], itemSerial = 0 } = crew;
  intact(whole(itemSerial) && Array.isArray(goods));
  const grids: Storage = { [vessel]: { ...rack, items: [] } };
  const equipped = new Map<string, string>();
  for (const person of aboard(crew)) {
    const record = starfarerRecord(person, crew.commander)!;
    const { width, height } = packSize(record);
    grids[person.id] = { width, height, items: [] };
    if (!person.loan) {
      // Single-item holds keep serial lookup and recovery common to both dedicated slots.
      const slot = (which: WeaponSlot, serial?: string) => {
        const key = equippedKey(person.id, which);
        grids[key] = { width: 5, height: 2, items: [] };
        if (serial) equipped.set(serial, key);
      };
      for (const slot of wornSlots)
        grids[slot + '-' + person.id] = { width: 2, height: slot === 'armor' ? 2 : 1, items: [] };
      slot('primary', person.weapon);
      if (crossTrained(record)) slot('secondary', person.secondary);
    }
  }
  const pending: CargoItem[] = [];
  const place = (item: CargoItem, { where, x = NaN, y = NaN, turned }: Partial<Position> = {}) => {
    if (where === undefined) return void pending.push(item);
    intact(typeof where === 'string');
    if (wornHold(where)) {
      intact(
        isMelee(item.kind)
          ? where.startsWith('melee-')
          : isProtection(item.kind) && where.startsWith(protectionSlot(item.kind) + '-'),
      );
      const who = where.slice(where.indexOf('-') + 1);
      const owner = crew.soldiers.find((one) => one.id === who);
      // A fallen recruit can leave returned gear or a later replacement aboard.
      intact((owner ? !owner.loan : crew.memorial.some((one) => one.id === who)) && x === 0 && y === 0 && !turned);
    } else intact(where === vessel || /^s[a-z0-9]+-[a-z0-9]+$/.test(where));
    // A loan returned to the faction and a fallen soldier both leave their recovered belongings aboard.
    if (!Object.hasOwn(grids, where)) return void pending.push(item);
    const grid = grids[where]!;
    const slot = { ...item, x, y, ...(turned !== undefined && { turned }) };
    const height =
      where === vessel
        ? Math.max(grid.height, Math.ceil((y + footprint(slot, slot.turned).height) / rack.height) * rack.height)
        : grid.height;
    grids[where] = { ...grid, height, items: [...grid.items, slot] };
  };
  const ids = new Set<string>();
  for (const entry of goods) {
    const { id, kind, count, tier, locked, plus } = entry;
    if (isMelee(kind)) intact(fixedMelee(entry) && meleeSerial(id, itemSerial));
    intact(plus === undefined || (isProtection(kind) && whole(plus) && plus <= protectionCap));
    intact(
      typeof id === 'string' && /^i[a-z0-9]+$/.test(id) && parseInt(id.slice(1), 36) <= itemSerial && !ids.has(id),
    );
    intact(
      whole(count) &&
        count > 0 &&
        count <= STACK_MOST &&
        whole(tier) &&
        tier <= 4 &&
        (isSupplyKind(kind) || validStack(kind, tier, count)),
    );
    intact(locked === undefined || typeof locked === 'boolean');
    if (entry.joined !== undefined) {
      intact(isSupplyKind(kind) && Array.isArray(entry.joined));
      const sources = new Set<string>();
      for (const link of entry.joined) {
        intact(
          link &&
            typeof link.from === 'string' &&
            /^i[a-z0-9]+$/.test(link.from) &&
            parseInt(link.from.slice(1), 36) <= itemSerial &&
            link.from !== id &&
            !sources.has(link.from) &&
            whole(link.count) &&
            link.count > 0 &&
            link.count <= count,
        );
        sources.add(link.from);
      }
    }
    ids.add(id);
    place({ id, kind, count, tier, ...(locked && { locked }), ...(plus && { plus }) }, entry);
  }
  for (const gun of crew.guns) {
    if (gun['lost'] || gun['loan']) continue;
    intact(gun.locked === undefined || typeof gun.locked === 'boolean');
    const item = gunItem(gun);
    const key = equipped.get(item.id);
    if (key) grids[key] = { ...grids[key]!, items: [{ ...item, x: 0, y: 0 }] };
    else place(item, gun.stowed);
  }
  return { grids, pending };
}

/** Older crews could keep bulk stacks in a pack. Relics and cores occupied one square.
 * Keep every serial, grade and lock. Fixed slots have priority over items that now need more space. */
export function migrateCargo(crew: Roster) {
  const enlarged = (item: { kind: CargoItem['kind'] }) => item.kind === 'relic' || item.kind === 'core';
  const goods = crew.goods ?? [];
  if (!goods.some((item) => item.where && (enlarged(item) || item.count > stackLimit(item, item.where)))) return false;
  const { grids } = mappedStorage(crew);
  const entries = new Map(goods.map((entry) => [entry.id, entry]));
  let changed = false;
  const release = (id: string) => {
    const item = entries.get(id)!;
    delete item.where;
    delete item.x;
    delete item.y;
    delete item.turned;
    changed = true;
  };
  for (const [where, grid] of Object.entries(grids)) {
    if (!grid.items.some((item) => enlarged(item) || item.count > stackLimit(item, where))) continue;
    intact(validLegacyGrid(grid));
    const fixed: CargoSlot[] = [],
      growing: CargoSlot[] = [],
      moving: CargoSlot[] = [];
    const hold = { ...grid, items: fixed };
    for (const slot of grid.items) {
      if (slot.count > stackLimit(slot, where)) release(slot.id);
      else if (enlarged(slot)) growing.push(slot);
      else fixed.push(slot);
    }
    for (const slot of growing) (canPlace(hold, slot) ? fixed : moving).push(slot);
    for (const slot of moving) {
      const place = firstFit(hold, slot);
      if (!place) release(slot.id);
      else {
        const item = entries.get(slot.id)!;
        item.x = place.x;
        item.y = place.y;
        fixed.push(place);
        changed = true;
      }
    }
  }
  return changed;
}

/** Also validates the manifest on save import. Never write or give a serial for inspecting it. */
export function storageOf(crew: Roster): Storage {
  const { grids, pending } = mappedStorage(crew);
  for (const grid of Object.values(grids)) intact(validGrid(grid));
  for (const item of pending) loadAboard(grids, item);
  // Keep space for an unload when every existing rack is full. Rearranging one item cannot grow a sparse hold.
  const hold = grids[vessel]!;
  if (aboard(crew).some(({ id }) => grids[id]!.items.some((item) => !firstFit(hold, item))))
    grids[vessel] = { ...hold, height: hold.height + rack.height };
  return grids;
}

/** Store just coordinates against existing serials. The gun, its XP and its perk list stay together. */
export function saveGrids(crew: Roster, grids: Storage) {
  const guns = new Map(crew.guns.map((gun) => [gun.id, gun]));
  const goods: Supply[] = [];
  const previous = new Map(
    (crew.goods ?? []).flatMap((slot) => (slot.joined ? [[slot.id, slot.joined] as const] : [])),
  );
  for (const [where, grid] of Object.entries(grids))
    for (const item of grid.items) {
      const { id, kind, x, y, tier, count, turned, locked } = item;
      const position = { where, x, y, ...(turned && { turned }) };
      if (kind === 'weapon') {
        const gun = guns.get(id)!;
        if (where.startsWith('equipped-')) delete gun.stowed;
        else gun.stowed = position;
        if (locked) gun.locked = true;
        else delete gun.locked;
      } else if (kind !== 'credits' && kind !== 'alloy' && kind !== 'shards') {
        const joined = previous.get(id)?.map((link) => ({ from: link.from, count: Math.min(count, link.count) }));
        goods.push({
          ...position,
          id,
          kind,
          count,
          tier,
          ...(locked && { locked }),
          ...(item.plus && { plus: item.plus }),
          ...(joined?.length && { joined }),
        });
      }
    }
  crew.goods = goods;
}

export function removeGun(crew: Roster, id: string) {
  // A legacy save may predate the serial counter. Never reissue a removed number.
  const number = Number.parseInt(id.slice(1), 36);
  if (Number.isSafeInteger(number) && number < Number.MAX_SAFE_INTEGER - 10)
    crew.gunSerial = Math.max(crew.gunSerial ?? crew.guns.length, number);
  crew.guns = crew.guns.filter((gun) => gun.id !== id);
  if (crew.market) crew.market.weapons = crew.market.weapons.filter((receipt) => receipt.gun !== id);
}

/** A deployed gun may have changed hands at another desk. Retire only the copy that was lost.
 * A surviving carrier who now needs standard issue receives it here. */
export function forfeitGun(crew: Roster, id: string) {
  if (!id) return;
  removeGun(crew, id);
  for (const person of aboard(crew)) {
    if (person.secondary === id) delete person.secondary;
    if (person.weapon !== id) continue;
    person.weapon = '';
    issue(crew, person);
  }
}

/** Only a physical transfer can move an old serial's liability to another stack. A link may
 * span several merges. On a split, send the joined units first and keep only the actual remainder. */
function traceSupply(crew: Roster, before: readonly Supply[], id: string) {
  const old = new Map(before.map((slot) => [slot.id, slot]));
  const source = old.get(id);
  if (!source || !isSupplyKind(source.kind)) return;
  const inherited = (source.joined ?? []).map((link) => ({ ...link }));
  const goods = crew.goods ?? [];
  const remainder = goods.find((slot) => slot.id === id);
  for (const slot of goods) {
    if (slot.id === id || slot.kind !== source.kind || slot.tier !== source.tier) continue;
    const added = slot.count - (old.get(slot.id)?.count ?? 0);
    if (added <= 0) continue;
    const links = new Map((slot.joined ?? []).map((link) => [link.from, link.count]));
    for (const link of inherited) {
      const moved = Math.min(link.count, added);
      link.count -= moved;
      if (moved && link.from !== slot.id) links.set(link.from, (links.get(link.from) ?? 0) + moved);
    }
    links.set(id, (links.get(id) ?? 0) + added);
    slot.joined = [...links].map(([from, count]) => ({ from, count }));
  }
  if (remainder && source.joined) {
    const kept = inherited.filter((link) => link.count);
    if (kept.length) remainder.joined = kept;
    else delete remainder.joined;
  }
}

/** All values and prices come from the desk. A request may only name serials at this Starfarer's station. */
export function handleCargo(crew: Roster, shown: Storage, id: string, order: CargoOrder) {
  const { action, from } = order;
  const permitted = (key: string) => key === id || key === vessel;
  const equipped =
    from === equippedKey(id) ||
    from === equippedKey(id, 'secondary') ||
    wornSlots.some((slot) => from === slot + '-' + id);
  if (!permitted(from) && !equipped) throw Error('Select the Starfarer who holds this item.');
  const grid = shown[from];
  if (!grid) throw Error('This item is on loan.');
  const item = grid.items.find((entry) => entry.id === order.item);
  if (!item) throw Error('That item is no longer here.');
  if (action === 'move') {
    if (isReward(item.kind) && order.to !== vessel) throw Error('Keep faction rewards in vessel storage.');
    const used = isSupplyKind(item.kind) ? reservedGear(crew) : 0;
    const moved =
      !equipped &&
      permitted(order.to) &&
      moveCargo(
        shown,
        order,
        () => {
          crew.itemSerial = (crew.itemSerial ?? 0) + 1;
          return 'i' + crew.itemSerial.toString(36);
        },
        used,
      );
    if (!moved && splitBlocked(item, order.to, used)) throw Error('Gear full: make room before splitting this stack.');
    if (!moved) throw Error('Make room there first.');
    const before = crew.goods ?? [];
    saveGrids(crew, moved);
    if (isSupplyKind(item.kind)) traceSupply(crew, before, item.id);
    return;
  }
  if (action === 'lock') {
    const items = grid.items.map((entry) => (entry === item ? { ...item, locked: !item.locked } : entry));
    return saveGrids(crew, { ...shown, [from]: { ...grid, items } });
  }
  if (action !== 'dismantle' || item.locked || equipped) throw Error('Unlock and unequip this item first.');
  if (!breaksDown(item)) throw Error('This cannot be dismantled.');
  const items =
    isPart(item.kind) && item.count > 1
      ? grid.items.map((entry) => (entry === item ? { ...entry, count: item.count - 1 } : entry))
      : grid.items.filter((entry) => entry !== item);
  saveGrids(crew, { ...shown, [from]: { ...grid, items } });
  if (item.kind === 'weapon') breakGun(crew, item.id);
  else reclaim(crew, item);
}

/** Puts something aboard, onto the stacks there and what they cannot hold into new ones. */
export function stow(crew: Roster, parcel: Pick<Stack, 'item' | 'tier' | 'count'>, locked = false) {
  const grids = storageOf(crew);
  const serial = stowStock(grids, vessel, parcel, locked, crew.itemSerial ?? 0);
  if (serial !== (crew.itemSerial ?? 0)) crew.itemSerial = serial;
  saveGrids(crew, grids);
}

function reclaim(crew: Roster, item: CargoItem) {
  for (const [n, count] of salvage(item).entries()) if (count) stow(crew, { item: materials[n]!, tier: 0, count });
}
/** The fittings of a gun broken down go back into storage whole. */
export function breakGun(crew: Roster, id: string) {
  const item = gunItem(crew.guns.find((gun) => gun.id === id)!);
  for (const { item: part, tier } of Object.values(item.weapon?.attachments ?? {}))
    stow(crew, { item: part, tier, count: 1 });
  reclaim(crew, item);
  removeGun(crew, id);
}

/** What the workshop shows of a hold: one stack of each thing in it, however many places it lies in. Where some of a
 *  thing is locked and some is not, the locked is a stack apart, after all the rest, as the cells shown may not reach
 *  the last. */
export function stacksOf(grids: Storage): Cargo {
  return Object.entries(grids).flatMap(([hold, { items }]) => {
    const things = new Map<string, Omit<Stack, 'cell'>[]>();
    for (const item of items) {
      // Individual equipment and bound rewards are never pooled by the workshop's stack transfers.
      if (!isStock(item) || isMelee(item.kind) || isProtection(item.kind) || isReward(item.kind)) continue;
      const { kind, tier, count, locked } = item;
      const stacks = things.get(kind + tier) ?? [];
      const same = stacks.find((stack) => !stack.locked === !locked);
      if (same) same.count += count;
      else stacks[locked ? 'push' : 'unshift']({ hold, item: kind, tier, count, ...(locked && { locked }) });
      things.set(kind + tier, stacks);
    }
    const all = [...things.values()];
    const cells = [...all.map(([stack]) => stack!), ...all.flatMap(([, apart]) => apart ?? [])];
    return cells.map((stack, cell) => ({ ...stack, cell }));
  });
}
/** Fill compatible cells in order. The workshop and a returning mission use the same per-cell
 * limits. Only the vessel can open a new rack, and the caller commits the serial on success. */
export function stowStock(
  grids: Storage,
  to: string,
  { item: kind, tier, count }: Pick<Stack, 'item' | 'tier' | 'count'>,
  locked: boolean,
  serial: number,
) {
  const dest = grids[to]!;
  const limit = stackLimit({ kind, tier }, to);
  if (!limit) throw Error('Keep faction rewards in vessel storage.');
  let more = count;
  const slots = dest.items.map((item) => {
    if (!more || item.count >= limit || item.kind !== kind || item.tier !== tier || !!item.locked !== locked)
      return item;
    const take = Math.min(more, limit - item.count);
    more -= take;
    return { ...item, count: item.count + take };
  });
  grids[to] = { ...dest, items: slots };
  while (more) {
    const count = Math.min(more, limit);
    const loose = { id: 'i' + (++serial).toString(36), kind, tier, count, ...(locked && { locked }) };
    if (to === vessel) loadAboard(grids, loose);
    else {
      const slot = firstFit(grids[to], loose);
      if (!slot) throw Error('Make room there first.');
      slots.push(slot);
    }
    more -= count;
  }
  return serial;
}

/** Sends some of a stack from one hold to another, onto what is there of the same, locked as it is. */
export function transfer(crew: Roster, from: Address, to: string, units?: number) {
  const grids = { ...storageOf(crew) };
  const stack = stacksOf(grids).find(({ hold, cell }) => hold === from.hold && cell === from.cell);
  if (!stack || !Object.hasOwn(grids, to) || to.startsWith('equipped-') || wornHold(to) || from.hold === to)
    throw Error('Select another space.');
  const moving = units ?? stack.count;
  if (!Number.isSafeInteger(moving) || moving < 1 || moving > stack.count) throw Error('Choose an available quantity.');
  const { item: kind, tier, locked } = stack;
  const same = (item: CargoItem) => item.kind === kind && item.tier === tier && !item.locked === !locked;
  let left = moving;
  let serial = crew.itemSerial ?? 0;
  const items = grids[from.hold]!.items.map((item) => {
    if (!left || !same(item)) return item;
    const taken = Math.min(left, item.count);
    serial = stowStock(grids, to, { ...stack, count: taken }, !!item.locked, serial);
    left -= taken;
    return { ...item, count: item.count - taken };
  });
  grids[from.hold] = { ...grids[from.hold]!, items: items.filter(({ count }) => count) };
  if (serial !== (crew.itemSerial ?? 0)) crew.itemSerial = serial;
  saveGrids(crew, grids);
}

/** A gun taken from a pack frees up a place for the old one. A larger replacement may have to go aboard. */
export function exchange(crew: Roster, shown: Storage, gun: Gun, former?: Gun) {
  const entries = Object.entries(shown);
  const source = entries.find(([, grid]) => grid.items.some((item) => item.id === gun.id));
  // A spare from an older save or a purchase may only have a displayed position so far.
  // Pin its neighbors there before freeing its space, including when the receiving slot was empty.
  if (source && !source[0].startsWith('equipped-')) saveGrids(crew, shown);
  delete gun.stowed;
  if (!former || !source || source[0].startsWith('equipped-')) return;
  const [where, grid] = source;
  const freed = grid.items.find((item) => item.id === gun.id)!;
  const replacement = { ...gunItem(former), x: freed.x, y: freed.y, turned: !!freed.turned };
  const available = { ...grid, items: grid.items.filter((item) => item !== freed) };
  const slot = fitAt(available, replacement, freed.x, freed.y, false) ?? firstFit(available, replacement);
  if (slot) former.stowed = { where, x: slot.x, y: slot.y, ...(slot.turned && { turned: true }) };
  else delete former.stowed;
}
