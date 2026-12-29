// Follow the real cuts and banks of the survey. A broken way is a scar on the
// existing ground, never a second line a driver, an order or a route can take.
import { drawInterchange } from './interchange.ts';
import { nearPass } from './pass.ts';
import type { G, Point } from '../render/g.ts';
import { distance, random, step, type XZ } from './land.ts';
import type { Road, Station } from './layout.ts';
import type { Region } from './regions.ts';
import { tone } from './ecology.ts';
import { groundMark } from './groundMark.ts';

type Station3 = XZ & { y: number };
type Panel = Station3 & { top: number };
type Relic = { bed: Station3[]; fallen?: Station3; cost: number };
type Works = { walls: Panel[][]; old?: Relic };
const plans = new WeakMap<Road[], Works>();

function beside(line: Station[], index: number, metres: number): XZ {
  const a = line[index - 1]!,
    b = line[index + 1]!,
    p = line[index]!;
  const k = metres / distance(a, b);
  return { x: p.x + k * (b.z - a.z), z: p.z - k * (b.x - a.x) };
}

// Thousands of trial points share this plan. Index each trail station once
// in the sixteen-metre tiles touched by its clearance circle.
function exclusions(op: Region) {
  const { radius } = op,
    stride = (2 * radius) / step + 1;
  const tiles = new Map<number, XZ[]>();
  const tile = (v: number) => Math.floor((v + radius) / 16);
  for (const path of op.trails)
    for (const p of path) {
      for (let j = tile(p.z - 5); j <= tile(p.z + 5); j++)
        for (let i = tile(p.x - 5); i <= tile(p.x + 5); i++) {
          const id = j * stride + i;
          if (!tiles.has(id)) tiles.set(id, []);
          tiles.get(id)!.push(p);
        }
    }
  return (p: XZ) => {
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) > radius - 10) return true;
    const i = Math.round((p.x + radius) / step),
      j = Math.round((p.z + radius) / step);
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (op.reserved[(j + y) * stride + i + x]) return true;
    const trail = tiles.get(tile(p.z) * stride + tile(p.x));
    return op.sites.some((s) => distance(s, p) < 45) || nearPass(op, p, 31) || !!trail?.some((q) => distance(p, q) < 5);
  };
}

// Put the wall into the rising bank rather than up against a road edge. Segment
// height comes from the slope behind each course. Stop where the shelf runs out.
function banks(op: Region, reserved: ReturnType<typeof exclusions>) {
  const options: { run: Panel[]; grade: number }[] = [];
  for (const { line, minor, street } of op.roads) {
    if (minor || street) continue;
    for (const side of [-1, 1]) {
      let run: Panel[] = [];
      const finish = () => {
        if (run.length >= 6) {
          const grade = run.reduce((sum, p) => sum + p.top - p.y, 0);
          options.push({ run, grade });
        }
        run = [];
      };
      for (let i = 11; i < line.length - 11; i++) {
        const road = line[i]!;
        if (road.bridge) {
          finish();
          continue;
        }
        const { x, z } = beside(line, i, side * 15);
        if (op.raw(x, z) < road.y + 9) {
          finish();
          continue;
        }
        const base = op.height(x, z),
          hill = beside(line, i, side * 22);
        const rise = op.height(hill.x, hill.z) - base;
        if (rise < 1.65 || op.roadDistance(x, z) < 12 || reserved({ x, z })) {
          finish();
          continue;
        }
        run.push({ x, z, y: base, top: base + Math.min(5.4, rise * 0.77) });
        if (run.length === 18) finish();
      }
      finish();
    }
  }
  const walls: Panel[][] = [];
  for (const { run } of options.sort((a, b) => b.grade - a.grade)) {
    if (walls.length === 4) break;
    if (walls.some((other) => distance(run[0]!, other[0]!) < 120)) continue;
    walls.push(run);
  }
  return walls;
}

/** A former abutment lies on a bank of a real crossing. The dry approach and
 * the broken girder both have to clear the active deck and its support piers. */
