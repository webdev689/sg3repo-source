import { type CargoGrid, type CargoSlot, footprint } from '../../../shared/cargo.ts';
import { isPart, materials } from '../../../shared/crew/cargo.ts';
import { goodsName } from '../platform/itemFacts.ts';
import { full } from './quantity.ts';
import { type CargoPanel, type Locker, cargoName } from './cargoPanel.ts';

export type Selection = { bay: Locker; slot: CargoSlot };

// The next cell in line must be in front of this entire footprint. Skip empty cells and
// prefer the largest overlap when two smaller items lie beside a tall or wide one.
export function adjacent(bay: Locker, slot: CargoSlot, key: string) {
  const across = key === 'ArrowLeft' || key === 'ArrowRight';
  const sign = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
  const bounds = (item: CargoSlot) => {
    const { width, height } = footprint(item, item.turned);
    const [near, size, start, length]: [number, number, number, number] = across
      ? [item.x, width, item.y, height]
      : [item.y, height, item.x, width];
    return { near: sign > 0 ? near : -near - size, size, start, end: start + length };
  };
  const here = bounds(slot);
  let best: CargoSlot | undefined;
  let gap = Infinity,
    overlap = 0;
  for (const other of bay.grid.items) {
    const next = bounds(other);
    const distance = next.near - here.near - here.size;
    const shared = Math.min(here.end, next.end) - Math.max(here.start, next.start);
    if (distance < 0) continue;
    // In a sparse pack, an entire row can sit diagonally across a gap.
    const score = shared > 0 ? distance : distance + Math.max(bay.grid.width, bay.grid.height) * (1 - shared);
    if (score < gap || (score === gap && shared > overlap)) {
      best = other;
      gap = score;
      overlap = shared;
    }
  }
  return best;
}

/** How long a finger holds an item to lift it, milliseconds. */
export const LIFT = 250;

/** The item a storage chooses once an order is answered: the one chosen `before`, wherever it lies now, else the stack
 *  it was `mergedInto`, else the materials that a breakdown in the field left in its place, else the first. The line
 *  says what became of it. */
export function answered(data: CargoPanel, before?: Selection, target = before?.slot.id, mergedInto?: string) {
  const all = data.lockers.flatMap((bay) => bay.grid.items.map((slot): Selection => ({ bay, slot })));
  const same = all.find(({ slot }) => slot.id === target);
  if (same || !before) return { choice: same ?? all[0], line: same && before && moved(data, before, same) };
  const merged = all.find(({ slot }) => slot.id === mergedInto);
  if (merged) {
    const { bay, slot } = merged;
    return { choice: merged, line: `${cargoName(data, slot)} combined · ${full(slot.count)} in ${bay.name}.` };
  }
  const { bay: hold, slot: gone } = before;
  const left =
    data.materials === undefined &&
    all.find(
      ({ bay, slot }) =>
        bay.key === hold.key && slot.x === gone.x && slot.y === gone.y && materials.some((kind) => kind === slot.kind),
    );
  if (!left) return { choice: all[0], line: undefined };
  const { count } = left.slot;
  const [name, them] = [goodsName('material', count), count === 1 ? 'it' : 'them'];
  const line =
    hold.key === 'source'
      ? `${name} left at the source. Move ${them} to your pack.`
      : `${name} packed. Extract to keep ${them}.`;
  return { choice: left, line };
}
// A refresh can move the serial to a different hold or change what dismantling it will destroy.
export function sameBreakdown(before?: Selection, after?: Selection) {
  if (!before || !after || before.bay.key !== after.bay.key || after.bay.fixed) return false;
  const old = before.slot;
  const slot = after.slot;
  return (
    !slot.locked &&
    old.id === slot.id &&
    old.kind === slot.kind &&
    old.tier === slot.tier &&
    old.count === slot.count &&
    old.variant === slot.variant &&
    old.plus === slot.plus &&
    JSON.stringify(old.weapon) === JSON.stringify(slot.weapon)
  );
}
function moved(data: CargoPanel, { bay: from, slot: old }: Selection, { bay, slot }: Selection) {
  if (!old.locked && slot.locked)
    return data.materials === undefined ? 'Locked. Extraction is still required.' : 'Locked.';
  if (old.locked && !slot.locked) return 'Unlocked.';
  if (from.key !== bay.key) return `${cargoName(data, slot)} moved to ${bay.name}.`;
  if (slot.count > old.count) return `${cargoName(data, slot)} combined · ${full(slot.count)} in ${bay.name}.`;
  // A spare can leave this stack by moving or by dismantling.
  if (slot.count < old.count && isPart(slot.kind))
    return `${cargoName(data, slot)} · ${full(slot.count)} remaining here.`;
  return slot.count < old.count
    ? `Moved ${full(old.count - slot.count)} · ${full(slot.count)} remaining here.`
    : undefined;
}

/** What a press on an item is by now, `held` milliseconds on and `far` pixels off. A mouse drags as soon as it moves. A
 *  finger does once it has held the item for a moment, and scrolls the storage if it moves before that. */
export function gesture(touch: boolean, held: number, far: number): 'rest' | 'drag' | 'scroll' {
  if (!touch || held >= LIFT) return far < 5 ? 'rest' : 'drag';
  return far < 10 ? 'rest' : 'scroll';
}

export function filledBy(before: CargoGrid, after: CargoGrid) {
  const counts = new Map(before.items.map((item) => [item.id, item.count]));
  return after.items.filter((item) => item.count > (counts.get(item.id) ?? item.count));
}
