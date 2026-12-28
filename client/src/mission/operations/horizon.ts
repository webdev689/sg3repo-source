// A double abutment of hard rock remains above a drowned coast. Find a deep, road-free shelf near dry land
// so neither the piers nor offshore teeth sit in a lane, a harbour, a settlement or somebody's landing.
import type { G, Point } from '../render/g.ts';
import { histories } from './geology.ts';
import { tone } from './ecology.ts';
import { random, type XZ } from './land.ts';
import type { Region } from './regions.ts';

type Formation = XZ & { width: number; angle: number; y: number };
const memory = new WeakMap<Region, Formation>();
export function horizon(op: Region): Formation {
  const known = memory.get(op);
  if (known) return known;
  const { span, strike } = histories[op.province.id]!;
  const angle = ((strike + 65 + (span % 31)) * Math.PI) / 180;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const reach = op.radius / Math.max(Math.abs(c), Math.abs(s)) + 420;
  let site: Formation = { x: c * reach, z: s * reach, width: 0, angle, y: -Infinity };
  for (let i = -7; i <= 7; i++)
    for (let j = -6; j <= 6; j++) {
      const x = c * (reach + i * 32) - j * 48 * s,
        z = s * (reach + i * 32) + j * 48 * c;
      const y = op.height(x, z);
      if (y > site.y) site = { x, z, y, width: 0, angle };
    }
  if (op.province.terrain === 'ocean') {
    const r = random(op.seed ^ 0xa836cc9);
    let score = -Infinity;
    for (let k = 0; k < 1400; k++) {
      const x = (r() * 2 - 1) * (op.radius - 92),
        z = (r() * 2 - 1) * (op.radius - 92);
      if (op.height(x, z) > -2.5 || op.roadDistance(x, z) < 100) continue;
      const a = r() * Math.PI * 2,
        dx = Math.cos(a),
        dz = Math.sin(a);
      const bank = op.height(x - dz * 147, z + dx * 147);
      if (bank < 1.4 || bank > 61) continue;
      if (op.landmarks.some((h) => Math.hypot(h.x - x, h.z - z) < h.radius + 90)) continue;
      if ([-65, -39, -20, 20, 39, 65].some((m) => op.height(x + dx * m, z + dz * m) > -1.2)) continue;
      const grade = bank * 0.4 - Math.abs(12 + op.height(x, z)) - 0.02 * Math.hypot(x, z);
      if (grade > score) {
        score = grade;
        site = { x, z, y: 42 + (span % 21), width: 49 + (span % 17), angle: a };
      }
    }
  }
  memory.set(op, site);
  return site;
}

