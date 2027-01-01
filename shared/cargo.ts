// Cargo is addressed by serial, never by a display index or a client-supplied item record.
// An order changes the origin and destination together, or neither.
import {
  isPart,
  isReward,
  isScrap,
  type ItemKey,
  materials,
  STACK_MOST,
  validStack,
  vessel,
  yieldFor,
} from './crew/cargo.ts';
import { currencyStackLimit, isCurrency } from './loot.ts';
import { isMelee, soundMelee } from './crew/melee.ts';
import { isProtection, protectionSlot, reinforced } from './crew/protection.ts';
import type { MarketWeapon } from './crew/marketWeapon.ts';

/** What a soldier uses up or carries for its use, which is neither a gun nor the workshop's. */
export const supplyKinds = ['medkit', 'repairTool', 'frag', 'inferno', 'vortex'] as const;
export type SupplyKind = (typeof supplyKinds)[number];
export const isSupplyKind = (kind: string): kind is SupplyKind => supplyKinds.some((each) => each === kind);

export interface CargoItem {
  readonly id: string;
  readonly kind: 'weapon' | 'credits' | 'shards' | 'alloy' | SupplyKind | ItemKey;
  readonly count: number;
  readonly tier: number;
  readonly variant?: number;
  /** A plate's reinforcement belongs to this serial, independent of weapon XP. */
  readonly plus?: number;
  readonly locked?: boolean;
  readonly weapon?: MarketWeapon;
  /** New units in a stack whose original serial must still settle independently. */
  readonly found?: number;
}
/** One deployment slot per weapon, protection piece or stack of consumable supplies. */
export const gearLimit = 300;
export function countsAsGear(kind: CargoItem['kind']) {
  return kind === 'weapon' || isMelee(kind) || isProtection(kind) || isSupplyKind(kind);
}
export interface CargoSlot extends CargoItem {
  readonly x: number;
  readonly y: number;
  readonly turned?: boolean;
}
export interface CargoGrid {
  readonly width: number;
  readonly height: number;
  readonly items: readonly CargoSlot[];
}
export interface CargoMove {
  readonly item: string;
  readonly from: string;
  readonly to: string;
  readonly x: number;
  readonly y: number;
  readonly turned: boolean;
}
export type CargoOrder =
  | ({ readonly action: 'move' } & CargoMove)
  | { readonly action: 'lock' | 'dismantle'; readonly item: string; readonly from: string };

/** High Grade and Anomalous have distinct workshop grades but keep their original save keys. */
type Graded = Pick<CargoItem, 'kind' | 'tier'>;
export function cargoTier({ kind, tier }: Graded) {
  return tier || (kind === 'anomalous' ? 4 : kind === 'highGrade' ? 3 : 0);
}

const limits = [10, 8, 5, 3, 2] as const;
export function materialLimit(item: Graded) {
  return materials.some((kind) => kind === item.kind) ? limits[cargoTier(item)] : undefined;
}

export const medpatchLimit = 3;

/** Pack overrides. A single item in a single square is the default. */
const packing: Partial<Record<CargoItem['kind'], { stack?: number; width?: number; height?: number }>> = {
  medkit: { stack: medpatchLimit, width: 2 },
  frag: { stack: 3 },
  inferno: { stack: 3 },
  vortex: { stack: 3 },
  repairTool: { width: 2, height: 2 },
  alloy: { width: 2 },
  rationTin: { stack: 5 },
  enamelMug: { stack: 5 },
  playingCards: { stack: 5 },
  workLamp: { stack: 5 },
  harmonica: { stack: 5 },
  fieldCompass: { stack: 5 },
  pocketRadio: { stack: 5, width: 2 },
  wristwatch: { stack: 5 },
  wire: { stack: 3 },
  coil: { stack: 3 },
  surveyCamera: { stack: 3, width: 2 },
  lens: { stack: 3 },
  regulator: { stack: 3 },
  brassTelescope: { width: 3 },
  relic: { width: 2, height: 2 },
  core: { width: 2, height: 2 },
  bentPlate: { stack: 5 },
  cableBundle: { stack: 5 },
  crackedVisor: { stack: 5 },
  deadBattery: { stack: 5 },
  burntBoard: { stack: 5 },
  seizedMotor: { stack: 3, width: 2 },
  brokenPump: { width: 2, height: 2 },
};

