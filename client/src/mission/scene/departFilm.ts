// The film between mending the Panther and the chase: the player climbs up into its turret, Kovac takes it out
// through the yard's fence, and the road picks it up where the chase begins. Its first picture is the player's own
// eye and its last is the gunner's, so neither end is a cut.
import type { PursuitState, VehicleState } from '../../rules/vehicles.ts';
import { wisp } from '../field/paint.ts';
import type { Camera, Point } from '../render/g.ts';
import { EYE_FOV } from '../render/geometry.ts';
import type { Run } from '../run.ts';
import { roadX, roadY, roadYaw } from '../vehicles/road.ts';
import { chance, landHeight } from '../vehicles/roadLand.ts';
import { DRIVE, GAP, placeAt, rolledOut, slewed, STANDS, VERGE } from './departClock.ts';
import { rect } from './draw.ts';
import { edge, g, prefs } from './frame.ts';
import { soil } from './level.ts';
import { rideCamera } from './rideCamera.ts';
import { angle, clamp, cos, ease, max, mix, pi, sin } from './shared.ts';
import { toward } from './shots.ts';

const { exp } = Math;

const lookAt = (from: Point, to: Point, fov: number): Camera => ({
  x: from[0],
  y: from[1],
  z: from[2],
  ...toward(from, to),
  fov,
});

/** The Panther in the yard `u` seconds in, over the ground it is on. */
function leaving(car: VehicleState, u: number): VehicleState {
  const { s, speed } = rolledOut(u),
    { x, z, yaw } = placeAt(s);
  const nose = soil(x + 1.6 * sin(yaw), z - 1.6 * cos(yaw)),
    tail = soil(x - 1.6 * sin(yaw), z + 1.6 * cos(yaw));
  const since = u - DRIVE.breaks,
    kick = since < 0 ? 0 : 0.075 * exp(-3.4 * since) * cos(11 * since);
  const heading = s ? yaw : car.yaw;
  return {
    ...car,
    x,
    y: (nose + tail) / 2,
    z,
    yaw: heading,
    speed,
    running: true,
    steer: clamp(2.6 * angle(placeAt(s + 2.4).yaw - yaw), -1, 1),
    skid: u < DRIVE.pulls ? 0 : 0.5 * exp(-1.1 * (u - DRIVE.pulls)) + (since > 0 ? 0.55 : 0),
    // Nose up as it pulls, and thrown up again by the fence.
    pitch: Math.atan2(nose - tail, 3.2) + 0.03 * ease((u - DRIVE.pulls) * 3) * (since < 0 ? 1 : 0) + kick,
    roll: since > 0 ? -0.05 * ease(since * 2) : 0,
    left: s,
    right: s,
    turret: { ...car.turret, yaw: mix(car.turret.yaw, heading + pi, slewed(u)), pitch: mix(-0.2, 0, slewed(u)) },
  };
}

/** The run with its Panther still as far short of where the chase begins as it has seconds to go. */
function underway(run: Run, chase: PursuitState): Run {
  const back = chase.pace * max(0, DRIVE.ends - run.age),
    { road } = chase;
  const vehicles = run.vehicles!.map((car) => {
    if (car.id !== chase.ride) return car;
    const z = car.z + back,
      yaw = roadYaw(road, z);
    return {
      ...car,
      x: car.x + roadX(road, z) - roadX(road, car.z),
      y: car.y + roadY(road, z) - roadY(road, car.z),
      z,
      yaw,
      left: car.left - back,
      right: car.right - back,
      turret: { ...car.turret, yaw: yaw + pi },
    };
  });
  return { ...run, vehicles, p: { ...run.p, yaw: angle(roadYaw(road, run.p.z + back) + pi) } };
}

/** The run as the film shows it. */
export const departing = (run: Run): Run =>
  run.pursuit
    ? underway(run, run.pursuit)
    : { ...run, vehicles: (run.vehicles ?? []).map((car) => leaving(car, run.age)) };

/** From the player's own eye up into the turret, and the way the hull points. */
function climb(run: Run, car: VehicleState, u: number, steady: boolean): Camera {
  const { p } = run;
  const k = steady ? Number(u > 0.9) : ease(u / DRIVE.up);
  const shiver = steady || u < DRIVE.revs ? 0 : 0.006 * exp(-1.3 * (u - DRIVE.revs)) + 0.0011;
  const hatch: Point = [car.x - 1.15 * sin(car.yaw), car.y + 3.05, car.z + 1.15 * cos(car.yaw)];
  return {
    x: mix(p.x, hatch[0], k),
    y: mix(p.y, hatch[1], k) + 0.35 * sin(pi * k) + shiver * sin(u * 97),
    z: mix(p.z, hatch[2], k),
    yaw: p.yaw + angle(car.yaw - p.yaw) * k,
    pitch: mix(p.pitch, -0.21, k) + shiver * sin(u * 83),
    fov: mix(EYE_FOV, 1.05, k),
  };
}

