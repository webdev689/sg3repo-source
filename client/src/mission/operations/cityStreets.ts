// The ground a city is walked on: carriageways and their markings, pavements, alleys, lamps, trees and the traffic
// that never got out. Each street and block draws only what lies in its own rectangle.
import { cos, sin } from '../field/kit.ts';
import {
  carSize,
  footprint,
  inside,
  middle,
  spanX,
  spanZ,
  walk,
  type Block,
  type Car,
  type City,
  type Rect,
  type Street,
} from './cityPlan.ts';
import { char, type Colony } from './colony.ts';
import { tone } from './ecology.ts';
import { hash, type Level } from './facades.ts';
import { border, plant, planter } from './cityLandmarks.ts';
import { bone, coal, frame, lamp, orange, rust, signal, steel, trim, yellow, glazed } from './siteKit.ts';
import type { Terrain } from './provinces.ts';

/** How far what the climate leaves drifts, where that is further than most. */
const depths: Partial<Record<Terrain, number>> = { frost: 1.9, desert: 1.6, crystal: 1.3 };
/** What the climate leaves along a kerb and in the corners: snow, silt, ash, sand or growth. */
const deposit: Record<Terrain, number> = {
  spore: 0x5b5b45,
  ocean: 0x4e5348,
  frost: 0xc3d1d6,
  cinder: 0x2c2626,
  desert: 0xa28760,
  crystal: 0x4c2f39,
  storm: 0x3c434f,
};
const surface: Partial<Record<Terrain, number>> = {
  frost: 0x5d6468,
  desert: 0x63594c,
  cinder: 0x383436,
  crystal: 0x413f42,
  storm: 0x3b4048,
};
const pave: Record<Terrain, number> = {
  spore: 0x77776d,
  ocean: 0x69726e,
  frost: 0x9aa5a8,
  cinder: 0x57504d,
  desert: 0x94846b,
  crystal: 0x6a6367,
  storm: 0x727a86,
};

/** A street's own frame: `t` along it from its start, `v` across it from its middle. */
function lineOf(s: Street) {
  const { x, z } = middle(s);
  const along = s.along === 'x';
  return {
    long: along ? spanX(s) : spanZ(s),
    wide: along ? spanZ(s) : spanX(s),
    at: (t: number, v: number): [number, number] => (along ? [s.x0 + t, z + v] : [x + v, s.z0 + t]),
    turn: along ? 0 : Math.PI / 2,
  };
}
type Line = ReturnType<typeof lineOf>;

function lines(c: Colony, f: Line, level: Level) {
  // Flat strips by their middle, length and width, all along the street.
  const strip = (t: number, v: number, l: number, w: number, y: number, col: number | string) => {
    const [ax, az] = f.at(t - l / 2, v - w / 2),
      [bx, bz] = f.at(t + l / 2, v - w / 2),
      [cx, cz] = f.at(t + l / 2, v + w / 2),
      [dx, dz] = f.at(t - l / 2, v + w / 2);
    c.quad([ax, y, az], [bx, y, bz], [cx, y, cz], [dx, y, dz], col);
  };
  const block = (t: number, v: number, y: number, l: number, h: number, w: number, col: number | string, spin = 0) => {
    const [x, z] = f.at(t, v);
    c.box(x, y, z, l, h, w, col, f.turn + spin);
  };
  return { strip, block, level };
}

/** Reserve the whole bed. A street can cross an alley, a station or a vehicle whose
 *  centre lies on a different street. A wreck's door swings out by another half metre. */
export function roomForBed(city: City, x: number, z: number, w: number, d: number) {
  const u = w / 2,
    v = d / 2;
  const touches = (r: Rect) => x + u > r.x0 && x - u < r.x1 && z + v > r.z0 && z - v < r.z1;
  const { line, keep } = city;
  if (
    Math.abs(x) + u > city.inner.x ||
    Math.abs(z) + v > city.inner.z ||
    city.streets.some(touches) ||
    touches(city.cut) ||
    (keep && Math.abs(x) < keep.half.x + u + 2 && Math.abs(z) < keep.half.z + v + 2) ||
    city.blocks.some((b) => touches(b) && (b.alleys.some(touches) || b.buildings.some((h) => touches(footprint(h))))) ||
    city.rails.some((p) => Math.hypot(p.x - x, p.z - z) < 2 + Math.hypot(u, v)) ||
    (Math.abs(x - line.x) < 7 + u && z + v > line.z0 && z - v < line.z1)
  )
    return false;
  return !city.cars.some((car) => {
    const dx = x - car.x,
      dz = z - car.z;
    if (Math.abs(dx) > 8 || Math.abs(dz) > 8) return false;
    const [l, , width] = carSize[car.kind],
      c = cos(car.yaw),
      s = sin(car.yaw);
    return (
      Math.abs(dx * c + dz * s) < l / 2 + u * Math.abs(c) + v * Math.abs(s) + 0.15 &&
      Math.abs(dz * c - dx * s) < width / 2 + v * Math.abs(c) + u * Math.abs(s) + 0.62
    );
  });
}

