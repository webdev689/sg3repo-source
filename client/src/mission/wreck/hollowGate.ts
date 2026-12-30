// A split runs down each curtain of tissue. The motion begins at the
// contact point, even after a late frame. The room's clock breaks the seal.
import type { HollowState } from '../../rules/mission.ts';
import type { G, Point } from '../render/g.ts';
import { section } from '../passages.ts';
import { crown } from './ductMount.ts';
import { PI, cos, sin, black, dark, iron, copper, warm, seed, rope, roomLight, type P3 } from './kit.ts';

type Gate = HollowState['seals'][number];
const flesh = '#762434',
  vessel = '#cb4143',
  blood = '#f34f41',
  lit = '#ffab67';
const clamp = (p: number) => Math.min(1, Math.max(0, p));

/** Half of one accordion fold between the cut and the hull. Keep the stump
 * inside 20 cm of the steel once open, out of the walking camera's path. */
function curtain(g: G, gate: Gate, p: number, height: number) {
  const { x, y, z, w } = gate;
  const r = seed(z);
  const strips = z === 417 ? 15 : z === 398 ? 19 : 21;
  for (const side of [-1, 1]) {
    let prev: Point[] = [];
    for (let i = 0; i <= strips; i++) {
      const h = (height * i) / strips;
      const pull = clamp((p - Math.abs(h - 1.44) * 0.078) * 1.31);
      const retreat = 1 - (1 - pull) ** 3;
      const rib = i % 2 === 0;
      const half = w / 2;
      const tuck = half - 0.14 - r() * 0.08;
      const score = (h - 1.6) * (z === 398 ? -0.16 : 0.155) + 0.055 * sin(i * 2.8 + z);
      const seam = (1 - retreat) * score + side * (tuck * retreat - 0.025 * (1 - retreat));
      const pt = (u: number, v: number, d: number): P3 => [
        x + seam * (1 - u) + side * half * u,
        y + h + v * (1 - u) - Math.min(h, retreat * 0.17) * (1 - u),
        z + d + 0.035 * sin(3 * i + side) + (1 - u) * (0.17 * sin(PI * pull) - 0.07 * pull),
      ];
      const row = [
        pt(0, 0, 0.16),
        pt(0.13 + 0.09 * r(), 0.05 * r(), 0.025),
        pt(0.34 + 0.19 * r(), -0.11 - 0.12 * r(), rib ? 0.16 : 0.04),
        pt(0.79, -0.065, 0.03 + r() * 0.14),
        pt(1, 0, 0),
      ];
      if (i > 0) {
        const shades = rib
          ? ['#be4146', '#632334', '#361d2e', '#491e2c']
          : ['#ec654e', '#942937', '#602133', '#2e1828'];
        for (let j = 0; j < 4; j++) {
          g.tri(prev[j]!, prev[j + 1]!, row[j + 1]!, shades[j]!);
          g.tri(prev[j]!, row[j + 1]!, row[j]!, rib ? '#541f30' : '#702436');
        }
        const a = prev[0]!,
          b = row[0]!;
        g.rod(a, b, 0.042, retreat > 0.8 ? flesh : lit, 5);
        // Jagged opposing teeth, a pale break at each tendon.
        const tip: Point = [b[0] - side * (1 - retreat) * (0.1 + 0.13 * r()), b[1] - 0.138, b[2] + 0.09];
        g.tri(a, b, tip, rib ? '#e39874' : '#bb6865');
        g.tri([a[0] + 0.033 * side, a[1], a[2] - 0.039], b, tip, flesh);
      }
      if (rib && i > 0 && i < strips) {
        const bend = 0.16 + r() * 0.32;
        const tendon = [
          pt(1, 0, 0.09),
          pt(0.71, -bend, 0.215),
          pt(0.35, -bend, 0.17),
          pt(0.09, -0.115, 0.23),
          pt(0, -0.017, 0.22),
        ];
        rope(g, tendon, 0.093, i % 4 === 0 ? black : flesh, 6, 0.48);
        rope(
          g,
          tendon.map(([u, v, d]) => [u, v + 0.039, d + 0.046] as P3),
          0.023,
          i % 4 === 0 ? copper : vessel,
          5,
          0.31,
        );
      }
      // Filaments branch from each ridge and wrap a darker nodule.
      // Their roots follow the retracting fold so no cord is left across the aisle.
      if (i > 0 && i < strips) {
        const u = 0.29 + 0.38 * r();
        const v = (r() - 0.5) * 0.43;
        const bulb = pt(u, v, 0.21);
        const tail = pt(u - 0.08, v + 0.033, 0.236);
        const direction = i % 3 === 0 ? 1 : -1;
        rope(
          g,
          [
            pt(0.92, direction * 0.13, 0.16),
            pt(0.74, v * 0.42 + 0.09, 0.191),
            bulb,
            tail,
            pt(0.13, -v, 0.115),
            pt(0.046, -v * 0.24, 0.16),
          ],
          0.028,
          i % 3 ? '#9c3441' : '#361827',
          4,
          0.38,
        );
        rope(
          g,
          [bulb, pt(u - 0.024, v + direction * 0.14, 0.186), pt(u + 0.121, v + direction * 0.28, 0.117)],
          0.017,
          '#b64d4d',
          4,
          0.23,
        );
        if (!rib) {
          g.rod(bulb, tail, 0.072, '#35192b', 7);
          g.rod(tail, pt(u - 0.083, v + 0.046, 0.26), 0.05, vessel, 6);
          g.rod(tail, pt(u - 0.099, v + 0.072, 0.28), 0.016, lit, 4);
        }
      }
      prev = row;
    }
  }
}

