// Cross section of a sealed opening. The glass sits behind the rebate and the
// structural hardware stays inside the existing .575 m roof and sill mouldings.
import type { ExpeditionPlan } from './expeditionPlan.ts';
import type { Point } from '../render/g.ts';
import { black, dark, iron, steel } from '../wreck/kit.ts';
import { random } from './land.ts';
import { pair, type Kit } from './shiftKit.ts';

export function reveal(k: Kit, plan: ExpeditionPlan, half: number, id: number, colour: string) {
  const { site, variant } = plan,
    { p, g, bar, block } = k;
  const r = random(plan.seed + 947 * id + 853);
  const orbital = site === 'derelict',
    mine = site === 'cave';
  const enamel = orbital ? ['#577285', '#656478', '#905339'][variant]! : mine ? '#645547' : '#885133';
  const mineral = ['#582e2a', '#48899d', '#445e43'][variant]!;
  for (const s of pair) {
    const u = (d: number) => s * (half - d);
    // Two layers of pressure gasket. Bolted shoes bridge the seams where
    // the diagonal member ends, so there is no open edge from a side view.
    for (const b of pair) {
      const y = b < 0 ? 5.64 : 1.05;
      const width = orbital ? 2.13 : mine ? 1.64 + r() * 0.56 : b < 0 ? 1.62 : 1.08;
      const height = orbital ? 1.24 : mine ? 0.95 + r() * 0.68 : b < 0 ? 0.79 : 0.97;
      const point = (t: number, z: number, inset = 0): Point => [
        u(width * (1 - t) + inset),
        y + b * (height * t + inset),
        z,
      ];
      g.tri(p(u(0), y, 0.34), p(...point(0, 0.34)), p(...point(1, 0.34)), dark);
      g.tri(p(u(0.23), y + b * 0.18, 0.35), p(...point(0.26, 0.35, -0.08)), p(...point(0.74, 0.35, -0.08)), enamel);
      bar(point(0, 0.23), point(1, 0.23), 0.186, black, 6);
      bar(point(0, 0.388), point(1, 0.388), 0.112, iron, 6);
      bar(point(0.04, 0.487), point(0.96, 0.487), 0.036, steel);
      bar(point(0.1, 0.406, 0.1), point(0.9, 0.406, 0.1), 0.023, orbital ? colour : black);
      for (const j of [0.09, 0.91]) {
        const [x, h] = point(j, 0);
        block(x, h, 0.46, 0.275, 0.255, 0.148, dark);
        bar([x, h, 0.517], [x, h, 0.559], 0.077, steel, 6);
      }
      if (orbital) {
        for (let j = 0; j < 4; j++) {
          const t = 0.32 + 0.1 * j;
          bar(point(t, 0.378, -0.14), point(t + 0.046, 0.378, -0.14), 0.04, j === 1 ? colour : steel);
        }
      }
    }
    const x = u(0.14);
    block(x, 3.34, 0.31, 0.57, 1.76, 0.34, black);
    block(x, 3.34, 0.497, 0.382, 1.57, 0.077, enamel);
    for (const j of pair) block(x, 3.34 + j * 0.56, 0.53, 0.51, 0.124, 0.064, iron);
    for (let j = -2; j <= 2; j++) block(x, 3.34 + j * 0.13, 0.544, 0.19, 0.054, 0.016, j === 0 ? colour : dark);
    if (orbital) {
      // Two concentric returns over a pressure door. The actuator and its
      // insulated tail are visible above the pressure gauge.
      for (const j of pair) {
        const y = j < 0 ? 1.05 : 5.64;
        block(u(2.64), y, 0.37, 1.19, 0.385, 0.17, iron);
        block(u(2.64), y, 0.47, 0.9, 0.236, 0.048, dark);
        for (let i = 0; i < 5; i++) block(u(2.33 + i * 0.145), y, 0.507, 0.059, 0.115, 0.042, i < 2 ? colour : steel);
      }
      bar([u(0.08), 4.72, 0.24], [u(1.84), 5.97, 0.24], 0.105, iron, 6);
      bar([u(1.84), 5.97, 0.24], [u(4.8), 5.97, 0.24], 0.096, iron, 6);
      block(u(3.41), 5.97, 0.255, 1.34, 0.34, 0.35, black);
      block(u(3.41), 5.97, 0.446, 1.19, 0.12, 0.045, enamel);
    } else if (mine) {
      // Bedded ore and split stone pinched between the shoring and the roof.
      let a: Point = [u(0.05), 5.47, 0.126];
      for (let j = 0; j < 6; j++) {
        const end: Point = [u(0.45 + j * 0.46), 5.55, 0.14];
        const h = 5.54 - (0.16 + 0.88 * r()) * (1 - j * 0.135);
        const tip: Point = [u(0.25 + j * 0.46 + r() * 0.37), h, 0.14 + r() * 0.085];
        const shoulder: Point = [tip[0] - 0.105 * s, h + 0.29, 0.262];
        g.tri(p(...a), p(...tip), p(...shoulder), mineral);
        g.tri(p(...shoulder), p(...tip), p(...end), j % 2 ? iron : dark);
        g.tri(p(...a), p(...end), p(...shoulder), dark);
        if (j % 3 === 1) bar(tip, shoulder, 0.022, colour);
        a = end;
      }
      bar([u(0.32), 4.03, 0.295], [u(2.66), 5.53, 0.295], 0.089, enamel, 5);
      bar([u(0.22), 4.05, 0.31], [u(2.73), 5.69, 0.31], 0.035, steel);
      block(u(2.64), 5.56, 0.32, 0.37, 0.31, 0.39, iron);
    } else {
      // The storm blind is off its lower track. A separate lip catches
      // light on the sheared end of each slat.
      const count = s < 0 ? 5 : 2;
      for (let j = 0; j < count; j++) {
        const y = 5.44 - j * 0.182;
        const end = 1.9 + r() * 0.54 - 0.19 * j;
        const h = y - 0.08 - j * 0.062;
        const finish = j === count - 1 ? enamel : iron;
        bar([u(0.23), y, 0.12], [u(end), h, 0.12], 0.107, black);
        bar([u(0.23), y, 0.224], [u(end), h, 0.224], 0.072, finish);
        bar([u(end - 0.08), h, 0.231], [u(end + 0.08), h - 0.04, 0.231], 0.064, steel);
      }
      block(u(2.13), 5.53, 0.315, 0.49, 0.39, 0.39, iron);
      block(u(2.13), 5.53, 0.516, 0.31, 0.203, 0.027, enamel);
      const end = s < 0 ? 3.91 : 4.72;
      bar([u(2.1), 5.43, 0.38], [u(2.34), end + 0.27, 0.338], 0.038, black, 5);
      bar([u(2.34), end + 0.27, 0.338], [u(2.29), end, 0.351], 0.048, iron);
      block(u(2.29), end, 0.351, 0.105, 0.106, 0.09, '#d19056');
    }
  }
}

