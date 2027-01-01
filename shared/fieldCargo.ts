// A drag describes the position in a specific view of a pack. The room keeps the item
// records, the current source and the pack of the soldier actually in control.
import {
  breaksDown,
  type CargoGrid,
  type CargoOrder,
  cargoOrder,
  isStock,
  isSupplyKind,
  roomToBreak,
  transferFit,
  type SupplyKind,
} from './cargo.ts';
import { moveAndStack } from './stackMove.ts';
import { type Parcel, stacked } from './crew/fieldCargo.ts';

export interface FieldCargo {
  readonly pad: number;
  readonly revision: number;
  readonly opened: number;
  readonly pack: CargoGrid;
  readonly source?: CargoGrid;
  readonly index?: number;
}

/** Whether `a` is the same soldier's pack as `b`, over the same storage, with no order between them. */
export const samePack = (a: FieldCargo, b: FieldCargo | null | undefined): boolean =>
  a.revision === b?.revision && a.opened === b.opened && a.pad === b.pad && a.index === b.index;

export const CLOSE_CARGO = 1;

function address({ pad, revision }: FieldCargo) {
  if (!Number.isInteger(pad) || pad < 0 || pad > 3 || !Number.isSafeInteger(revision) || revision < 0) return null;
  return (pad << 30) | ((revision & 8191) << 17);
}

/** No items, coordinates or yields are sent by the caller. The room resolves the whole
 * request against the open source on this revision. A full pack can still accept top-ups. */
export function quickCargo(state: FieldCargo): number | null {
  const key = address(state);
  if (key === null || !state.source?.items.some((item) => transferFit(state.pack, item, 'pack'))) return null;
  return (key | 2) >>> 0;
}

/** A single unsigned word in the mission's input stream (spoils/cargo.rs).
 *  Revision and pad bind the index to the exact displayed item. A stale order fails closed. */
export function cargoCommand(state: FieldCargo, input: CargoOrder): number | null {
  const order = cargoOrder(input);
  const key = address(state);
  if (!order || key === null) return null;
  const origin = order.from === 'source' ? state.source : order.from === 'pack' ? state.pack : null;
  if (!origin) return null;
  const index = origin.items.findIndex(({ id }) => id === order.item);
  if (index < 0 || index > 63) return null;
  const item = origin.items[index]!;
  if (order.action === 'dismantle' && (item.locked || !breaksDown(item) || !roomToBreak(origin, item))) return null;
  const kind = order.action === 'move' ? 1 : order.action === 'lock' ? 2 : 3;
  let word = key | (kind << 15) | (index << 9) | (Number(order.from === 'source') << 8);
  if (order.action === 'move') {
    if (order.to !== 'pack' && (order.to !== 'source' || !state.source)) return null;
    if (![order.x, order.y].every((n) => Number.isInteger(n) && n >= 0 && n < 8)) return null;
    if (!moveAndStack({ pack: state.pack, ...(state.source && { source: state.source }) }, order)) return null;
    word |= (Number(order.to === 'source') << 7) | (Number(order.turned) << 6) | (order.y << 3) | order.x;
  }
  return word >>> 0;
}

/** The results screen and the accounts value the same extracted serials. A carried weapon
 * brought down from the vessel is never counted as a new find. */
export function fieldValue(items: CargoGrid['items']) {
  const total = { credits: 0, alloy: 0, shards: 0, weapon: 0 };
  for (const { id, kind, count } of items) {
    if (!id.startsWith('field-')) continue;
    if (kind === 'credits' || kind === 'alloy' || kind === 'shards' || kind === 'weapon') total[kind] += count;
  }
  return total;
}

/** Only new field supplies count as finds. A field breakdown also leaves materials
 * of a deployed item, so include its room-issued scrap serial. */
export function recoveredStock(items: CargoGrid['items']) {
  const stock: Record<SupplyKind, number> = { medkit: 0, repairTool: 0, frag: 0, inferno: 0, vortex: 0 };
  const goods: Parcel[] = [];
  for (const item of items) {
    const { id, kind, tier } = item;
    const count = id.startsWith('field-') ? item.count : item.found;
    if (!count) continue;
    if (isSupplyKind(kind)) stock[kind] += count;
    else if (isStock(item)) goods.push({ item: item.kind, tier, count });
  }
  return { ...stock, goods: stacked(goods) };
}