function roots(g: G, { x, y, z, w }: Gate, height: number) {
  const r = seed(724 + z);
  for (const side of [-1, 1]) {
    const wall = x + side * (w / 2 - 0.21);
    // Splintered insulation has burst out of the channels on either side.
    for (let i = 0; i < 6; i++) {
      const level = y + ((i + 0.5) * height) / 6;
      g.box(wall, level, z, 0.14, 0.62, 0.24, iron, 0, 0, side * 0.075);
      g.box(wall, level, z + 0.124, 0.15, 0.44, 0.041, black);
      g.box(wall, level, z + 0.142, 0.097, 0.085, 0.069, i % 3 ? copper : lit);
      const d = 0.42 + r() * 0.36;
      rope(
        g,
        [
          [wall, level - 0.24, z],
          [wall - side * 0.044, level - 0.04, z + 0.18],
          [wall, level + 0.29, z + d],
          [wall, level + 0.42, z + d + 0.12],
        ],
        0.083,
        i % 2 ? dark : flesh,
        6,
        0.14,
      );
    }
    for (let k = 0; k < 8; k++) {
      const distal = 0.85 + r() * 2.1;
      const root = Array.from({ length: 7 }, (_, j): P3 => {
        const v = z + (j * distal) / 6;
        const s = section(v)!;
        const cold = j === 0 ? 0.38 : 0.036;
        return [s.x + side * s.r * (0.62 + 0.28 * sin(j * 0.82 + k)), s.y + cold, v];
      });
      rope(g, root, 0.039 + r() * 0.033, k % 3 ? flesh : black, 4, 0.085);
    }
  }
}

/** Splinters accelerate down to the deck. An instant cut under Steady
 * still leaves visible, retracted tendons on both sides of the opening. */
function spray(g: G, { x, y, z }: Gate, age: number) {
  const r = seed(179 + z);
  for (let j = 0; j < 30; j++) {
    const u = (r() - 0.5) * 3.3;
    const v = (r() - 0.25) * 3.1;
    const h = r() * 2.2 + 0.42 + (r() * 3.8 - 5.9 * age) * age;
    if (h < 0.04) continue;
    const a: P3 = [x + u * age, y + h, z + 0.13 + v * age];
    g.box(...a, 0.026, 0.047, 0.096, j % 4 ? vessel : warm, age * j, j + age * 6);
  }
}

export function drawGate(g: G, gate: Gate, t: number, steady: boolean, offer: boolean) {
  const { x, y, z, broken } = gate;
  if (Math.abs(g.cam.z - z) > 24) return;
  const height = crown(section(z)!);
  const age = t - broken;
  const cut = broken >= 0;
  const p = cut ? (steady ? 1 : clamp(age / 0.47)) : 0;
  g.cache('hollow-root-' + z, () => roots(g, gate, height));
  if (p > 0 && p < 1) curtain(g, gate, p, height);
  else g.cache('hollow-seal-' + z, () => curtain(g, gate, p, height), String(p));
  if (!cut) {
    const pulse = steady ? 0.7 : 0.47 + 0.23 * cos(t * 3.67 + z);
    const tint = offer ? warm : blood;
    g.glow(x, y + 1.55, z + 0.37, 1.63, tint, 0.38 * pulse);
    roomLight(g, x, y + 1.66, z + 0.92, blood, 0.53 + pulse * 0.39, 5.8);
    for (let i = 0; i < 3; i++) {
      const h = 1.47 + (i - 1) * 0.25;
      g.box(x + (h - 1.6) * 0.155, y + h, z + 0.306, 0.057, 0.167, 0.06, offer ? warm : lit, 0, 0, 0.153);
    }
  } else if (!steady && age >= 0 && age < 0.97) {
    spray(g, gate, age);
    roomLight(g, x, y + 1.52, z + 0.41, blood, 1.25 * (1 - age) ** 2, 4.8);
    g.glow(x, y + 1.5, z + 0.48, 1.75, warm, 0.36 * clamp(1 - age / 0.31));
  }
}