function abandoned(op: Region, walls: Panel[][], reserved: ReturnType<typeof exclusions>) {
  let best: Relic | undefined;
  const free = (p: XZ) =>
    op.roadDistance(p.x, p.z) > 9 && !reserved(p) && !walls.some((run) => run.some((q) => distance(p, q) < 7));
  const ground = (p: XZ): Station3 => ({ ...p, y: op.height(p.x, p.z) });
  const rand = random(op.seed ^ 0x1c5baec);
  for (const { line, minor, street } of op.roads) {
    if (street || minor) continue;
    const first = line.findIndex((p) => p.bridge),
      last = line.findLastIndex((p) => p.bridge);
    if (first < 0) continue;
    for (const side of [-1, 1])
      for (const dir of [-1, 1]) {
        const start = dir > 0 ? first : last;
        for (let i = start; i >= first && i <= last; i += dir) {
          const at = (k: number) => ground(beside(line, i + dir * k, side * 25));
          const lip = at(0);
          if (lip.y < 0.4 || lip.y > 8 || at(2).y >= -0.4 || !free(lip)) continue;
          const fallen = at(3);
          if (fallen.y > -0.5 || !free(fallen) || !free(at(1)) || !free(at(2))) continue;
          const bed = [lip];
          for (let k = 1; k <= 18; k++) {
            if (i - dir * k < 9 || i - dir * k >= line.length - 9) break;
            const p = at(-k);
            if (p.y <= 0 || Math.abs(p.y - bed[0]!.y) > 2.1 || !free(p)) break;
            bed.unshift(p);
          }
          if (bed.length < 5) continue;
          const cost = rand() * 3 - bed.length - lip.y * 0.6;
          if (!best || cost < best.cost) best = { bed, fallen, cost };
          break;
        }
      }
  }
  if (best) return best;
  // A dry bypass curls back to the same road. Reject a site that would need
  // grading of its own or would hide a footpath under the barricade.
  for (const { line, minor, street } of op.roads) {
    if (street || minor) continue;
    const count = 19 + Math.floor(rand() * 16),
      reach = 10 + rand() * 13;
    for (let i = 13; i + count + 13 < line.length; i += 13)
      for (const side of [-1, 1]) {
        const bed: Station3[] = [];
        let cost = rand() * 4;
        for (let k = 0; k <= count; k++) {
          const p = ground(beside(line, i + k, side * (9.75 + reach * Math.sin((Math.PI * k) / count) ** 2)));
          const prev = bed.at(-1);
          if (p.y < 0.5 || line[i + k]!.bridge || !free(p)) break;
          if (prev) {
            const grade = Math.abs(p.y - prev.y) / Math.max(0.1, distance(p, prev));
            if (grade > 0.38) break;
            cost += grade;
          }
          bed.push(p);
        }
        if (bed.length === count + 1 && (!best || cost < best.cost)) best = { bed, cost };
      }
  }
  return best;
}

export function roadWorks(op: Region): Works {
  let plan = plans.get(op.roads);
  if (!plan) {
    const reserved = exclusions(op);
    const walls = banks(op, reserved);
    const old = abandoned(op, walls, reserved);
    plan = old ? { walls, old } : { walls };
    plans.set(op.roads, plan);
  }
  return plan;
}

type Mason = Pick<G, 'box' | 'quad' | 'tri' | 'rod'>;
function retain(g: Mason, panels: Panel[]) {
  for (let i = 1; i < panels.length; i++) {
    const a = panels[i - 1]!,
      b = panels[i]!;
    const x = (a.x + b.x) / 2,
      z = (a.z + b.z) / 2,
      length = distance(a, b);
    const angle = Math.atan2(a.z - b.z, b.x - a.x);
    const low = Math.min(a.y, b.y) - 0.75,
      high = (a.top + b.top) * 0.5;
    g.box(x, (high + low) / 2, z, length - 0.03, high - low, 1.42, i % 3 ? 0x686861 : 0x61625e, angle);
    g.box(x, high + 0.09, z, length - 0.015, 0.18, 1.65, 0x86857a, angle);
    // Drainage slots and anchor plates are set into the face on the low side.
    for (const side of [-1, 1]) {
      const dx = side * 0.723 * Math.sin(angle),
        dz = side * 0.723 * Math.cos(angle);
      g.box(x + dx, high - 0.55, z + dz, 0.58, 0.28, 0.052, 0x383935, angle);
      g.box(x + dx, high - 0.23, z + dz, length * 0.85, 0.048, 0.041, 0x45463e, angle);
    }
  }
}

