import { horizon } from '../../client/src/mission/operations/horizon.ts';
import { streams } from '../../client/src/mission/operations/runoff.ts';
import { footing } from '../../client/src/mission/operations/footing.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import type { XZ } from '../../client/src/mission/operations/land.ts';
import { zones } from '../../client/src/mission/operations/districts.ts';
import { growth, worn } from '../../client/src/mission/operations/ecology.ts';
import { standingEye } from './eye.ts';

// The map and the walking views share the same vegetation grid, including after a change of orders.
const belts = new WeakMap<Region['heights'], ReturnType<typeof zones>>();
export function surveyCover(op: Region) {
  const mask = belts.get(op.heights) ?? zones(op);
  belts.set(op.heights, mask);
  return mask;
}
type Obstacle = XZ & { span: number; high: number };
type Stop = { at: XZ; to: XZ; pitch: number; score: number };
const buffer = new WeakMap<Region['heights'], { wear: ReturnType<typeof worn>; tiles: Map<number, Obstacle[]> }>();

// Trace a cone from the soldier's eye using the same seeded growth as the scene. Only survey the
// foreground of likely stops. Retain trees in the scene and choose another place to stand.
export function obstruction(op: Region, at: XZ, to: XZ, pitch: number) {
  const cache = buffer.get(op.heights) ?? { wear: worn(op), tiles: new Map<number, Obstacle[]>() };
  buffer.set(op.heights, cache);
  const d = Math.hypot(to.x - at.x, to.z - at.z);
  // Include the far bank. A wide billboard just beyond a stream can fill the view even
  // though its centre is a fraction of a metre farther than the point being inspected.
  const ahead = Math.min(64, d + 9),
    ux = (to.x - at.x) / d,
    uz = (to.z - at.z) / d;
  const endX = at.x + ux * ahead,
    endZ = at.z + uz * ahead;
  const y = op.height(at.x, at.z) + standingEye;
  const tile = (v: number) => Math.min(op.radius / 64 - 1, Math.max(0, Math.floor((v + op.radius) / 128)));
  const east = tile(Math.max(at.x, endX) + 20),
    south = tile(Math.max(at.z, endZ) + 20);
  let penalty = 0;
  for (let j = tile(Math.min(at.z, endZ) - 20); j <= south; j++)
    for (let i = tile(Math.min(at.x, endX) - 20); i <= east; i++) {
      const id = i + (j * op.radius) / 64;
      const group: Obstacle[] = cache.tiles.get(id) ?? [];
      if (!cache.tiles.has(id)) {
        growth(op, { mask: surveyCover(op), wear: cache.wear }, i * 32, j * 32, 32, {
          eye: true,
          raise(x, z, span, high) {
            group.push({ x, z, span, high });
          },
        });
        cache.tiles.set(id, group);
      }
      for (const p of group) {
        const dx = p.x - at.x,
          dz = p.z - at.z,
          run = dx * ux + dz * uz;
        if (run < -0.6 || run > ahead || p.high < y + pitch * run - 0.48) continue;
        const side = Math.abs(dx * uz - dz * ux);
        if (side < p.span + 0.45 + Math.min(6, Math.max(0, run) * 0.18)) penalty += 160 / (1 + Math.max(0, run) * 0.15);
      }
    }
  return penalty;
}

export function naturalView(op: Region, basin: boolean) {
  const steep = footing(op);
  const result: Stop[] = [];
  const consider = (x: number, z: number, to: XZ, level: number, score: number) => {
    const y = op.height(x, z);
    if (Math.max(Math.abs(x), Math.abs(z)) > op.radius - 15 || y <= 0.9 || steep(x, z) || op.roadDistance(x, z) < 9)
      return;
    const d = Math.hypot(x - to.x, z - to.z);
    if (d < 4) return;
    const pitch = (level - y - standingEye) / d;
    if (pitch < -0.65 || pitch > 0.53) return;
    score -= Math.abs(pitch + 0.05) * 39;
    if (result.length === 48 && score <= result[47]!.score) return;
    const ux = (to.x - x) / d,
      uz = (to.z - z) / d;
    for (let v = 2; v < d - 1; v += Math.max(1, v * 0.19)) {
      if (op.height(x + ux * v, z + uz * v) > y + 1.4 + pitch * v) return;
    }
    if (op.landmarks.some((h) => Math.hypot(h.x - x, h.z - z) < h.radius + 12)) return;
    result.push({ at: { x, z }, to, pitch: Math.atan(pitch), score });
    result.sort((a, b) => b.score - a.score);
    if (result.length > 48) result.pop();
  };
  if (basin) {
    const reaches = streams(op)
      .byTile.flat()
      .filter((s) => !s.pipe);
    const value = (r: (typeof reaches)[number]) =>
      Math.min(150, r.depth) +
      (!r.head ? 24 : 0) +
      (!r.tail ? 24 : 0) +
      Math.min(4, r.drop) * 16 +
      12 * Number(r.outlet);
    reaches.sort((a, b) => value(b) - value(a));
    for (const r of reaches.slice(0, 110)) {
      const level = op.height(r.x, r.z) + 0.35;
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6;
        const span = i % 2 ? 13 : 8;
        consider(r.x + span * Math.sin(angle), r.z + span * Math.cos(angle), r, level, value(r) - span * 0.4);
      }
    }
  } else {
    const to = horizon(op);
    // A gate can be invisible edge-on. Prefer a shoreline facing through the opening.
    if (to.width)
      for (let k = 0; k < 72; k++) {
        const angle = (k * Math.PI) / 36,
          dx = Math.cos(angle),
          dz = Math.sin(angle);
        const across = Math.abs(Math.sin(angle - to.angle));
        if (across < 0.74) continue;
        for (let span = 76; span <= 245; span += 6) {
          const x = to.x + dx * span,
            z = to.z + dz * span;
          if (op.height(x, z) < 1 || op.height(x - 16 * dx, z - 16 * dz) > 0) continue;
          consider(x, z, to, to.y * 0.41, 72 * across - Math.abs(span - 144) * 0.23);
        }
      }
    for (let i = -op.radius + 20; i < op.radius; i += 40)
      for (let j = -op.radius + 20; j < op.radius; j += 40) {
        const d = Math.hypot(to.x - i, to.z - j);
        const score = to.width ? -Math.abs(d - 166) * 0.24 : op.height(i, j) * 0.28 - d * 0.025;
        consider(i, j, to, to.y * (to.width ? 0.47 : 0.86), score);
      }
  }
  let best = -Infinity,
    choice: Stop | undefined;
  for (const option of result) {
    if (option.score <= best) break;
    const score = option.score - obstruction(op, option.at, option.to, Math.tan(option.pitch));
    if (score > best) {
      best = score;
      choice = option;
    }
  }
  return choice;
}
