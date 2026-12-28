// A stand inherits the exposure of its bedrock. The small pieces around it belong to
// the drawing tile, never to the seed stream for the trees or to the flight survey.
import { plant, scree } from '../field/understory.ts';
import type { FieldG, Point } from '../render/g.ts';
import { disturbed } from './clearance.ts';
import type { Planting } from './ecology.ts';
import { hash } from './facades.ts';
import type { Cut } from './fieldDamage.ts';
import { windAt } from './front.ts';
import { gridOf, step } from './land.ts';
import type { Operation } from './layout.ts';

type Pen = Pick<FieldG, 'tri' | 'rod' | 'sprite'>;
type Paint = Pick<Planting, 'mask' | 'wear' | 'cleared'>;

// A broken trunk tapers to an exposed heart. The dark underside and the two chipped
// ends close the shell even when the player is below the tree on a hillside.
function log(g: Pen, foot: Point, head: Point, r: number, bark: number, core: number, seed: number) {
  const u = head[0] - foot[0],
    v = head[2] - foot[2],
    length = Math.hypot(u, v);
  const ring = (p: Point, radius: number, i: number): Point => {
    const angle = i * Math.PI * 0.4 + 0.1;
    const along = 0.18 * (hash(seed, i, 9) - 0.5),
      across = Math.cos(angle) * radius;
    return [
      p[0] + (along * u - across * v) / length,
      p[1] + Math.sin(angle) * radius,
      p[2] + (along * v + across * u) / length,
    ];
  };
  let a = ring(foot, r, 4),
    b = ring(head, r * 0.68, 4);
  for (let i = 0; i < 5; i++) {
    const c = ring(foot, r, i),
      d = ring(head, r * 0.68, i);
    g.tri(a, c, b, bark);
    g.tri(c, d, b, bark);
    g.tri(a, foot, c, core);
    g.tri(b, d, head, core);
    a = c;
    b = d;
  }
  const fork: Point = [foot[0] + u * 0.43, foot[1] * 0.57 + head[1] * 0.43, foot[2] + v * 0.43];
  g.rod(fork, [fork[0] - (0.22 * v) / length, fork[1] + r * 1.83, fork[2] + (0.22 * u) / length], r * 0.28, bark, 4);
}

