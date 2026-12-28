// A service cut is a physical passage for everyone. Only the local survey
// remembers finding it, so returning through the cut never depends on a packet.
import type { Cell, Hall, Join, Room } from './expeditionPlan.ts';
import type { FieldPart } from './fieldDamage.ts';
import { random, shuffled, type XZ } from './land.ts';

// Fill the mouth at both ends of an uncharted cut on the wrist map.
export function serviceEnds({ alongX, x, z, w, d }: Hall, wall: number) {
  const width = alongX ? wall : w;
  const depth = alongX ? d : wall;
  return [-1, 1].map((side) => ({
    x: x + (alongX ? (side * w) / 2 : 0) - width / 2,
    z: z + (alongX ? 0 : (side * d) / 2) - depth / 2,
    width,
    depth,
  }));
}

const known = new WeakSet<Hall>();
export function discovered(h: Hall, eye?: XZ) {
  if (!h.service || known.has(h)) return true;
  if (!eye) return false;
  const x = Math.abs(h.x - eye.x),
    z = Math.abs(h.z - eye.z);
  if (x > h.w / 2 + (h.alongX ? 5 : 0) || z > h.d / 2 + (h.alongX ? 0 : 5)) return false;
  known.add(h);
  return true;
}

// The wrist also paints the static solids. Both parallel walls of the
// trunk must stay off that layer until the opening itself is on the map.
export function serviceWall(h: Hall, part: XZ & { w: number; d: number }) {
  const u = Math.abs(part.x - h.x);
  const v = Math.abs(part.z - h.z);
  return h.alongX
    ? u < 0.01 && part.w === h.w && Math.abs(v * 2 - h.d - part.d) < 0.01
    : v < 0.01 && part.d === h.d && Math.abs(u * 2 - h.w - part.w) < 0.01;
}

// The briefing stamps walls over the terrain mask. Simply omitting the
// two long sides leaves a matching gap in both rooms. Reuse those stamps
// as end caps on the picture, without touching the playable solids.
export function serviceChart(h: Hall, parts: readonly FieldPart[], wall: number) {
  const ends = serviceEnds(h, wall);
  return parts.map((part) => {
    if (!serviceWall(h, part)) return part;
    const positive = h.alongX ? part.z > h.z : part.x > h.x;
    const { x, z, width, depth } = ends[positive ? 1 : 0]!;
    return { ...part, x: x + width / 2, z: z + depth / 2, w: width, d: depth };
  });
}

// Before the first seal there used to be just one approach to some pairs
// of neighbouring departments. The short unmarked trunk is always optional.
// Never punch into the closed side of the crossing or the incident stations.
export function serviceCut(seed: number, rooms: Room[], cells: Cell[], joins: Join[]): Join | undefined {
  if (seed <= 18) return undefined;
  const accessible = new Set([cells[0]!]);
  for (const cell of accessible)
    for (const [a, b, gate] of joins) {
      if (gate) continue;
      if (cell === a) accessible.add(b);
      if (cell === b) accessible.add(a);
    }
  const choices = shuffled(
    rooms.filter((r) => r.id > 1 && r.role !== 'relay' && !r.crossing && accessible.has(cells[r.id]!)),
    random(seed ^ 0x5e6bca),
  );
  for (const a of choices)
    for (const b of choices) {
      const one = cells[a.id]!,
        two = cells[b.id]!;
      const dx = Math.sign(b.x - a.x) * Math.abs(two.at[0] - one.at[0]),
        dz = two.at[1] - one.at[1];
      if (Math.abs(dx) + Math.abs(dz) !== 1 || a.opens.includes(dx ? (dx > 0 ? 'E' : 'W') : dz > 0 ? 'S' : 'N'))
        continue;
      a.opens.push(dx ? (dx > 0 ? 'E' : 'W') : dz > 0 ? 'S' : 'N');
      b.opens.push(dx ? (dx > 0 ? 'W' : 'E') : dz > 0 ? 'N' : 'S');
      const cut: Join = [one, two];
      joins.push(cut);
      return cut;
    }
  return undefined;
}

// Give a heavy lift a full dry dock. Translate whole columns, including
// the cover, ramps' ends and every jump pad, before the hall ends are cut.
// The landing and the release stay in the two original centre columns.
export function dryDock(seed: number, rooms: Room[]) {
  if (seed < 19 || seed % 5 !== 0) return;
  const court = rooms.find((r) => r.form === 'court')!;
  const origin = court.x;
  if (origin === 0 || origin === rooms.find((r) => r.role === 'release')!.x) return;
  widen(court, rooms, 24);
  court.h = 28;
  for (const pier of court.cover) pier.h = court.h;
}

export function widen(bay: Room, rooms: Room[], span: number) {
  const origin = bay.x;
  const sign = Math.sign(origin);
  for (const r of rooms) {
    const delta = sign * (r.x === origin ? span / 2 : sign * (r.x - origin) > 0 ? span : 0);
    if (!delta) continue;
    r.x += delta;
    for (const item of r.cover) item.x += delta;
    if (r.crossing) for (const p of r.crossing.pads) p.x += delta;
  }
  bay.w += span;
}
