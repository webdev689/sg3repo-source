// The ship's original bay fittings are authored in local coordinates. Transform the
// vertices once at batch construction. Collision and live actors stay in ship space.
import type { G, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { exit, nave, passage, rear } from './batches.ts';
import { bulkheads } from './bulkhead.ts';
import { tornRoof } from './tornRoof.ts';
import { turbine } from './turbine.ts';
import { ducts } from './ducts.ts';
import { hangar } from './hangar.ts';
import { beams, electric, lamps } from './layout.ts';
import { spark } from './motion.ts';
import { cold, warm } from './kit.ts';
import { ventDust } from './ventDust.ts';

export function room(g: G, shift: number): G {
  const translate = ([x, y, z]: Point): Point => [x, y, z + shift];
  return {
    cam: { ...g.cam, z: g.cam.z - shift },
    begin: (cam, out) => g.begin(cam, out),
    end: () => g.end(),
    cache: (key, draw, revision) => g.cache('bay/' + shift + '/' + key, draw, revision),
    project: (x, y, z) => g.project(x, y, z + shift),
    light: (x, y, z, ...args) => g.light(x, y, z + shift, ...args),
    dirty: (canvas) => g.dirty(canvas),
    model: (mesh, x, y, z, origin, tint) => g.model(mesh, x, y, z, translate(origin), tint),
    tri: (p, q, r, c) => g.tri(translate(p), translate(q), translate(r), c),
    quad: (p, q, r, s, c) => g.quad(translate(p), translate(q), translate(r), translate(s), c),
    box: (x, y, z, ...args) => g.box(x, y, z + shift, ...args),
    rod: (p, q, ...args) => g.rod(translate(p), translate(q), ...args),
    tile: (canvas, p, q, r, s, uv) => g.tile(canvas, translate(p), translate(q), translate(r), translate(s), uv),
    sprite: (canvas, x, y, z, ...args) => g.sprite(canvas, x, y, z + shift, ...args),
    casts: g.casts ?? false,
    cast: (canvas, x, y, z, ...args) => g.cast(canvas, x, y, z + shift, ...args),
    contact: (x, y, z, ...args) => g.contact(x, y, z + shift, ...args),
    glow: (x, y, z, ...args) => g.glow(x, y, z + shift, ...args),
  };
}

function live(g: G, t: number, low: number, high: number, steady: boolean) {
  for (const [i, e] of electric.entries())
    if (e[2] >= low && e[2] < high && Math.abs(g.cam.z - e[2]) < 21) spark(g, e, t, i);
  for (const [side, z] of lamps) {
    if (z < low || z >= high) continue;
    g.glow(side * 2.01, 2.911, z, 1.28, warm, steady ? 0.23 : 0.26 + 0.054 * Math.sin(t * 5.2 + z));
    g.glow(side * 2.013, 2.93, z, 0.274, '#fffbdc', 0.49);
  }
}

export function ship(
  g: G,
  t: number,
  walls: Run['walls'],
  steady: boolean,
  ramps: Run['ramps'],
  furthestZ = 430,
  bridge = 0,
  lockers = false,
) {
  g.cam.drill = false;
  const camera = g.cam.z;
  ducts(g, t, steady, furthestZ);
  turbine(g, t, bridge, steady);
  tornRoof(g, t, steady);
  if (camera > 393) {
    const start = room(g, 430);
    start.cache('wake', () => {
      rear(start);
      passage(start, -4, 6);
    });
    ventDust(start, beams[0]!, t, steady);
    for (const side of [-1, 1]) start.glow(side * 2.13, 2.79, 5.27, 1.24, warm, 0.18);
  }
  if (camera < 337 && camera > 249) {
    const intake = room(g, 300);
    intake.cache('intake', () => passage(intake, -16, 2, lockers), lockers ? 'lockers' : 'gallery');
    live(intake, t, -16, 2, steady);
  }
  for (const archive of [false, true]) {
    const shift = archive ? 110 : 220;
    const low = archive ? -48 : -31,
      high = archive ? -33 : -16;
    if (camera > high + shift + 32 || camera < low + shift - 32) continue;
    const bay = room(g, shift);
    const localRamps = ramps
      .filter((r) => r.z0 >= low + shift && r.z1 <= high + shift)
      .map((r) => ({ ...r, z0: r.z0 - shift, z1: r.z1 - shift }));
    const localWalls = walls
      .filter((v) => !v.turbine && v.z > low + shift && v.z < high + shift)
      .map((v) => ({ ...v, z: v.z - shift }));
    const revision = localRamps.length ? 'inclined' : 'flat';
    bay.cache('hangar', () => hangar(bay, low, high, archive, localRamps), revision);
    bulkheads(bay, t, localWalls, steady, localRamps, revision);
    live(bay, t, low, high, steady);
    ventDust(bay, beams[archive ? 3 : 2]!, t, steady);
    for (const side of [-1, 1]) bay.glow(side * 3.28, 3.18, archive ? -41 : -21, 0.78, cold, 0.25);
  }
  if (camera < -15) {
    g.cache('dr-collar', () => passage(g, -52, -48));
    g.cache('dr-nave', () => nave(g));
    if (camera < -44) g.cache('dr-airlock', () => exit(g));
    live(g, t, -80, -48, steady);
    for (const vent of beams) if (vent[1] < -48) ventDust(g, vent, t, steady);
    for (const side of [-1, 1]) {
      g.glow(side * 3.28, 3.18, -51.54, 0.78, cold, 0.25);
      for (const [x, y, z] of [
        [7.19, 4.7, -62],
        [8, 4.8, -71.5],
        [7.19, 4.6, -76.8],
      ] as const)
        g.glow(side * x, y, z, 2.65, '#f7bd8c', 0.27 + 0.025 * Math.sin(t * 3 + z));
      if (camera < -65) g.glow(side * 2.1, 1.5, -84.2, 1.57, warm, 0.23);
    }
  }
}