export function forestFloor(
  op: Operation,
  paint: Paint,
  g: Pen,
  cuts: readonly Cut[] | undefined,
  a: number,
  b: number,
  size: number,
  distant: boolean,
) {
  const { extent, count } = gridOf(op),
    { height, province } = op;
  const grain = op.detail?.grain;
  if (!grain) return;
  const left = a * step - extent,
    top = b * step - extent,
    span = size * step;
  const wind = windAt(op.seed);
  const wet = province.terrain === 'ocean' || province.terrain === 'spore';
  const bark = wet ? 0x493a32 : 0x574c44,
    core = wet ? 0xb2906a : 0xa68d71;
  const tile = op.seed + 301 * a + 7393 * b;
  // Keep each entire piece inside the bounds whose damage and clearance stamps invalidate it.
  const open = (x: number, z: number) => {
    if (x < left + 0.8 || z < top + 0.8 || x > left + span - 0.8 || z > top + span - 0.8) return false;
    const k = Math.round((x + extent) / step) + Math.round((z + extent) / step) * count;
    return (
      !!grain[k] &&
      !paint.wear[k] &&
      paint.mask[k] !== 4 &&
      paint.mask[k] !== 6 &&
      op.roadDistance(x, z) > 11 &&
      height(x, z) > 0.5 &&
      !paint.cleared?.(x, z) &&
      !disturbed(cuts, x, z) &&
      !op.sites.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 31 ** 2)
    );
  };
  function rooted(x: number, z: number, u: number, v: number) {
    const steps = Math.ceil(Math.hypot(u - x, v - z) / 0.35),
      foot = height(x, z),
      head = height(u, v);
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        px = x + (u - x) * t,
        pz = z + (v - z) * t;
      if (!open(px, pz) || Math.abs(height(px, pz) - (foot + (head - foot) * t)) > 0.14) return false;
    }
    return true;
  }
  function slope(x: number, z: number) {
    return [height(x + 0.5, z) - height(x - 0.5, z), height(x, z + 0.5) - height(x, z - 0.5)] as const;
  }
  // Seedlings are addressed independently: clearing the parent should leave the rest
  // of its colony standing. They use the same herbarium species as the mature stand.
  function stand(k: number, x: number, z: number, h: number, type: number, age: number) {
    const seed = tile ^ Math.imul(k, 19997),
      roll = hash(seed, 46);
    if (!distant && age < 0.58 && roll < 0.48) {
      const young = age < 0.29 ? 3 : 1;
      for (let i = 0; i < young; i++) {
        const angle = hash(seed, 47, i) * 6.28,
          radius = 1.2 + hash(seed, 48, i) * 2.8;
        const u = x + Math.cos(angle) * radius,
          v = z + Math.sin(angle) * radius;
        if (!open(u, v)) continue;
        const [dx, dz] = slope(u, v);
        if (dx * dx + dz * dz > 0.38) continue;
        plant(g, type, u, height(u, v), v, 0.62 + 1.5 * age + 0.57 * hash(seed, 49, i), 0xe8ebca, dx, dz);
      }
    }
    if (type === 8 || h < 5 || age < 0.55 || roll > 0.34 || !open(x, z)) return;
    const [dx, dz] = slope(x, z);
    const down = Math.atan2(wind.z - 2 * dz, wind.x - 2 * dx) + 1.6 * (hash(seed, 50) - 0.5);
    if (age > 0.78 && roll < 0.18) {
      const c = Math.cos(down),
        s = Math.sin(down),
        run = Math.min(4.4, h * 0.56) * (0.65 + 0.35 * hash(seed, 51));
      const u = x - 1.3 * s,
        v = z + 1.3 * c,
        p = u + run * c,
        q = v + run * s;
      if (rooted(u, v, p, q)) {
        const r = 0.12 + 0.085 * hash(seed, 52);
        log(g, [u, height(u, v) + 0.66 * r, v], [p, height(p, q) + 0.46 * r, q], r, bark, core, seed);
      }
    }
    // The exposed ridge of each root vanishes under the soil. Its end follows actual
    // ground height, even when a buttress runs across a bank.
    for (let j = 0; j < 3; j++) {
      const angle = down + j * 2.09 + hash(seed, 54, j) * 0.67,
        c = Math.cos(angle),
        s = Math.sin(angle);
      const reach = 0.71 + hash(seed, 55, j) * 1.34,
        u = x + c * reach,
        v = z + s * reach;
      if (!rooted(x, z, u, v)) continue;
      const y = height(x, z),
        root: Point = [x, y + 0.29, z],
        tip: Point = [u, height(u, v) - 0.08, v];
      const knee: Point = [
        x + 0.32 * (u - x),
        height(x + 0.32 * (u - x), z + 0.32 * (v - z)) + 0.1,
        z + 0.32 * (v - z),
      ];
      const l: Point = [x - 0.14 * s, y - 0.11, z + 0.14 * c],
        r: Point = [x + 0.14 * s, y - 0.11, z - 0.14 * c];
      g.tri(root, l, knee, bark);
      g.tri(root, knee, r, bark);
      g.tri(l, tip, knee, bark);
      g.tri(knee, tip, r, bark);
    }
  }
  function talus(k: number, x: number, z: number, age: number) {
    const seed = tile ^ Math.imul(k, 31751);
    if (distant || hash(seed, 63) > 0.14 + 0.28 * age) return;
    const [dx, dz] = slope(x, z),
      grade = Math.hypot(dx, dz);
    if (grade < 0.38 || grade > 1.16) return;
    // Large fragments near the fracture, a thinner widening fan downhill.
    for (let j = 0; j < 5; j++) {
      const out = 0.75 * j,
        across = (hash(seed, 64, j) - 0.5) * (0.78 + out * 0.57);
      const u = x - (dx * out + dz * across) / grade,
        v = z - (dz * out - dx * across) / grade;
      if (!open(u, v) || height(u, v) > height(x, z) + 0.2) continue;
      const [sx, sz] = slope(u, v);
      const w = (0.45 + 0.46 * hash(seed, 65, j)) * (1 - j * 0.14);
      scree(g, u, height(u, v), v, w, province.land[hash(seed, 66, j) < 0.64 ? 3 : 4], seed + j, sx, sz);
    }
  }
  return { stand, talus };
}
