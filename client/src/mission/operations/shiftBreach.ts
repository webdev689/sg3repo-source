// The room alone decides if the squad is blocking a breach. This projection marks the distance
// on the deck and clips the warning at solid walls, tall cover and currently shut doors.
import type { ExpeditionState } from '../../rules/operation.ts';
import { strainEdge } from '../hostiles/guardianStrain.ts';
import type { G, Point } from '../render/g.ts';
import { wire } from '../wreck/kit.ts';
import { stamp } from '../wreck/stamps.ts';
import type { FieldWear } from './fieldDamage.ts';
import { structure } from './expeditionGround.ts';
import { gateDepth, opening, type ExpeditionPlan } from './expeditionPlan.ts';
import { crosses, unsealed } from './expeditionPath.ts';
import { random, type XZ } from './land.ts';
import { alarm, deck, ice, wallKit } from './shiftKit.ts';
import { elevation } from './shiftStrata.ts';
import { serviceHatch } from './shiftHatch.ts';
import { breachRadius } from './shiftLimits.ts';

type Warning = NonNullable<ExpeditionState['warning']>;
const growth = {
  bulwark: [8, 1, '#ff7e4a'],
  ravager: [6, -1, '#70eee1'],
  amalgamation: [14, -0.5, '#ffbc93'],
  tyrant: [10, 0.32, '#f594f1'],
} as const;
const walls = new WeakMap<ExpeditionPlan, ReturnType<typeof structure>>();

function sight(plan: ExpeditionPlan, state: ExpeditionState, at: Warning, wear?: FieldWear) {
  let hull = walls.get(plan);
  if (!hull) {
    hull = structure(plan);
    walls.set(plan, hull);
  }
  const near: (XZ & { w: number; d: number })[] = hull.filter(
    (c) =>
      (!wear || wear.hp(c.id) > 0) &&
      c.h >= 1 &&
      c.y - c.h / 2 <= deck + elevation(plan, c.z) + 1 &&
      Math.abs(c.x - at.x) <= 9 + c.w / 2 &&
      Math.abs(c.z - at.z) <= 9 + c.d / 2,
  );
  for (const door of plan.doors) {
    if (!unsealed(door, state))
      near.push({ x: door.x, z: door.z, w: door.acrossX ? opening : gateDepth, d: door.acrossX ? gateDepth : opening });
  }
  return (p: XZ) => !near.some((c) => crosses(c, at, p));
}

// The claws follow one recorded step from the room. A second and third
// groove catch up with the leading edge. In reduced motion show the spent
// scratches alone, with no moving debris or sweep.
export function ravagerTrace(g: G, trace: NonNullable<ExpeditionState['trace']>, steady: boolean) {
  const { x, z, toX, toZ, age } = trace;
  if (age < 0 || age >= 2.4 || Math.hypot(g.cam.x - x, g.cam.z - z) > 34) return;
  const dx = toX - x,
    dz = toZ - z,
    span = Math.hypot(dx, dz);
  if (span < 0.1) return;
  const stroke = (along: number, across: number, h = 0.034): Point => [
    x + dx * along + (dz * across) / span,
    deck + h,
    z + dz * along - (dx * across) / span,
  ];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const dt = age - i * 0.046 - (side === 1 ? 0.18 : 0);
      const t = steady ? 1 : Math.min(1, Math.max(0, dt / 0.46));
      if (!t) continue;
      const spread = side * (0.53 + i * 0.105);
      const start = stroke(0, spread * 1.29);
      const mid = stroke(t * 0.48, spread * 1.26);
      const tip = stroke(t, spread);
      const fade = steady ? 1 : Math.min(1, (2.4 - age) * 1.8);
      g.rod(start, mid, 0.047 * fade, '#312733', 4);
      g.rod(mid, tip, 0.04 * fade, '#382836', 4);
      g.rod(stroke(t * 0.48, spread * 1.26, 0.074), stroke(t, spread, 0.07), 0.013 * fade, '#91c9bc', 3);
      if (!steady && t < 1) {
        const bright = Math.sin(t * Math.PI);
        g.glow(...tip, 0.64, '#96ded0', 0.4 * bright);
        const mote = stroke(t * 0.85, spread + side * t * 0.21, 0.05 + bright * 0.39);
        g.rod(mote, [mote[0] + dx * 0.028, mote[1] + 0.08, mote[2] + dz * 0.028], 0.017, '#aec9bc', 3);
      }
    }
  }
}