export function carriage(c: Colony, city: City, s: Street, id: number, level: Level): void {
  const f = lineOf(s),
    { strip, block } = lines(c, f, level);
  const { long, wide } = f,
    { terrain } = c,
    seed = city.seed + id * 613;
  const base = surface[terrain] ?? 0x434546,
    left = deposit[terrain];
  const roll = (a: number, b = 0, k = 0) => hash(seed, a, b, k);
  const over = (t: number, v: number) => {
    const [x] = f.at(t, v);
    return x > city.cut.x0 && x < city.cut.x1;
  };
  // Lay the surface in lengths. Each was poured on its own day and has worn since.
  const n = Math.max(1, Math.round(long / 17));
  for (let i = 0; i < n; i++)
    strip(
      ((i + 0.5) * long) / n,
      0,
      long / n,
      wide,
      0.03,
      tone(base, roll(1, i) < 0.5 ? 0x2f3234 : 0x5b5a56, roll(2, i) * 0.24),
    );
  if (level === 2) return;
  const edge = wide / 2;
  const paintwork = terrain === 'frost' ? 0xa9b6ba : tone(0xc4c3ae, base, 0.18);
  if (s.rank === 'wall') {
    for (let t = 5; t < long - 4; t += 9) strip(t, 0, 3.4, 0.18, 0.045, tone(0xecb451, base, 0.42));
    for (const e of [-1, 1]) strip(long / 2, e * (edge - 0.5), long, 0.14, 0.045, paintwork);
  } else if (s.rank === 'avenue') {
    for (const e of [-1, 1]) {
      strip(long / 2, e * 0.24, long - 12, 0.16, 0.045, tone(0xecb451, base, 0.3));
      strip(long / 2, e * (edge - 3.9), long - 12, 0.13, 0.045, paintwork);
      for (let t = 12; t < long - 10; t += 8.4)
        if (roll(3, t | 0) < 0.86) strip(t, e * 3.7, 3.6, 0.15, 0.045, paintwork);
    }
    strip(long / 2, 0, long, 0.2, 0.038, tone(base, 0x222526, 0.5));
  } else if (s.rank === 'collector')
    for (let t = 11; t < long - 9; t += 7) if (roll(4, t | 0) < 0.82) strip(t, 0, 3, 0.15, 0.045, paintwork);
  // Crossings where the street meets its neighbours.
  if (s.rank !== 'wall' && s.rank !== 'lane' && long > 34)
    for (const t of [4.2, long - 4.2]) {
      if (over(t, 0)) continue;
      for (let v = -edge + 1; v < edge - 0.6; v += 1.15)
        if (roll(5, (t * 7 + v * 3) | 0) < 0.9) strip(t, v, 3, 0.56, 0.046, paintwork);
      strip(t + (t < 9 ? 3 : -3), 0, 0.4, wide - 1.6, 0.046, paintwork);
    }
  // Repairs, oil, cracks and covers.
  const marks = Math.round(long / (level ? 24 : 7));
  for (let i = 0; i < marks; i++) {
    const t = 4 + roll(6, i) * (long - 8),
      v = (roll(7, i) - 0.5) * (wide - 4),
      kind = roll(8, i);
    if (kind < 0.46)
      strip(t, v, 1.8 + 5 * roll(9, i), 1.1 + 1.9 * roll(10, i), 0.036 + i * 1e-5, tone(base, 0x232628, 0.5));
    else if (level) continue;
    else if (kind < 0.62) {
      const [x, z] = f.at(t, v);
      c.stain(x, z, 1 + roll(11, i) * 1.4, 0.7 + roll(12, i), 0x27292a, 0.041);
    } else if (kind < 0.74) {
      const [x, z] = f.at(t, v);
      c.drum(x, z, 0.02, 0.055, 0.44, 0x2f3335, 10);
      c.drum(x, z, 0.03, 0.062, 0.33, 0x4d5352, 10);
    } else {
      let [a, b] = [t, v];
      for (let k = 0; k < 5; k++) {
        const p = a + 0.8 + roll(13, i * 5 + k) * 1.6,
          q = b + (roll(14, i * 5 + k) - 0.5) * 1.8;
        const [ax, az] = f.at(a, b),
          [bx, bz] = f.at(p, q);
        c.quad([ax, 0.043, az], [ax, 0.043, az + 0.09], [bx, 0.043, bz + 0.09], [bx, 0.043, bz], 0x25282a);
        [a, b] = [p, q];
      }
    }
  }
  // A dark gutter runs the whole kerb. What the wind brings lies against it in heaps, each thinning out at both ends.
  const deep = depths[terrain] ?? 1;
  for (const e of [-1, 1]) {
    if (!level) strip(long / 2, e * (edge - 0.17), long, 0.34, 0.036, tone(base, 0x1f2223, 0.55));
    for (let t = 2 + 9 * roll(15 + e, 0), i = 0; t < long - 5; i++) {
      const l = Math.min(long - t, 3 + 9 * roll(16, i, e + 1)),
        out = deep * (0.35 + 0.75 * roll(17, i, e + 1)),
        col = tone(left, base, 0.12 + 0.3 * roll(18, i, e + 1));
      if (!over(t, 0) && !over(t + l, 0))
        for (let k = 0; k < 4; k++) {
          const swell = (n: number) => Math.sin((Math.PI * n) / 4) ** 0.7;
          const [w0, w1] = [out * swell(k), out * swell(k + 1)];
          const [ax, az] = f.at(t + (l * k) / 4, e * edge),
            [bx, bz] = f.at(t + (l * (k + 1)) / 4, e * edge),
            [cx, cz] = f.at(t + (l * (k + 1)) / 4, e * (edge - w1)),
            [dx, dz] = f.at(t + (l * k) / 4, e * (edge - w0));
          c.quad([ax, 0.04 + w0 * 0.12, az], [bx, 0.04 + w1 * 0.12, bz], [cx, 0.04, cz], [dx, 0.04, dz], col);
        }
      t += l + 2 + 17 * roll(19, i, e + 1);
    }
  }
  // Lamps stand on the pavement beside the street, never in the mouth of another, against a keep's wall or before one
  // of its gates.
  const { half: keep, gates: doors = [] } = city.keep ?? {};
  const free = (x: number, z: number) =>
    !city.streets.some((o) => inside(o, x, z, 0.4)) &&
    !inside(city.cut, x, z, 1) &&
    !(keep && Math.abs(x) < keep.x + 3 && Math.abs(z) < keep.z + 3) &&
    !doors.some((door) => Math.hypot(x - door.x, z - door.z) < 18) &&
    Math.max(Math.abs(x) - city.inner.x, Math.abs(z) - city.inner.z) < 0;
  const gap = s.rank === 'lane' ? 34 : 26;
  for (let i = 0; i * gap + 9 < long - 5; i++)
    for (const e of s.rank === 'lane' || s.rank === 'wall' ? [i % 2 ? 1 : -1] : [-1, 1]) {
      const t = i * gap + 9,
        [x, z] = f.at(t, e * (edge + 0.62));
      if (!free(x, z)) continue;
      const near = Math.hypot(x - city.scar.x, z - city.scar.z) < city.scar.r;
      if (near && roll(20, i) < 0.6) continue;
      lampPost(
        c,
        x,
        z,
        f.at(t, 0),
        s.rank === 'avenue' ? 9.4 : 7.2,
        near || roll(21, i * 2 + e) < 0.3,
        level,
        near ? 0.3 : 0,
      );
      if (level || s.rank === 'lane') continue;
      const [u, v] = f.at(t + gap / 2, e * (edge + 1.15));
      if (t + gap / 2 < long - 7 && free(u, v) && roomForBed(city, u, v, 1.94, 1.94))
        streetTree(c, u, v, seed + i * 2 + e);
    }
  if (s.rank === 'avenue' && level < 2 && long > 60) gantry(c, f, block, long * 0.56, edge);
}

