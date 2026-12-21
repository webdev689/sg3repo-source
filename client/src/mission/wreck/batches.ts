// The wreck's static batches, each built once into the renderer's cache: the rear bulkhead behind the recruit, the
// three stretches of the search gallery, the nave and the airlock.
import type { G } from '../render/g.ts';
import { abyss, brass, plate, seal, verdigris } from './insignia.ts';
import type { P3 } from './kit.ts';
import { PI, abs, black, cold, copper, cos, dark, edge, iron, sin, warm, wire } from './kit.ts';
import { beams, electric, faults, growth, naveH, wreckH } from './layout.ts';
import { crown, naveDetail } from './chamber.ts';
import { infestation } from './crystal.ts';
import { brokenVent, cables, crossing, debris, knockedOver, rupture } from './damage.ts';
import { canisters, compression, runDetails, shutter, terminal } from './fittings.ts';
import { arc, cap, ring, shell } from './hull.ts';
import { skin } from './skins.ts';
import { stamp } from './stamps.ts';
import { stretcher } from './stretcher.ts';
import type { Ramps } from './incline.ts';
import { hangar } from './hangar.ts';

const supports = [-51.54, -47, -41, -33, -29, -21, -10.1, -7.4, -1.6, 4.6];
// Broken shutter assemblies. Each pair is specific to a damaged bulkhead.
// The upper polygon and both lower jaw tips leave a full 5.4 m clear lane.
const seals: readonly (readonly [number, number])[] = [
  [-7.4, 1],
  [-21, -1],
  [-41, 1],
  [-51.54, -1],
];
// Shattered pressure banks. Lighted translucent levels are geometric so they
// remain visible edge-on as the camera drifts past the glass.
const banks: readonly (readonly [number, number])[] = [
  [-1, 2.86],
  [1, -9.48],
  [-1, -16.64],
  [1, -24.9],
  [-1, -30.16],
  [1, -34.92],
  [-1, -42.18],
  [1, -47.83],
];

/** The search gallery from `a` to `b`. */
export function gallery(g: G, a: number, b: number, ramps: Ramps = []): void {
  if (a === -34) {
    passage(g, -16, b);
    hangar(g, -31, -16, false, ramps);
    passage(g, -33, -31);
  } else if (a === -52) {
    hangar(g, -48, -33, true, ramps);
    passage(g, a, -48);
  } else passage(g, a, b);
}

export function passage(g: G, a: number, b: number, lockers = false): void {
  // Keep the old drill passage intact. The new bays displace the terminals,
  // pressure banks and crystal growths along the two eleven-metre runs.
  const near = (z: number) => z >= a && z < b && !(lockers && z > -11 && z < 0);
  for (const [z, s] of seals) if (near(z)) shutter(g, z, s);
  for (const [s, z] of banks) if (near(z)) canisters(g, s, z);
  for (const v of beams) if (near(v[1])) brokenVent(g, v);
  if (a === -52) compression(g);

  runDetails(g, a, b, false, lockers);
  shell(g, 4, wreckH, a, b);
  for (const [s, z] of faults) if (near(z)) rupture(g, s, z, 4);
  for (const z of supports)
    if (z >= a && z < b) {
      const heavy = z === -51.54 || z === -41 || z === -21 || z === -7.4;
      arc(g, 4, wreckH, z, heavy ? 0.32 : 0.16, heavy ? 0.57 : 0.34, heavy);
      if (heavy) {
        for (const m of [-1, 1]) {
          const x = m * 3.47;
          g.box(x, 0.52, z, 0.84, 1.04, 1.12, dark);
          g.box(x, 0.61, z, 0.82, 0.69, 1.16, plate);
          for (let t = 0; t < 3; t++) g.box(x, 0.39 + t * 0.15, z, 0.61, 0.065, 1.18, black);
        }
      }
    }
  for (const [s, z, ceil] of growth) if (near(z)) infestation(g, s, z, 4, wreckH, ceil);
  for (const e of electric) if (e[2] >= a && e[2] < b) cables(g, e, 4, wreckH);
  const panels = [
    [1, -2],
    [-1, -6.33],
    [1, -17],
    [-1, -19],
    [1, -30.66],
    [-1, -37],
    [1, -44.4],
    [-1, -49.7],
  ] as const;
  for (const [s, z] of panels) if (near(z)) (z === -17 || z === -37 ? knockedOver : terminal)(g, s, z);
  const spars = [
    [1, -26.55],
    [-1, -40.18],
    [1, -49.16],
  ] as const;
  for (const [s, z] of spars) if (z >= a && z < b) crossing(g, z, s);
  for (let z = a + 1; z < b; z += 4) {
    // The vent grilles and the pressure door replace the normal risers here.
    if (!near(z) || (z < -10.5 && z >= -16)) continue;
    const s = z % 8 > 0.5 || z % 8 < -3 ? -1 : 1;
    debris(g, s, z, 4);
    // Exposed service risers and pierced witness tablets alternate.
    if (z % 8 === -3 || z % 8 === 5) {
      const x = s * 3.936;
      g.tile(skin('badge', 0), [x, 3.21, z - 0.68], [x, 3.21, z + 0.68], [x, 1.85, z + 0.68], [x, 1.85, z - 0.68]);
    } else {
      const x = -s * 3.84;
      for (const i of [-1, 0, 1]) {
        g.rod([x, 0.32, z + i * 0.23], [x, 3.72, z + i * 0.23], 0.088, i === 0 ? copper : dark, 6);
      }
      for (let i = 0; i < 2; i++) g.box(x, 1.12 + i * 1.87, z, 0.27, 0.15, 0.76, iron);
    }
  }
}

