// The crew owns one copy of each gun. A grid position just says where its serial lives.
// Older armories and purchases with no position go in the first space aboard.
import {
  type CargoGrid,
  type CargoItem,
  type CargoOrder,
  firstFit,
  footprint,
  moveCargo,
  salvage,
  validGrid,
} from '../cargo.ts';
import { gunLevels, gunRecord, gunXp } from './marketWeapon.ts';
import { roll } from './recruitIdentity.ts';
import { aboard, issue, type Roster } from './recruitRoster.ts';
import { type Starfarer, starfarerRecord } from './starfarer.ts';

const sizes = ['Small', 'Medium', 'Large'] as const;
export function packSize({ seed, traits }: Pick<Starfarer, 'seed' | 'traits'>) {
  const base = Math.floor(roll(seed, 'pack size') * sizes.length);
  const has = (code: string) => Number(traits.some(({ id }) => id === code));
  const size = Math.max(0, Math.min(2, base + has('F5') - has('T5')));
  return { name: sizes[size]!, width: 5 + size, height: 4 + size, modifier: size - base };
}

/** Cost of advancing from this level to the next. The last level cannot advance. */
export const rankCost = (level: number) => (level >= gunLevels ? 0 : 1 + Math.floor(level / 5));

/** The vessel opens another rack when it has to return an item, even after a full mission. */
const rack = { width: 10, height: 12 };
export const storageLimit = 300;
export interface Position {
  where: string;
  x: number;
  y: number;
  turned?: boolean;
}
export interface Supply extends Position {
  id: string;
  kind: 'medkit' | 'frag' | 'repairTool';
  tier: number;
  count: number;
  locked?: boolean;
}
export type Storage = { grids: Record<string, CargoGrid>; parts: number };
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

export function loadAboard(grids: Storage['grids'], item: CargoItem) {
  let grid = grids['vessel']!;
  let slot = firstFit(grid, item);
  if (!slot) {
    grid = { ...grid, height: grid.height + rack.height };
    slot = firstFit(grid, item);
  }
  if (!slot) throw Error('Could not stow this item.');
  grids['vessel'] = { ...grid, items: [...grid.items, slot] };
}

const intact = (value: unknown) => {
  if (!value) throw Error('Invalid cargo manifest.');
};
const whole = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

/** Also validates the manifest on save import. Never write or give a serial for inspecting it. */
export function storageOf(crew: Roster): Storage {
  const { salvage: parts = 0, goods = [], itemSerial = 0 } = crew;
  intact(whole(parts) && whole(itemSerial) && Array.isArray(goods));
  const grids: Storage['grids'] = { vessel: { ...rack, items: [] } };
  const equipped = new Map<string, string>();
  for (const person of aboard(crew)) {
    const record = starfarerRecord(person, crew.commander)!;
    const { width, height } = packSize(record);
    grids[person.id] = { width, height, items: [] };
    if (!person.loan) {
      const key = 'equipped-' + person.id;
      grids[key] = { width: 5, height: 2, items: [] };
      equipped.set(person.weapon, key);
    }
  }
  const pending: CargoItem[] = [];
  const place = (item: CargoItem, position?: Position) => {
    if (!position) return void pending.push(item);
    const { where, x, y, turned } = position;
    intact(typeof where === 'string' && (where === 'vessel' || /^s[a-z0-9]+-[a-z0-9]+$/.test(where)));
    // A loan returned to the faction and a fallen soldier both leave their recovered belongings aboard.
    if (!Object.hasOwn(grids, where)) return void pending.push(item);
    const grid = grids[where]!;
    const slot = { ...item, x, y, ...(turned !== undefined && { turned }) };
    const height =
      where === 'vessel'
        ? Math.max(grid.height, Math.ceil((y + footprint(slot, slot.turned).height) / rack.height) * rack.height)
        : grid.height;
    grids[where] = { ...grid, height, items: [...grid.items, slot] };
  };
  const ids = new Set<string>();
  for (const entry of goods) {
    const { id, kind, count, tier, locked } = entry;
    intact(
      typeof id === 'string' && /^i[a-z0-9]+$/.test(id) && parseInt(id.slice(1), 36) <= itemSerial && !ids.has(id),
    );
    intact(
      ['medkit', 'repairTool', 'frag'].includes(kind) &&
        whole(count) &&
        count > 0 &&
        count <= 65535 &&
        whole(tier) &&
        tier <= 4,
    );
    intact(locked === undefined || typeof locked === 'boolean');
    ids.add(id);
    place({ id, kind, count, tier, ...(locked && { locked }) }, entry);
  }
  for (const gun of crew.guns) {
    if (gun['lost'] || gun['loan']) continue;
    intact(gun.locked === undefined || typeof gun.locked === 'boolean');
    const item = gunItem(gun);
    const key = equipped.get(item.id);
    if (key) grids[key] = { ...grids[key]!, items: [{ ...item, x: 0, y: 0 }] };
    else place(item, gun.stowed);
  }
  for (const grid of Object.values(grids)) intact(validGrid(grid));
  for (const item of pending) loadAboard(grids, item);
  // Keep space for an unload when every existing rack is full. Rearranging one item cannot grow a sparse hold.
  const vessel = grids['vessel']!;
  if (aboard(crew).some(({ id }) => grids[id]!.items.some((item) => !firstFit(vessel, item))))
    grids['vessel'] = { ...vessel, height: vessel.height + rack.height };
  return { grids, parts };
}

