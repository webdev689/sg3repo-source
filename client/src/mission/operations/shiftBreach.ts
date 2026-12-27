// The room alone decides if the squad is blocking a breach. This projection marks the distance
// on the deck and clips the warning at solid walls, tall cover and currently shut doors.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { G, Point } from '../render/g.ts';
import { wire } from '../wreck/kit.ts';
import { stamp } from '../wreck/stamps.ts';
import { structure } from './expeditionGround.ts';
import { gateDepth, opening, type ExpeditionPlan } from './expeditionPlan.ts';
import { crosses, unsealed } from './expeditionPath.ts';
import { random, type XZ } from './land.ts';
import { alarm, deck, ice, wallKit } from './shiftKit.ts';
import { breachRadius } from './shiftLimits.ts';

type Warning = NonNullable<ExpeditionState['warning']>;
const growth = {
  bulwark: [8, 1, '#ff7e4a'],
  ravager: [6, -1, '#70eee1'],
  amalgation: [14, -0.5, '#ffbc93'],
  tyrant: [10, 0.32, '#f594f1'],
} as const;
const walls = new WeakMap<ExpeditionPlan, ReturnType<typeof structure>>();

function sight(plan: ExpeditionPlan, state: ExpeditionState, at: Warning) {
  let hull = walls.get(plan);
  if (!hull) {
    hull = structure(plan);
    walls.set(plan, hull);
  }
  const near: (XZ & { w: number; d: number })[] = hull.filter(
    (c) => c.h >= 1 && Math.abs(c.x - at.x) <= 9 + c.w / 2 && Math.abs(c.z - at.z) <= 9 + c.d / 2,
  );
  for (const door of plan.doors) {
    if (!unsealed(door, state))
      near.push({ x: door.x, z: door.z, w: door.acrossX ? opening : gateDepth, d: door.acrossX ? gateDepth : opening });
  }
  return (p: XZ) => !near.some((c) => crosses(c, at, p));
}

// Paired strokes lock together once held. The leading edge stays at exactly 4.5 metres even on a grade.
export function burst(g: G, plan: ExpeditionPlan, state: ExpeditionState, steady: boolean) {
  const warn = state.warning;
  if (!warn) return false;
  const { x, z, clock } = warn,
    t = steady ? 0 : state.t;
  const gap = Math.hypot(g.cam.x - x, g.cam.z - z);
  if (gap > (g.cam.atmosphere?.visibility ?? 52) + breachRadius) return false;
  const visible = sight(plan, state, warn);
  const held = !!warn.guard;
  const tone = held ? ice : alarm;
  const y = deck + 0.054;
  const p = (a: number, d: number, h = 0): Point => [x + Math.sin(a) * d, y + h, z + Math.cos(a) * d];
  const step = Math.PI / 24;
  const clear = ([x, , z]: Point) => visible({ x, z });
  for (let i = 0; i < 48; i++) {
    const a = i * step,
      b = a + step * (held ? 0.95 : 0.72);
    const left = p(a, breachRadius),
      right = p(b, breachRadius);
    if (!clear(left) || !clear(right)) continue;
    g.quad(left, right, p(b, breachRadius - 0.092), p(a, breachRadius - 0.092), tone);
    if (held) {
      g.quad(
        p(a, breachRadius - 0.19),
        p(b, breachRadius - 0.19),
        p(b, breachRadius - 0.25),
        p(a, breachRadius - 0.25),
        ice,
      );
    } else if (i % 3 === 0) {
      g.tri(p(a, breachRadius - 0.17), p(b, breachRadius - 0.17), p((a + b) / 2, breachRadius - 0.61), '#ffc280');
    }
  }
  const f = 1 - Math.min(1, clock / 3);
  if (warn.guardian) {
    // The shape of the first growth echoes its owner before a body crosses
    // the deck. Nothing here changes the radius or obscures a soldier's feet.
    const [teeth, inward, edge] = growth[warn.guardian];
    const rise = (held ? 0.18 : 1) * (steady ? 0.72 : 0.17 + f * f * 0.83);
    const rim = held ? ice : edge;
    for (let i = 0; i < teeth; i++) {
      const a = (2 * Math.PI * i) / teeth;
      const h = (i % 2 ? 0.71 : 1.27) * rise;
      const turn = warn.guardian === 'ravager' ? 0.56 : 0.12 * Math.sin(3.2 * i);
      const top = p(a + turn, 1.22 + inward * h * 0.48, h);
      const ridge = p(a, 1.28, 0.63 * h);
      const l = p(a - 0.16, 1.51),
        r = p(a + 0.16, 1.51),
        root = p(a, 0.92);
      g.tri(l, root, top, '#342037');
      g.tri(r, l, top, held ? '#1c5364' : '#731f32');
      g.tri(root, r, top, '#281e30');
      g.tri(l, ridge, top, rim);
      g.rod(ridge, top, 0.025, rim, 3);
      if (!held && !steady) g.glow(...top, 0.39, rim, 0.38);
    }
  }
  const n = 13;
  const r = random(1123);
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    const span = 0.86 + r() * 1.47;
    const lift = f * (0.08 + r() * 0.47);
    const tip = a + 0.14 * r();
    if (!clear(p(tip, span))) continue;
    g.tri(
      p(a, 0.07, 0),
      p(tip, span, 0),
      p(a + 0.26, 0.34, lift + 0.022),
      held ? '#2b736f' : i % 2 ? '#dd452f' : '#772438',
    );
    g.tri(p(a + 0.23, 0.08, 0), p(tip, span * 0.92, 0), p(a + 0.26, 0.34, lift + 0.022), '#341320');
    const d = span * 0.61;
    wire(
      g,
      [p(a, 0.04, 0.034), p(a + 0.072, d * 0.46, lift + 0.041), p(tip, d, 0.054)],
      0.029,
      held ? ice : i % 2 ? '#ffb572' : alarm,
    );
    if (i % 2) g.glow(...p(a, 0.76, lift + 0.21), 1.78, tone, held ? 0.18 : 0.35 + 0.11 * Math.sin(7 * t + i));
  }
  const { mat } = wallKit(g, x, z);
  mat(stamp(0), 0, 0.023, 0, 3.28, 3.31);
  g.glow(x, y + 0.54, z, 4.73, tone, held ? 0.26 : 0.47 + 0.23 * f);

  if (gap >= 9 || !visible(g.cam)) return false;
  g.light(x, deck + 1.2, z, tone, held ? 0.36 : 0.67, 7.55);
  return true;
}