/** The rear bulkhead behind the recruit, with its sealed hatch and the transfer bay's floor rings. */
export function rear(g: G): void {
  stretcher(g);
  cap(g, 6, 4, wreckH, 0, wreckH, -1);
  g.box(0, 2.25, 5.86, 4.55, 4.5, 0.25, black);
  g.box(0, 2.26, 5.69, 3.94, 4.24, 0.11, abyss);
  for (const s of [-1, 1]) {
    // Calendar notches in the annulus behind the recruit.
    for (let j = 0; j < 39; j++) {
      const a = ((j + 0.25) * PI) / 39 + 0.5 * PI;
      const P = (b: number, r: number): P3 => [s * cos(a + b) * r, 2.47 + sin(a + b) * r, 5.527];
      const r = j % 3 ? 1.64 : 1.51;
      g.quad(P(-0.012, 1.71), P(0.012, 1.71), P(0.012, r), P(-0.012, r), j % 3 ? edge : brass);
    }
  }
  const p: P3 = [0, 2.47, 5.59];
  ring(g, p, 1.97, 1.79, 24, 0, 24, [dark, plate, iron], true);
  ring(g, p, 1.75, 1.71, 24, 0, 24, brass, true);
  ring(g, p, 1.71, 1.43, 24, 0, 24, black, true);
  seal(g, 0, 2.47, 5.48, 1.27, -1);
  for (const s of [-1, 1]) {
    g.box(2.13 * s, 2.26, 5.54, 0.22, 4.28, 0.26, plate);
    g.rod([s * 2.13, 3.8, 5.01], [s * 3.56, 3.8, 5.01], 0.081, brass, 6);
    const x = s * 2.91;
    g.tile(
      stamp(s > 0 ? 5 : 6),
      [x - 0.56, 3.75, 5.02],
      [x + 0.56, 3.75, 5.02],
      [x + 0.62, 0.46, 4.76],
      [x - 0.53, 0.39, 4.83],
    );
    for (let i = -1; i <= 1; i++) g.box(x + 0.39 * i, 3.79, 5, 0.059, 0.264, 0.126, black);
    g.box(2.13 * s, 2.63, 5.39, 0.076, 2.51, 0.04, warm);
    for (let i = 0; i < 7; i++) {
      g.box(s * (0.36 + i * 0.28), 0.46, 5.29, 0.15, 0.71, 0.54, iron);
    }
  }
  ring(g, [0, 0.016, 0], 1.43, 1.25, 24, 0, 24, [plate, dark, iron]);
  ring(g, [0, 0.024, 0], 1.21, 1.177, 24, 0, 24, brass);
}