function lampPost(
  c: Colony,
  x: number,
  z: number,
  [mx, mz]: [number, number],
  h: number,
  dead: boolean,
  level: Level,
  lean: number,
) {
  const { bar, box } = c;
  const l = Math.hypot(mx - x, mz - z) || 1,
    ux = (mx - x) / l,
    uz = (mz - z) / l;
  const tx = x + lean * 3 * ux,
    tz = z + lean * 3 * uz;
  bar([x, 0, z], [tx, h, tz], 0.12, frame, level ? 3 : 6);
  bar([tx, h, tz], [tx + ux * 2.2, h + 0.5, tz + uz * 2.2], 0.09, frame, 3);
  box(tx + ux * 2.4, h + 0.46, tz + uz * 2.4, 1.3, 0.16, 0.5, coal, Math.atan2(uz, ux));
  box(tx + ux * 2.4, h + 0.35, tz + uz * 2.4, 1.05, 0.08, 0.36, dead ? rust : lamp, Math.atan2(uz, ux));
  if (level) return;
  bar([x, 0, z], [x, 0.9, z], 0.23, steel, 6);
  box(x, 2.6, z, 0.3, 0.7, 0.3, c.accent);
}
function streetTree(c: Colony, x: number, z: number, seed: number) {
  c.box(x, 0.19, z, 1.7, 0.16, 1.7, 0x3a332b);
  if (hash(seed, 30) < 0.74) plant(c, x, 0.27, z, 0, 0.82 + 0.36 * hash(seed, 31));
  border(c, x, 0.27, z, 1.7, 1.7, seed);
  for (const s of [-1, 1]) {
    c.box(x + s * 0.92, 0.42, z, 0.09, 0.66, 1.9, frame);
    c.box(x, 0.42, z + s * 0.92, 1.9, 0.66, 0.09, frame);
  }
}
// A sign bridge over the avenue: the next ward on the left, the gate on the right.
function gantry(c: Colony, f: Line, block: ReturnType<typeof lines>['block'], t: number, edge: number) {
  for (const e of [-1, 1]) {
    block(t, e * (edge + 0.7), 3.5, 0.5, 7, 0.5, steel);
    block(t, e * (edge * 0.46), 6.3, 0.22, 2, edge * 0.7, e < 0 ? c.paint : 0x2f5a5a);
    block(t - 0.13, e * (edge * 0.46), 6.8, 0.05, 0.3, edge * 0.5, bone);
    block(t - 0.13, e * (edge * 0.46) - 0.8, 5.95, 0.05, 0.3, edge * 0.3, bone);
    block(t - 0.13, e * (edge * 0.46) + 2.2, 5.95, 0.05, 0.62, 0.62, e < 0 ? c.accent : signal, Math.PI / 4);
  }
  for (const y of [6.1, 7.1]) {
    const [ax, az] = f.at(t + 0.3, -edge - 0.7),
      [bx, bz] = f.at(t + 0.3, edge + 0.7);
    c.bar([ax, y, az], [bx, y, bz], 0.16, frame, 4);
  }
}