/** A single limit for placement, the launch manifest and both stores. Guns keep their own serials. */
export function stackLimit(item: Graded, hold = 'pack'): number {
  if (item.kind === 'weapon' || isMelee(item.kind) || isProtection(item.kind)) return 1;
  if (isCurrency(item.kind)) return currencyStackLimit;
  if (hold === vessel) return STACK_MOST;
  // Service rewards never go down. A zero field limit also brings preexisting packed awards home on import.
  if (isReward(item.kind)) return 0;
  return materialLimit(item) ?? packing[item.kind]?.stack ?? 1;
}

const frames = [
  [4, 2],
  [5, 2],
  [5, 2],
  [3, 2],
  [2, 1],
] as const;
function sizeOf(item: CargoItem) {
  if (isMelee(item.kind)) return [2, 1] as const;
  if (isProtection(item.kind)) return [2, protectionSlot(item.kind) === 'armor' ? 2 : 1] as const;
  if (item.kind === 'weapon') return frames[(item.variant ?? 0) >> 1] ?? frames[0];
  const rule = packing[item.kind];
  return [rule?.width ?? 1, rule?.height ?? 1] as const;
}
export function footprint(item: CargoItem, turned = false): { width: number; height: number } {
  const [width, height] = sizeOf(item);
  return turned ? { width: height, height: width } : { width, height };
}
export function occupied(grid: CargoGrid) {
  return grid.items.reduce((sum, slot) => {
    const { width, height } = footprint(slot, slot.turned);
    return sum + width * height;
  }, 0);
}
/** How many of each of the workshop's `materials` breaking it down leaves, none for what the workshop itself uses. */
export function salvage({ kind, count, tier }: Pick<CargoItem, 'kind' | 'count' | 'tier'>): readonly number[] {
  if (kind === 'weapon') {
    const left = new Map(yieldFor(tier));
    return materials.map((material) => left.get(material) ?? 0);
  }
  if (kind === 'credits' || kind === 'shards' || kind === 'alloy') return [1, 0, 0];
  // An attachment is removed one at a time, including from a stack in vessel storage.
  if (isPart(kind)) return [1 + Math.floor(tier / 2), 0, 0];
  if (isScrap(kind)) return [count * (kind === 'brokenPump' ? 3 : kind === 'seizedMotor' ? 2 : 1), 0, 0];
  return [isSupplyKind(kind) ? count : 0, 0, 0];
}
export const breaksDown = (item: CargoItem) => salvage(item).some(Boolean);
/** Field breakdown reserves one serial per material. Bulk supplies can be processed aboard. */
export function bulkSalvage(item: CargoItem) {
  return salvage(item).some((count, i) => count > materialLimit({ kind: materials[i]!, tier: 0 })!);
}

/** Whether the workshop uses it. */
export const isStock = (item: CargoItem): item is CargoItem & { kind: ItemKey } =>
  validStack(item.kind, item.tier, item.count);
/** Whether the field can break it down in `grid`: each material takes a cell, first of those the item itself covers. */
export function roomToBreak(grid: CargoGrid, item: CargoItem) {
  const { width, height } = footprint(item);
  return (
    !bulkSalvage(item) &&
    grid.width * grid.height - occupied(grid) >= salvage(item).filter(Boolean).length - width * height
  );
}

const coordinate = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 && x < 65536;
const serial = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 256;
export function cargoOrder(raw: unknown): CargoOrder | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { action, item, from, to, x, y, turned } = raw as Record<string, unknown>;
  if (!serial(item) || !serial(from)) return null;
  if (action === 'lock' || action === 'dismantle') return { action, item, from };
  if (action !== 'move' || !serial(to) || !coordinate(x) || !coordinate(y) || typeof turned !== 'boolean') return null;
  return { action, item, from, to, x, y, turned };
}

const priorFootprint = (item: CargoItem, turned = false) =>
  item.kind === 'relic' || item.kind === 'core' ? { width: 1, height: 1 } : footprint(item, turned);

function inside(grid: CargoGrid, x: number, y: number, width: number, height: number) {
  return coordinate(x) && coordinate(y) && x + width <= grid.width && y + height <= grid.height;
}