/** Store just coordinates against existing serials. The gun, its XP and its perk list stay together. */
export function saveGrids(crew: Roster, grids: Storage['grids']) {
  const guns = new Map(crew.guns.map((gun) => [gun.id, gun]));
  const goods: Supply[] = [];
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
      } else if (kind === 'medkit' || kind === 'frag' || kind === 'repairTool') {
        goods.push({ ...position, id, kind, count, tier, ...(locked && { locked }) });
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
 * A surviving carrier who now needs standard issue receives it here, unless the debrief handles them. */
export function forfeitGun(crew: Roster, id: string, casualty?: string) {
  if (!id) return;
  removeGun(crew, id);
  for (const person of aboard(crew)) {
    if (person.weapon !== id) continue;
    person.weapon = '';
    if (person.id !== casualty) issue(crew, person);
  }
}

function rankUp(crew: Roster, item: CargoItem) {
  const { weapon } = item;
  if (!weapon) throw Error('Only a recorded weapon can rank up.');
  if (weapon.level >= gunLevels) throw Error('This weapon is already at its maximum rank.');
  if (weapon.xp < gunXp) throw Error(`This weapon needs ${gunXp - weapon.xp} more XP.`);
  const parts = crew.salvage ?? 0;
  const cost = rankCost(weapon.level);
  if (parts < cost) throw Error(`You need ${cost - parts} more parts.`);
  const gun = crew.guns.find((gun) => gun.id === item.id)!;
  gun['level'] = weapon.level + 1;
  gun['xp'] = weapon.banked ?? 0;
  crew.salvage = parts - cost;
}

/** All values and prices come from the desk. A request may only name serials at this Starfarer's station. */
export function handleCargo(crew: Roster, shown: Storage, id: string, order: CargoOrder) {
  const { action, from } = order;
  const { grids } = shown;
  const permitted = (key: string) => key === id || key === 'vessel';
  const equipped = from === 'equipped-' + id;
  if (!permitted(from) && !equipped) throw Error('Select the Starfarer who holds this item.');
  const grid = grids[from];
  if (!grid) throw Error('This item is on loan.');
  const item = grid.items.find((entry) => entry.id === order.item);
  if (!item) throw Error('That item is no longer here.');
  if (action === 'move') {
    const moved = !equipped && permitted(order.to) && moveCargo(grids, order);
    if (!moved) throw Error('There is no room there.');
    saveGrids(crew, moved);
    return;
  }
  if (action === 'rank') return rankUp(crew, item);
  let items;
  if (action === 'lock') {
    items = grid.items.map((entry) => (entry === item ? { ...item, locked: !item.locked } : entry));
  } else {
    if (action !== 'dismantle' || item.locked || equipped) throw Error('Unlock and unequip this item first.');
    if (item.kind === 'weapon') removeGun(crew, item.id);
    crew.salvage = shown.parts + salvage(item);
    items = grid.items.filter((entry) => entry !== item);
  }
  saveGrids(crew, { ...grids, [from]: { ...grid, items } });
}

/** A gun taken from a pack frees up a place for the old one. A larger replacement may have to go aboard. */
export function exchange(crew: Roster, shown: Storage, gun: Gun, former?: Gun) {
  const entries = Object.entries(shown.grids);
  const source = entries.find(([, grid]) => grid.items.some((item) => item.id === gun.id));
  delete gun.stowed;
  if (!former || !source || source[0].startsWith('equipped-')) return;
  const [where, grid] = source;
  const replacement = gunItem(former);
  const items = grid.items.filter((item) => item.id !== gun.id);
  const slot = firstFit({ ...grid, items }, replacement);
  if (slot) former.stowed = { where, x: slot.x, y: slot.y, ...(slot.turned && { turned: true }) };
  else delete former.stowed;
  // Unpositioned guns are stowed after all fixed positions, including the replacement.
  saveGrids(crew, storageOf(crew).grids);
}
