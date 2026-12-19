// Isolation gate at the mouth of the first crew passage. Its metal skin and
// locking dogs belong to the moving leaves. Only the reinforced jamb stays put.
import type { G, Point } from '../render/g.ts';
import { brass, bone, mark } from '../wreck/insignia.ts';
import { black, cold, copper, dark, edge, iron, seed, steel, wire } from '../wreck/kit.ts';
import { skin, tiles } from '../wreck/skins.ts';
import { markFloor, stamp } from '../wreck/stamps.ts';
import { clamp, cos, ease, sin } from './shared.ts';
import { spall } from './scareEffects.ts';

// Impacts measured from rifle pickup. Positions match the positional impacts in contact.rs.
const blows = [
  [5.55, -1.28, 1.77],
  [6.25, 0.82, 1.56],
  [6.58, 0.34, 2.18],
  [8.05, -0.87, 1.31],
  [8.63, 0.56, 1.82],
] as const;
const split = 9.2,
  opening = 0.42,
  span = 2.8,
  height = 3.84;
const red = '#ff5536';

/** Paint and corrosion at Deep Reach's 64 texels/m. The hazard stripe
 * and insignia are split at the gasket, so both tear with the sheet. */
function enamel(s: number) {
  const key = 'contact-' + s;
  const cached = tiles.get(key);
  if (cached) return cached;
  const c = new OffscreenCanvas(180, 246),
    ctx = c.getContext('2d')!;
  const rand = seed(1301 + s * 625);
  function rect(x: number, y: number, w: number, h: number, col: string) {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  rect(0, 0, 180, 246, '#283743');
  for (const [y, h] of [
    [0, 51],
    [51, 149],
    [200, 46],
  ] as const) {
    rect(0, y, 180, h - 2, black);
    rect(0, y + 2, 180, h - 5, edge);
    rect(0, y + 4, 180, h - 7, y === 51 ? '#526473' : '#344957');
    for (let i = 0; i < 9; i++) {
      rect(i * 22 + 2, y + 7, 3, 3, dark);
      rect(i * 22 + 3, y + 8, 1, 1, steel);
    }
  }
  for (let i = -20; i < 182; i += 24)
    for (let j = 0; j < 14; j++) {
      rect(i + j * s, 23 + j, 24, 1, black);
      rect(i + j * s, 23 + j, 11, 1, j === 0 ? bone : brass);
    }
  for (let i = 0; i < 28; i++) {
    rect(s > 0 ? 150 : 14, 70 + i * 4, 16, 2, dark);
    rect(s > 0 ? 150 : 14, 72 + i * 4, 16, 1, steel);
  }
  for (let i = -1; i <= 1; i++) {
    for (let y = 0; y < 62; y++) {
      const offset = 42 + Math.abs(y - 31) * 0.9 + i * 5;
      rect(s > 0 ? offset : 178 - offset, 92 + y, 4, 1, i === -1 ? '#2c414b' : '#93a8a6');
    }
  }
  mark((x, y, u, v, t, col) => {
    for (let i = 0; i <= 38; i++)
      rect(
        (s > 0 ? 0 : 180) + 44 * (x + ((u - x) * i) / 38 - t / 2),
        122 - 44 * (y + ((v - y) * i) / 38 + t / 2),
        t * 44,
        t * 44,
        col,
      );
  });
  for (let i = 0; i < 115; i++) {
    const x = rand() * 180,
      y = rand() < 0.5 ? 2 : 54;
    rect(x, y, 1 + rand() * 4, rand() * 69, '#10121430');
    rect(x, 245, 1 + rand() * 5, -rand() * 37, '#19070852');
  }
  for (let i = 0; i < 1840; i++) {
    const x = rand() * 180,
      y = rand() * 246;
    rect(x, y, 1 + rand() * 3, 1, i % 4 ? '#100e172b' : '#c1b79f30');
  }
  for (let i = 0; i < 76; i++) {
    const x = rand() * 38,
      y = 174 + rand() * 76;
    rect(s > 0 ? x : 178 - x, y, 1 + rand() * 4, rand() * 22, '#360a146f');
  }
  tiles.set(key, c);
  return c;
}

export function jamb(g: G) {
  g.box(0, 4.3, -16, 8, 1.06, 1.03, dark);
  g.box(0, 3.87, -16, 5.7, 0.18, 1.17, iron);
  for (const s of [-1, 1]) {
    g.box(s * 3.37, 2.26, -16, 1.26, 4.52, 1.15, black);
    g.box(s * 3.52, 2.19, -16, 0.91, 4.38, 1.31, iron);
    g.box(s * 2.92, 2.01, -16, 0.25, 4.02, 1.22, edge);
    g.box(s * 2.88, 1.94, -15.36, 0.06, 3.7, 0.06, brass);
    g.box(s * 3.3, 2, -15.3, 0.12, 4, 0.1, dark);
    for (const y of [0.25, 1.1, 2.98, 3.71]) {
      g.box(s * 3.05, y, -15.33, 0.58, 0.23, 0.23, dark);
      g.box(s * 3.05, y, -15.21, 0.36, 0.1, 0.04, steel);
    }
    for (const y of [1.91, 3.91])
      g.tile(
        skin('seam', 1),
        [3.39 * s, y, -15.337],
        [3.97 * s, y, -15.337],
        [3.97 * s, y - 1.9, -15.337],
        [3.39 * s, y - 1.9, -15.337],
      );
    g.box(1.97 * s, 4.34, -15.46, 2.85, 0.68, 0.25, iron);
    g.tile(
      stamp(11),
      [s * 0.62, 4.34, -15.319],
      [s * 2.56, 4.34, -15.319],
      [s * 2.56, 4.19, -15.319],
      [s * 0.62, 4.19, -15.319],
    );
    for (let i = 0; i < 6; i++) g.box(s * (0.87 + i * 0.31), 3.96, -15.39, 0.12, 0.25, 0.2, black);
    wire(
      g,
      [
        [s * 2.9, 4.72, -15.31],
        [s * 2.43, 4.45, -15.21],
        [s * 1.43, 4.39, -15.18],
        [s * 0.36, 4.58, -15.27],
      ],
      0.034,
      black,
    );
    // A lip at either side catches the leaves. Keep the central aisle flat.
    g.box(s * 3.24, 0.21, -16, 0.93, 0.42, 1.74, iron);
    g.box(s * 3.14, 0.43, -16, 0.8, 0.095, 1.84, steel);
  }
  g.box(0, 4.33, -15.4, 1.16, 0.96, 0.34, black);
  g.tile(
    skin('badge', 1),
    [-0.45, 4.78, -15.217],
    [0.45, 4.78, -15.217],
    [0.45, 3.88, -15.217],
    [-0.45, 3.88, -15.217],
  );
  for (const z of [-16.3, -15.68]) g.box(0, 0.014, z, 5.6, 0.028, 0.115, black);
  markFloor(g, 1, -0.46, -15.53, 1.36, 2.7, -0.24, 0.031);
}

/** The five blows leave dished steel. The 0.42 second tear is clocked to
 * the rules, so a hitch over the last blow cannot delay the enemies. */
function leaf(g: G, s: number, t: number, steady: boolean) {
  const tear = ease((t - split) / opening);
  if (tear === 1) return;
  const dent = blows.map(([at, x, y]) => {
    const dt = t - at;
    const impulse = steady ? 0 : Math.exp(-12 * Math.max(0, dt - 0.04)) * cos(31 * (dt - 0.04));
    return { x, y, depth: ease(dt / 0.04) * (0.123 + 0.24 * impulse) };
  });
  const face = (u: number, v: number): Point => {
    const x = u * s * span,
      y = height * (1 - v);
    let depth = 0;
    for (const d of dent)
      if (d.depth) {
        const r = ((d.x - x) ** 2 + (d.y - y) ** 2) * 1.38;
        depth += d.depth * clamp(1 - r) ** 3;
      }
    const bow = (1 - u) * sin(v * Math.PI);
    const slip = tear * (2.81 + 0.15 * v) + bow * (0.08 * depth + 0.22 * sin(Math.PI * tear));
    return [x + s * slip, y, -15.82 + depth + bow * 0.26 * sin(Math.PI * tear)];
  };
  // One common grid carries the enamel, raised edges and fractured central rib.
  const tex = enamel(s);
  const nx = 9,
    ny = 15;
  let row = Array.from({ length: nx + 1 }, (_, i) => face(i / nx, 0));
  for (let j = 1; j <= ny; j++) {
    const next = Array.from({ length: nx + 1 }, (_, i) => face(i / nx, j / ny));
    for (let i = 0; i < nx; i++) {
      const u = i / nx,
        v = (i + 1) / nx;
      g.tile(tex, row[i]!, row[i + 1]!, next[i + 1]!, next[i]!, [
        s > 0 ? u : 1 - u,
        (j - 1) / ny,
        s > 0 ? v : 1 - v,
        j / ny,
      ]);
    }
    const a = row[0]!,
      b = next[0]!;
    g.quad(a, b, [b[0], b[1], -16.18], [a[0], a[1], -16.18], iron);
    g.rod(a, b, 0.044, j % 3 ? black : copper, 5);
    row = next;
  }
  // Hairline fractures travel with the dented mesh. Each shard runs along
  // an actual triangle edge, rather than hovering flat over the bulge.
  for (const [at, x, y] of blows) {
    if (x * s < 0 || t < at) continue;
    const i = Math.round((x * s * nx) / span),
      j = Math.round((1 - y / height) * ny);
    const joint = (dx: number, dy: number): Point => {
      const [a, b, z] = face((i + dx) / nx, (j + dy) / ny);
      return [a, b, z + 0.009];
    };
    const origin = joint(0, 0);
    for (const [dx, dy] of [
      [-1, -1],
      [0, 1],
      [1, 0],
    ] as const) {
      const end = joint(dx, dy);
      g.tri(origin, end, [origin[0] + 0.046 * dy, origin[1] - 0.038 * dx, origin[2] + 0.01], black);
      g.tri(origin, end, [origin[0] - 0.022 * dy, origin[1] + 0.041 * dx, origin[2] + 0.025], steel);
    }
  }
  const x = s * (span * 0.5 + tear * 2.81);
  g.box(x, 1.92, -16.01, span, 3.84, 0.34, dark);
  for (const y of [0.6, 1.38, 2.35, 3.2]) {
    const [cx, , z] = face(0.02, 1 - y / height);
    g.box(cx + s * 0.115, y, z + 0.04, 0.325, 0.146, 0.13, black);
    g.box(cx + s * 0.115, y, z + 0.12, 0.26, 0.079, 0.035, brass);
    g.box(cx + s * 0.035, y, z + 0.143, 0.047, 0.053, 0.025, steel);
  }
  for (const y of [0.38, 3.17]) g.box(x + s * 0.55, y, -15.79, 0.12, 0.67, 0.12, iron);
}

export function shutter(g: G, t: number, steady: boolean, descent: boolean) {
  if (!descent && t < split + opening) {
    const draw = () => {
      leaf(g, -1, t, steady);
      leaf(g, 1, t, steady);
    };
    if (t < blows[0][0]) g.cache('dr-shutter', draw);
    else draw();
  }
  let recoil = 0;
  for (const [at, x, y] of blows) {
    const q = t - at;
    if (q < 0 || q > 1.4) continue;
    recoil = Math.max(recoil, 1 - ease(q / 0.27));
    spall(g, q, x, y, -15.51, 0, 1, 10, steady);
    spall(g, q, x * 0.72, 3.74, -15.44, 0, 1, 6, steady);
    if (!steady && q < 0.2) g.light(x, y, -14.62, '#ffa868', 0.52 * (1 - ease(q / 0.2)), 4);
  }
  const dt = t - split;
  for (const s of [-1, 1]) {
    const x = s * 0.83;
    const intact = dt < 0 && !descent;
    g.box(x, 3.77, -15.46, 0.72, 0.12, 0.11, black);
    g.box(x, 3.77, -15.39, 0.64, 0.065, 0.06, intact ? red : descent ? cold : copper);
    if (intact) g.glow(x, 3.74, -15.29, 1.22, red, 0.34 + (steady ? 0 : recoil * 0.54));
    if (dt < 0) continue;
    // The torn power lead swings in an arc, its broken end throwing sparks.
    const a = steady ? 0.12 : 0.12 + 0.88 * Math.exp(-dt * 1.72) * sin(9 * dt);
    const tip: Point = [s * (1.51 + sin(a) * 0.71), 3.56 - cos(a) * 0.71, -15.51];
    wire(g, [[s * 1.39, 3.85, -15.58], [s * 1.51, 3.56, -15.51], tip], 0.032, black);
    g.box(...tip, 0.05, 0.08, 0.057, copper);
    spall(g, dt, s * 0.16, 1.72, -15.48, s * 0.53, 0.84, 24, steady);
    spall(g, dt - 0.32, s * 2.5, 3, -15.45, -s * 0.51, 0.86, 15, steady);
    if (dt < 0.67 && !steady) g.glow(...tip, 0.46, '#ffbd71', 0.64);
  }
  if (dt >= 0 && dt < 1.14 && !steady) g.light(0, 2, -16.34, '#ff8047', 1.26 * (1 - ease(dt / 1.14)), 6);
}
