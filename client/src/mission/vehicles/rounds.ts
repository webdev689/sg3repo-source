// What flies between vehicles, in a chase and on a battlefield alike: a Panther's tracers and where they land, a tank's
// shell, and a vehicle on its way down from orbit.
import type { ShellState, VehicleState } from '../../rules/vehicles.ts';
import { cl, cos, lerpPoint, max, min, sin, sm, type V } from '../field/kit.ts';
import { SCALE } from '../field/meerkatGauge.ts';
import { wisp } from '../field/paint.ts';
import type { Camera, G, Point } from '../render/g.ts';
import { basis } from '../render/geometry.ts';
import { drawDrop, fallHeight, LANDS, LEAVES } from './dropFrame.ts';
import { drawVehicle, type Floor, type Look } from './vehicle.ts';

/** How long a tracer takes to reach what it was fired at. */
export const FLIGHT = 0.085;

/** Time for the bright tail to clear the gunner's sight. The head and the smoke stay in the field. */
export const CLEAR_BORE = 0.06;
// Compare near and far points in the rolled sight, with the same vertical FOV as the gun model.
function depth(cam: Camera, { F }: ReturnType<typeof basis>, at: Point) {
  return (at[0] - cam.x) * F[0] + (at[1] - cam.y) * F[1] + (at[2] - cam.z) * F[2];
}

export function launchTail(cam: Camera, tip: Point | undefined, world: Point, age: number): Point {
  if (!tip || age >= CLEAR_BORE) return world;
  // Hold for the first visible frame. Correct for perspective or the far endpoint takes over
  // almost immediately, especially in the launcher's short, high-magnification sight.
  const view = basis(cam);
  const far = depth(cam, view, world);
  if (far <= 0.04) return world;
  const near = depth(cam, view, tip);
  const leave = 0.018;
  if (age <= leave) return tip;
  const u = sm((age - leave) / (CLEAR_BORE - leave));
  return lerpPoint(tip, world, (near * u) / (far * (1 - u) + near * u));
}

/** Bound the apparent width close to the lens, including at full zoom. Far away the normal calibre wins. */
export function sightWidth(cam: Camera, at: Point, radius: number) {
  const view = basis(cam);
  return min(radius, (0.009 * max(0.04, depth(cam, view, at))) / view.scale);
}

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
  // A hitscan has one known endpoint. In the sight, follow a single ray to it. Blending the
  // two origins partway along that ray made the streak swing across the glass on the chase.
  const start = tip ?? from;
  const back = max(0, u - 0.42);
  const head = lerpPoint(start, to, min(1, u));
  const tail = lerpPoint(start, to, back);
  const radius = tip ? sightWidth(g.cam, tail, wide) : wide;
  g.rod(tail, head, radius, hue, 4);
  g.rod(lerpPoint(tail, head, 0.4), head, radius * 0.5, core, 3);
  g.glow(...head, (tip ? sightWidth(g.cam, head, wide) : wide) * 16, hue, 0.9);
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

export function shell(g: G, round: ShellState, t: number, tip?: Point) {
  const age = t - round.born;
  const flight = max(0.01, round.lands - round.born);
  const u = cl(age / flight);
  // Unlike a free round, a committed shell is still at the world muzzle on tick zero.
  // The visible barrel already draws the flash there. Draw a streak as soon as the head moves.
  if (tip && u === 0) return;
  const head = shellAt(round, u);
  // A fixed fraction of a long flight can leave the tail stuck on the hidden gun for several frames.
  const back = tip ? min(0.16, 0.035 / flight) : 0.16;
  const tail = launchTail(g.cam, tip, shellAt(round, max(0, u - back)), age);
  const radius = tip ? sightWidth(g.cam, tail, 0.13) : 0.13;
  g.rod(tail, head, radius, '#ff9a3c', 5);
  g.rod(lerpPoint(tail, head, 0.55), head, min(radius * 0.7, 0.09), '#fff3c4', 4);
  g.glow(...head, tip ? sightWidth(g.cam, head, 0.13) * 16 : 2.6, '#ffb14e', 1.5);
  for (let i = 1; i < 7; i++) {
    const past = u - i * 0.045;
    if (past <= 0 || (tip && past * flight < CLEAR_BORE)) break;
    const p = shellAt(round, past);
    g.sprite(wisp(3), p[0], p[1] - 0.3, p[2], 0.5 + i * 0.16, 0.45 + i * 0.12);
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