/** The raised pavement round a block, its alleys and what stands on it. */
export function pavement(c: Colony, city: City, b: Block, level: Level): void {
  const { box, quad } = c;
  const { x, z } = middle(b),
    w = spanX(b),
    d = spanZ(b),
    col = pave[c.terrain],
    seed = city.seed + b.id * 977;
  box(x, 0.02, z, w, 0.27, d, tone(col, 0x3a3c3c, 0.22));
  const slab = (r: Rect, y: number, tint: number) =>
    quad([r.x0, y, r.z0], [r.x1, y, r.z0], [r.x1, y, r.z1], [r.x0, y, r.z1], tint);
  slab({ x0: b.x0 + 0.28, x1: b.x1 - 0.28, z0: b.z0 + 0.28, z1: b.z1 - 0.28 }, 0.162, col);
  for (const a of b.alleys) {
    slab(
      {
        x0: Math.max(a.x0, b.x0 + 0.3),
        x1: Math.min(a.x1, b.x1 - 0.3),
        z0: Math.max(a.z0, b.z0 + 0.3),
        z1: Math.min(a.z1, b.z1 - 0.3),
      },
      0.17,
      0x35383a,
    );
    if (level) continue;
    const m = middle(a),
      long = spanX(a) > spanZ(a),
      len = long ? spanX(a) : spanZ(a);
    if (long) slab({ ...a, z0: m.z - 0.16, z1: m.z + 0.16 }, 0.175, 0x24282a);
    else slab({ ...a, x0: m.x - 0.16, x1: m.x + 0.16 }, 0.175, 0x24282a);
    for (let i = 0; i < Math.floor(len / 9); i++) {
      const t = 6 + i * 9 + hash(seed, 1, i) * 3,
        s = hash(seed, 2, i) < 0.5 ? -1 : 1,
        kind = hash(seed, 3, i);
      const [u, v] = long ? [a.x0 + t, m.z + s * 1.7] : [m.x + s * 1.7, a.z0 + t];
      if (t > len - 6) break;
      if (kind < 0.4) box(u, 0.6, v, 0.8, 0.9, 0.7, kind < 0.2 ? 0x39443f : rust, kind * 9);
      else if (kind < 0.7)
        for (let k = 0; k < 3; k++)
          box(u + k * 0.24, 0.34 + (k % 2) * 0.32, v, 0.6, 0.34, 0.5, [0x6b5a43, 0x57503f, 0x4a4f4c][k]!, k);
      else c.stain(u, v, 1.4, 0.9, 0x24282a, 0.178);
      // Lines strung across, three floors up.
      if (kind > 0.5) {
        const y = 8 + kind * 5;
        if (long) c.cable([u, y, a.z0], [u + 1.5, y, a.z1], 0.5, 0.025);
        else c.cable([a.x0, y, v], [a.x1, y, v + 1.5], 0.5, 0.025);
      }
    }
  }
  if (level) return;
  // Joints in the flags, then furniture: benches, bins, posts, call boxes and vents.
  const side = [
    { n: spanX(b), at: (t: number, v: number): [number, number] => [b.x0 + t, b.z1 - v], turn: 0 },
    { n: spanX(b), at: (t: number, v: number): [number, number] => [b.x0 + t, b.z0 + v], turn: 0 },
    { n: spanZ(b), at: (t: number, v: number): [number, number] => [b.x0 + v, b.z0 + t], turn: Math.PI / 2 },
    { n: spanZ(b), at: (t: number, v: number): [number, number] => [b.x1 - v, b.z0 + t], turn: Math.PI / 2 },
  ];
  side.forEach(({ n, at, turn }, k) => {
    for (let t = 3; t < n - 2; t += 3) {
      const [u, v] = at(t, walk / 2);
      if (turn) box(u, 0.163, v, walk - 0.5, 0.012, 0.05, tone(col, 0x333637, 0.34));
      else box(u, 0.163, v, 0.05, 0.012, walk - 0.5, tone(col, 0x333637, 0.34));
    }
    for (let t = 6; t < n - 6; t += 7.5) {
      const roll = hash(seed, 4 + k, t | 0),
        [u, v] = at(t, 0.8);
      if (inside(city.cut, u, v, 3)) continue;
      if (roll < 0.12) {
        box(u, 0.6, v, 2, 0.1, 0.55, 0x7c5b3d, turn);
        box(u, 0.38, v, 1.5, 0.4, 0.12, frame, turn);
      } else if (roll < 0.24) {
        c.drum(u, v, 0.15, 1.05, 0.3, roll < 0.18 ? c.paint : steel, 7);
        c.drum(u, v, 1.04, 1.14, 0.34, coal, 7);
      } else if (roll < 0.31) {
        box(u, 1.3, v, 1, 2.3, 0.9, c.accent, turn);
        box(u, 1.5, v, 0.8, 1.5, 0.94, glazed(0x2b444a), turn);
        box(u, 2.52, v, 1.1, 0.16, 1, frame, turn);
      } else if (roll < 0.42)
        for (const e of [-1, 0, 1]) {
          const [p, q] = at(t + e * 1.4, 0.5);
          c.drum(p, q, 0.1, 1, 0.1, e ? steel : yellow, 6);
        }
      else if (roll < 0.5) c.crate(u, v, roll < 0.46 ? steel : c.paint, 0.15);
      else if (roll < 0.55) {
        const [width, depth] = turn ? ([1.1, 2.6] as const) : ([2.6, 1.1] as const);
        if (roomForBed(city, u, v, width, depth)) planter(c, u, v, width, depth, seed + t, level);
      } else if (roll < 0.6) {
        // A shelter over the stop.
        const [p, q] = at(t, 1.2),
          [a, g] = at(t, 1.9);
        box(p, 2.75, q, 4.4, 0.16, 1.7, c.paint, turn);
        box(a, 1.5, g, 4, 2.2, 0.08, glazed(0x49686b), turn);
        for (const e of [-1, 1]) {
          const [i, j] = at(t + e * 2, 1.2);
          box(i, 1.45, j, 0.12, 2.6, 0.12, frame, turn);
        }
      }
    }
  });
}