/** The film's camera. */
export function departCamera(run: Run, steady: boolean): Camera {
  const u = run.age,
    shown = departing(run),
    car = shown.vehicles!.find((each) => !each.side)!;
  const { pursuit: chase } = run;
  if (!chase) {
    if (u < DRIVE.up) return climb(run, car, u, steady);
    // Low by the way out, as it comes past; then beyond the fence, as it comes through.
    const [by, over] = STANDS;
    if (u < by.until) {
      const on = steady ? leaving(car, 3.5) : car,
        k = steady ? 0.5 : (u - DRIVE.up) / 2.65;
      return lookAt([by.x, mix(0.62, 0.8, k), by.z + mix(0.4, -0.4, k)], [on.x, 1.2, on.z], 0.8);
    }
    const since = u - DRIVE.breaks,
      jolt = steady || since < 0 ? 0 : 0.03 * exp(-2.6 * since);
    const with_ = steady ? 0 : 0.35 + 0.65 * ease((u - 6.1) / 0.8);
    const from: Point = [over.x, soil(over.x, over.z) + 1.05, over.z];
    const c = lookAt(from, [mix(GAP.x, car.x, with_), 1.3, mix(GAP.z, car.z, with_)], 0.86);
    return { ...c, yaw: c.yaw + jolt * sin(u * 61), pitch: c.pitch + jolt * sin(u * 77 + 1) };
  }
  const { road } = chase;
  if (u < VERGE.until) {
    const z = car.z + chase.pace * (u - VERGE.until) - VERGE.short,
      x = roadX(road, z) - VERGE.off;
    const on = steady ? car.z + chase.pace * (u - 9.2) : car.z;
    return lookAt([x, landHeight(road, x, z) + 2.1, z], [roadX(road, on), roadY(road, on) + 1.4, on], 0.7);
  }
  // Down over the bonnet from ahead of it, to where the gunner looks from.
  const last = rideCamera(shown, { ...chase, id: chase.ride }, steady, (_x, by) => roadY(road, by)),
    k = steady ? 1 : ease((u - VERGE.until) / 2.9);
  if (k === 1) return last;
  const ahead = mix(17, 0, k),
    z = last.z - ahead;
  return {
    // The final approach enters the housing before the player gets the trigger.
    ...(last.gunner !== undefined && ahead < 2.4 && { gunner: last.gunner }),
    x: last.x + roadX(road, z) - roadX(road, last.z) + mix(4.6, 0, k),
    y: last.y + mix(5.4, 0, k),
    z,
    yaw: last.yaw + mix(0.21, 0, k),
    pitch: last.pitch - mix(0.17, 0, k),
    fov: mix(0.86, last.fov!, k),
  };
}

/** The bay it goes through: rails, lumps of the footing and sparks thrown on ahead of it, and the dust. */
export function brokenFence(u: number) {
  const age = u - DRIVE.breaks;
  if (age < 0) return;
  const { steady } = prefs;
  for (let i = 0; i < 15; i++) {
    const [a, b, c] = [chance(i, 3), chance(i, 5), chance(i, 7)];
    const across = GAP.x + (i / 14 - 0.5) * 4,
      up = 0.3 + 0.9 * b,
      lift = 2 + 3.4 * c;
    // Each lies where it lands.
    const lands = (lift + Math.sqrt(lift * lift + 19.6 * up)) / 9.8,
      t = clamp(age, 0, lands);
    const x = across + (i / 14 - 0.5) * 5.5 * t,
      z = GAP.z - (4 + 7.5 * a) * t,
      y = soil(x, z) + max(0.08, up + lift * t - 4.9 * t * t);
    const spin = (5 + 7 * b) * t;
    if (i % 3)
      g.box(x, y, z, 0.2 + 0.34 * a, 0.16 + 0.12 * c, 0.2 + 0.2 * b, i % 2 ? '#494344' : '#5b5351', spin, spin);
    else {
      const [w, h] = [0.55 + 0.6 * a, 0.5 * sin(spin)];
      g.rod([x - w * cos(spin), y - h, z], [x + w * cos(spin), y + h, z + 0.3], 0.05, i % 2 ? '#28272a' : '#99562c', 4);
    }
  }
  const k = age / 0.42;
  if (k < 1) {
    g.glow(GAP.x, 0.9, GAP.z, 3.4 * (1 - k), '#ffc37a', steady ? 0.5 : 1.3);
    for (let i = 0; i < 18; i++) {
      const a = 2 * pi * chance(i, 11),
        v = 4 + 9 * chance(i, 13);
      const p = (q: number): Point => [
        GAP.x + cos(a) * v * q,
        max(0.05, 0.8 + (3 * chance(i, 17) + 1) * q - 7 * q * q),
        GAP.z - (4 + 0.6 * v) * q,
      ];
      g.rod(p(max(0, age - 0.035)), p(age), 0.014, i % 2 ? '#ffb250' : '#fff0bd', 3);
    }
  }
  for (let i = 0; i < 12; i++) {
    const q = age / (0.9 + 0.8 * chance(i, 19));
    if (q > 1) continue;
    const w = (1 + 4.6 * Math.sqrt(q)) * (1 - q) ** 0.5;
    const x = GAP.x + (i / 11 - 0.5) * (4 + 5 * q);
    g.sprite(wisp(5), x, soil(x, GAP.z) + 0.05, GAP.z - 2.5 * q * chance(i, 23), w * 1.5, w * 0.8);
  }
}

/** The bars come in over the player's own view, and are gone as the turret is theirs. */
export function departBars(u: number) {
  const high = 23 * ease(u / 0.6) * (1 - ease((u - 12.3) / 0.7));
  rect(0, 0, edge.w, high, '#04080c');
  rect(0, edge.h - high, edge.w, high, '#04080c');
}