// Paired strokes lock together once held. The leading edge stays at exactly 4.5 metres even on a grade.
export function burst(g: G, plan: ExpeditionPlan, state: ExpeditionState, steady: boolean, wear?: FieldWear) {
  const warn = state.warning;
  if (!warn) return false;
  const { x, z, clock } = warn,
    t = steady ? 0 : state.t;
  const gap = Math.hypot(g.cam.x - x, g.cam.z - z);
  if (gap > (g.cam.atmosphere?.visibility ?? 52) + breachRadius) return false;
  const visible = sight(plan, state, warn, wear);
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
  if (warn.ceiling) {
    // Unfurl from the underside of this room. The last bright barb marks
    // the actual start height of the fall. Never draw a tooth below a bridge.
    const room = plan.rooms.find((r) => Math.abs(r.x - x) < r.w / 2 && Math.abs(r.z - z) < r.d / 2);
    const ceiling = warn.ceiling;
    const top = ceiling < 5.15 ? ceiling + 0.18 : (room?.h ?? 6.68);
    const length = (top - ceiling) * (steady ? 1 : 0.25 + 0.75 * f);
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      const root = p(a, 0.92, top - 0.08),
        seam = p(a + 0.13, 0.52, top - length * 0.72);
      const tip = p(a + 0.32, 0.36, top - length - (i % 3) * 0.18);
      g.rod(root, seam, 0.115, '#442337', 5);
      g.rod(seam, tip, 0.071, held ? '#275965' : '#863847', 4);
      g.tri(tip, seam, p(a + 0.54, 0.52, top - length * 0.65), '#3b2632');
      g.glow(...tip, 0.48, tone, held ? 0.22 : 0.42);
      if (!steady) {
        const drop = (t * 0.57 + i * 0.37) % 1;
        const v = p(a, 0.36, 0.04 + (top - length - 0.48) * (1 - drop * drop));
        g.box(...v, 0.028, 0.065 + drop * 0.11, 0.028, tone);
      }
    }
  }
  if (warn.guardian) {
    // The shape of the first growth echoes its owner before a body crosses
    // the deck. Nothing here changes the radius or obscures a soldier's feet.
    const [teeth, inward, edge] = growth[warn.guardian];
    const rise = (held ? 0.18 : 1) * (steady ? 0.72 : 0.17 + f * f * 0.83);
    const rim = held ? ice : warn.strain ? strainEdge[warn.strain] : edge;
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
      if (warn.strain && i % 2 === 0) {
        const offset = warn.strain === 'cinder' ? -0.35 : 0.23;
        const tooth = p(a + turn + offset, 1.48, h * 1.27);
        g.rod(top, tooth, 0.049, rim, 4);
        if (warn.strain === 'hollow') g.rod(tooth, ridge, 0.046, rim, 4);
        if (warn.strain === 'crystal') g.rod(top, p(a + turn - offset, 1.49, h * 1.33), 0.052, rim, 4);
      }
      if (!held && !steady) g.glow(...top, 0.39, rim, 0.38);
    }
  }
  if (warn.hatch) serviceHatch(g, x, deck, z, steady ? 1 : (f - 0.26) / 0.69, held);
  // The double diamond belongs to an elite. The fork marks a response
  // to a Tyrant's broken plate. Both use the same interruption ring.
  if (warn.elite || warn.rally) {
    const edge = held ? ice : warn.rally ? '#d393eb' : '#f4c371';
    for (const s of [-1, 1]) {
      const point = p((s * Math.PI) / 2, 1.04, 0.52 + f * 0.55);
      g.rod(p((s * Math.PI) / 2, 0.74, 0.08), point, 0.058, edge, 4);
      g.rod(point, p((s * Math.PI) / 2, warn.elite ? 0.81 : 1.22, 1.18 + f * 0.54), 0.045, edge, 4);
      g.glow(...point, 0.81, edge, 0.25);
    }
  }
  const n = warn.hatch ? 0 : 13;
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
