// Two pieces torn from the frigate as it ploughed into the basin. The broken
// drive lies in the peat to port. The detached deck frames still stand to starboard.
import type { G, Point } from '../render/g.ts';
import { DeepReach } from '../wreck/wreck.ts';
import { height } from './ground.ts';
import type { Skin } from './paint.ts';
import { crystal } from './terrain.ts';
import { cos, sin, tau, R } from './kit.ts';

const soot = '#182029',
  hot = '#eb7946';
function engine(g: G, skin: Skin) {
  const { abyss, plate, brass, verdigris } = DeepReach.colors;
  const root = height(-64, -136);
  // The bell opens toward the pad, tipped up on a severed bearing.
  const ring = (n: number, r: number, u: number): Point => {
    const a = (tau * n) / 16;
    const h = r * sin(a),
      across = r * cos(a);
    return [
      -64 + 0.93 * u - 0.26 * across - 0.23 * h,
      root + 3.2 + 0.24 * u + 0.97 * h,
      -136 + 0.25 * u + 0.965 * across - 0.062 * h,
    ];
  };
  for (let i = 0; i < 16; i++) {
    const point = (angle: number, r: number, u: number) => ring(i + angle, r, u);
    const torn = i > 1 && i < 6;
    const end = torn ? R(-1.4, 3.5) : 6;
    g.tile(skin(i % 4), point(0, 8.4, -9), point(1, 8.4, -9), point(1, 7.25, end), point(0, 7.25, end));
    g.quad(point(0, 7.25, end), point(1, 7.25, end), point(1, 5.78, end), point(0, 5.78, end), i % 3 ? plate : brass);
    g.quad(point(0, 5.78, end), point(1, 5.78, end), point(1, 2.3, -5), point(0, 2.3, -5), i % 2 ? soot : abyss);
    g.tri(point(0, 2.3, -5), point(1, 2.3, -5), point(0, 0, -5), soot);
    g.rod(point(0, 8.56, -8), point(0, 7.37, end + 0.41), 0.26, i % 4 ? abyss : verdigris, 5);
    if (torn) {
      g.rod(point(0, 7.37, end), point(0.4, 9.1, end + 3.8), 0.17, brass, 5);
      g.rod(point(0.4, 9.1, end + 3.8), point(0.65, 8, end + 4.31), 0.1, soot, 5);
    } else {
      g.rod(point(0.14, 6.51, end + 0.09), point(0.87, 6.51, end + 0.09), 0.12, i % 4 ? soot : hot, 4);
    }
    g.rod(point(0, 3.3, -2.74), point(0.78, 3.3, -2.74), 0.095, i % 3 ? brass : hot, 4);
  }
  // Exposed, canted inner spindle.
  g.rod(ring(0, 0, -6), ring(2, 0.63, 0.9), 1.57, plate, 9);
  g.rod(ring(2, 0.63, 0.9), ring(2, 0.73, 1.1), 1.21, abyss, 9);
}
function keel(g: G, skin: Skin) {
  const { abyss, plate, brass, verdigris } = DeepReach.colors;
  const previous: Point[] = [];
  for (let i = 0; i < 7; i++) {
    const z = -142 + 4.7 * i,
      x = 61 + 2.41 * i,
      y = height(x, z);
    const reach = [6, 19, 23, 16, 12, 8, 4][i]!;
    const joints: Point[] = [
      [x - 4, y - 3, z],
      [x + 1, y + reach * 0.51, z - 2],
      [x + 7, y + reach, z - 4],
      [x + 12, y + reach + R(-2, 2), z - 5],
    ];
    for (let j = 0; j < 3; j++) {
      const a = joints[j]!,
        b = joints[j + 1]!;
      g.rod(a, b, 0.56, j === 1 ? plate : abyss, 5);
      if (i) {
        const old = previous[j]!,
          end = previous[j + 1]!;
        if (j === 0 || i === 3 || (j === 1 && i % 3 === 1)) g.tile(skin((i + j) % 4), old, end, b, a);
        else if (j === 1) g.rod(old, b, 0.19, brass, 5);
        g.rod(a, old, 0.31, j === 2 ? verdigris : soot, 5);
      }
    }
    previous.splice(0, previous.length, ...joints);
    const [a, b, c] = joints[2]!;
    g.rod([a, b, c], [a - 1.3, b - 2.8, c + 1.6], 0.13, soot, 5);
    g.rod([a - 1.3, b - 2.8, c + 1.6], [a - 1.1, b - 4.7, c + 1.4], 0.09, brass, 4);
  }
}

export function wreckage(g: G, skin: Skin) {
  engine(g, skin);
  keel(g, skin);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 19; i++) {
      const x = s * R(53, 58),
        z = R(-137, -97),
        y = height(x, z);
      if (i % 3) {
        g.box(
          x,
          y + 0.14,
          z,
          R(0.9, 4.1),
          0.47,
          R(1.4, 4.72),
          i % 2 ? soot : DeepReach.colors.plate,
          R(-0.7, 0.7),
          R(-0.5, 0.5),
          R(-0.48, 0.48),
        );
      } else crystal(g, x, y - 0.49, z, R(2.3, 8), R(0.35, 1.26), s * R(1, 4), R(-3, 3), true);
    }
  }
}
