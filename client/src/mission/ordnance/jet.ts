// The Fletcher as a strike flies it: over the beacon with its one bomb, or down a lane with its two guns turning to
// each thing they hit. The same fighter as the intro's, on the strikes' own flight.
import { GUN_RUN } from '../../platform/strikeSounds.ts';
import { airframe, breechOf } from '../field/strike.ts';
import type { G } from '../render/g.ts';
import { add, along, type Brush, clamp, cos, cross, exp, heading, max, mul, norm, PI, sin, sub, UP } from './kit.ts';
import type { V } from './kit.ts';
import type { StrafingJet } from '../../rules/ordnance.ts';

/** Where it is, and the ways its right, its back and its nose point. */
export interface Craft {
  at: V;
  axes: readonly [V, V, V];
}
const placed =
  ({ at, axes: [x, y, z] }: Craft) =>
  (a: number, b: number, c: number): V =>
    along(along(along(at, x, a), y, b), z, c);

/** The Artillery Strike, on the clock of the throw: the bomb hits, and the jet is over the beacon a little before. */
export const BOMB = { hits: 3.4, over: 3.4 - 0.72, falls: 0.98 } as const;
const SPEED = 88;
const HIGH = 19;
/** How long the jet is drawn for once it has crossed. */
export const GONE = 6;

/** The jet `t` seconds after it crosses `over`, flying the way `yaw` points. */
export function bomber(over: V, yaw: number, t: number): Craft {
  const climb = max(0, t - 0.7);
  const way: V = [sin(yaw), 0, -cos(yaw)];
  const high = HIGH + 7 * climb * climb + max(0, -t - 0.5) * 7;
  const lean = clamp((14 * climb - (t < -0.5 ? 7 : 0)) / SPEED, -0.1, 0.9);
  return {
    at: add(along(over, way, t * SPEED), [0, high, 0]),
    axes: heading(add(way, [0, lean, 0]), -0.95 * clamp(climb * 1.1)),
  };
}

/** The bomb: it leaves the belly at the jet's own speed and place, and its fins drag it back until it falls almost
 *  straight. */
export function bomb(over: V, yaw: number, age: number): Craft {
  const u = clamp(1 - (BOMB.hits - age) / BOMB.falls);
  const way: V = [sin(yaw), 0, -cos(yaw)];
  const back = (BOMB.falls - (BOMB.hits - BOMB.over)) * SPEED;
  const drag = (BOMB.falls * SPEED) / back;
  const fall = HIGH - 1.5;
  return {
    at: add(along(over, way, -back * (1 - u) ** drag), [0, fall * (1 - 0.35 * u - 0.65 * u * u), 0]),
    axes: heading(add(mul(way, BOMB.falls * SPEED * (1 - u) ** (drag - 1) + 0.01), [0, -fall * (0.35 + 1.3 * u), 0])),
  };
}

const SHELL = ['#59656b', '#3c474d', '#22292e', '#d98c51', '#a64c32'] as const;
/** Its rings, nose first: how wide, how far along, and which colour. */
const RINGS = [
  [0.02, 1.62, 2],
  [0.2, 1.38, 2],
  [0.33, 0.95, 0],
  [0.36, 0.5, 3],
  [0.36, 0.36, 0],
  [0.35, -0.5, 1],
  [0.2, -1.1, 1],
  [0.16, -1.35, 2],
] as const;
export function drawBomb(g: G, craft: Craft): void {
  const p = placed(craft);
  const at = (r: number, z: number, j: number) => p(r * cos((j * PI) / 5), r * sin((j * PI) / 5), z);
  for (let k = 0; k + 1 < RINGS.length; k++) {
    const [[r, z, c], [wide, on]] = [RINGS[k]!, RINGS[k + 1]!];
    for (let j = 0; j < 10; j++)
      g.quad(at(r, z, j), at(wide, on, j), at(wide, on, j + 1), at(r, z, j + 1), SHELL[j % 2 && c < 2 ? 1 - c : c]!);
  }
  for (let j = 0; j < 4; j++) {
    const a = (j * PI) / 2 + PI / 4;
    const fin = (r: number, z: number) => p(cos(a) * r, sin(a) * r, z);
    g.quad(fin(0.12, -0.72), fin(0.55, -1.22), fin(0.55, -1.62), fin(0.12, -1.5), SHELL[1]);
    g.tri(fin(0.55, -1.22), fin(0.58, -1.22), fin(0.58, -1.62), SHELL[4]);
  }
}

