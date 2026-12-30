// From the passage this is only a jammed transit seal. The rack header and
// fittings have no draw calls on the sealed side, even with a shoulder camera.
import { drawBreach } from '../fracture.ts';
import type { Opening } from '../../rules/operation.ts';
import type { G, Picture, Point } from '../render/g.ts';
import type { storedFrag } from '../arms/frag.ts';
import { spall } from '../scene/scareEffects.ts';
import { brass, plate, seal } from './insignia.ts';
import { black, copper, dark, edge, iron, min, roomLight, seed, sin, steel, warm, wire } from './kit.ts';
import { caseLid, rackGate, wreckH } from './layout.ts';
import { skin } from './skins.ts';
import { markFloor, stamp } from './stamps.ts';

const { z, halfDepth } = rackGate;
const amber = '#ff983a';
function plateAt(g: G, art: Picture, x: number, y: number, plane: number, w: number, h: number) {
  const p = (u: number, v: number): Point => [x + (u * w) / 2, y + (v * h) / 2, plane];
  g.tile(art, p(-1, 1), p(1, 1), p(1, -1), p(-1, -1));
}

function frame(g: G) {
  g.box(0, 4.47, z, 8, 0.94, 0.51, black);
  for (const s of [-1, 1]) {
    g.box(s * 3.7, 2.1, z, 0.62, 4.2, 0.56, dark);
    for (const side of [-1, 1]) {
      const f = z + side * 0.29;
      plateAt(g, skin('seam', 1), s * 3.7, 2.01, f, 0.56, 3.88);
      g.box(3.44 * s, 2.01, f, 0.11, 4, 0.083, steel);
      for (const y of [0.4, 1.98, 3.62]) {
        g.box(3.66 * s, y, f, 0.6, 0.25, 0.22, iron);
        g.box(3.61 * s, y, f + side * 0.117, 0.23, 0.069, 0.03, brass);
      }
    }
  }
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.68;
    g.box(x, 4.488, z, 0.63, 0.86, 0.62, i % 2 ? plate : iron);
    g.box(x, 4.113, z, 0.49, 0.08, 0.66, black);
  }
  markFloor(g, 0, 0, z, 6.8, 0.71);
}

function closed(g: G) {
  // Recess the mechanical eye inside the seal. The boom can come within
  // 15 cm of the collision face and still needs its 45 mm near plane.
  const face = z;
  g.box(0, wreckH / 2, z - halfDepth / 2, 6.81, wreckH, halfDepth - 0.02, dark);
  for (const side of [-1, 1]) {
    const x = side * 1.682;
    plateAt(g, skin('wall', side + 3), x, 2, face, 3.31, 3.92);
    for (const y of [0.22, 3.76]) {
      g.box(x, y, face, 3.27, 0.37, 0.061, iron);
      plateAt(g, stamp(11), x, y, face + 0.04, 3.21, 0.236);
    }
    for (const dx of [1.95, 2.97]) {
      g.box(side * dx, 1.99, face + 0.03, 0.27, 3.26, 0.085, black);
      g.box(side * dx, 1.99, face + 0.078, 0.186, 3.22, 0.047, plate);
      for (const y of [0.59, 3.39]) g.rod([side * dx, y, face + 0.1], [side * dx, y, face + 0.124], 0.06, steel, 6);
    }
    for (let i = 0; i < 11; i++) g.box(side * 2.46, 2.273 + i * 0.084, face + 0.02, 0.49, 0.056, 0.06, black);
    g.box(side * 0.092, 1.96, face + 0.045, 0.142, 3.16, 0.11, edge);
    g.box(side * 0.092, 1.96, face + 0.104, 0.029, 3.15, 0.013, amber);
    // Large inward-facing witness marks meet at the weakened eye.
    for (const up of [-1, 1])
      for (const n of [0, 1]) {
        const a = side * (1.042 + n * 0.26);
        g.rod([a, 1.64, face + 0.024], [a + side * 0.46, 1.64 + up * 0.55, face + 0.024], 0.067, n ? brass : warm, 4);
      }
    for (const y of [0.86, 2.42]) {
      g.box(side * 0.4, y, face + 0.11, 0.78, 0.193, 0.093, black);
      g.box(side * 0.4, y, face + 0.162, 0.67, 0.077, 0.022, copper);
    }
  }
  for (const [d, radius, color] of [
    [0.13, 0.76, black],
    [0.142, 0.67, brass],
    [0.155, 0.618, dark],
    [0.167, 0.51, iron],
    [0.18, 0.47, black],
  ] as const)
    g.rod([0, 1.64, face + d - 0.082], [0, 1.64, face + d], radius, color, 8);
  seal(g, 0, 1.64, face + 0.201, 0.41);
  // Snapped welds and stress fractures radiate through the receiver.
  const random = seed(193);
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628;
    let p: Point = [0, 1.64, face + 0.228];
    for (let j = 0; j < 5; j++) {
      const q: Point = [
        p[0] + Math.cos(a) * 0.22 + random() * 0.16 - 0.08,
        p[1] + sin(a) * 0.24 + random() * 0.16 - 0.08,
        face + (j < 3 ? 0.228 : 0.062),
      ];
      g.rod(p, q, 0.021, black, 3);
      if (i % 2 === 1 || j < 3)
        g.rod([p[0] + 0.012, p[1], p[2] + 0.017], [q[0] + 0.012, q[1], q[2] + 0.017], 0.009, amber, 3);
      p = q;
    }
  }
}

