// Cargo is addressed by serial, never by a display index or a client-supplied item record.
// An order changes the origin and destination together, or neither.
import { type ItemKey, materials, validStack, yieldFor } from './crew/cargo.ts';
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
  readonly locked?: boolean;
  readonly weapon?: MarketWeapon;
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

const frames = [
  [4, 2],
  [5, 2],
  [5, 2],
  [3, 2],
  [2, 1],
] as const;
export function footprint(item: CargoItem, turned = false) {
  const [width, height] =
    item.kind === 'weapon'
      ? (frames[(item.variant ?? 0) >> 1] ?? frames[0])
      : item.kind === 'repairTool'
        ? [2, 2]
        : item.kind === 'medkit' || item.kind === 'alloy'
          ? [2, 1]
          : [1, 1];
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
  return [isSupplyKind(kind) ? count : 0, 0, 0];
}
export const breaksDown = (item: CargoItem) => salvage(item).some(Boolean);
/** Whether the workshop uses it. */
export const isStock = (item: CargoItem): item is CargoItem & { kind: ItemKey } =>
  validStack(item.kind, item.tier, item.count);
/** Whether the field can break it down in `grid`: each material takes a cell, first of those the item itself covers. */
export function roomToBreak(grid: CargoGrid, item: CargoItem) {
  const { width, height } = footprint(item);
  return grid.width * grid.height - occupied(grid) >= salvage(item).filter(Boolean).length - width * height;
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

function fits(grid: CargoGrid, slot: CargoSlot, ignore?: string) {
  const { x, y, turned } = slot;
  const { width, height } = footprint(slot, turned);
  if (!coordinate(x) || !coordinate(y) || x + width > grid.width || y + height > grid.height) return false;
  return !grid.items.some((other) => {
    if (ignore === other.id) return false;
    const size = footprint(other, other.turned);
    return x < other.x + size.width && y < other.y + size.height && x + width > other.x && y + height > other.y;
  });
}
const kinds = new Set<CargoItem['kind']>(['weapon', 'credits', 'shards', 'alloy', ...supplyKinds]);
export function validGrid(grid: CargoGrid): boolean {
  if (!coordinate(grid.width) || !coordinate(grid.height) || !grid.width || !grid.height) return false;
  const ids = new Set<string>();
  return grid.items.every((slot) => {
    if (
      !slot ||
      !(kinds.has(slot.kind) || validStack(slot.kind, slot.tier, slot.count)) ||
      !serial(slot.id) ||
      (slot.locked !== undefined && typeof slot.locked !== 'boolean') ||
      slot.count > 65535 ||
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
    return fits(grid, slot, slot.id);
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
export function moveCargo(
  grids: Readonly<Record<string, CargoGrid>>,
  move: CargoMove,
): Record<string, CargoGrid> | null {
  const { item, from, to, x, y, turned } = move;
  if (!Object.hasOwn(grids, from) || !Object.hasOwn(grids, to) || typeof turned !== 'boolean') return null;
  const src = grids[from]!,
    dest = grids[to]!;
  const old = src.items.find((slot) => slot.id === item);
  if (!old || (from !== to && dest.items.some((slot) => slot.id === item))) return null;
  if (old.locked && from === 'pack' && to === 'source') return null;
  const slot = { ...old, x, y, turned };
  if (!fits(dest, slot, from === to ? item : undefined)) return null;
  const next = { ...grids, [from]: { ...src, items: src.items.filter((each) => each.id !== item) } };
  next[to] = { ...dest, items: [...next[to]!.items, slot] };
  return next;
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
