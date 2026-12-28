import { siteKit, coal, frame, steel, trim, yellow, rust, signal, lamp, type SiteKit } from './siteKit.ts';
import { tone } from './ecology.ts';
import type { G } from '../render/g.ts';
import type { Site } from './layout.ts';
import type { Terrain } from './provinces.ts';

/** What each climate has to build with: paving, its joints, and the wall that rings a yard. */
const local: Record<
  Terrain,
  { pave: number; joint: number; wall: 'basket' | 'bags' | 'slab' | 'plate'; face: number; cap: number }
> = {
  spore: { pave: 0x5d605d, joint: 0x343632, wall: 'basket', face: 0x8a7a58, cap: 0x56603c },
  ocean: { pave: 0x59625d, joint: 0x2f3a38, wall: 'basket', face: 0x7a7a5c, cap: 0x4c5a40 },
  frost: { pave: 0x69737a, joint: 0x3a444c, wall: 'slab', face: 0x77838a, cap: 0xd9e4ea },
  cinder: { pave: 0x544c4a, joint: 0x2c2829, wall: 'plate', face: 0x5a4a45, cap: 0xa04c2a },
  desert: { pave: 0x776855, joint: 0x4b3f33, wall: 'bags', face: 0xa88a5e, cap: 0xb89a6c },
  crystal: { pave: 0x5b5862, joint: 0x332f3a, wall: 'slab', face: 0xa9a49c, cap: 0x8e3f5c },
  storm: { pave: 0x59606b, joint: 0x2e343d, wall: 'plate', face: 0x55617a, cap: 0xc9a23c },
};

/** One 5.2 m length of a yard's wall. Every kind takes the space that the field's rules give it. */
function wall({ box, bar, rnd }: SiteKit, x: number, z: number, look: (typeof local)[Terrain]) {
  const { face, cap } = look;
  const out = Math.sign(x);
  if (look.wall === 'basket') {
    // Wire baskets lined with cloth and filled from the ditch beside them.
    for (let k = 0; k < 4; k++) {
      const v = z - 1.95 + k * 1.3,
        h = 1.5 + rnd() * 0.12;
      box(x, h / 2, v, 1.4, h, 1.26, tone(face, 0x4a4030, rnd() * 0.3));
      box(x, h + 0.05, v, 1.2, 0.16, 1.08, cap, rnd() * 0.2);
      for (const w of [-0.64, 0.64]) box(x, h / 2, v + w, 1.5, h + 0.06, 0.05, steel);
      for (const y of [0.5, 1]) box(x - out * 0.72, y, v, 0.04, 0.04, 1.26, steel);
    }
  } else if (look.wall === 'bags') {
    for (let row = 0; row < 5; row++)
      for (let k = 0; k < 6; k++)
        box(
          x,
          0.16 + row * 0.3,
          z - 2.2 + k * 0.88 + (row % 2) * 0.3 - 0.15,
          1.42 - row * 0.13,
          0.29,
          0.85,
          tone(face, row % 2 ? 0x7c6340 : cap, rnd() * 0.7),
          (rnd() - 0.5) * 0.09,
        );
  } else if (look.wall === 'plate') {
    // Hull plate cut from wrecks, propped from behind.
    box(x, 0.2, z, 1.4, 0.42, 5.2, frame);
    for (let k = 0; k < 3; k++) {
      const h = 1.42 + rnd() * 0.5;
      box(
        x - out * 0.2,
        h / 2 + 0.1,
        z - 1.73 + k * 1.73,
        0.22,
        h,
        1.66,
        tone(face, 0x2d2726, rnd() * 0.5),
        0,
        0,
        out * 0.08,
      );
      box(x - out * 0.33, h - 0.1, z - 1.73 + k * 1.73, 0.06, 0.16, 1.5, k === 1 ? cap : steel);
      // Each was somebody's hull: its stringers show, and a patch is bolted over what holed it.
      for (const w of [-0.62, 0, 0.62])
        box(x - out * 0.33, h * 0.46, z - 1.73 + k * 1.73 + w, 0.05, h * 0.72, 0.08, coal);
      box(x - out * 0.34, 0.62, z - 1.95 + k * 1.73, 0.04, 0.44, 0.5, k === 1 ? steel : cap, 0, 0.12 * (k - 1));
      bar([x + out * 0.6, 0.35, z - 1.73 + k * 1.73], [x - out * 0.1, h * 0.85, z - 1.73 + k * 1.73], 0.09, steel, 4);
    }
  } else {
    // Cast in lengths, each between two ribs under a coping of its own, and tied to a post at one end.
    const [dark, pale] = [tone(face, 0x202428, 0.55), tone(face, 0xffffff, 0.14)];
    box(x, 0.72, z, 1.42, 1.5, 5.2, face);
    box(x, 0.11, z, 1.62, 0.24, 5.22, dark);
    for (let k = 0; k < 4; k++) {
      const v = z - 1.95 + k * 1.3;
      box(x, 1.36, v, 1.51, 0.28, 1.25, cap);
      box(x, 1.53, v, 1.2, 0.08, 1.12, cap);
      for (const s of [-1, 1]) {
        box(x + s * 0.715, 0.7, v, 0.03, 0.74, 0.9, dark);
        box(x + s * 0.73, 0.7, v, 0.03, 0.09, 0.9, pale);
        box(x + s * 0.74, 0.68, v + 0.65, 0.12, 1.16, 0.2, pale);
        box(x + s * 0.81, 1.02, v + 0.65, 0.04, 0.09, 0.09, steel);
      }
      bar([x - 0.2, 1.52, v + 0.62], [x + 0.2, 1.52, v + 0.62], 0.035, steel, 4);
    }
    box(x, 1.1, z - 2.32, 1.65, 2.2, 0.36, steel);
    box(x, 2.14, z - 2.32, 1.74, 0.16, 0.46, coal);
    for (const s of [-1, 1]) box(x + s * 0.5, 1.7, z - 2.32, 0.16, 0.86, 0.44, frame);
    box(x - out * 0.84, 1.82, z - 2.32, 0.04, 0.34, 0.14, lamp);
  }
}

