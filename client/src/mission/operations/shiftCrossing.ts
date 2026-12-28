// The work face occupies a closed side of a room. Losing a jump drops the soldier onto the same
// walkable deck as the rest of the squad. No rescue teleport or alternate mission state is needed.
import type { Cell, Join, Room } from './expeditionPlan.ts';
import { random } from './land.ts';

export interface Landing {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}
export interface Crossing {
  side: number;
  pads: Landing[];
}

// Columns run along the closed wall. The near lane starts beside the clear central aisle.
// Each turn gives a broad landing to stop on and see the next ledge before committing.
const paths = [
  [0, 6, 7, 8, 9, 10, 11, 5],
  [0, 1, 7, 8, 9, 3, 4, 5],
  [0, 1, 2, 8, 9, 10, 11],
  [0, 6, 7, 8, 2, 3, 4, 5, 11],
  [0, 1, 7, 8, 2, 3, 9, 10, 11],
  [0, 1, 2, 3, 9, 10, 11, 5],
] as const;

// Survey the two rows once. A ledge has one height, so a route cannot visit a tile twice.
// Every candidate reaches the far end, but the satchel can sit on a return leg. Keep horizontal
// jumps and changes of direction separate. No diagonal or midair steering is required.
function runs(columns: number) {
  const choices: number[][] = [];
  const path = [0];
  function next(tile: number) {
    const col = tile % 6;
    if (path.length >= 7 && path.some((t) => t % 6 === columns - 1)) choices.push(path.slice());
    if (path.length === 9) return;
    const adjacent = [tile < 6 ? tile + 6 : tile - 6];
    if (col > 0) adjacent.push(tile - 1);
    if (col + 1 < columns) adjacent.push(tile + 1);
    for (const to of adjacent) {
      if (path.includes(to)) continue;
      path.push(to);
      next(to);
      path.pop();
    }
  }
  next(0);
  return choices;
}
const surveys = [4, 5, 6].map(runs);

export function installCrossing(seed: number, rooms: Room[], cells: Cell[], joins: Join[]) {
  const available = new Set([cells[0]!]);
  for (const cell of available) {
    for (const [left, right, gate] of joins) {
      if (gate) continue;
      if (left === cell) available.add(right);
      if (right === cell) available.add(left);
    }
  }
  const pool = rooms.filter(
    (r) =>
      r.id > 1 &&
      r.role !== 'relay' &&
      !cells[r.id]!.stationName &&
      available.has(cells[r.id]!) &&
      !(r.opens.includes('N') && r.opens.includes('S')),
  );
  const randomize = random(Math.imul(seed, 0x9e3779b1) ^ 0x379b4f);
  const room = pool[Math.floor(randomize() * pool.length)]!;
  const side = room.opens.includes('N') ? 1 : room.opens.includes('S') || randomize() < 0.5 ? -1 : 1;
  const mirror = randomize() < 0.5 ? -1 : 1;
  const columns = seed <= 18 ? 6 : 4 + Math.floor(randomize() * 3);
  const options = seed <= 18 ? paths : surveys[columns - 4]!;
  const route = options[Math.floor(randomize() * options.length)]!;
  const pads = route.map((tile, index) => {
    const width = index === route.length - 1 ? 3.35 : index === 0 ? 3 : 2.95 + 0.05 * Math.floor(4 * randomize());
    return {
      x: room.x + mirror * ((tile % 6) - (columns - 1) / 2) * 4.75,
      z: room.z + side * (tile < 6 ? 5.65 : 10.4),
      w: width,
      d: width,
      h: 0.85 + index * 0.55,
    };
  });
  room.w = 8 + 4 * columns;
  room.d = 32;
  room.h = 15;
  room.crossing = { side, pads };
  room.cover = room.cover.filter((c) => (c.z - room.z) * side < 0);
  for (const c of room.cover) {
    const x = c.x - room.x;
    c.x = room.x + Math.sign(x) * Math.min(Math.abs(x), (room.w - c.w) / 2 - 1.35);
  }
}
