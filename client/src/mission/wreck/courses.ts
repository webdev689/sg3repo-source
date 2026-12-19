// Factory-painted raceways survive the wreck. Each follows a continuous
// walkable line round the pressure walls, up a ramp and down to a seal.
import type { G, Point } from '../render/g.ts';
import { deckLevel, deckPatch, type Ramps } from './incline.ts';
import { cold, warm, dark, edge, black } from './kit.ts';

type Course = readonly (readonly [number, number])[];

export const courses = [
  [
    [-1.7, -26.9],
    [-11.6, -26.9],
    [-11.6, -18.95],
    [-19.08, -18.95],
    [-19.08, -24],
    [-20.05, -24],
  ],
  [
    [1.7, -19.52],
    [11.6, -19.52],
    [11.6, -27.88],
    [19.2, -27.88],
    [19.2, -24],
    [20.05, -24],
  ],
  [
    [-1.7, -35.62],
    [-12.1, -35.62],
    [-12.1, -40],
    [-20.05, -40],
  ],
  [
    [1.7, -45.12],
    [11.83, -45.12],
    [11.83, -40],
    [20.05, -40],
  ],
] as const satisfies readonly Course[];

function paint(g: G, ramps: Ramps, course: Course, archive: boolean): void {
  const finish = archive ? '#44979c' : '#bf853e',
    lamp = archive ? cold : warm;
  for (let i = 1; i < course.length; i++) {
    const [x, z] = course[i - 1]!,
      [u, v] = course[i]!;
    const dx = Math.sign(u - x),
      dz = Math.sign(v - z);
    const length = Math.abs(u - x) + Math.abs(v - z);
    const point = (along: number, across: number): Point => {
      const px = x + along * dx - across * dz,
        pz = z + along * dz + across * dx;
      return [px, deckLevel(ramps, px, pz) + 0.024, pz];
    };
    // A continuous muted stripe under the broken reflection of the work lights.
    deckPatch(
      g,
      ramps,
      finish,
      Math.min(x, u) - 0.042,
      Math.max(x, u) + 0.042,
      Math.min(z, v) - 0.042,
      Math.max(z, v) + 0.042,
      0.016,
    );
    for (let j = 0.63; j < length - 0.35; j += 2.18) {
      for (const side of [-1, 1]) {
        g.quad(point(j, 0), point(j - 0.18, side * 0.22), point(j - 0.08, side * 0.22), point(j + 0.1, 0), lamp);
      }
    }
    // Grip battens at the crown, with a pale change of grade on both
    // edges. They are transfers, not extra steps for the body to climb.
    if (!dx) continue;
    for (const strip of ramps) {
      if (z < strip.z0 || z > strip.z1 || strip.x1 <= Math.min(x, u) || strip.x0 >= Math.max(x, u)) continue;
      if (strip.y0 === strip.y1) {
        for (const side of [-1, 1]) {
          deckPatch(g, ramps, dark, strip.x0, strip.x1, z + side * 0.17, z + side * 0.92, 0.009);
          deckPatch(g, ramps, finish, strip.x0, strip.x1, z + side * 0.87, z + side * 0.94, 0.012);
          deckPatch(g, ramps, lamp, strip.x0 + 0.2, strip.x1 - 0.2, z + side * 0.77, z + side * 0.81, 0.012);
        }
        continue;
      }
      const steps = Math.round((strip.x1 - strip.x0) / 0.44);
      for (let k = 0; k < steps; k++) {
        const at = strip.x0 + ((strip.x1 - strip.x0) * (k + 0.5)) / steps;
        if (at < Math.min(x, u) + 0.2 || at > Math.max(x, u) - 0.2) continue;
        for (const side of [-1, 1]) {
          deckPatch(g, ramps, black, at - 0.053, at + 0.053, z + side * 0.17, z + side * 0.92, 0.009);
          deckPatch(g, ramps, edge, at - 0.033, at + 0.007, z + side * 0.17, z + side * 0.92, 0.012);
        }
      }
    }
  }
}

export function raceways(g: G, ramps: Ramps, archive: boolean) {
  for (const course of courses) if (course[0][1] < -32 === archive) paint(g, ramps, course, archive);
}
