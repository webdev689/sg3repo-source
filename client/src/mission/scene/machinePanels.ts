// The machine has a gauge on every face. Changing the reading leaves the shell in its cache.
import { shining } from '../operations/siteKit.ts';
import type { Colour, Point } from '../render/g.ts';
import { g } from './frame.ts';
import { clamp } from './shared.ts';

export type Mode = 'idle' | 'running' | 'paused' | 'done' | 'defense' | 'lost';
const iron = '#19252c',
  rim = '#697b81',
  shadow = '#0e171e',
  amber = '#d59448';
const lamps = 6;
const sides = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

function face(x: number, y: number, z: number, dx: number, dz: number) {
  const point = (u: number, h: number, d: number): Point => [x + dx * d + dz * u, y + h, z + dz * d - dx * u];
  const plate = (u: number, h: number, d: number, w: number, tall: number, deep: number, ink: Colour) =>
    g.box(...point(u, h, d), dx ? deep : w, tall, dx ? w : deep, ink);
  return { point, plate };
}

/** Steel ribs, angled cheek plates and recessed service hatches. The outer guard of the Defense core carries the load
 *  down into its footing, leaving room for the original pipework behind it. */
export function jacket(x: number, y: number, z: number, armoured: boolean) {
  for (const [dx, dz] of sides) {
    const { point, plate } = face(x, y, z, dx, dz);
    plate(0, 1.68, 0.858, 0.8, 1.94, 0.065, shadow);
    plate(0, 2.46, 0.89, 0.89, 0.08, 0.08, rim);
    for (const s of [-1, 1]) {
      plate(s * 0.45, 1.59, 0.84, 0.09, 1.86, 0.18, rim);
      plate(s * 0.45, 0.89, 0.94, 0.09, 0.31, 0.04, amber);
      // Upper clamp with an exposed pin at each end.
      plate(s * 0.46, 2.51, 0.86, 0.16, 0.33, 0.26, iron);
      plate(s * 0.46, 2.53, 1, 0.085, 0.085, 0.04, rim);
      if (s > 0) {
        plate(s * 1.2, 2.53, 1.2, 0.27, 0.55, 0.27, iron);
        plate(s * 1.2, 2.76, 1.2, 0.32, 0.09, 0.32, amber);
        // Chamfered bumpers flank a protected lamp on each corner.
        plate(s * 1.2, 1.24, 1.2, 0.32, 0.69, 0.32, armoured ? '#465c65' : '#8d4e30');
      }
      plate(s * 1.2, 1.48, 1.37, 0.25, 0.058, 0.04, '#c3b69a');
      if (armoured) {
        const a = point(s * 0.66, 0.52, 1.43),
          b = point(s * 1.34, 0.52, 1.43),
          c = point(s * 1.34, 2.23, 1.35),
          d = point(s * 0.95, 2.23, 1.35);
        g.quad(a, b, c, d, '#41525d');
        g.quad(a, d, point(s * 0.95, 2.23, 1.06), point(s * 0.66, 0.52, 1.06), iron);
        g.quad(c, d, point(s * 0.95, 2.23, 1.06), point(s * 1.34, 2.23, 1.06), rim);
        for (let j = 0; j < 3; j++) plate(s * 1.12, 1.34 + j * 0.21, 1.4, 0.34, 0.075, 0.09, shadow);
      } else {
        g.rod(point(s * 0.55, 0.46, 1.15), point(s * 1.2, 1.35, 1.2), 0.066, rim, 5);
      }
      for (let j = 0; j < 4; j++) plate(s * (0.36 + j * 0.16), 0.505, 1.18, 0.083, 0.042, 0.32, iron);
    }
    for (let i = 0; i < lamps; i++) plate(0, 0.87 + i * 0.235, 0.9, 0.61, 0.14, 0.04, '#32424b');
  }
}

/** The lit bar advances in eighths. An empty dial stays empty and a partial fill can never read complete. */
export function reading(x: number, y: number, z: number, mode: Mode, full: number, ink: string | undefined) {
  const steps = lamps * 8;
  const fill = Math.floor(clamp(full) * steps);
  let level = Math.min(steps - 1, fill);
  if (mode === 'done') level = steps;
  if (mode === 'lost' || mode === 'idle') level = 0;
  if (mode === 'defense') level = Math.max(1, fill);
  const draw = () => {
    const lit = ink ? shining(parseInt(ink.slice(1), 16)) : '#633929';
    for (const [dx, dz] of sides) {
      const { plate, point } = face(x, y, z, dx, dz);
      for (let n = 0; n < lamps; n++) {
        const width = 0.61 * clamp((level - n * 8) / 8);
        if (width) plate((width - 0.61) / 2, 0.87 + n * 0.235, 0.937, width, 0.14, 0.046, lit);
      }
      const mark = (u: number, v: number) => point(u, 2.31 + v, 0.95);
      const line = (a: number, b: number, c: number, d: number) => g.rod(mark(a, b), mark(c, d), 0.042, lit, 5);
      switch (mode) {
        case 'idle':
          g.tri(mark(-0.1, -0.122), mark(-0.1, 0.122), mark(0.14, 0), lit);
          break;
        case 'running':
          for (const u of [-0.105, 0.105]) for (const s of [-1, 1]) line(u - 0.075, s * 0.1, u + 0.05, 0);
          break;
        case 'paused':
          for (const s of [-1, 1]) plate(s * 0.1, 2.31, 0.95, 0.09, 0.235, 0.05, lit);
          break;
        case 'done':
          line(-0.17, 0, -0.065, -0.102);
          line(-0.065, -0.102, 0.145, 0.11);
          break;
        case 'lost':
          for (const s of [-1, 1]) line(s * 0.13, -0.1, -s * 0.13, 0.1);
          break;
        case 'defense':
          g.quad(mark(-0.135, 0.11), mark(0.135, 0.11), mark(0.118, -0.025), mark(-0.118, -0.025), lit);
          g.tri(mark(-0.118, -0.025), mark(0.118, -0.025), mark(0, -0.13), lit);
      }
    }
  };
  g.cache(`gauge/${x}/${z}`, draw, [y, mode, ink, level].join(), 'visible');
}