function torn(g: G, opening?: Opening) {
  if (opening)
    for (const s of [-1, 1]) {
      const end = s > 0 ? opening.right : -opening.left;
      const width = 3.337 - end - 0.31;
      if (width <= 0.03) continue;
      const lo = s > 0 ? 3.337 - width : -3.337;
      const p = (x: number, y: number): Point => [lo + x, y, z + halfDepth + 0.007];
      const offset = s > 0 ? 1 - width / 3.31 : 0;
      g.tile(skin('wall', s + 3), p(0, 3.96), p(width, 3.96), p(width, 0.04), p(0, 0.04), [
        offset,
        0,
        offset + width / 3.31,
        1,
      ]);
      for (const dx of [1.95, 2.97]) {
        if (dx < end + 0.33) continue;
        g.box(s * dx, 1.99, z + halfDepth + 0.027, 0.27, 3.26, 0.085, black);
        g.box(s * dx, 1.99, z + halfDepth + 0.077, 0.186, 3.22, 0.047, plate);
        for (const y of [0.59, 3.39])
          g.rod([s * dx, y, z + halfDepth + 0.087], [s * dx, y, z + halfDepth + 0.138], 0.067, steel, 6);
      }
    }
  const random = seed(837);
  for (let i = 0; i < 24; i++) {
    const a = -3.39 + i * 0.282;
    const p: Point = [a + random() * 0.3, 3.59 + random() * 0.38, z - 0.14 - random() * 0.39];
    g.tri([a, 4.04, z + 0.18], [a + 0.29, 4.04, z + 0.18], p, i % 2 ? iron : dark);
    g.tri([a, 4.04, z + 0.18], [a, 4.02, z - 0.2], p, black);
    g.rod([a + 0.29, 4.04, z + 0.18], p, 0.012, i % 4 ? steel : copper, 4);
  }
  for (const s of [-1, 1]) {
    markFloor(g, 0, 1.21 * s, z - 0.13, 3.95, 2.9, 0.47 * s, 0.021);
    wire(
      g,
      [
        [s * 3.53, 3.51, z + 0.2],
        [s * 3.35, 3.17, z + 0.34],
        [s * 3.38, 2.74, z + 0.33],
        [s * 3.47, 2.31, z - 0.11],
      ],
      0.033,
      copper,
    );
    for (let j = 0; j < 9; j++) {
      const y = 0.45 * j;
      const point: Point = [s * (3.28 + random() * 0.13), y + random() * 0.21, z - 0.5 * random()];
      g.tri([s * 3.5, y, z + 0.39], [s * 3.47, y + 0.51, z + 0.37], point, j % 2 ? dark : iron);
      g.rod([s * 3.47, y + 0.51, z + 0.37], point, 0.014, steel, 4);
    }
  }
}

