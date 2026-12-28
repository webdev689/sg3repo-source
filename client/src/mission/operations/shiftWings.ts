// Add the occupied side of the plant before the survey spends its spare rooms.
// All joins stay in the first circuit. Nothing crosses the isolation doors.
import type { Cell, Grid, Join, Role, Room } from './expeditionPlan.ts';
import { random } from './land.ts';
import { widen } from './shiftService.ts';

const works = [
  ['hold', 'Transfer deck', 'freight', 'store'],
  ['sluice', 'Spillway', 'pump', 'sump'],
  ['grove', 'Bell chamber', 'drill', 'gallery'],
  ['ring', 'Ring junction', 'gallery', 'berths'],
  ['street', 'Foundry street', 'gallery', 'mess'],
  ['array', 'Listening post', 'store', 'berths'],
  ['theatre', 'Surgery', 'ward', 'lock'],
  ['shaft', 'Winding tower', 'turbine', 'drill'],
] as const satisfies readonly (readonly [string, string, Role, Role])[];
export type Landmark = (typeof works)[number][0];

export function extension(contract: number, cells: Cell[], joins: Join[]) {
  const wing = works[contract - 1];
  if (!wing) return;
  const [, , lead, support] = wing;
  const find = (x: number, z: number) => cells.find((c) => c.at[0] === x && c.at[1] === z);
  // A line can share its two ends with tighter surveys. Give it the whole
  // room budget or leave it out. A half-built spur would strand a loot pile.
  const line = (path: Grid[]) => {
    if (path.filter(([x, z]) => !find(x, z)).length > 24 - cells.length) return false;
    let last: Cell | undefined;
    for (const [i, at] of path.entries()) {
      let next = find(...at);
      if (!next) {
        next = { at, role: i % 2 ? support : lead };
        cells.push(next);
      }
      if (last && !joins.some(([a, b]) => (a === last && b === next) || (a === next && b === last)))
        joins.push([last, next]);
      last = next;
    }
    return true;
  };
  // Machines take a separate feed at the bottom of the workings. The two
  // descending legs meet one bay outside the original face of the mine.
  const [x, z] = cells.find((c) => c.role === 'relay')!.at;
  if (contract === 2 || contract === 3 || contract === 8) {
    line([
      [x - 1, z + 1],
      [x - 2, z + 1],
      [x - 2, z],
      [x - 1, z],
      [x, z],
    ]);
    return;
  }
  // A return street doubles back along the approach. Its apron can occupy a
  // second row south of the landing, leaving the boarding wall intact.
  if (!find(-2, -1)) return;
  if (
    !line([
      [0, 0],
      [-1, 0],
      [-1, 1],
      [-2, 1],
      [-2, 0],
      [-2, -1],
    ])
  )
    line([
      [0, 0],
      [-1, 0],
      [-2, 0],
      [-2, -1],
    ]);
}

// One of the early departments needs structural space for its machinery.
// Move whole columns on the loading side, just as for the stacked court.
// Keep the transverse aisles free, including the paths to the two loose finds.
export function greatHall(seed: number, contract: number, rooms: Room[], cells: Cell[]) {
  const wing = works[contract - 1];
  if (!wing) return;
  const [kind, name, lead, support] = wing;
  const rng = random(Math.imul(seed, 0x3ca717));
  let bay: Room | undefined;
  let best = -1;
  for (const r of rooms) {
    if (cells[r.id]!.at[0] >= 0 || cells[r.id]!.stationName || r.crossing || r.form === 'court' || r.role === 'relay')
      continue;
    const score = (r.role === lead ? 3 : r.role === support ? 2 : 0) + Math.min(3, r.opens.length) + rng() * 1.6;
    if (score > best) {
      best = score;
      bay = r;
    }
  }
  if (!bay) return;
  bay.landmark = kind;
  bay.name = name;
  delete bay.form;
  bay.w = 32;
  bay.d = 32;
  // The published shallow-mine crosscut retains its surveyed metrology.
  if (seed !== 122) widen(bay, rooms, 16 + 8 * Math.floor(3 * rng()));
  bay.h = (kind === 'grove' || kind === 'shaft' ? 28 : kind === 'ring' ? 24 : 18) + 2 * Math.floor(3 * rng());
  bay.cover = [];
  const half = bay.w / 2;
  const pier = (x: number, z: number, w: number, d: number, h = bay.h) => {
    bay.cover.push({ kind: 'pillar', pier: true, x: bay.x + x, z: bay.z + z, w, d, h });
  };
  const hand = rng() < 0.5 ? 1 : -1;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const same = sx * sz === hand;
      switch (kind) {
        case 'street':
          // Offset shop fronts leave a second lane behind the street.
          pier(sx * (half * 0.5 + 1.2), sz * 9.7, half - 9, same ? 4.3 : 6.6);
          break;
        case 'sluice':
          pier(sx * 7, sz * 8.5, 3.2, 7.6, same ? 1.18 : 2.44);
          break;
        case 'hold':
          pier(sx * 8.2, sz * 8.1, same ? 6.3 : 3.5, same ? 3.5 : 6.3, same ? 1.47 : 3.15);
          break;
        case 'theatre':
          pier(sx * 6.6, sz * 8.4, 2.1, 6.3, same ? 1.22 : 3.12);
          break;
        case 'grove':
          pier(sx * (same ? 9.1 : 7.4), sz * (same ? 7.4 : 9.1), same ? 3.4 : 4.6, same ? 5.3 : 3.5);
          break;
        case 'shaft':
          pier(sx * 8.6, sz * 8.6, 3, 3);
          break;
        case 'array':
          pier(sx * 8.3, sz * 8.7, 6.4, 2.45, same ? 2.8 : 1.12);
          break;
        case 'ring':
          pier(sx * 7.6, sz * 7.6, 2.5, 2.5);
          break;
      }
      // Outer abutments leave at least a squad-width lane around an end.
      if (half >= 24 && kind !== 'street')
        pier(
          sx * (half - 5.6),
          sz * (same ? 9.6 : 7.9),
          same ? 3.8 : 2.4,
          3.7,
          kind === 'hold' || kind === 'array' ? 3.9 : bay.h,
        );
    }
}