// The relay drives the running lights. A suspended cage keeps its length as it
// swings. The two halves of each ship's indicator move along their own tracks.
export function running(
  k: Kit,
  plan: ExpeditionPlan,
  half: number,
  id: number,
  t: number,
  powered: boolean,
  colour: string,
) {
  const { block, p, g, bar } = k;
  const live = powered ? colour : '#bf6336';
  for (const s of pair) {
    const x = s * (half - (plan.site === 'derelict' ? 3.41 : plan.site === 'cave' ? 2.64 : 2.13));
    const time = t + id * 0.72 + s * 0.34;
    if (plan.site === 'cave') {
      const a = 0.091 * Math.sin(time * 2.28) + 0.031 * Math.sin(time * 1.12);
      const length = s < 0 ? 0.86 : 1.19;
      const u = x + Math.sin(a) * length,
        y = 5.53 - Math.cos(a) * length;
      bar([x, 5.53, 0.27], [u, y, 0.27], 0.026, black);
      block(u, y, 0.27, 0.305, 0.113, 0.26, iron);
      block(u, y - 0.181, 0.27, 0.196, 0.26, 0.175, live);
      block(u, y - 0.326, 0.27, 0.304, 0.087, 0.26, black);
      for (const b of pair) bar([u + 0.106 * b, y, 0.36], [u + 0.106 * b, y - 0.31, 0.36], 0.022, dark);
      g.glow(...p(u, y - 0.18, 0.42), 1.41, live, powered ? 0.51 : 0.17);
    } else if (plan.site === 'derelict') {
      const u = x + s * (powered ? 0.46 * Math.sin(time * 1.48) : -0.46);
      block(u, 5.97, 0.492, 0.157, 0.081, 0.021, live);
      g.glow(...p(u, 5.97, 0.531), 1.04, live, powered ? 0.32 : 0.13);
    } else {
      block(x, 5.53, 0.543, 0.19, 0.071, 0.022, live);
      g.glow(...p(x, 5.53, 0.561), 1.21, live, powered ? 0.27 : 0.21 + 0.091 * Math.sin(time * 2.01));
    }
  }
}
