// The far side of the basin: the broken aqueduct, the collectors and relay needles, the cracked roadbed, iron
// debris, and the two infantry lines at the breach, whose muzzles the firefight shares.
import type { G } from '../render/g.ts';
import { height } from './ground.ts';
import { stain } from './terrain.ts';
import { iron, pick, R, rand, sin, type V } from './kit.ts';

/** The 24 soldiers: their feet (x, y, z), the side they face (-1 or 1) and their height scale. */
export const squad = Array.from({ length: 24 }, (_, i): [number, number, number, number, number] => {
  const side = i % 2 ? 1 : -1,
    x = side * (4.3 + 0.96 * i + sin(12.2 * i)),
    z = -143 + 4.4 * sin(49.67 * i);
  return [x, height(x, z) - 0.06, z, side, i % 4 === 2 ? 0.82 : 1];
});

/** The aqueduct, collectors, roadbed, debris and infantry beyond the apron. */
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
      z = -170 + x * 0.11,
      h = 9 + 0.063 * x;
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
    [-42, -135, 27],
    [29, -140, 19],
    [58, -145, 37],
    [66, -50, 36],
    [-18, -196, 49],
    [68, -172, 39],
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
  // Cracked roadbed behind the extraction field.
  for (let i = 0; i < 29; i++) {
    const x = -87 + i * 6;
    g.box(x, -0.073, -130, 5.94, 0.17, 8.64, pick(['#454643', '#45403e', '#433f3e']));
    for (const s of [-1, 1]) {
      g.box(x, 0.022, -130 + s * 3.69, 5.95, 0.018, 0.1, '#9a8d73');
      g.box(x + 0.65, 0.023, -130 + s * 0.13, 2.55, 0.018, 0.082, '#b39255');
      if (i % 3 === 1) g.box(x, -0.56, -130 + s * 4.5, 4.8, 1.48, 0.46, concrete, 0, 0, s * 0.12);
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = R(-32, 45),
      z = R(-158, -141),
      s = R(1.16, 3.1);
    g.box(x, height(x, z) + s * 0.14, z, s * 1.5, s * 0.65, s, pick(iron), rand() * 5, R(-0.4, 0.4), R(-0.25, 0.19));
  }
  // Infantry occupy both sides of a breach in the aqueduct. The muzzle
  // of each weapon is shared with the live tracer path.
  for (let i = 0; i < 24; i++) {
    const [x, y, z, s, h] = squad[i]!;
    const tint = s > 0 ? '#ae5637' : '#3e8079',
      dark = '#161d21',
      pad = '#2e3437';
    const at = (u: number, v: number, w = 0): V => [x + u * s, y + v * h, z + w];
    stain(g, x, z, 0.77, 0.39, '#282426', 0.026);
    for (const side of [-1, 1]) {
      const hip = at(0.09, 0.76, side * 0.12),
        k = at(side * 0.23 - 0.14, 0.42, side * 0.13);
      const foot = at(side * 0.34, 0, side * 0.16);
      foot[1] = height(foot[0], foot[2]) - 0.08;
      g.rod(foot, k, 0.112, dark, 3);
      g.box(foot[0] - s * 0.04, foot[1] + 0.15, foot[2], 0.35, 0.14, 0.22, dark);
      g.rod(k, hip, 0.119, pad, 3);
      g.rod(at(0.11, 1.3, side * 0.19), at(-0.36, 0.95, side * 0.18), 0.113, dark, 3);
    }
    g.rod(at(0.1, 0.71), at(-0.044, 1.32), 0.265, pad, 5);
    g.rod(at(0, 1.08), at(-0.068, 1.38), 0.322, tint, 5);
    g.box(...at(0.32, 1.11), 0.28, 0.65, 0.45, dark, 0, 0, 0.27 * s);
    g.rod(at(-0.21, 1.35), at(-0.2, 1.71), 0.192, dark, 5);
    g.rod(at(-0.21, 1.59), at(-0.19, 1.75), 0.241, tint, 5);
    g.rod(at(-0.28, 1.32), at(-1.01, 1.32), 0.108, dark, 4);
    g.rod(at(-0.89, 1.32), at(-1.27, 1.32), 0.053, pad, 3);
  }
}
