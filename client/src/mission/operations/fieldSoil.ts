// Ground, roads and site edges interpolate the same light from the survey's four-metre cells.
import { cl, sm } from '../field/kit.ts';
import type { Soil } from '../render/g.ts';
import { sunward } from '../render/fieldShadows.ts';
import { gridOf, step } from './land.ts';
import type { Operation } from './layout.ts';

/** Ground this much longer than it is level still shows no rock. */
export const gentle = 1.09;
/** Ground of `colour` on this slope, lit, with how bare it is and how squarely it faces the sun. */
export function soil(colour: number, dx: number, dz: number, shade = 1, puddle = 0): Soil {
  const l = Math.hypot(dx, 1, dz),
    [nx, ny, nz] = [-dx / l, 1 / l, -dz / l];
  const k = (0.76 + ny * 0.32 + Math.abs(nz) * 0.13 + Math.abs(nx * 0.14 + nz * 0.11 + ny * 0.05)) * shade;
  const lit = (n: number) => {
    const c = ((colour >> n) & 255) / 255;
    return c * (k + (1 - k) * Math.max(0, c - 0.45));
  };
  const slope = l < gentle ? l / gentle - 1 : sm((l - gentle) * 2.6);
  return { light: [lit(16), lit(8), lit(0)], slope, sun: sunward(nx, ny, nz), puddle };
}

export type Albedo = { albedo: Uint32Array; puddle?: Uint8Array };
/** The ground at a corner of the survey's grid. */
export function cornerOf(op: Operation, { albedo, puddle }: Albedo, i: number, j: number, shade = 1): Soil {
  const { count } = gridOf(op),
    { heights } = op,
    n = j * count + i;
  const dx = heights[n + Number(i < count - 1)]! - heights[n - Number(i > 0)]!,
    dz = heights[n + (j < count - 1 ? count : 0)]! - heights[n - (j ? count : 0)]!;
  return soil(albedo[n]!, dx / (2 * step), dz / (2 * step), shade, (puddle?.[n] ?? 0) / 255);
}
/** The ground between the corners, as its triangles blend them. What ends in open ground ends in this. */
export function earthOf(op: Operation, paint: Albedo) {
  const { count, extent } = gridOf(op);
  return (x: number, z: number): Soil => {
    const [u, v] = [x, z].map((at) => cl((at + extent) / (2 * extent)) * (count - 1)) as [number, number];
    const [i, j] = [Math.min(count - 2, Math.floor(u)), Math.min(count - 2, Math.floor(v))],
      [a, b] = [u - i, v - j],
      far = a + b > 1;
    const corners = [
      far ? cornerOf(op, paint, i + 1, j + 1) : cornerOf(op, paint, i, j),
      cornerOf(op, paint, i + 1, j),
      cornerOf(op, paint, i, j + 1),
    ];
    const share = far ? [a + b - 1, 1 - b, 1 - a] : [1 - a - b, a, b];
    const blend = (of: (s: Soil) => number) => corners.reduce((sum, s, k) => sum + of(s) * share[k]!, 0);
    return {
      light: [blend((s) => s.light[0]), blend((s) => s.light[1]), blend((s) => s.light[2])],
      slope: blend((s) => s.slope),
      sun: blend((s) => s.sun),
      puddle: blend((s) => s.puddle ?? 0),
    };
  };
}
