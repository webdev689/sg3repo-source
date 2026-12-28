// Row sampling for terrain, district and road painting. Keep the scalar terrain queries in land.ts.
import { mix, sm } from '../field/kit.ts';
import { step, type noise } from './land.ts';

/** Sample the same value noise along the regular survey grid. Reuse the two lattice rows for all
 *  intervening heights. Interpolate across first, just like noise(), to preserve every placement bit. */
export function band(
  n: ReturnType<typeof noise>,
  count: number,
  scale: number,
  salt: number,
  pitch: number = step,
  extent = ((count - 1) * pitch) / 2,
) {
  const start = Math.floor(-extent / scale),
    length = Math.floor(((count - 1) * pitch - extent) / scale) - start + 2;
  const left = new Uint16Array(count),
    weight = new Float64Array(count),
    row = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const x = (i * pitch - extent) / scale;
    left[i] = Math.floor(x) - start;
    weight[i] = sm(x - Math.floor(x));
  }
  let north = new Float64Array(count),
    south = new Float64Array(count),
    last = -Infinity;
  const lattice = new Float64Array(length);
  const fill = (to: Float64Array, z: number) => {
    for (let i = 0; i < length; i++) lattice[i] = n((start + i) * scale, z * scale, scale, salt);
    for (let i = 0; i < count; i++) {
      const k = left[i]!;
      to[i] = mix(lattice[k]!, lattice[k + 1]!, weight[i]!);
    }
  };
  return (z: number) => {
    const v = z / scale,
      b = Math.floor(v),
      q = sm(v - b);
    if (last !== b) {
      if (last === b - 1) [north, south] = [south, north];
      else fill(north, b);
      fill(south, b + 1);
      last = b;
    }
    for (let i = 0; i < count; i++) row[i] = mix(north[i]!, south[i]!, q);
    return row;
  };
}

// Ground structure is the same at an individual root and in a survey scanline.
const grainOf = (broad: number, medium: number, fine: number) => broad * 0.6 + medium * 0.3 + fine * 0.1;
export function grainBand(n: ReturnType<typeof noise>, count: number) {
  const broad = band(n, count, 56, 508),
    medium = band(n, count, 17, 12),
    fine = band(n, count, 8, 15);
  return (z: number) => {
    const a = broad(z),
      b = medium(z),
      c = fine(z);
    for (let i = 0; i < count; i++) a[i] = grainOf(a[i]!, b[i]!, c[i]!);
    return a;
  };
}
