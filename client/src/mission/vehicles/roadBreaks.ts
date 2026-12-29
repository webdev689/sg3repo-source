// Physical breakables in the gunner's view. The room owns their position, the shot and the instant of collapse.
import type { PursuitState, RoadState } from '../../rules/vehicles.ts';
import { burst } from '../field/conflict.ts';
import { plume } from '../field/drift.ts';
import { abs, cl, cos, max, min, sin, sm, type V } from '../field/kit.ts';
import { bank, compose, move, tilt, turn } from '../field/pantherRig.ts';
import { FINISH } from '../render/geometry.ts';
import type { G, Point } from '../render/g.ts';
import { distanceOn, roadX, roadY, roadYaw } from './road.ts';
import { landHeight } from './roadLand.ts';
import { shatter } from './wreckFire.ts';

type Hazard = NonNullable<PursuitState['hazards']>[number];
const stripe = (FINISH.light << 24) | 0xff8432;
const concrete = (FINISH.concrete << 24) | 0x716964;
const iron = 0x3e3834;
const IMPACT = 0.86;

/** Same signed bounds as the room. Also used to keep the exterior camera off the deck. */
export function spanAt(road: RoadState, x: number, z: number) {
  const centre = roadX(road, z);
  const side = Math.sign(x - centre) || 1;
  return { left: centre + (side > 0 ? -5.2 : -10), right: centre + (side > 0 ? 10 : 5.2), side };
}

/** Both approaches carry the demolition mark taught at the wreck. */
function mark(g: G, x: number, y: number, z: number) {
  for (const s of [-1, 1]) g.rod([x - 0.65, y - 0.65 * s, z], [x + 0.65, y + 0.65 * s, z], 0.096, stripe, 4);
}

/** The orange pressure bottles inside a battered steel shipping cage. */
function cargo(g: G, { x, y, z }: Hazard) {
  g.box(x, y + 0.12, z, 3.3, 0.36, 3, iron);
  g.box(x, y + 2.56, z, 3.3, 0.23, 3, 0x544d43);
  for (const s of [-1, 1]) {
    const u = x + s * 1.47;
    for (const side of [-1, 1]) g.box(u, y + 1.32, z + side * 1.38, 0.2, 2.5, 0.18, iron);
    for (const h of [0.58, 2.2]) g.box(u, y + h, z, 0.18, 0.19, 2.8, 0xaf8145);
    g.rod([x + s * 0.74, y + 1.37, z - 1.35], [x + s * 0.74, y + 1.37, z + 1.35], 0.73, 0xac4327, 8);
    for (const at of [-0.9, 0.9])
      g.rod([x + s * 0.74, y + 1.37, z + at - 0.13], [x + s * 0.74, y + 1.37, z + at + 0.13], 0.76, iron, 8);
    g.box(x, y + 1.35, z + s * 1.4, 1.67, 1.67, 0.13, 0x322b27);
    mark(g, x, y + 1.35, z + s * 1.49);
    g.box(u, y + 2.45, z, 0.1, 0.14, 2.7, stripe);
  }
}

/** A torn overpass cantilevers past its single pier. Its sections fall tip first and settle on the road. */
function overpass(g: G, road: RoadState, { x, y, z }: Hazard, age: number) {
  const { left, right, side } = spanAt(road, x, z);
  const drop = cl(age / IMPACT);
  const crush = 1 - drop * drop;
  g.box(x, y + 0.14, z, 2.2, 0.53, 2.2, concrete);
  if (crush > 0) {
    g.box(x, y + 0.24 + 2.35 * crush, z, 2, 4.7 * crush, 2, concrete);
    for (const face of [-1, 1]) {
      g.box(x, y + 0.28 + 2.29 * crush, z + face * 1.04, 1.76, 2 * crush, 0.09, iron);
      if (age < 0) mark(g, x, y + 2.57, z + face * 1.1);
      for (const high of [1.03, 3.94]) g.box(x, y + high * crush, z + face * 1.02, 2.1, 0.18, 0.12, 0xd39956);
    }
  }
  const span = right - left;
  for (let i = 0; i < 5; i++) {
    const u = (i + 0.5) / 5;
    // The loose end starts moving first. All five slabs land when the room applies damage.
    const delay = 0.14 * (1 - u);
    const tip = cl((age - delay) / (IMPACT - delay));
    const k = tip * tip;
    const a = side > 0 ? right - u * span : left + u * span;
    const offset = (i % 2 ? -0.24 : 0.2) * k;
    const top = landHeight(road, a, z + offset) + 0.39;
    const base = y + 5.34;
    const h = base + (top - base) * k;
    const roll = side * (sin(k * Math.PI) * 0.34 + sin(i * 4.2) * k * 0.15);
    const yaw = offset * 0.25,
      pitch = offset * 0.53;
    const axes = compose(turn(-yaw), compose(tilt(pitch), bank(roll)));
    const at = (v: number, back: number) => move(axes, [0, v, back], [a, h, z + offset]);
    const w = span / 5;
    g.box(a, h, z + offset, w, 0.81, 4.6, concrete, yaw, pitch, roll);
    for (const s of [-1, 1]) {
      g.box(...at(-0.22, s * 2.24), w, 0.22, 0.14, iron, yaw, pitch, roll);
      g.box(...at(0.54, s * 2.12), w - 0.04, 0.34, 0.31, i % 2 ? 0xa08054 : 0x46413a, yaw, pitch, roll);
    }
  }
  // The rebar remains tied to the shattered footing.
  for (const n of [-1, 1]) g.rod([x + 0.71 * n, y, z - 0.67], [x + 0.81 * n, y + 1.08, z - 0.92], 0.048, iron, 5);
}