/** One abandoned vehicle in its own frame, its nose along the street. */
export function vehicle(c: Colony, v: Car, level: Level): void {
  const { x, z, yaw, kind, wreck } = v;
  const u = cos(yaw),
    w = sin(yaw);
  const col = wreck ? tone(v.paint, 0x2b2422, 0.74) : v.paint,
    pane = wreck ? char : glazed(0x24353a);
  const at = (a: number, y: number, b: number): [number, number, number] => [x + a * u - b * w, y, z + a * w + b * u];
  const part = (a: number, y: number, b: number, l: number, h: number, d: number, paint: number | string, roll = 0) =>
    c.box(...at(a, y, b), l, h, d, paint, yaw, 0, roll);
  const [l, , d] = carSize[kind];
  const drop = wreck ? 0.16 : 0;
  c.stain(x, z, l * 0.55, d * 0.72, wreck ? 0x1f1e1e : 0x2d2f30, 0.05);
  if (kind === 'car') {
    part(0, 0.72 - drop, 0, l, 0.56, d, col);
    part(-0.22, 1.22 - drop, 0, 2.5, 0.5, d - 0.24, pane);
    part(-0.3, 1.5 - drop, 0, 1.9, 0.1, d - 0.26, col);
    if (level < 2) {
      part(1.45, 1.02 - drop, 0, 1.4, 0.1, d - 0.16, tone(col, 0xffffff, 0.08));
      part(0, 0.46 - drop, 0, l - 0.5, 0.2, d + 0.06, coal);
    }
  } else if (kind === 'van') {
    part(-0.5, 1.36 - drop, 0, l - 1.2, 1.7, d, col);
    part(2.05, 1 - drop, 0, 1.5, 0.98, d, col);
    part(1.92, 1.72 - drop, 0, 0.9, 0.62, d - 0.12, pane, -0.2);
  } else if (kind === 'truck') {
    part(-1.3, 2 - drop, 0, l - 2.7, 2.5, d, wreck ? rust : v.paint);
    part(2.95, 1.56 - drop, 0, 2.1, 1.9, d - 0.1, col);
    part(3.6, 1.96 - drop, 0, 0.86, 0.8, d - 0.2, pane);
    part(0, 0.62 - drop, 0, l - 0.4, 0.34, 1.3, coal);
  } else {
    part(0, 1.72 - drop, 0, l, 2.6, d, col);
    part(0, 2.14 - drop, 0, l - 0.7, 0.9, d + 0.05, pane);
    part(0, 3.1 - drop, 0, l - 1.6, 0.26, d - 0.5, steel);
    part(0, 1.2 - drop, 0, l + 0.02, 0.24, d + 0.05, c.accent);
  }
  if (level === 2) return;
  const axle = kind === 'bus' ? 4 : l * 0.3;
  for (const e of [-1, 1])
    for (const s of [-1, 1]) {
      if (wreck && e + s === 2) continue;
      const r = kind === 'car' ? 0.34 : 0.46;
      c.bar(at(e * axle, r, s * (d / 2 - 0.2)), at(e * axle, r, s * (d / 2 + 0.04)), r, coal, level ? 5 : 8);
      if (!level) c.bar(at(e * axle, r, s * (d / 2)), at(e * axle, r, s * (d / 2 + 0.06)), r * 0.5, trim, 6);
    }
  if (level) return;
  for (const s of [-1, 1]) {
    part(l / 2 + 0.01, 0.84 - drop, s * (d / 2 - 0.3), 0.06, 0.18, 0.4, wreck ? coal : lamp);
    part(-l / 2 - 0.01, 0.84 - drop, s * (d / 2 - 0.3), 0.06, 0.18, 0.4, wreck ? coal : 0xa13a2e);
    if (kind === 'bus')
      for (let i = -4; i <= 4; i++) part(i * 1.24, 2.14 - drop, s * (d / 2 + 0.04), 0.1, 0.92, 0.04, col);
    if (kind === 'car') part(-0.24, 1.22 - drop, s * (d / 2 - 0.1), 0.1, 0.5, 0.06, col);
  }
  part(l / 2, 0.5 - drop, 0, 0.12, 0.22, d - 0.2, frame);
  if (wreck) {
    // A door hangs, the bonnet is up and the glass is on the road.
    part(l * 0.06, 0.95, d / 2 + 0.5, 1, 0.9, 0.07, col, 0.12);
    part(l * 0.34, 1.34, 0, 1.1, 0.07, d - 0.3, tone(col, 0x9b492d, 0.3), 0.7);
    for (let i = 0; i < 5; i++)
      part((hash(i, 1) - 0.5) * l, 0.07, d * 0.7 + hash(i, 2), 0.3, 0.05, 0.2, i % 2 ? 0x58696c : orange, i);
  }
}

