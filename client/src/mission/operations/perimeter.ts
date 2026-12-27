// The actual sides sent to Land::walk. Plant hazard posts just beyond the playable edge so a
// soldier against a post can still slide along it. Roads, gates and interior routes remain clear.
import type { G } from '../render/g.ts';
import { coal, frame, shining, trim, yellow } from './siteKit.ts';

type Side = readonly [turn: number, reach: number];
const gap = 6,
  beyond = 0.38,
  seen = 68,
  stop = shining(0xff673b);

/** Divide the segment between the neighbouring planes, for either a city's four sides or an
 * open mission's sixty-four. The positions hold for a whole deployment. */
export function perimeter(sides: readonly Side[]) {
  const planes = sides.map(([turn, reach]) => ({
    turn: Math.round(turn * 1e6) / 1e6,
    far: Math.round(reach * 1000) / 1000,
  }));
  const line = planes.map(({ turn, far }, i) => {
    const x = Math.sin(turn),
      z = -Math.cos(turn);
    const along = (j: number) => {
      const other = planes[(j + planes.length) % planes.length]!;
      const delta = other.turn - turn;
      return (other.far - far * Math.cos(delta)) / Math.sin(delta);
    };
    const a = along(i - 1),
      b = along(i + 1);
    const count = Math.ceil(Math.abs(b - a) / gap);
    return {
      x,
      z,
      turn,
      far,
      posts: Array.from({ length: count }, (_, i) => {
        const t = a + ((b - a) * (i + 0.5)) / count;
        return { x: x * (far + beyond) - z * t, z: z * (far + beyond) + x * t };
      }),
    };
  });
  return (g: Pick<G, 'box' | 'rod' | 'cam'>, floor: (x: number, z: number) => number) => {
    for (const side of line) {
      if (Math.abs(side.far - side.x * g.cam.x - side.z * g.cam.z) > seen) continue;
      for (const { x, z } of side.posts) {
        if ((x - g.cam.x) ** 2 + (z - g.cam.z) ** 2 > seen ** 2) continue;
        const y = floor(x, z);
        if (y < -0.5) continue;
        g.box(x, y + 0.49, z, 0.13, 1.64, 0.13, frame, -side.turn);
        g.box(x, y + 0.34, z, 0.15, 0.19, 0.15, yellow, -side.turn);
        g.box(x, y + 1.11, z, 0.62, 0.45, 0.12, coal, -side.turn);
        g.box(x, y + 1.37, z, 0.32, 0.07, 0.15, trim, -side.turn);
        g.box(x, y + 1.45, z, 0.24, 0.1, 0.12, stop, -side.turn);
        // Crossed bars read even in heavy weather and without colour.
        for (const sign of [-1, 1]) {
          const u = x - side.x * 0.08,
            v = z - side.z * 0.08;
          g.rod(
            [u + side.z * 0.21, y + 1.11 - sign * 0.15, v - side.x * 0.21],
            [u - side.z * 0.21, y + 1.11 + sign * 0.15, v + side.x * 0.21],
            0.036,
            yellow,
            4,
          );
        }
      }
    }
  };
}
