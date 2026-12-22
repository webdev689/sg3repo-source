import { siteKit, coal, frame, steel, trim, yellow, rust, signal, lamp } from './siteKit.ts';
import { tone } from './ecology.ts';
import type { G } from '../render/g.ts';
import type { Site } from './layout.ts';

// Separate from the landmark kit. All cut-in pads have a staggered outer line,
// a pair of breaks for flankers and an open eight metre vehicle approach.
export function drawYard(g: G, s: Site, seed: number) {
  const { box, rnd, bar, cable, quad, drum, stripe } = siteKit(g, s.x, s.y, s.z, s.angle, seed ^ 0x8732);
  const lost = s.kind === 'cache' || s.kind === 'siphon',
    station = s.kind === 'relay' || s.kind === 'works';
  const beam = s.kind === 'dock' ? signal : lost ? '#f76240' : lamp;
  const tint = lost ? 0x514644 : 0x5d605d;
  // Stagger the expansion joints and drain gutters. The road ends inside the paved apron.
  for (let row = -5; row < 6; row++)
    for (let col = -5; col < 5; col++) {
      const x = col * 4 + 2,
        z = row * 4;
      if (x * x + z * z > 21.8 ** 2 || (lost && Math.abs(x) > 11 && rnd() < 0.27)) continue;
      const c = tone(tint, 0x343632, rnd() * 0.42);
      const stripe = Math.abs(x) === 2 && z > 0;
      box(x, -0.084, z, 3.975, 0.19, 3.97, c);
      if (stripe) {
        box(x * 1.79, 0.019, z, 0.112, 0.008, 3.8, 0xbc9757);
        box(x * 0.63, 0.019, z, 0.39, 0.009, 3.97, 0x3b3937);
      }
      if (rnd() < 0.28) box(x - 1.41, 0.022, z - 0.82, 0.13, 0.012, 1.83, 0x383735);
    }
  for (const side of [-1, 1]) {
    const fence = side * 21.6;
    for (let i = -2; i <= 2; i++) {
      if (i === (side < 0 ? -1 : 1) || (lost && rnd() < 0.31)) continue;
      const z = i * 5.3;
      box(fence, 0.72, z, 1.42, 1.5, 5.2, frame);
      box(fence, 1.36, z, 1.51, 0.28, 5.2, 0x68635b);
      box(fence, 1.1, z - 2.32, 1.65, 2.2, 0.36, steel);
      if (station) {
        box(fence, 2.72, z, 0.2, 2.37, 5.17, 0x484e4c);
        for (let j = 0; j < 5; j++) box(fence, 2.74, z - 2.28 + j * 1.08, 0.26, 2.5, 0.17, 0x585953);
        box(fence, 3.93, z, 0.3, 0.16, 5.1, rust);
      }
    }
    if (side === 1 && (station || s.kind === 'dock')) {
      for (let i = -2; i <= 2; i++) {
        box(6 * i, 1.42, -21.35, 5.96, 2.91, 0.86, 0x404347);
        box(6 * i, 2.76, -21.35, 5.98, 0.24, 1.02, trim);
        box(6 * i - 2.85, 1.55, -21.35, 0.35, 3.3, 1.19, coal);
      }
    }
    const x = side * 15.2;
    if (!lost || side < 0) {
      const h = station ? 9 : 6;
      drum(x, 12, -0.31, h, 0.15, frame, 5);
      box(x, h, 12, 2.7, 0.63, 0.85, coal);
      for (const i of [-1, 0, 1]) box(x + i * 0.87, h - 0.16, 12 - 0.41, 0.75, 0.4, 0.13, beam, 0, -0.42);
      for (const i of [-1, 1]) bar([x, 0, 12 + i * 1.4], [x, h * 0.59, 12], 0.1, steel, 4);
      if (station) cable([x, h - 0.2, 12], [side * 21.6, 3.9, -9], 1.2);
    }
    // Freight shelters, striped overhang and slatted roll doors. The inner strip is open.
    if ((s.kind === 'works' || s.kind === 'relay' || s.kind === 'drop') && side === (s.kind === 'works' ? 1 : -1)) {
      const u = side * 14.65;
      for (const i of [-1, 1]) {
        box(u + i * 4.1, 2.56, 3, 0.25, 5.24, 0.25, coal);
        box(u + i * 4.1, 2.56, -2.8, 0.25, 5.24, 0.25, coal);
        bar([u + i * 4.1, 3.4, 3], [u + i * 2.7, 5.14, 3], 0.108, steel, 4);
      }
      box(u, 5.27, 0.1, 9.2, 0.41, 6.8, frame);
      for (let i = -5; i <= 5; i++) box(u + 0.81 * i, 5.54, 0.1, 0.21, 0.23, 6.78, steel);
      box(u, 5.19, 3.56, 9.04, 0.38, 0.14, rust);
      stripe(u, 5.08, 3.64, 8.9, yellow);
      box(u, 4.98, 3.41, 3.8, 0.13, 0.17, beam);
    }
    // Interchangeable shelters and damaged revetments leave each approach asymmetric.
    if (lost || s.kind === 'drop') {
      for (let j = 0; j < 7; j++) {
        const i = rnd() * 9;
        box(
          side * (18 + rnd() * 2),
          0.28,
          i - 14,
          1.15,
          0.52 + rnd(),
          1.45,
          j % 3 ? steel : rust,
          rnd() * 0.44,
          rnd() * 0.6,
        );
      }
    }
  }
  if (s.kind === 'works' || s.kind === 'relay') {
    for (const k of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const z = 3.5 * j - 17;
        drum(18 * k, z, -0.1, 3.95, 1.44, steel, 7);
        drum(18 * k, z, 3.2, 3.62, 1.46, rust, 7);
        drum(18 * k, z, 4, 4.32, 1.29, trim, 7);
      }
      bar([18 * k, 4.48, -9], [18 * k, 4.48, -18.6], 0.18, coal);
      bar([18 * k, 4.48, -18.6], [k * 6, 4.48, -18.6], 0.18, steel);
      box(k * 12, 2.13, -18.6, 0.33, 4.46, 0.4, coal);
    }
  }
  // A painted chevron and dust streaks interrupt the lane.
  for (const i of [-1, 1])
    quad([0, 0.035, 12], [2 * i, 0.035, 13.8], [2 * i, 0.035, 14.32], [0, 0.035, 12.55], 0xc8ae74);
  for (let i = 0; i < 48; i++) {
    const x = (rnd() - 0.5) * 26,
      z = (rnd() - 0.5) * 31;
    box(
      x,
      0.022 + rnd() * 0.002,
      z,
      0.14 + rnd() * 0.76,
      0.004,
      0.14 + rnd() * 0.36,
      i % 2 ? 0x494642 : 0x565350,
      rnd() * 3.14,
    );
  }
}
