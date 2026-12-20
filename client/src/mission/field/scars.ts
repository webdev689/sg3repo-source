// The far side of the basin, with the broken aqueduct, relay needles, iron debris and convoy road.
import type { G } from '../render/g.ts';
import { fronts } from './fronts.ts';
import { height, roadZ } from './ground.ts';
import { iron, pick, R, rand, type V } from './kit.ts';

/** The aqueduct, collectors, roadbed, debris beyond the apron. */
export function scars(g: G): void {
  // A municipal aqueduct, snapped through three successive spans.
  const concrete = '#72685c',
    soot = '#343437',
    russet = '#86564a';
  function pillar(x: number, z: number, h: number): void {
    const q: V = [x, h, z];
    g.rod([x, -1, z], q, 1.09, concrete, 6);
    g.rod([x, h - 0.58, z], [x, h, z], 1.53, soot, 6);
    g.box(x, h - 0.19, z, 2.43, 0.71, 6, concrete);
    for (const s of [-1, 1]) g.rod([x + s * 0.58, h - 4.35, z], [x + s * 2, h, z], 0.42, soot, 5);
  }
  for (let j = 0; j < 10; j++) {
    const x = j * 14 - 29,
      z = -221 + x * 0.11,
      h = 15 + 0.063 * x;
    pillar(x, z, h);
    if (j === 1 || j === 5 || j === 6) {
      g.box(x + 2.63, h - 0.73, z + 1, 5.76, 0.84, 4.5, concrete, -0.11, 0.14, -0.42);
      for (let k = 0; k < 5; k++)
        g.rod([x + 5, h - 1.73, z + k * 0.61], [x + R(5.5, 8.2), h + R(-3, -0.5), z + k * 0.63], 0.069, soot, 4);
      continue;
    }
    g.box(x + 7, h + 1.08, z + 0.77, 14.17, 1.15, 5.62, soot, -0.11, 0, 0.063);
    g.box(x + 7, h + 2, z + 0.77, 14.17, 0.83, 6.12, concrete, -0.11, 0, 0.063);
    g.rod([x, h + 0.73, z + 3.1], [x + 14, h + 1.61, z + 4.64], 0.4, russet, 7);
    g.rod([x, h + 2.65, z + 3], [x + 14, h + 3.53, z + 4.54], 0.084, soot, 4);
    for (let i = 0; i < 5; i++)
      g.rod(
        [x + i * 2.8, h + 2.19 + 0.175 * i, z + 3 + 0.308 * i],
        [x + i * 2.8, h + 2.65 + 0.175 * i, z + 3 + 0.308 * i],
        0.069,
        soot,
        3,
      );
  }
  // Broken atmospheric collectors and relay needles. Nothing lights up on
  // the empty deck of the derelict other than reflection or damaged cable.
  for (const [x, z, h] of [
    [-84, -193, 27],
    [61, -199, 19],
    [104, -133, 37],
    [66, -50, 36],
    [-18, -219, 49],
    [112, -237, 39],
  ] as const) {
    const m = height(x, z);
    g.rod([x, m - 0.5, z], [x, m + h, z], 0.37, soot, 6);
    for (const s of [-1, 1]) {
      g.rod([x + s * 2, m, z], [x, m + h * 0.8, z], 0.27, concrete, 5);
      g.rod([x, m + h * 0.91, z], [x + s * 2.32, m + h * 0.92, z], 0.27, soot, 5);
      g.rod([x + s * 2.02, m + h * 0.84, z], [x + s * 2.02, m + h * 0.95, z], 0.56, russet, 5);
      g.rod([x, m + h * 0.76, z], [x + s * 7, m, z + 6], 0.046, soot, 3);
      g.rod([x, m + h * 0.7, z], [x + s * 5, m, z - 5], 0.046, soot, 3);
    }
    g.rod([x, m + h, z], [x, m + h + 0.48, z], 0.23, '#ff753d', 4);
  }
  // Artillery positions on the slopes overlook each contested district.
  for (const [i, site] of fronts.entries()) {
    if (i === 0) continue;
    const sign = i === 1 ? 1 : -1,
      x = site.x - sign * 76,
      z = site.z + 56;
    const y = height(x, z);
    g.box(x, y - 1, z, 17, 5, 12, concrete);
    g.box(x, y + 2, z, 9, 1.47, 8, soot);
    for (let j = -1; j <= 1; j++) {
      g.rod([x - 2 * sign, y + 2.6, z + 1 + j * 1.41], [x + sign * 4, y + 6, z - 2 + j * 1.41], 0.55, soot, 5);
      g.box(x - 5 * sign, y + 1, z + j * 3, 2.2, 2.63, 2.44, russet);
    }
  }
  // Cracked roadbed behind the extraction field.
  for (let i = 0; i < 48; i++) {
    const x = -141 + i * 6;
    g.box(x, -0.073, roadZ, 5.94, 0.17, 8.64, pick(['#454643', '#45403e', '#433f3e']));
    for (const s of [-1, 1]) {
      g.box(x, 0.022, roadZ + s * 3.69, 5.95, 0.018, 0.1, '#9a8d73');
      g.box(x + 0.65, 0.023, roadZ + s * 0.13, 2.55, 0.018, 0.082, '#b39255');
      // Leave the apron-side entries open for both flanking vehicles.
      if (i % 3 === 1 && (s < 0 || Math.abs(x) > 14))
        g.box(x, -0.56, roadZ + s * 4.5, 4.8, 1.48, 0.46, concrete, 0, 0, s * 0.12);
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = R(-105, 122),
      z = R(-207, -199),
      s = R(1.16, 3.1);
    g.box(x, height(x, z) + s * 0.14, z, s * 1.5, s * 0.65, s, pick(iron), rand() * 5, R(-0.4, 0.4), R(-0.25, 0.19));
  }
}