/** The guard's booth and the block beside it on either side of each gate's road, a booth before its block. */
export function checkpoint({ gates }: Pick<City, 'gates'>) {
  return gates.flatMap(({ x, z, yaw }) =>
    [-1, 1].flatMap((s) =>
      (
        [
          [10.6, 15, 0, [2.6, 2.8, 3.4]],
          [13.4, 9, 0.1, [3.4, 1.1, 1.1]],
        ] as const
      ).map(([a, b, turn, [w, h, d]]) => ({
        x: x + s * a * cos(yaw) - b * sin(yaw),
        z: z + s * a * sin(yaw) + b * cos(yaw),
        yaw: yaw + turn,
        ...{ w, h, d },
      })),
    ),
  );
}

/** The road under each gate and the apron before it: worn lanes, a turning place, and the last checkpoint's marks. */
export function gateway(c: Colony, city: City): void {
  const base = surface[c.terrain] ?? 0x434546;
  for (const g of city.gates) {
    const u = cos(g.yaw),
      v = sin(g.yaw);
    const at = (a: number, b: number, y: number): [number, number, number] => [
      g.x + a * u - b * v,
      y,
      g.z + a * v + b * u,
    ];
    const strip = (a: number, b: number, w: number, l: number, y: number, col: number) =>
      c.quad(
        at(a - w / 2, b - l / 2, y),
        at(a + w / 2, b - l / 2, y),
        at(a + w / 2, b + l / 2, y),
        at(a - w / 2, b + l / 2, y),
        col,
      );
    strip(0, 0, 12, 9.4, 0.032, tone(base, 0x2a2d2f, 0.3));
    // It opens out from the arch and narrows again to the road beyond.
    for (let i = 0; i < 9; i++) {
      const w = (k: number) => 6 + 9 * Math.sin((Math.PI * k) / 9) ** 0.8 * (k < 9 ? 1 : 0),
        b0 = 4 + i * 4,
        b1 = b0 + 4;
      c.quad(
        at(-w(i), b0, 0.032),
        at(w(i), b0, 0.032),
        at(w(i + 1), b1, 0.032),
        at(-w(i + 1), b1, 0.032),
        tone(base, i % 3 ? 0x5b5a56 : 0x2f3234, 0.14),
      );
    }
    for (const s of [-1, 1]) {
      strip(s * 5.7, 16, 0.18, 24, 0.047, tone(0xc4c3ae, base, 0.2));
      for (let i = 0; i < 5; i++) strip(s * 2.9, 7 + i * 6, 0.16, 3, 0.047, tone(0xecb451, base, 0.25));
      // Both barriers stand open, one of them bent.
      c.bar(at(s * 7.4, 15, 0), at(s * 7.4, 15, 1.2), 0.22, steel, 6);
      c.bar(at(s * 7.4, 15, 1), at(s * 6.6, s > 0 ? 15 : 17.4, s > 0 ? 6.6 : 4.4), 0.1, s > 0 ? orange : bone, 4);
    }
    strip(0, 21, 11, 0.5, 0.048, tone(0xc4c3ae, base, 0.2));
  }
  for (const { x, z, w, h, d, yaw } of checkpoint(city)) {
    const booth = h > 2;
    c.box(x, h / 2, z, w, h, d, booth ? c.wallTint : 0x5f6058, yaw);
    if (booth) c.box(x, 1.9, z, 2.7, 1.1, 2.8, glazed(0x2b444a), yaw);
    if (booth) c.box(x, 2.94, z, 3.2, 0.24, 4, c.paint, yaw);
    else c.box(x, 1.14, z, 3.5, 0.14, 1.2, c.accent, yaw);
  }
}
