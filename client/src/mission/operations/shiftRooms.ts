// Reshape actual footprints before the halls are cut. Keep the center lines available to a squad
// carrying a casualty. The strip outside each pier is also a real lane, with enough space to turn.
import type { Cell, Room } from './expeditionPlan.ts';
import { random, shuffled } from './land.ts';

export const forms = ['arcade', 'split', 'elbow', 'court', 'trench', 'transfer'] as const;
export type Form = (typeof forms)[number];

export function refit(seed: number, rooms: Room[], cells: Cell[]) {
  const rng = random(Math.imul(seed, 0x153361) ^ 0x41cca);
  const pool = shuffled(
    rooms.filter(
      (r) =>
        !r.crossing &&
        !cells[r.id]!.stationName &&
        !['arrival', 'relay', 'roll', 'box', 'release', 'chapel'].includes(r.role),
    ),
    rng,
  );
  const scale = random(seed ^ 0x348f74a);
  const line = shuffled(forms, rng).slice(0, seed <= 18 ? 6 : 4 + Math.floor(scale() * 3));
  // The stacked court needs one full bay. Keep its random place in a long refit.
  if (!line.includes('court')) line[line.length - 1] = 'court';
  const vertical = (r: Room) => Number(r.opens.includes('N')) + Number(r.opens.includes('S'));
  const bend = (r: Room) => vertical(r) === 1 && r.opens.length === 2;
  // Bias the first turn toward a wide inside corner and let a straight gallery lead out.
  // Leave the rest of the rooms to the original furniture and department dressing.
  for (const form of line) {
    if (!pool.length) break;
    const match = pool.findIndex((r) =>
      form === 'elbow'
        ? bend(r)
        : form === 'court'
          ? r.opens.length > 2
          : form === 'arcade' || form === 'split'
            ? vertical(r) === 2 || r.opens.length - vertical(r) === 2
            : form === 'transfer'
              ? ['turbine', 'drill', 'pump', 'freight'].includes(r.role)
              : !bend(r) && r.opens.length === 2,
    );
    const [room] = pool.splice(Math.max(0, match), 1) as [Room];
    const count = vertical(room);
    const turn = count * 2 === room.opens.length ? rng() < 0.5 : count * 2 < room.opens.length;
    const sign = rng() < 0.5 ? -1 : 1;
    const left = room.opens.includes('W') ? -1 : 1;
    const near = room.opens.includes('N') ? -1 : 1;
    // Across the room, along the room, overhead clearance.
    const spans: Record<Form, [number, number, number]> = {
      arcade: [18, 32, 11],
      split: [26, 32, 13],
      elbow: [28, 28, 12],
      court: [32, 32, 16],
      trench: [20, 30, 9],
      transfer: [30, 26, 14],
    };
    const size = spans[form];
    // Long clearances make roomy bypasses. A second pass through the same type of room
    // need not have the same flank width or ceiling, even in the same district.
    const extra = () => (seed <= 18 ? 0 : 2 * Math.floor(scale() * 3));
    const across = Math.min(32, size[0] + extra()),
      along = Math.min(32, size[1] + extra());
    const height = size[2] + (seed <= 18 ? 0 : Math.floor(scale() * 3));
    room.form = form;
    room.w = turn ? along : across;
    room.d = turn ? across : along;
    room.h = height;
    // The elbow and transfer room retain the benches or equipment on their open side.
    const old = room.cover;
    room.cover = [];
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const sx = turn ? b : a,
          sz = turn ? a : b;
        function pier(u: number, v: number, w: number, d: number, h = height) {
          room.cover.push({
            kind: 'pillar',
            pier: true,
            x: room.x + sx * (turn ? v : u),
            z: room.z + sz * (turn ? u : v),
            w: turn ? d : w,
            d: turn ? w : d,
            h,
          });
        }
        function keep() {
          const item = old.find((c) => (c.x - room.x) * sx > 0 && (c.z - room.z) * sz > 0);
          if (!item) return;
          item.x = room.x + sx * (4.36 + item.w / 2);
          item.z = room.z + sz * (4.36 + item.d / 2);
          if (item.kind === 'pillar') item.h = height;
          room.cover.push(item);
        }
        switch (form) {
          case 'arcade':
            pier(5.41, 8.9, 1.94, 2.24);
            break;
          case 'split':
            pier(5.18, 8.06, 1.48, 9.06);
            break;
          case 'elbow':
            if (sx === left && sz === near) pier(7.42, 7.42, 7.74, 7.74);
            else if (sx !== left && sz !== near) pier(8.32, 8.32, 4.32, 4.32, 1.25);
            else keep();
            break;
          case 'court':
            pier(10.82, 10.82, 4.53, 4.53);
            break;
          case 'trench':
            pier(5.34, 7.98, 3.48, 8.36, a === b * sign ? 1.14 : 2.52);
            break;
          case 'transfer':
            if (a === sign) pier(8.08, 6.22, 8.84, 4.62);
            else keep();
            break;
        }
      }
  }
}
