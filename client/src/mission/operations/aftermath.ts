// Evidence accumulates around existing works, convoys and withdrawal sites. The open
// ground remains empty. Only scraps below a step are scenery, never a solid barricade.
import type { FieldG, Point } from '../render/g.ts';
import type { Region, Landmark } from './regions.ts';
import { distance, random } from './land.ts';

type Scar = { x: number; z: number; seed: number; axis: boolean; road: boolean; size: number };
function positions(op: Region, site: Landmark) {
  const rnd = random(site.seed ^ 0x2ab873),
    list: Scar[] = [];
  const focus = site.kind === 'overrun' || site.kind === 'convoy' || site.kind === 'evac' || site.kind === 'wreck';
  if (!focus) return list;
  const axis = site.kind === 'overrun';
  const count = axis ? 10 : site.kind === 'evac' ? 5 : 8;
  const dx = site.x - site.access.x,
    dz = site.z - site.access.z,
    len = Math.max(1, distance(site, site.access));
  for (let i = 0; i < count; i++) {
    const road = site.kind === 'evac' || site.kind === 'convoy',
      along = road ? ((i + 0.6) / count) * 0.7 : 0.5 + rnd() * 0.4;
    const side = (rnd() < 0.5 ? -1 : 1) * (road ? 4.8 + rnd() * 3 : site.radius * (0.6 + rnd() * 0.8));
    const x = site.access.x + dx * along + (dz * side) / len,
      z = site.access.z + dz * along - (dx * side) / len;
    if (op.height(x, z) < 1 || op.roadDistance(x, z) < 9) continue;
    list.push({ x, z, axis, road, seed: site.seed + i * 97, size: 0.75 + rnd() * 2.4 });
  }
  return list;
}
function remnants(g: FieldG, op: Region, s: Scar) {
  const { x, z, seed, size, axis, road } = s,
    rnd = random(seed);
  const point = (x: number, z: number, dy = 0.037): Point => [x, op.height(x, z) + dy, z];
  if (!road) {
    const center = point(x, z);
    const rim: Point[] = [];
    for (let j = 0; j < 11; j++) {
      const a = (Math.PI * 2 * j) / 11,
        r = size * (0.5 + rnd() * 0.55);
      rim.push(point(x + r * Math.sin(a), z + r * 0.7 * Math.cos(a)));
    }
    for (let j = 0; j < rim.length; j++)
      g.tri(
        center,
        rim[j]!,
        rim[(j + 1) % rim.length]!,
        axis ? (j % 2 ? 0x4b3740 : 0x48373b) : j % 2 ? 0x423b37 : 0x47413b,
      );
  }
  for (let j = 0; j < 8; j++) {
    const a = rnd() * 6.283,
      r = rnd() * size,
      px = x + Math.sin(a) * r,
      pz = z + Math.cos(a) * r,
      y = op.height(px, pz);
    if (axis) {
      const h = 0.07 + 0.23 * rnd(),
        width = 0.05 + 0.06 * rnd();
      const tip: Point = [px + h * 0.34, y + h, pz - h * 0.44];
      g.tri([px - width, y, pz], [px, y, pz + width], tip, 0x885466);
      g.tri([px, y, pz + width], [px + width, y, pz], tip, 0x452c47);
      const section: Point = [px, y + 0.06, pz];
      g.rod(section, point(px + Math.cos(a) * 0.47, pz - Math.sin(a) * 0.47), 0.021, 0x613443, 4);
    } else if (road) {
      g.box(px, y + 0.05, pz, 0.09 + rnd() * 0.18, 0.1, 0.14 + rnd() * 0.19, j % 2 ? 0x554c3e : 0x363b37, a);
      if (j === 1) {
        g.box(px, y + 0.116, pz, 0.42, 0.22, 0.32, 0x595b4b, a);
        g.box(px, y + 0.218, pz, 0.32, 0.025, 0.105, 0xaab2a1, a);
      }
    } else {
      g.box(px, y + 0.024, pz, 0.035, 0.044, 0.12 + rnd() * 0.12, rnd() > 0.6 ? 0x977048 : 0x252724, a);
      if (j === 0) g.box(px, y + 0.047, pz, 0.63, 0.105, 0.28, 0x58514c, a, 0.12);
    }
  }
}
// A few incoming tenders, seen obliquely above the weather. Local space has a
// fixed heading. The formation crosses a district, never following the player.
function passage(g: FieldG, op: Region, t: number) {
  const turn = (op.seed % 317) * 0.1,
    dx = Math.cos(turn),
    dz = Math.sin(turn);
  const phase = (t + (op.seed % 113)) % 150;
  if (phase > 94) return;
  const scale = Math.min(1, phase / 5, (94 - phase) / 5);
  for (let k = 0; k < 3; k++) {
    const s = (phase - 47) * 29 - k * 89,
      side = (k % 2 ? 1 : -1) * (128 + k * 103);
    const x = s * dx + side * dz,
      z = s * dz - side * dx,
      y = op.high + 212 + 24 * k - 1.18 * phase;
    const span = (k === 0 ? 19 : 10) * scale;
    const at = (u: number, v: number, w = 0): Point => [
      x + span * (dx * u + dz * v),
      y + span * w,
      z + span * (dz * u - dx * v),
    ];
    for (const sign of [-1, 1]) {
      const nose = at(1, 0),
        tail = at(-0.67, 0, -0.13),
        wing = at(-0.8, sign * 0.58, 0.02);
      g.tri(nose, wing, tail, 0x232d32);
      g.tri(tail, wing, at(-0.94, 0, 0.15), 0x353d3c);
      g.tri(at(0.32, 0, 0.08), wing, nose, 0x4a514e);
      g.tri(at(-0.7, sign * 0.16), at(-0.7, sign * 0.29), at(-1.64, sign * 0.22, 0.06), 0xd59161);
    }
  }
}
export function aftermath(op: Region) {
  const scars = op.landmarks.flatMap((h) => positions(op, h));
  return (g: FieldG, t: number, revision: string, steady: boolean, grade: (x: number, z: number) => number) => {
    for (const s of scars) {
      if (distance(g.cam, s) > 125 || Math.abs(grade(s.x, s.z) - op.height(s.x, s.z)) > 0.04) continue;
      g.cache('remnants-' + s.seed, () => remnants(g, op, s), revision, 'visible');
      if (!s.axis || steady || distance(g.cam, s) > 40) continue;
      const growth = 0.5 + 0.5 * Math.cos(s.seed + t * 0.39);
      const x = s.x + Math.sin(s.seed) * growth * s.size,
        z = s.z + Math.cos(s.seed) * growth * s.size;
      g.glow(x, grade(x, z) + 0.14, z, 0.15, 0xb65569, 0.42 * growth);
    }
    if (!steady && typeof g.rod === 'function') passage(g, op, t);
  };
}
