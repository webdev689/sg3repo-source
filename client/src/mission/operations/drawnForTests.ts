// One building's drawing measured, for the tests that hold what a player sees to what stops a body and a round.
import { withFieldSeed } from '../field/kit.ts';
import type { G, Point } from '../render/g.ts';
import { FLOATS } from '../render/geometry.ts';
import { around, type Block } from './blocks.ts';
import { firm, lotOf, standsAt, type Solid, type Stage } from './breakable.ts';
import { drawLot } from './cityLandmarks.ts';
import type { Building } from './cityPlan.ts';
import { colony } from './colony.ts';
import type { Level } from './facades.ts';
import { drawTown } from './hamlets.ts';
import type { XZ } from './land.ts';
import { capture } from './meshForTests.ts';
import type { Terrain } from './provinces.ts';
import type { Inside } from './roomArt.ts';
import { insetKit, siteKit } from './siteKit.ts';
import type { Lot } from './townPlan.ts';

type Paint = (g: G) => void;
/** A site of this seed is not mirrored, so a thing is drawn where the lot's own plan has it. */
const plain = (g: G) => siteKit(g, 0, 0, 0, 0, 4);

/** A city building as its block shows it at a level of detail, with as much of its rooms as `inside` says. */
export const cityLot =
  (b: Building, level: Level, inside: Inside, stage: Stage = 0, terrain: Terrain = 'storm'): Paint =>
  (g) =>
    withFieldSeed(7, () => drawLot(colony(insetKit(plain(g), 0, 0, 0, b.seed), terrain), b, level, stage, inside));
/** A lot of a town, from afar or from near by. */
export const townLot =
  (lot: Lot, far: boolean, inside: Inside, stage: Stage = 0, terrain: Terrain = 'storm'): Paint =>
  (g) =>
    withFieldSeed(7, () =>
      drawTown(colony(plain(g), terrain), { lots: [lot], lanes: [], radius: 20 }, false, far, () => stage, inside),
    );

/** All that is solid of a town's lot that nothing has struck yet. */
export const whole = (lot: Lot): Solid[] =>
  lotOf(lot)?.pieces.flatMap(([part, stages]) => (standsAt(stages, 0) ? [part] : [])) ?? firm(lot);

/** The first triangle on the way from one point to another and on: how far off it is, and its colour. */
export function sight(mesh: readonly number[], from: Point, to: Point): { far: number; col: string } {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]),
    [ox, oy, oz] = from,
    [x, y, z] = [(to[0] - ox) / long, (to[1] - oy) / long, (to[2] - oz) / long];
  let far = Infinity,
    first = 0;
  for (let a = 0, b = FLOATS, c = 2 * FLOATS; a < mesh.length; a += 3 * FLOATS, b += 3 * FLOATS, c += 3 * FLOATS) {
    const ax = mesh[a]!,
      ay = mesh[a + 1]!,
      az = mesh[a + 2]!;
    const px = mesh[b]! - ax,
      py = mesh[b + 1]! - ay,
      pz = mesh[b + 2]! - az;
    const qx = mesh[c]! - ax,
      qy = mesh[c + 1]! - ay,
      qz = mesh[c + 2]! - az;
    const hx = y * qz - z * qy,
      hy = z * qx - x * qz,
      hz = x * qy - y * qx,
      size = px * hx + py * hy + pz * hz;
    if (Math.abs(size) < 1e-12) continue;
    const sx = ox - ax,
      sy = oy - ay,
      sz = oz - az,
      u = (sx * hx + sy * hy + sz * hz) / size;
    if (u < 0 || u > 1) continue;
    const nx = sy * pz - sz * py,
      ny = sz * px - sx * pz,
      nz = sx * py - sy * px,
      v = (x * nx + y * ny + z * nz) / size;
    if (v < 0 || u + v > 1) continue;
    const t = (qx * nx + qy * ny + qz * nz) / size;
    if (t > 1e-4 && t < far) [far, first] = [t, a];
  }
  const col = [3, 4, 5].map((k) => Math.round(mesh[first + k]! * 255)).join();
  return { far, col: far < Infinity ? col : 'nothing' };
}

/** How far the same way a round goes before something solid stops it. */
export function shot(solids: readonly Solid[], from: Point, to: Point): number {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]),
    way = to.map((v, k) => (v - from[k]!) / long || 1e-12) as unknown as Point;
  let far = Infinity;
  for (const part of solids) {
    const [x, z, w, d, low, high] = part,
      { stair = 0 } = part;
    let [at, end] = [0, Infinity];
    for (const [k, a, b] of [
      [0, x - w / 2, x + w / 2],
      [1, low, high],
      [2, z - d / 2, z + d / 2],
    ] as const) {
      const [p, q] = [(a - from[k]) / way[k], (b - from[k]) / way[k]];
      [at, end] = [Math.max(at, Math.min(p, q)), Math.min(end, Math.max(p, q))];
    }
    // A flight is a slope, and a round goes on over its lower steps.
    const over = () =>
      from[1] + way[1] * at > low + (high - low) * (0.5 + ((from[2] + way[2] * at - z) * Math.sign(stair)) / d);
    if (stair) while (at < end && over()) at += 0.02;
    if (at < end) far = Math.min(far, at);
  }
  return far;
}

