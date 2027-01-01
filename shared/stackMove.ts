// A drag onto a pile is a request to consolidate its overflow in the same hold.
// Keep the basic grid operation responsible for capacity, locks, grade and deployed units.
import { type CargoGrid, type CargoMove, moveCargo, stackSpace } from './cargo.ts';

export function moveAndStack(
  grids: Readonly<Record<string, CargoGrid>>,
  move: CargoMove,
  splitId?: () => string,
  gearUsed = 0,
): Record<string, CargoGrid> | null {
  const { from, to, item } = move;
  let next = moveCargo(grids, move, splitId, gearUsed);
  // A transfer between holds already tops up every compatible stack.
  if (!next || from !== to) return next;
  const grid = next[to]!;
  const left = grid.items.find((slot) => slot.id === item);
  // Never turn an ordinary reposition into a merge or redirect a rejected drop.
  if (!left || left.count === grids[from]!.items.find((slot) => slot.id === item)!.count) return next;
  let remaining = left.count;
  for (const target of grid.items) {
    const room = stackSpace(left, target, to);
    if (!room) continue;
    next = moveCargo(next, { ...move, x: target.x, y: target.y }, splitId, gearUsed);
    if (!next || room >= remaining) return next;
    remaining -= room;
  }
  return next;
}