/** The concrete and reinforcing bar kicked up by a falling span. */
function fragments(g: G, road: RoadState, [x, y, z]: Point, age: number) {
  if (age < 0 || age > 1.9) return;
  for (let i = 0; i < 18; i++) {
    const angle = i * 2.4;
    const speed = 4.5 + sin(i * 5.1) * 3;
    const span = speed * age;
    const a = x + span * sin(angle),
      b = z + span * cos(angle);
    const height = y + (6 + 3 * sin(i * 7.12)) * age - 4.905 * age * age;
    if (height < landHeight(road, a, b)) continue;
    g.box(
      a,
      height,
      b,
      0.12 + 0.08 * (i % 3),
      0.22,
      0.36,
      i % 3 ? concrete : iron,
      angle,
      age * speed * 2,
      angle * 0.8,
    );
  }
}

export function roadsideHit(g: G, road: RoadState, object: Hazard, t: number, steady: boolean) {
  const { x, y, z, broken, kind } = object;
  const age = broken === null ? -1 : t - broken;
  if (kind === 'cargo') {
    if (age < 0) cargo(g, object);
    else shatter(g, [x, y, z], abs(z), age, t, steady, (a, b) => landHeight(road, a, b));
  } else {
    overpass(g, road, object, age);
    if (age < 0) return;
    const x0 = roadX(road, z),
      y0 = landHeight(road, x0, z);
    burst(g, x, y + 1, z, 2.1, age / 0.56, t, steady ? 0.05 : 0.46);
    if (!steady) fragments(g, road, [x0, y0 + 0.35, z], age - IMPACT);
  }
  if (age >= 0 && age < 0.35 && !steady) g.light(x, y + 1.8, z, 0xff7839, 1 - age / 0.35, 18, 'blast');
}

/** Continue the old highway along its original tangent, over the wash. A salvo knocks the
 *  middle spans away just before Kovac leaves the tarmac. No local state survives a retry. */
export function severedRoad(g: G, road: RoadState, rideZ: number, t: number, steady: boolean) {
  const d = distanceOn(rideZ);
  if (d < 275 || d > 1170) return;
  const z0 = -2090;
  const x0 = roadX(road, z0),
    y0 = roadY(road, z0);
  const bend = Math.tan(roadYaw(road, z0));
  const age = (d - 676) / 18.5;
  const reach = (s: number, u: number, h: number): V => [x0 + s * bend + u, y0 + 0.022 * s + h, z0 - s];
  for (let i = 0; i < 13; i++) {
    const s = i * 8;
    const fall = i >= 5 && i <= 8 ? cl((age - abs(i - 6) * 0.08) / 1.2) : 0;
    // Seat the middle of each broken slab on the exposed rock instead of leaving
    // the broken ends suspended in air above a deep cutting.
    const drop = (v: number) => {
      if (!fall) return 0;
      const [x, y, z] = reach(s + v, 0, 0);
      return fall * fall * max(0, y - landHeight(road, x, z) - 0.16);
    };
    const sink = drop(0),
      lean = sink - drop(8) + fall * (1 - fall) * (i % 2 ? 6 : -6);
    const at = (v: number, u: number, h: number) => reach(s + v, u, h - sink + lean * (v / 8));
    const lane = (left: number, right: number, h: number, col: number) =>
      g.quad(at(0, left, h), at(0, right, h), at(8, right, h), at(8, left, h), col);
    lane(-7, 7, 0.034, 0x43403b);
    lane(-0.11, 0.11, 0.054, 0xc4a565);
    for (const side of [-1, 1]) {
      lane(6.4 * side, 6.61 * side, 0.048, 0x998e7e);
      g.quad(at(0, side * 7, 0), at(8, side * 7, 0), at(8, side * 7, -0.89), at(0, side * 7, -0.89), concrete);
      if (i >= 5) g.rod(at(0, side * 6.9, 0.64), at(8, side * 6.9, 0.64), 0.14, iron, 4);
      if (i >= 5) g.rod(at(0, side * 6.9, 0), at(0, side * 6.9, 0.74), 0.11, iron, 4);
    }
    if (i === 4 || i === 9 || i === 12) {
      const [x, y, z] = at(0, 0, -0.48);
      if (abs(x - roadX(road, z)) > 12) {
        g.box(x, y - 9, z, 2.1, 18, 2.1, concrete);
        g.box(x, y - 0.47, z, 13.9, 1.2, 2, concrete);
      }
    }
  }
  const site = reach(51, 0, 0.32);
  if (age < 0) {
    if (age > -0.85) {
      const a = max(0, -age);
      const p = (q: number): V => [site[0] + 42 * q, site[1] + 68 * q, site[2] + 145 * q];
      g.rod(p(a), p(min(0.86, a + 0.085)), 0.14, 0xffab53, 4);
      g.glow(...p(a), 3, 0xffaf62, steady ? 0.32 : 1.41);
    }
    return;
  }
  burst(g, ...site, 10, age / 1.26, t, steady ? 0.11 : 0.86);
  if (!steady) fragments(g, road, site, age);
  if (age < 0.38 && !steady) g.light(...site, 0xffaf7a, 0.95 * (1 - age / 0.38), 62, 'blast');
  if (age > 0.16) {
    const [x, y, z] = site;
    const sink = max(0, y - landHeight(road, x, z) - 0.35) * cl(age / 1.2) ** 2;
    plume(g, x, y - sink, z, 46 * sm((age - 0.12) / 1.23), t);
  }
}