function fits(grid: CargoGrid, slot: CargoSlot, ignore?: string, size = footprint) {
  const { x, y, turned } = slot;
  const { width, height } = size(slot, turned);
  if (!inside(grid, x, y, width, height)) return false;
  return !grid.items.some((other) => {
    if (ignore === other.id) return false;
    const otherSize = size(other, other.turned);
    return (
      x < other.x + otherSize.width && y < other.y + otherSize.height && x + width > other.x && y + height > other.y
    );
  });
}
export const canPlace = (grid: CargoGrid, slot: CargoSlot) => fits(grid, slot);
const kinds = new Set<CargoItem['kind']>(['weapon', 'credits', 'shards', 'alloy', ...supplyKinds]);
export const validGrid = (grid: CargoGrid) => checkGrid(grid, footprint);
/** A saved one-cell reliquary or core can be repositioned only if its original placement was legal. */
export const validLegacyGrid = (grid: CargoGrid) => checkGrid(grid, priorFootprint);
function checkGrid(grid: CargoGrid, size: typeof footprint): boolean {
  if (!coordinate(grid.width) || !coordinate(grid.height) || !grid.width || !grid.height) return false;
  // Validate a packed rack in one pass using the same row masks as firstFit.
  // Sparse imports and wider grids keep the direct rectangle check.
  const rows = grid.width <= 30 && grid.items.length > 1 && grid.height <= 4096 ? new Uint32Array(grid.height) : null;
  const ids = new Set<string>();
  return grid.items.every((slot) => {
    if (
      !slot ||
      !(kinds.has(slot.kind) || validStack(slot.kind, slot.tier, slot.count)) ||
      !serial(slot.id) ||
      (isMelee(slot.kind) && !soundMelee(slot)) ||
      (slot.plus !== undefined && !((isProtection(slot.kind) || isMelee(slot.kind)) && reinforced(slot.plus))) ||
      (slot.locked !== undefined && typeof slot.locked !== 'boolean') ||
      slot.count > stackLimit(slot, vessel) ||
      ids.has(slot.id) ||
      !Number.isSafeInteger(slot.count) ||
      slot.count < 1 ||
      !coordinate(slot.tier) ||
      slot.tier > 4 ||
      (slot.turned !== undefined && typeof slot.turned !== 'boolean')
    )
      return false;
    if (slot.kind === 'weapon' && (!coordinate(slot.variant) || slot.variant >= 10 || slot.count !== 1)) return false;
    ids.add(slot.id);
    if (!rows) return fits(grid, slot, slot.id, size);
    const { x, y } = slot;
    const { width, height } = size(slot, slot.turned);
    if (!inside(grid, x, y, width, height)) return false;
    const mask = ((1 << width) - 1) << x;
    for (let row = y; row < y + height; row++) {
      if (rows[row]! & mask) return false;
      rows[row] = rows[row]! | mask;
    }
    return true;
  });
}

/** Try the orientation in hand before rotating. Always scan top to bottom, left to right. */
export function firstFit(grid: CargoGrid, item: CargoItem & { readonly turned?: boolean }): CargoSlot | null {
  if (grid.items.some((slot) => slot.id === item.id)) return null;
  // A bit mask per row makes importing a full 300-gun save practical without
  // imposing artificial boundaries where one rack scrolls into the next.
  const rows = grid.width <= 30 && coordinate(grid.height) ? new Uint32Array(grid.height) : null;
  if (rows)
    for (const other of grid.items) {
      const { width, height } = footprint(other, other.turned);
      for (let row = other.y; row < other.y + height; row++) rows[row] = rows[row]! | (((1 << width) - 1) << other.x);
    }
  for (const turned of [!!item.turned, !item.turned]) {
    const { width, height } = footprint(item, turned);
    for (let y = 0; y <= grid.height - height; y++) {
      let used = 0;
      if (rows) for (let i = 0; i < height; i++) used |= rows[y + i]!;
      for (let x = 0; x <= grid.width - width; x++) {
        if (rows ? !(used & (((1 << width) - 1) << x)) : fits(grid, { ...item, x, y, turned }))
          return { ...item, x, y, turned };
      }
    }
    if (width === height) break;
  }
  return null;
}
const reserved = (id: string) => !id.startsWith('field-') || id.startsWith('field-scrap');

/** The manifest supplies limits to the room. Reserved serials must return intact, even if fresh
 * finds top them up. Only free field stock may be split off into other field stacks. */