function wreck(g: Mason, op: Region, lip: Station3, end: Station3) {
  const dx = end.x - lip.x,
    dz = end.z - lip.z,
    len = distance(lip, end);
  const yaw = Math.atan2(-dz, dx);
  const at = (t: number, out: number, h: number): Point => [
    lip.x + t * dx + (out * dz) / len,
    lip.y * (1 - t) - t * 0.52 + h,
    lip.z + t * dz - (out * dx) / len,
  ];
  g.box(lip.x, lip.y - 1.05, lip.z, 2, 3.2, 6.8, 0x5b5952, yaw);
  for (const side of [-1, 1]) {
    const out = side * 2.5;
    const reach = side > 0 ? 1 : 0.77;
    g.rod(at(0, out, 0.17), at(reach, out, 0.17), 0.34, 0x643c2e, 4);
    g.rod(at(0, out, 0.26), at(reach, out, 0.26), 0.23, 0x85513b, 4);
    g.quad(at(0, side * 2.9, 0.58), at(0, 0, 0.58), at(reach - 0.16, 0, 0.58), at(reach, side * 2.9, 0.58), 0x525052);
    g.quad(
      at(0, side * 2.9, 0.58),
      at(0, side * 2.9, 0.12),
      at(reach, side * 2.9, 0.12),
      at(reach, side * 2.9, 0.58),
      0x757063,
    );
    const post = at(1, out, 0);
    const bottom = op.height(post[0], post[2]) - 0.8,
      top = Math.max(0.85, bottom + 1.6);
    g.box(post[0], (bottom + top) / 2, post[2], 1.06, top - bottom, 1.34, 0x575653, yaw);
    g.rod(at(0, out, 0.32), at(0, out, 1.26), 0.12, 0x50473a, 4);
    g.rod(at(0, out, 1.26), at(reach * 0.62, out + 0.65 * side, 0.31), 0.1, 0x665347, 4);
  }
}

/** The rendering and the standing survey use the same concrete and steel. */
export function roadsideWorks(g: Mason, op: Region, paint = true) {
  if (paint) drawInterchange(g, op);
  const { walls, old } = roadWorks(op);
  for (const panels of walls) retain(g, panels);
  if (!old) return;
  const { bed, fallen } = old,
    lip = bed.at(-1)!;
  if (fallen) wreck(g, op, lip, fallen);
  const rand = random(op.seed ^ 0xe2c014);
  const at = (i: number, d: number): Point => {
    const p = bed[i]!,
      a = bed[i - 1] ?? p,
      b = bed[i + 1] ?? p;
    const shift = d / distance(a, b);
    return [p.x + shift * (b.z - a.z), p.y, p.z - shift * (b.x - a.x)];
  };
  const stop = fallen ? bed.length - 3 : Math.floor(bed.length / 2);
  const a = at(stop, -2.4),
    b = at(stop, 2.4);
  const post = (p: Point, rise: number): Point => {
    const y = op.height(p[0], p[2]);
    g.box(p[0], y + 0.18, p[2], 0.31, 2.4, 0.31, 0x554537);
    return [p[0], y + rise, p[2]];
  };
  g.rod(post(a, 1.1), post(b, 0.76), 0.175, 0x8c6354, 4);
  if (!paint) return;
  const damage = random(op.seed ^ 0x93a551);
  for (let i = 1; i < bed.length; i++) {
    const wide = 2.65 + rand() * 0.48;
    const half = 0.55 + rand() * 0.37;
    for (const sign of [-1, 1]) {
      const inner = sign * (rand() < 0.5 ? 0.16 : half),
        outer = sign * wide;
      if (rand() < 0.16) continue;
      groundMark(
        g,
        op.height,
        [at(i - 1, inner), at(i - 1, outer), at(i, outer), at(i, inner)],
        tone(rand() < 0.6 ? 0x54504a : 0x4a4945, op.province.land[0], 0.27),
      );
      // Leave fragments of an earlier repair on the intact slabs. Split
      // the last ones obliquely where the collapsed span pulled free.
      const along = (t: number, d: number): Point => {
        const p = at(i - 1, d * sign),
          q = at(i, d * sign);
        return [p[0] + (q[0] - p[0]) * t, 0, p[2] + (q[2] - p[2]) * t];
      };
      const broken = fallen && i >= stop;
      if (broken || damage() < 0.24) {
        const t = 0.36 + damage() * 0.27,
          centre = 1.6 + damage() * 0.35;
        const crack = (a: number, x: number, b: number, y: number) =>
          groundMark(g, op.height, [along(a, x), along(a + 0.03, x), along(b + 0.03, y), along(b, y)], 0x353033, 0.014);
        crack(t - 0.27, Math.abs(inner), t, centre);
        crack(t, centre, t - 0.09, wide);
        if (broken) crack(t, centre, t + 0.27, wide);
      } else if (damage() < 0.28) {
        groundMark(
          g,
          op.height,
          [along(0.07, 1.12), along(0.16, 2.47), along(0.8, 2.34), along(0.91, 1.26)],
          tone(0x74716a, op.province.land[0], 0.32),
          0.013,
        );
      }
    }
  }
}
