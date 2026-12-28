// A strike remains registered at the contact supplied by the room. The final
// hit leaves teeth along the seal and chips on the floor, not chunks of hull.
import type { G, Point } from '../render/g.ts';
import { debrisAt } from '../scene/fragments.ts';
import { random } from './land.ts';
import type { ImpactArt } from './impactArt.ts';

const glints = ['#bbe2e9', '#77a6ba', '#dbfaff', '#6894a6', '#dcebf1'];
export function glassImpact(g: G, e: ImpactArt, hp: number, age: number, ground: (x: number, z: number) => number) {
  const c = Math.cos(e.yaw),
    s = Math.sin(e.yaw);
  const point = (u: number, y: number, v = 0.07): Point => [e.x + c * u + s * v, e.y + y, e.z - s * u + c * v];
  const [x, y, z] = e.hit ?? point(0, 0);
  const rng = random(e.seed * 0x3a9f);
  const clip = (d: number, span: number) => Math.max(-span / 2 + 0.02, Math.min(span / 2 - 0.02, d));
  const cx = clip((x - e.x) * c - (z - e.z) * s, e.w),
    cy = clip(y - e.y, e.h);
  const edge = (u: number, t: number) => point(clip(u, e.w), clip(t, e.h));
  if (hp > 0) {
    const origin = point(cx, cy);
    const spokes = 6 + (4 - hp) * 3;
    let previous: Point | undefined;
    for (let i = 0; i < spokes; i++) {
      const a = ((i + rng() * 0.63) * 2 * Math.PI) / spokes;
      const dx = Math.cos(a),
        dy = Math.sin(a),
        length = 0.12 + rng() * 0.26 * (4 - hp);
      const neck = edge(cx + dx * 0.096, cy + dy * 0.096);
      const fork = edge(cx + dx * length * 0.66 - dy * 0.047, cy + dy * length * 0.66 + dx * 0.047);
      const tip = edge(cx + dx * length, cy + dy * length);
      const col = glints[i % glints.length]!;
      if (previous && i % 3) g.rod(previous, neck, 0.006, col, 3);
      g.rod(origin, neck, 0.015, col, 3);
      g.rod(neck, fork, 0.008, col, 3);
      g.rod(fork, tip, 0.005, col, 3);
      if (i % 2)
        g.rod(fork, edge(cx + dx * length - dy * length * 0.27, cy + dy * length + dx * length * 0.27), 0.004, col, 3);
      previous = neck;
    }
  } else {
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 18; i++) {
        const u = e.w * (i / 18 - 0.5),
          v = (e.h / 2) * sign;
        g.tri(
          point(u, v),
          point(u + e.w / 18, v),
          point(u + 0.12, v - sign * (0.08 + 0.4 * rng() ** 3), 0.07 + 0.04 * rng()),
          glints[i % 5]!,
        );
      }
    }
  }
  for (let i = 0; i < (hp ? 7 : 42); i++) {
    const u = hp ? cx : (rng() - 0.5) * e.w;
    const t = hp ? cy : (rng() - 0.5) * e.h;
    const pos = point(u, t);
    const { height, travel } = debrisAt(Math.max(0.01, pos[1] - ground(pos[0], pos[2])), rng() * 1.8, age);
    const [px, , pz] = point(u + travel * (rng() - 0.5) * 2, 0, 0.12 + travel * (0.51 + rng() * 2.2));
    const r = (0.026 + rng() * 0.063) * (hp ? 0.49 : 1),
      spin = rng() * 6 + travel * 11;
    const py = ground(px, pz) + 0.012 + height;
    const dx = Math.cos(spin) * r,
      dz = Math.sin(spin) * r;
    g.tri(
      [px - dx, py, pz - dz],
      [px + dx, py, pz + dz],
      [px + dz, py + 0.002 + Math.min(height, r) * 0.77, pz - dx],
      glints[i % 5]!,
    );
  }
}