/** Each thing a painter lays, as its own triangles. */
function pieces(paint: Paint): number[][] {
  const all: number[][] = [];
  const each =
    (name: 'box' | 'quad' | 'tri' | 'rod') =>
    (...args: unknown[]) => {
      const mesh = capture((g) => (g[name] as (...args: unknown[]) => void)(...args));
      if (mesh.length) all.push(mesh);
    };
  paint({ box: each('box'), quad: each('quad'), tri: each('tri'), rod: each('rod') } as unknown as G);
  return all;
}
const sizes = (b: Block) => [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
const corners = (mesh: readonly number[]) =>
  Array.from({ length: mesh.length / FLOATS }, (_, i) => mesh.slice(i * FLOATS, i * FLOATS + 3) as unknown as Point);

/** The things that neither stand on the ground nor touch, within a hand's breadth, anything that does. A crumb is not
 *  counted. */
export function hanging(paint: Paint): string[] {
  const near = 0.09,
    wide = 3,
    all = pieces(paint).map((mesh) => around(corners(mesh))),
    cells = new Map<string, Set<number>>();
  const about = (b: Block) => {
    const keys: string[] = [],
      from = (k: number) => Math.floor((b[k]! - near) / wide),
      to = (k: number) => Math.floor((b[k + 3]! + near) / wide);
    for (let x = from(0); x <= to(0); x++)
      for (let y = from(1); y <= to(1); y++) for (let z = from(2); z <= to(2); z++) keys.push([x, y, z].join());
    return keys;
  };
  for (const [i, b] of all.entries()) for (const key of about(b)) cells.set(key, (cells.get(key) ?? new Set()).add(i));
  const touch = (a: Block, b: Block) => [0, 1, 2].every((k) => a[k]! - near < b[k + 3]! && b[k]! - near < a[k + 3]!);
  const stands = all.flatMap((b, i) => (b[1] <= 0.12 ? [i] : []));
  for (const i of stands) for (const key of about(all[i]!)) cells.get(key)!.delete(i);
  // A list that is still being walked goes on to what is put at its end.
  for (const i of stands)
    for (const key of about(all[i]!))
      for (const j of cells.get(key)!)
        if (touch(all[i]!, all[j]!)) {
          stands.push(j);
          for (const other of about(all[j]!)) cells.get(other)!.delete(j);
        }
  const held = new Set(stands);
  return all.flatMap((b, i) =>
    held.has(i) || Math.max(...sizes(b)) < 0.75
      ? []
      : [[0, 1, 2].map((k) => `${b[k]!.toFixed(1)} to ${b[k + 3]!.toFixed(1)}`).join(', ')],
  );
}

type Bare = XZ & { by: number };
const cm = (v: number) => Math.round(v * 100) / 100;
/** What is drawn at the height `y` over `within` metres from the nearest thing that is solid there: how far off each
 *  such place is. A post or a rail under 45 cm thick is not counted. */
export function bare(paint: Paint, y: number, solids: readonly Solid[], within: number): Bare[] {
  const there = solids.filter(([, , , , low, high]) => low < y + 0.3 && high > y - 0.3),
    found: Bare[] = [];
  for (const mesh of pieces(paint)) {
    const all = corners(mesh);
    if (sizes(around(all)).sort((a, b) => a - b)[1]! < 0.45) continue;
    // Where the level cuts the thing: a line over each triangle that it meets.
    const cut = Array.from({ length: all.length / 3 }, (_, i) =>
      [0, 1, 2].flatMap((k): Point[] => {
        const [p, q] = [all[i * 3 + k]!, all[i * 3 + ((k + 1) % 3)]!],
          t = (y - p[1]) / (q[1] - p[1]);
        return t > 0 && t < 1 ? [[p[0] + (q[0] - p[0]) * t, y, p[2] + (q[2] - p[2]) * t]] : [];
      }),
    ).filter((line) => line.length === 2);
    if (!cut.length || Math.max(...sizes(around(cut.flat()))) < 0.45) continue;
    for (const [a, b] of cut) {
      const parts = Math.ceil(Math.hypot(b![0] - a![0], b![2] - a![2]) / 0.25) || 1;
      for (let k = 0; k <= parts; k++) {
        const [x, z] = [a![0] + ((b![0] - a![0]) * k) / parts, a![2] + ((b![2] - a![2]) * k) / parts];
        const gaps = there.map(([u, v, w, d]) =>
          Math.hypot(Math.max(0, Math.abs(x - u) - w / 2), Math.max(0, Math.abs(z - v) - d / 2)),
        );
        const by = Math.min(...gaps);
        if (by > within) found.push({ x: cm(x), z: cm(z), by: cm(by) });
      }
    }
  }
  return found.sort((a, b) => b.by - a.by);
}

/** The solids that nothing shows, looked at from half a metre off at three heights and in two places on each side that
 *  lies open. A frame, as the legs under a cooling tower, fills only part of what it closes. */
export function unseen(mesh: readonly number[], solids: readonly Solid[]): Solid[] {
  return solids.filter((part) => {
    const [x, z, w, d, low, high] = part;
    const open = (px: number, y: number, pz: number) =>
      !solids.some(
        ([u, v, wide, deep, foot, top], i) =>
          solids[i] !== part && Math.abs(px - u) < wide / 2 && Math.abs(pz - v) < deep / 2 && y > foot && y < top,
      );
    const looks: boolean[] = [];
    for (const share of [0.15, 0.5, 0.85])
      for (const aside of [-0.2, 0.2])
        for (const s of [1, -1]) {
          const y = low + (high - low) * share,
            [px, pz] = [x + s * (w / 2 + 0.5), z + s * (d / 2 + 0.5)],
            [u, v] = [x + aside * w, z + aside * d];
          if (open(px, y, v)) looks.push(sight(mesh, [px, y, v], [x, y, v]).far < w + 0.75);
          if (open(u, y, pz)) looks.push(sight(mesh, [u, y, pz], [u, y, z]).far < d + 0.75);
        }
    return looks.filter((met) => met).length < looks.length / 4;
  });
}
