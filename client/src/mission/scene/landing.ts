// The wrist needs the actual floor under the soldier. Counting metres from the street breaks in
// tall workshops and on the narrow upper levels of a tower.
import type { Spot } from '../run.ts';
import { between } from './deckContact.ts';
import type { Field } from './frame.ts';

type Part = Field['solids'][number];
export interface Landing {
  building: string;
  floor: number;
  count: number;
  height: number;
  stairs: boolean;
}

// There is one search fixture per deck. Keep its index, never its damage state. A corrected
// snapshot can put the missing crown of a tower back without replacing the solids array.
type Levels = { fixtures: number[]; street?: number };
const floors = new WeakMap<Field['solids'], Map<string, Levels>>();
function levels(parts: Field['solids']) {
  const known = floors.get(parts);
  if (known) return known;
  const all = new Map<string, Levels>();
  for (const [id, p] of parts.entries()) {
    if (!p.building || p.storey === undefined || p.storageY === undefined) continue;
    const entry: Levels = all.get(p.building) ?? { fixtures: [] };
    entry.fixtures.push(id);
    if (!p.storey) entry.street = p.storageY;
    all.set(p.building, entry);
  }
  floors.set(parts, all);
  return all;
}

export function landingAt(field: Field, at: Spot, feet: number): Landing | undefined {
  if (!field.solids?.length) return;
  let building: string | undefined;
  let stairs = false,
    support = 0,
    best = Infinity;
  for (const id of between(field, at, at)) {
    const p = field.solids[id]!;
    // Include the thin foundation. An opened cottage loses both the flight and its whole roof.
    if (!p.building || (!p.ceiling && !p.stair && p.h > 0.15)) continue;
    const x = at.x - p.x,
      z = at.z - p.z;
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    const along = x * s + z * c;
    if (Math.abs(x * c - z * s) > p.w / 2 + 0.001 || Math.abs(along) > p.d / 2 + 0.001) continue;
    const y = p.y + (p.stair ? (p.stair * p.h * along) / p.d : p.h / 2);
    const gap = Math.abs(y - feet);
    if (y > feet + 0.3 || y < feet - 1.85 || gap > best || !field.stands(id)) continue;
    if (gap === best && !p.stair) continue;
    building = p.building;
    stairs = !!p.stair;
    support = y;
    best = gap;
  }
  if (!building) return;
  let floor = 0,
    height = 0,
    count = 0;
  best = Infinity;
  for (const i of levels(field.solids).get(building)?.fixtures ?? []) {
    const p = field.solids[i]!;
    if (!field.stands(i)) continue;
    const level = p.storey! + 1;
    count = Math.max(count, level);
    const y = p.storageY!,
      gap = Math.abs(y - support);
    if (gap < best) {
      best = gap;
      floor = level;
      height = y;
    }
  }
  // An intact roof is a slab too. It has no associated room above it.
  if (!floor || (!stairs && best > 0.25)) return;
  return { building, floor, count, height, stairs };
}

export function visibleFlight(p: Part, height: number) {
  return !!p.stair && Math.abs(Math.abs(p.y - height) - p.h / 2) <= 0.25;
}

// Only the building occupied by the soldier is sliced upstairs. Neighbours keep their
// own ground-floor layout even on a slope or beside a crater.
export function onMap(land: Field, part: Part, landing?: Landing) {
  if (part.ceiling || part.h <= 0.15) return false;
  if (!part.building) return true;
  const floor =
    landing?.building === part.building
      ? landing.height
      : (levels(land.solids).get(part.building)?.street ?? land.height(part.x, part.z));
  if (part.stair) return visibleFlight(part, floor);
  return part.y + part.h / 2 > floor + 0.3 && part.y - part.h / 2 < floor + 1.5;
}