export function stackSpace(item: CargoSlot, target: CargoSlot, to: string) {
  if (
    item.id === target.id ||
    item.kind !== target.kind ||
    item.tier !== target.tier ||
    !!item.locked !== !!target.locked
  )
    return 0;
  if (to === 'source' || (to === 'pack' && reserved(item.id))) return 0;
  return Math.max(0, stackLimit(item, to) - target.count);
}

/** Quick transfer still works in a full pack when an existing pile has room. */
export function transferFit(grid: CargoGrid, item: CargoSlot, to: string) {
  if (!stackLimit(item, to) || grid.items.some((other) => item.id === other.id)) return null;
  return grid.items.find((other) => stackSpace(item, other, to)) ?? firstFit(grid, item);
}

/** A new supply stack uses a gear slot, even when it is cut from a larger one aboard. */
export function splitBlocked(item: CargoSlot, to: string, gearUsed = 0, count = item.count) {
  return gearUsed >= gearLimit && isSupplyKind(item.kind) && count > stackLimit(item, to);
}

export function moveCargo(
  grids: Readonly<Record<string, CargoGrid>>,
  move: CargoMove,
  splitId?: () => string,
  gearUsed = 0,
): Record<string, CargoGrid> | null {
  const { item, from, to, x, y, turned } = move;
  if (!Object.hasOwn(grids, from) || !Object.hasOwn(grids, to) || typeof turned !== 'boolean') return null;
  const src = grids[from]!,
    dest = grids[to]!;
  const old = src.items.find((slot) => slot.id === item);
  if (!old || !stackLimit(old, to) || (from !== to && dest.items.some((slot) => slot.id === item))) return null;
  if (old.locked && from === 'pack' && to === 'source') return null;
  const slot = { ...old, x, y, turned };
  const target = dest.items.find((other) => x === other.x && y === other.y && stackSpace(old, other, to));
  if (!target && !fits(dest, slot, from === to ? item : undefined)) return null;
  const remaining = (count: number) =>
    src.items.flatMap((each) => (each.id !== item ? [each] : count ? [{ ...each, count }] : []));
  if (from === to) {
    if (!target) return { ...grids, [to]: { ...dest, items: [...remaining(0), slot] } };
    const take = Math.min(old.count, stackSpace(old, target, to));
    const items = remaining(old.count - take).map((other) => (other === target ? topped(other, take, to) : other));
    return { ...grids, [to]: { ...dest, items } };
  }
  let left = old.count;
  const items = [...dest.items];
  const fill = (other: CargoSlot) => {
    const take = Math.min(left, stackSpace(old, other, to));
    if (take) {
      items[dest.items.indexOf(other)] = topped(other, take, to);
      left -= take;
    }
  };
  if (target) fill(target);
  for (const other of dest.items) if (other !== target && left) fill(other);
  // At capacity, still top up existing piles and allow a whole serial to move.
  const spot = left && !splitBlocked(old, to, gearUsed, left) && (target ? firstFit(dest, slot) : slot);
  if (spot) {
    const count = Math.min(left, stackLimit(old, to));
    left -= count;
    // Splitting a bulk vessel stack gets its new serial from the desk, never the order.
    if (left && from !== vessel) return null;
    items.push({ ...spot, count, id: left ? (splitId?.() ?? 'preview-' + item) : item });
  }
  if (left === old.count) return null;
  return { ...grids, [from]: { ...src, items: remaining(left) }, [to]: { ...dest, items } };
}

function topped(slot: CargoSlot, count: number, to: string) {
  const found = to === 'pack' && reserved(slot.id) ? (slot.found ?? 0) + count : undefined;
  return { ...slot, count: slot.count + count, ...(found && { found }) };
}

/** A tap chooses a cell the object must cover. Prefer the current orientation,
 * then the other one. Never silently put it in an unrelated space. */
export function fitAt(grid: CargoGrid, item: CargoSlot, col: number, row: number, sameGrid: boolean) {
  if (!coordinate(col) || !coordinate(row) || col >= grid.width || row >= grid.height) return null;
  for (const turned of [!!item.turned, !item.turned]) {
    const { width, height } = footprint(item, turned);
    for (let y = Math.min(row, grid.height - height); y >= Math.max(0, row - height + 1); y--)
      for (let x = Math.min(col, grid.width - width); x >= Math.max(0, col - width + 1); x--) {
        if (fits(grid, { ...item, x, y, turned }, sameGrid ? item.id : undefined)) return { x, y, turned };
      }
    if (width === height) break;
  }
  return null;
}