// Split slats kick inward, fall and skid. The same function builds their
// resting batch when restoring beyond the blast or returning from combat.
function debris(g: G, age: number, cut?: Opening) {
  const random = seed(cut?.seed ?? 351);
  for (let i = 0; i < 34; i++) {
    const x = cut ? cut.left + random() * (cut.right - cut.left) : (random() - 0.5) * 4.3,
      h = 0.43 + 2.65 * random(),
      v = 0.3 + random() * 2.4;
    const fall = (v + Math.sqrt(v * v + 19.62 * h)) / 9.81;
    const t = min(age, fall),
      skid = min(0.35, age - t);
    const travel = t + skid * (1 - skid / 0.7);
    const w = 0.085 + random() * 0.35;
    g.box(
      x + Math.sign(x) * travel * 0.4,
      0.043 + Math.max(0, h + v * t - 4.905 * t * t),
      z - travel * (0.28 + random() * 2.14),
      w,
      0.05,
      w * 0.53,
      [black, iron, copper, edge][i % 4]!,
      i + travel * 3,
      Math.PI * (1 + (i % 4)) * (t / fall),
    );
  }
}

function demolitionCase(g: G, x: number, at: number) {
  markFloor(g, 0, x, at, 1.38, 0.87, 0, 0.022);
  g.box(x, 0.097, at, 0.91, 0.174, 0.51, dark);
  g.box(x, 0.171, at, 0.86, 0.043, 0.45, brass);
  g.box(x, 0.192, at, 0.806, 0.03, 0.412, black);
  for (const s of [-1, 1]) {
    g.box(x + s * 0.42, 0.11, at, 0.071, 0.207, 0.557, edge);
    g.box(x + s * 0.26, 0.132, at + 0.27, 0.08, 0.134, 0.05, black);
    g.box(x + s * 0.26, 0.147, at + 0.299, 0.056, 0.047, 0.024, warm);
  }
  for (const offset of [-0.31, -0.105, 0.105, 0.31]) g.box(x + offset, 0.207, at, 0.166, 0.006, 0.276, iron);
  g.box(x, 0.107, at + 0.283, 0.32, 0.047, 0.036, steel);
  g.box(x, caseLid.y, at - caseLid.offset, caseLid.width, caseLid.height, caseLid.depth, dark, 0, -0.22);
  g.box(x, 0.505, at - 0.256, 0.74, 0.024, 0.052, edge);
}

export function drawGate(
  g: G,
  shell: typeof storedFrag,
  supply: { x: number; z: number },
  stocked: boolean,
  age: number,
  time: number,
  steady: boolean,
  opening?: Opening,
) {
  const { x, z: at } = supply;
  g.cache('rack/case', () => demolitionCase(g, x, at), x + '/' + at);
  if (stocked) {
    g.box(x, 0.505, at - 0.221, 0.7, 0.027, 0.027, amber);
    g.cache('rack/frag', () => shell(g, x - 0.105, 0.283, at), x + '/' + at);
    g.glow(x, 0.41, at, 0.76, amber, steady ? 0.28 : 0.34 + 0.11 * sin(time * 4));
  }
  g.cache('rack/frame', () => frame(g));
  if (age < 0) {
    g.cache('rack/seal', () => closed(g));
    const energy = steady ? 0.39 : 0.39 + 0.12 * sin(time * 3);
    g.glow(0, 1.64, z + 0.62, 1.77, amber, energy);
    roomLight(g, 0, 1.81, z + 1.39, amber, energy + 0.22, 5.9);
    return;
  }
  const revision = String(opening?.seed ?? 'old');
  g.cache(
    'rack/torn',
    () => {
      torn(g, opening);
      if (opening)
        drawBreach(
          g,
          { x: 0, y: wreckH / 2, z, w: rackGate.halfWidth * 2, h: wreckH, d: halfDepth * 2, yaw: 0 },
          opening,
          iron,
        );
    },
    revision,
  );
  if (!steady && age < 1.6) debris(g, age, opening);
  else g.cache('rack/debris', () => debris(g, 1.6, opening), revision);
  if (age >= 1.25) return;
  for (const x of [-2.35, -1.12, 0, 1.12, 2.35]) {
    spall(g, age, x, 1.89, z, 0, -1, 24, steady);
    spall(g, age - 0.083, x, 3.77, z, 0, 1, 13, steady);
  }
  const heat = Math.max(0, 1 - age / 0.92) ** 2 * (steady ? 0.3 : 1);
  if (heat > 0) {
    g.glow(0, 1.65, z + 0.23, 4.6, amber, 0.85 * heat);
    roomLight(g, 0, 1.97, z - 0.72, warm, 2.48 * heat, 6.22);
  }
}
