// The Fletcher as a strike flies it: over the beacon with its one bomb, or down a lane with its two guns turning to
// each thing they hit. The same fighter as the intro's, on the strikes' own flight.
import { BOMB, PASS } from './clock.ts';
import { airframe, breechOf } from '../field/strike.ts';
import type { G } from '../render/g.ts';
import {
  add,
  along,
  type Brush,
  clamp,
  cos,
  cross,
  dot,
  exp,
  heading,
  hypot,
  sub,
  max,
  mul,
  norm,
  PI,
  sin,
  UP,
} from './kit.ts';
import type { V } from './kit.ts';
import type { Fletcher, StrikeWork } from '../../rules/ordnance.ts';

/** Where it is, and the ways its right, its back and its nose point. */
export interface Craft {
  at: V;
  axes: readonly [V, V, V];
}
export const placed =
  ({ at, axes: [x, y, z] }: Craft) =>
  (a: number, b: number, c: number): V =>
    along(along(along(at, x, a), y, b), z, c);

/** Both payloads take the pose the rules flew, including the roll and the pitch of the path. */
export const aircraft = ({ at, right, up, nose }: Fletcher): Craft => ({ at, axes: [right, up, nose] });

/** The fins slow the bomb from the jet's speed at release to a vertical impact on the beacon. */
export function bomb(over: V, release: V, age: number): Craft {
  const u = clamp(1 - (BOMB.hits - age) / BOMB.falls);
  const back: V = [release[0] - over[0], 0, release[2] - over[2]];
  const drag = BOMB.falls / (BOMB.falls - (BOMB.hits - BOMB.over));
  const fall = release[1] - over[1];
  return {
    at: add(along(over, back, (1 - u) ** drag), [0, fall * (1 - 0.35 * u - 0.65 * u * u), 0]),
    axes: heading(add(mul(back, -drag * (1 - u) ** (drag - 1) - 0.0001), [0, -fall * (0.35 + 1.3 * u), 0])),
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

interface Sample {
  age: number;
  clock: number;
  craft: Craft;
  distance: number;
}
const wakes = new WeakMap<G, Map<string, Sample[]>>();
export const flightKey = (work: StrikeWork) => [work.seed, work.slot, work.army, work.x, work.z].join('/');

/** Resample the last 20 metres of actual wing and nozzle positions. Both passes can draw the same frame. */
export function wake(g: G, work: StrikeWork, craft: Craft) {
  let flights = wakes.get(g);
  if (!flights) {
    flights = new Map();
    wakes.set(g, flights);
  }
  const key = flightKey(work);
  let path = flights.get(key);
  if (!path) {
    if (flights.size >= 16) flights.delete(flights.keys().next().value!);
    path = [];
    flights.set(key, path);
  }
  const { age } = work;
  const clock = g.cam?.skyTime ?? age;
  const prev = path[0];
  const dt = prev ? age - prev.age : 0;
  const step = prev ? hypot(...sub(craft.at, prev.craft.at)) : 0;
  if (
    prev &&
    (dt < 0 ||
      dt > 0.2 ||
      clock < prev.clock ||
      clock - prev.clock > 0.2 ||
      step > dt * 950 + 0.01 ||
      dot(craft.axes[2], prev.craft.axes[2]) < 0.5)
  )
    path.length = 0;
  if (!path.length || dt > 0) path.unshift({ age, clock, craft, distance: path.length ? prev!.distance + step : 0 });
  const start = path[0]!.distance;
  const points = [placed(craft)];
  let i = 1;
  for (let d = 4; d <= 20; d += 4) {
    while (i < path.length && start - path[i]!.distance < d) i++;
    if (i >= path.length) break;
    const a = path[i - 1]!,
      b = path[i]!;
    const from = placed(a.craft),
      to = placed(b.craft);
    const u = (a.distance - start + d) / (a.distance - b.distance);
    points.push((x, y, z) => {
      const p = from(x, y, z);
      return along(p, sub(to(x, y, z), p), u);
    });
  }
  path.length = Math.min(path.length, i + 1, 48);
  return points;
}

export const flightFade = (eye: V, at: V) => clamp((720 - hypot(...sub(eye, at))) / 320);

/** Keep a short hot core attached to each engine. Cooler exhaust and wing vortices follow the turn. */
export function drawJet(g: G, brush: Brush, craft: Craft, work: StrikeWork, steady: boolean): void {
  const path = wake(g, work, craft);
  const p = path[0]!;
  airframe(g, p);
  const fade = flightFade(brush.layer.view.eye, craft.at);
  if (!fade) return;
  const burn = steady ? 0 : 0.75 * sin(work.age * 43 + (work.seed % 31));
  for (const s of [-1, 1]) {
    const jet = (at: typeof p) => at(s * 2.51, 0.16, -5.5);
    const tip = (at: typeof p) => at(s * 8.15, 0.2, -2.6);
    const tail = p(s * 2.51, 0.16, -12.25 - burn);
    if (steady) brush.ribbon(tail, jet(p), 0.2, 0.75, [0.45, 0.85, 0.8], 0.85 * fade);
    else brush.ribbon(jet(p), tail, 0.75, 0.2, [0.45, 0.85, 0.8], 1.3 * fade, true);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!,
        b = path[i]!;
      const k = 1 - i / 6;
      if (i <= 4) brush.ribbon(jet(b), jet(a), 1.3 - 0.3 * i, 1.6 - 0.3 * i, [0.16, 0.45, 0.5], 0.46 * k * fade);
      brush.ribbon(tip(b), tip(a), 0.09 - 0.014 * i, 0.104 - 0.014 * i, [0.7, 0.72, 0.74], 0.35 * k * fade);
    }
  }
}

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
  const x = norm(cross(Math.abs(way[1]) === 1 ? [0, 0, 1] : UP, way));
  const y = cross(way, x);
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