// Separate from the landmark kit. All cut-in pads have a staggered outer line,
// a pair of breaks for flankers and an open eight metre vehicle approach.
export function drawYard(g: G, s: Site, seed: number, terrain: Terrain) {
  const kit = siteKit(g, s.x, s.y, s.z, s.angle, seed ^ 0x8732);
  const { box, rnd, bar, cable, quad, drum, stripe } = kit;
  const look = local[terrain];
  const lost = s.kind === 'cache' || s.kind === 'siphon',
    station = s.kind === 'relay' || s.kind === 'works';
  const beam = s.kind === 'dock' ? signal : lost ? '#f76240' : lamp;
  const tint = lost ? tone(look.pave, 0x46302f, 0.5) : look.pave;
  // Stagger the expansion joints and drain gutters. The road ends inside the paved apron.
  for (let row = -5; row < 6; row++)
    for (let col = -5; col < 5; col++) {
      const x = col * 4 + 2,
        z = row * 4;
      if (x * x + z * z > 21.8 ** 2 || (lost && Math.abs(x) > 11 && rnd() < 0.27)) continue;
      const c = tone(tint, look.joint, rnd() * 0.42);
      const stripe = Math.abs(x) === 2 && z > 0;
      box(x, -0.084, z, 3.975, 0.19, 3.97, c);
      if (stripe) {
        box(x * 1.79, 0.019, z, 0.112, 0.008, 3.8, tone(0xcdd0ce, tint, 0.37));
        box(x * 0.63, 0.019, z, 0.39, 0.009, 3.97, 0x3b3937);
      }
      if (rnd() < 0.28) box(x - 1.41, 0.022, z - 0.82, 0.13, 0.012, 1.83, 0x383735);
    }
  for (const side of [-1, 1]) {
    const fence = side * 21.6;
    for (let i = -2; i <= 2; i++) {
      if (i === (side < 0 ? -1 : 1) || (lost && rnd() < 0.31)) continue;
      const z = i * 5.3;
      wall(kit, fence, z, look);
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
      box(x, h + 0.36, 12 + 0.06, 2.5, 0.12, 0.62, steel);
      box(x, h - 0.4, 12, 0.42, 0.3, 0.42, frame);
      for (const i of [-1, 0, 1]) {
        box(x + i * 0.87, h - 0.16, 12 - 0.41, 0.75, 0.4, 0.13, beam, 0, -0.42);
        // Each lamp in its hood, with fins behind it.
        box(x + i * 0.87, h + 0.1, 12 - 0.5, 0.83, 0.06, 0.34, frame, 0, -0.3);
        for (const j of [-0.24, 0, 0.24]) box(x + i * 0.87 + j, h, 12 + 0.47, 0.05, 0.46, 0.12, steel);
      }
      box(x, 0.12, 12, 0.7, 0.3, 0.7, frame);
      box(x, 1.4, 11.8, 0.26, 0.5, 0.2, trim);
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
      kit.fitting(u, 5.27, 0.1, 9.2, 0.41, 6.8, frame, 'ceiling');
      kit.store(u + side * 3.12, 1.43, 'locker');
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