/** The fighter, its engines burning and its wing tips drawing air. */
export function drawJet(g: G, brush: Brush, craft: Craft, flicker: number): void {
  const p = placed(craft);
  airframe(g, p);
  for (const s of [-1, 1]) {
    const from = p(s * 2.51, 0.16, -5.5);
    brush.ribbon(from, p(s * 2.51, 0.16, -11.5 - 1.5 * flicker), 0.75, 0.2, [0.45, 0.85, 0.8], 1.3, true);
    brush.ribbon(from, p(s * 2.51, 0.16, -19), 1.3, 0.3, [0.16, 0.45, 0.5], 0.5, true);
    brush.ribbon(p(s * 8.15, 0.2, -22), p(s * 8.15, 0.2, -2.6), 0.03, 0.09, [0.7, 0.72, 0.74], 0.35);
  }
}

/** The Strafing Run on the same clock: when the guns open, how long they fire, and when the first round lands. */
export const PASS = {
  opens: 2.6,
  fires: GUN_RUN.rounds / GUN_RUN.rate,
  lands: 2.6 + 0.36,
  long: 36,
  half: 3.5,
} as const;
export const strafer = ({ at, right, up, nose }: StrafingJet): Craft => ({ at, axes: [right, up, nose] });

/** Where the breech of the gun on `side` is: -1 for the left. */
export const breechAt = (craft: Craft, side: number): V => placed(craft)(...breechOf(side));
/** Where a gun's breech is, and the way it points `t` seconds after the guns opened. */
export function gun(craft: Craft, aim: V, side: number, t: number): { at: V; way: V } {
  const at = breechAt(craft, side);
  const back = clamp(max(0, 1 - (t - PASS.fires) * 2));
  if (t < PASS.fires) return { at, way: aim };
  const [, , nose] = craft.axes;
  return { at, way: norm(add(mul(aim, back), mul([nose[0], nose[1] - 0.12, nose[2]], 1 - back))) };
}
/** How far its barrels have turned: they spin up before it fires, and run down after. */
export const spin = (t: number, time: number): number =>
  t < -0.7 ? 0 : t < PASS.fires ? time * 46 : PASS.fires * 46 + 8 * (1 - exp(-(t - PASS.fires) * 2));

/** One slung rotary gun, firing along `way`, its barrels turned by `roll`. */
export function drawGun(g: G, at: V, way: V, roll: number): void {
  const [x, y] = [norm(cross(UP, way)), cross(way, norm(cross(UP, way)))];
  const p = (a: number, b: number, c: number): V => {
    const [cs, sn] = [cos(roll), sin(roll)];
    return along(along(along(at, x, a * cs - b * sn), y, a * sn + b * cs), way, c);
  };
  const rod = (a: number, b: number, from: number, to: number, r: number, tint: string, n = 6) =>
    g.rod(p(a, b, from), p(a, b, to), r, tint, n);
  rod(0, 0, 0, 1.86, 0.39, '#131d25');
  rod(0, 0, 1.6, 1.82, 0.43, '#a64c32');
  rod(0, 0, 1.8, 1.9, 0.27, '#353e44');
  for (let j = 0; j < 5; j++) {
    const [a, b] = [0.155 * cos(j * 0.4 * PI), 0.155 * sin(j * 0.4 * PI)];
    rod(a, b, 1.86, 2.56, 0.062, j % 2 ? '#505d61' : '#353e44', 5);
  }
  rod(0, 0, 2.3, 2.38, 0.235, '#353e44');
  rod(0, 0, 1.86, 2.4, 0.05, '#131d25', 4);
}
/** How far along a gun its muzzle is. */
export const MUZZLE = 2.6;
/** The shadow's own two numbers: the way it flies over the ground. */
export const over = ({ axes: [, , nose] }: Craft): readonly [number, number] => {
  const flat = norm([nose[0], 0, nose[2]]);
  return [flat[0], flat[2]];
};
export const apart = (a: V, b: V): number => Math.hypot(...sub(a, b));
