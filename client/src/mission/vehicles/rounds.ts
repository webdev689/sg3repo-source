// What flies between vehicles, in a chase and on a battlefield alike: a Panther's tracers and where they land, a tank's
// shell, and a vehicle on its way down from orbit.
import type { ShellState, VehicleState } from '../../rules/vehicles.ts';
import { cl, cos, lerpPoint, max, min, sin, sm, type V } from '../field/kit.ts';
import { SCALE } from '../field/meerkatGauge.ts';
import { wisp } from '../field/paint.ts';
import type { G, Point } from '../render/g.ts';
import { drawDrop, fallHeight, LANDS, LEAVES } from './dropFrame.ts';
import { drawVehicle, type Floor, type Look } from './vehicle.ts';

/** How long a tracer takes to reach what it was fired at. */
const FLIGHT = 0.085;

export function tracer(
  g: G,
  from: Point,
  to: Point,
  age: number,
  hue: string,
  core: string,
  wide: number,
  tip?: Point,
) {
  const u = age / FLIGHT;
  if (u < 0 || u > 1.25) return;
  // Only the local roof sight needs a near end in the glass. Once the tail leaves the tube,
  // let it join the world path. Keep the same flight time, impact and light at the far end.
  const back = max(0, u - 0.42);
  const at = (p: number) => lerpPoint(tip && p < 0.125 ? lerpPoint(tip, from, sm(p * 8)) : from, to, p);
  const radius = (p: number) => (tip && p < 0.125 ? wide * (0.065 + 0.935 * sm(p * 8)) : wide);
  const head = at(min(1, u));
  const tail = at(back);
  g.rod(tail, head, radius(back), hue, 4);
  g.rod(lerpPoint(tail, head, 0.4), head, radius(back) * 0.5, core, 3);
  g.glow(...head, radius(u) * 16, hue, 0.9);
}

/** Where a round of the player's lands: sparks off a hull, or the dust of a miss. */
export function landing(g: G, at: Point, age: number, hull: boolean, seed: number, steady: boolean) {
  const u = (age - FLIGHT * 0.8) / 0.32;
  if (u < 0 || u > 1) return;
  if (!hull) {
    const w = (0.4 + 1.5 * u) * sm((1 - u) * 2);
    g.sprite(wisp(2), at[0], at[1] - 0.1, at[2], w, w * (0.7 + u));
    return;
  }
  g.glow(...at, 1.1 * (1 - u), '#ffcf7a', steady ? 0.7 : 1.7);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + seed,
      v = 3.5 + 2.5 * sin(a * 3.1),
      s = u * 0.32;
    const p = (q: number): V => [
      at[0] + cos(a) * v * q,
      at[1] + (2.6 + 1.8 * sin(a * 5.7)) * q - 9 * q * q,
      at[2] + sin(a) * v * q,
    ];
    g.rod(p(max(0, s - 0.03)), p(s), 0.022 * (1 - u) + 0.006, i % 2 ? '#ffb250' : '#fff0bd', 3);
  }
}

export function shellAt({ from, to, rise = 0 }: ShellState, u: number) {
  const at = lerpPoint(from, to, u);
  at[1] += 4 * u * (1 - u) * rise;
  return at;
}

export function shell(g: G, round: ShellState, t: number) {
  const u = cl((t - round.born) / max(0.01, round.lands - round.born)),
    head = shellAt(round, u),
    tail = shellAt(round, max(0, u - 0.16));
  g.rod(tail, head, 0.13, '#ff9a3c', 5);
  g.rod(lerpPoint(tail, head, 0.55), head, 0.09, '#fff3c4', 4);
  g.glow(...head, 2.6, '#ffb14e', 1.5);
  for (let i = 1; i < 7; i++) {
    const p = shellAt(round, u - i * 0.045);
    if (u - i * 0.045 > 0) g.sprite(wisp(3), p[0], p[1] - 0.3, p[2], 0.5 + i * 0.16, 0.45 + i * 0.12);
  }
}

type Which = Pick<VehicleState, 'frame' | 'side' | 'arms' | 'supplies'>;

/** A vehicle in its drop frame, before the rules have it on the ground. */
export const falling = (which: Which, [x, y, z]: Point, yaw: number, high: number): VehicleState => ({
  ...which,
  id: 0,
  x,
  y: y + high,
  z,
  yaw,
  hp: 1,
  full: 1,
  running: false,
  speed: 0,
  slip: 0,
  yawRate: 0,
  steer: 0,
  throttle: 0,
  braking: 0,
  gear: 1,
  rpm: 0,
  pitch: 0,
  roll: 0,
  skid: 0,
  left: 0,
  right: 0,
  turret: { yaw, pitch: 0, heat: 0, locked: false, wait: 0, fired: null },
  struck: null,
  wrecked: null,
});

/** A vehicle called to a spot `age` seconds ago, until the rules have it on the ground and its frame has flown off. */
export function drawFall(
  g: G,
  which: Which,
  spot: Point,
  yaw: number,
  age: number,
  t: number,
  steady: boolean,
  floor: Floor,
  look?: Look,
) {
  if (age > 8) return;
  drawDrop(
    g,
    spot,
    yaw,
    age,
    t,
    steady,
    which.frame === 'mastiff' ? 2.76 : which.frame === 'meerkat' ? SCALE : 1,
    look?.foe,
  );
  const high = fallHeight(age);
  // The tall lifting frame hangs the walker from the eyes on its shoulders. The four
  // slings draw up before the frame leaves, giving the pilot room to walk straight out.
  const release = LEAVES * 0.45;
  if (which.frame === 'mastiff' && high !== undefined && age < LANDS + release) {
    const [x, y, z] = spot;
    const raised = sm((age - LANDS) / release);
    const at = (u: number, v: number, w: number): Point => [
      x + cos(yaw) * u - sin(yaw) * w,
      y + high + v,
      z + sin(yaw) * u + cos(yaw) * w,
    ];
    for (const side of [-1, 1]) {
      const eye = at(side * 1.14, 4.956, 0.379);
      for (const end of [-1, 1]) {
        const anchor = at(2.91 * side, 5.57, 2.16 * end);
        g.rod(lerpPoint(eye, anchor, raised), anchor, 0.046, '#273139', 6);
      }
    }
  }
  if (high !== undefined && age < LANDS)
    drawVehicle(g, falling(which, spot, yaw, high), t, steady, floor, undefined, { ...look, suspended: true });
}
