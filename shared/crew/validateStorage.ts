// Keep the shared field manifest validator authoritative for item metadata,
// orientation and boundaries. On a large vessel we can check each item in
// isolation, then detect duplicate serials and collisions across the rack.
import { footprint, validGrid, validLegacyGrid, type CargoGrid, type CargoSlot } from '../cargo.ts';

export function validStorageGrid(grid: CargoGrid, legacy = false): boolean {
  const validate = legacy ? validLegacyGrid : validGrid;
  const { width, height, items } = grid;
  if (items.length < 2) return validate(grid);
  // A row must fit in a single word. Avoid allocating an arbitrary number
  // of words for a sparse or corrupt import. Other sizes use the core path.
  if (
    !Number.isSafeInteger(height) ||
    height < 1 ||
    height > 4096 ||
    !Number.isSafeInteger(width) ||
    width < 1 ||
    width > 32
  )
    return items.every(Boolean) && validate(grid);
  const rows = new Uint32Array(height);
  const serials = new Set<string>();
  const single = { width, height, items: [] as CargoSlot[] };
  return items.every((slot) => {
    single.items[0] = slot;
    if (!validate(single) || serials.has(slot.id)) return false;
    serials.add(slot.id);
    // Legacy saves kept these two pieces in one cell until migrateCargo
    // found space to expand them. All other footprints are shared.
    const bounds =
      legacy && (slot.kind === 'core' || slot.kind === 'relic')
        ? { width: 1, height: 1 }
        : footprint(slot, slot.turned);
    const mask = (0xffffffff >>> (32 - bounds.width)) << slot.x;
    for (let row = slot.y; row < slot.y + bounds.height; row++) {
      const used = rows[row]!;
      if (used & mask) return false;
      rows[row] = used | mask;
    }
    return true;
  });
}