export function seaGate(g: Pick<G, 'tri' | 'quad'>, op: Region) {
  if (op.province.terrain !== 'ocean') return;
  const { x, z, y, width, angle } = horizon(op);
  if (!width) return;
  const r = random(op.seed ^ 0xabcd123),
    c = Math.cos(angle),
    s = Math.sin(angle);
  const point = (u: number, v: number, h: number): Point => [x + c * u - s * v, h, z + s * u + c * v];
  const [, , , stone, cap] = op.province.land;
  // Fractures run up the two walls. The outer lip of each resistant bed projects over a softer
  // course. Keep the layers close to level until the arch cuts through them, then pinch them out.
  const beds = [-0.2, 0.017, 0.066, 0.16, 0.18, 0.32, 0.38, 0.405, 0.52, 0.63, 0.665, 0.77, 0.84, 0.87, 0.96, 1];
  const shelf = [1.25, 0.94, 0.92, 1.07, 1.14, 1, 0.94, 1.04, 0.97, 0.87, 1.03, 0.91, 0.88, 0.92, 0.7, 0.49];
  const shade = [0.52, 0.61, 0.78, 0.65, 0.95, 0.87, 0.66, 1, 0.93, 0.71, 1, 0.9, 0.74, 1.04, 1.09];
  let previous: Point[][] = [];
  const sections = 36,
    roof = beds.length - 1;
  for (let i = 0; i <= sections; i++) {
    const t = (2 * i) / sections - 1,
      f = Math.abs(t),
      u = width * t,
      throat = Math.abs(t + 0.065) / 0.525;
    const bottom =
      throat >= 1 ? -12 : y * (0.59 * Math.sqrt(1 - throat ** 2) + 0.07 * t + 0.051 * Math.sin(14 * t)) - 2.7 * r();
    const top = Math.max(
      bottom + 6,
      y * (0.94 - 0.56 * f ** 2 + 0.16 * Math.sin(t * 4.5) + 0.045 * Math.sin(16 * t) + r() * 0.075),
    );
    const d = (8 + r() * 4 + 5 * f) * (1 - 0.57 * f ** 8),
      v = 3 * Math.sin(t * 4.3) + r() * 2;
    const wall = [-1, 1].map((side) => {
      const joint = r() * 2.6 - 1.3;
      return beds.map((level, j) => {
        const ripple = (Math.sin(6 * t + j * 0.44) + t * 1.2) * (j < 3 ? 0.16 : 1.06);
        const target = j === 0 ? bottom : j === roof ? top : Math.min(top, Math.max(bottom, level * y + ripple));
        const h = target * 0.79 + (bottom + ((top - bottom) * j) / roof) * 0.21;
        const lip = d * shelf[j]! + joint + 0.94 * Math.sin(17 * t - j * 0.5) + r() * 0.7;
        return point(u + 0.49 * Math.sin(j + 5 * t) - t * Math.max(0, level) * 3.6, v + side * lip, h);
      });
    });
    const face = (a: Point[], b: Point[], end: boolean) => {
      const grain = r() * 0.14;
      for (let j = 0; j < roof; j++) {
        const col = tone(stone, cap, 0.09 + grain + r() * 0.14, shade[j]! * (end ? 0.83 : 0.94 + r() * 0.1));
        g.quad(a[j]!, b[j]!, b[j + 1]!, a[j + 1]!, col);
      }
    };
    const [back, front] = [wall[0]!, wall[1]!];
    if (i) {
      const [a, b] = [previous[0]!, previous[1]!];
      face(a, back, false);
      face(front, b, false);
      g.quad(a[roof]!, back[roof]!, front[roof]!, b[roof]!, tone(stone, cap, 0.65, 1.04));
      g.quad(b[0]!, front[0]!, back[0]!, a[0]!, tone(stone, cap, 0.16, 0.56 + r() * 0.14));
    }
    if (!i) face(back, front, true);
    if (i === sections) face(front, back, true);
    previous = wall;
  }

  // Detached chalk stacks narrow at the tide line. Shattered blocks are heaped against the piers,
  // leaving a clear stretch of open water between the two feet of the arch.
  const stack = (u: number, v: number, w: number, h: number) => {
    const turn = r() * 6.28,
      tilt = w * (r() - 0.6);
    const ring = (level: number, radius: number) =>
      Array.from({ length: 6 }, (_, j) => {
        const a = turn + (j * Math.PI) / 3;
        const span = radius * w * (0.76 + 0.32 * r());
        return point(
          u + Math.cos(a) * span + level * tilt,
          v + Math.sin(a) * span * 0.82,
          h * level + (r() - 0.5) * Math.min(2.6, h * 0.36),
        );
      });
    let lower = ring(-0.68, 1.3);
    for (const [level, radius, light] of [
      [0.09, 0.87, 0.55],
      [0.28, 1.04, 0.84],
      [0.71, 0.79, 0.96],
      [0.94, 0.49, 1.05],
    ] as const) {
      const up = ring(level, radius);
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        g.quad(lower[i]!, lower[j]!, up[j]!, up[i]!, tone(stone, cap, r() * 0.42, light * (0.91 + r() * 0.16)));
      }
      lower = up;
    }
    for (let i = 1; i < 5; i++) g.tri(lower[0]!, lower[i]!, lower[i + 1]!, tone(stone, cap, 0.56));
  };
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 4; i++) stack(sign * (width + 3 + r() * 20), r() * 28 - 14, 3 + r() * 6, 4 + r() * y * 0.52);
    for (const side of [-1, 1])
      for (let k = 0; k < 8; k++) {
        const w = 1.2 + r() ** 2 * 5.1;
        stack(sign * (0.61 + 0.38 * r()) * width, side * (12 + r() * 10), w, w * (0.4 + r() * 0.87));
      }
  }
}