// Organ-like pressure cylinders frame a fractured annular breach. This assembly
// is deliberately mechanical. The old crew's fate has no visual explanation.
/** The nave: its crown, columns, broken halo and blast seal, its growths and the power lines across its ceiling. */
export function nave(g: G): void {
  crown(g);
  naveDetail(g);
  for (const v of beams) if (v[1] < -52) brokenVent(g, v);
  shell(g, 9, naveH, -80, -52);
  cap(g, -52, 9, naveH, 4, wreckH, -1);
  for (const [s, z] of faults) if (z < -52) rupture(g, s, z, 9);
  cap(g, -80, 9, naveH, 2.5, 4, 1);
  for (let z = -79; z < -52; z += 6) {
    arc(g, 9, naveH, z, 0.34, 0.67, true);
    for (const s of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        const x = s * (8.46 - 0.27 * (1 - abs(i))),
          u = z + i * 0.74;
        g.rod([x, 0.16, u], [x, 7.59, u], i ? 0.31 : 0.45, i ? iron : plate, 8);
        for (let j = 0; j < 3; j++)
          g.rod([x, 1.7 + j * 2, u], [x, 1.91 + j * 2, u], i ? 0.34 : 0.48, i ? dark : brass, 8);
      }
      const x = s * 7.89;
      g.box(x, 4.27, z, 0.145, 4.07, 0.34, black);
      g.box(x - s * 0.08, 4.27, z, 0.074, 3.94, 0.129, verdigris);
      debris(g, s, z + 1.56, 9);
    }
  }
  const C: P3 = [0, 3.29, -79.47];
  const arches = [
    [0, 7],
    [8, 20],
    [21, 24],
  ] as const;
  for (const [a, b] of arches) {
    ring(g, C, 6.36, 5.84, 24, a, b, [edge, plate, iron], true);
    ring(g, C, 5.8, 5.6, 24, a, b, brass, true);
    ring(g, C, 5.59, 5.24, 24, a, b, black, true);
    ring(g, C, 5.21, 5.13, 24, a, b, cold, true);
    ring(g, C, 5.1, 4.88, 24, a, b, [plate, iron, edge], true);
  }
  for (let i = 0; i < 15; i++) {
    const a = (PI * i) / 14;
    g.box(5.72 * cos(a), 3.29 + 5.72 * sin(a), -79.42, 1.01, 0.14, 0.41, dark, 0, 0, a);
    g.box(5.72 * cos(a), 3.29 + 5.72 * sin(a), -79.18, 0.57, 0.081, 0.09, brass, 0, 0, a);
  }
  seal(g, 0, 6.15, -79.15, 1.41);
  const back: P3 = [0, 7.45, -52.11];
  ring(g, back, 2.04, 1.83, 24, 0, 24, [dark, iron, plate], true);
  ring(g, back, 1.79, 1.72, 24, 0, 24, brass, true);
  ring(g, back, 1.71, 1.43, 24, 0, 24, black, true);
  seal(g, 0, 7.45, -52.27, 1.19, -1);
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      g.box(s * (2.34 + i * 0.48), 7.41, -52.14, 0.23, 3.9 - i * 0.41, 0.24, dark);
      g.box(s * (2.34 + i * 0.48), 7.41, -52.27, 0.065, 3.07 - i * 0.41, 0.07, i === 1 ? brass : verdigris);
    }
  for (const s of [-1, 1]) {
    const x = s * 6.15;
    for (let i = -1; i <= 1; i++) {
      g.box(x + i * 0.42, 4.61, -52.21, 0.28, 8.42, 0.42, plate);
      g.box(x + i * 0.42, 4.61, -52.45, 0.073, 7.1, 0.08, i ? brass : verdigris);
    }
    g.box(x, 4.57, -78.16, 4.1, 0.37, 0.83, iron, 0, 0, 0.82 * s);
    g.rod([x, 2, -78], [x, 7.14, -78], 0.17, copper, 7);
  }
  for (let level = 0; level < 3; level++) {
    const q: P3 = [0, 0.027 + level * 0.003, -68],
      r = 6.47 - level * 1.79;
    ring(g, q, r, r - 0.49, 32, 0, 32, [iron, dark, plate, plate]);
    ring(g, q, r - 0.53, r - 0.6, 32, 0, 32, level === 1 ? edge : brass);
    ring(g, q, r + 0.08, r + 0.19, 32, 0, 32, black);
  }
  for (const [s, z, ceil] of growth) if (z < -52) infestation(g, s, z, 9, naveH, ceil);
  for (const e of electric) if (e[2] < -52) cables(g, e, 9, naveH);
  // Ceiling power lines sweep between points on the two opposing walls.
  for (let i = 0; i < 5; i++) {
    const P: P3[] = [];
    for (let k = 0; k <= 12; k++) {
      const u = k / 12;
      P.push([7.56 * (1 - 2 * u), 8.78 - (1.13 + 0.64 * (i % 3)) * 4 * u * (1 - u), -56 - 3.94 * i + 2.18 * u]);
    }
    wire(g, P, i % 2 ? 0.081 : 0.124, i === 1 ? copper : black);
  }
}

/** The airlock beyond the blast gate, ending in the overexposed outer aperture. */
export function exit(g: G): void {
  shell(g, 2.5, 4, -86, -80);
  for (const s of [-1, 1]) {
    const p = (x: number, y: number, d: number): P3 => [s * x, y, -81.72 + d];
    g.box(...p(2.391, 1.708, 0), 0.192, 1.12, 0.912, black);
    g.tile(stamp(11), p(2.283, 2.188, -0.389), p(2.283, 2.188, 0.389), p(2.283, 1.22, 0.389), p(2.283, 1.22, -0.389));
    for (const y of [1.15, 2.26]) g.box(...p(2.271, y, 0), 0.108, 0.078, 0.981, edge);
    for (let i = 0; i < 6; i++) {
      const z = -80.55 - 0.87 * i;
      g.box(1.87 * s, 0.013, z, 0.49, 0.019, 0.777, dark);
      g.box(1.87 * s, 0.029, z, 0.24, 0.009, 0.059, warm);
      g.box(1.13 * s, 3.71, z, 1.25, 0.118, 0.281, iron, 0, 0, -s * 0.304);
    }
  }
  // Overexposure beyond the threshold. The gate occludes both the aperture and
  // the spill. The exterior camera takes over at the luminance peak.
  g.quad([-3, -0.6, -86.08], [3, -0.6, -86.08], [3, 4.7, -86.08], [-3, 4.7, -86.08], '#fff1d2');

  for (let u = -85.87; u < -80; u += 2.5) {
    arc(g, 2.5, 4, u, 0.12, 0.21, false);
    for (const s of [-1, 1]) g.box(s * 2.24, 1.49, u, 0.06, 1.09, 0.16, warm);
  }
}
