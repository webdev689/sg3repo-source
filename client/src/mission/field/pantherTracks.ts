// The shoulder is level but the paved road is 12 mm higher. Keep the
// contact layers apart and leave the painted traffic lines legible.
import type { G, Point } from '../render/g.ts';
import { roadZ } from './ground.ts';
import { abs, cos, sin, sm } from './kit.ts';
import { onRoute, wheel, type Lane } from './pantherDrive.ts';
import { pantherLine } from '../../platform/panthers.ts';

export function surface(z: number) {
  return 0.012 * sm((4.56 - abs(z - roadZ)) / 0.24);
}

function tread(lane: Lane, i: number, remaining: number) {
  const path = onRoute(lane, remaining);
  const { x, z } = wheel(path, i);
  const half = 0.177 + 0.022 * cos(remaining * 2.6);
  const edge = (d: number): Point => {
    const w = z + sin(path.yaw) * d;
    return [x + cos(path.yaw) * d, surface(w) + 0.004, w];
  };
  return [edge(-half), edge(half)] as const;
}

// A fixed road-space strip reconstructs from the clock on skip, reload or
// retry. Only the short leading edge ever needs to move with the tyre.
const step = 0.72,
  count = 20;
const tracks = pantherLine.map((lane) =>
  [2, 3].map((i) => ({
    lane,
    i,
    rows: Array.from({ length: count + 1 }, (_, k) => tread(lane, i, (count - k) * step)),
  })),
);

export function treadMarks(g: G, index: number, remaining: number) {
  if (remaining >= count * step) return;
  for (const { lane, i, rows } of tracks[index]!) {
    for (let k = 0; k < count; k++) {
      if (remaining >= (count - k) * step) break;
      const [a, b] = rows[k]!;
      const full = remaining <= (count - k - 1) * step;
      const [c, d] = full ? rows[k + 1]! : tread(lane, i, remaining);
      const ash = k < 3 || k % 5 === 3;
      const peat = a[2] > roadZ + 4.32;
      g.quad(a, b, d, c, peat ? (ash ? '#473b32' : '#3c332d') : ash ? '#3d3c39' : '#33322f');
      if (!full) break;
    }
  }
}
