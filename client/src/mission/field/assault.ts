// The counterattack stays on the far side of the fence. No collider, kills
// or combat rewards. The first Fletcher salvo lands before the guns fire.
import { pantherLine } from '../../platform/panthers.ts';
import type { G, Point } from '../render/g.ts';
import { burst } from './conflict.ts';
import { cl, cos, max, min, sin, sm, type V } from './kit.ts';
import { wisp } from './paint.ts';
import { approach, assaultPose, hubs, tyreRadius, wheel, type Lane } from './pantherDrive.ts';
import { surface, treadMarks } from './pantherTracks.ts';
import { bank, compose, move, place, tilt, turn, type PantherRig } from './pantherRig.ts';

const socket: Point = [0, 2.22, 0.303];
const trunnion: Point = [0, 2.519, -0.293];
// The offset follows the previous positions of the back wheels, even
// through a turn. Dust clears as the suspension settles under braking.
function wake(g: G, lane: Lane, t: number) {
  if (t < lane.start - 0.8 || t > lane.stop + 1.4) return;
  for (let j = 0; j < 12; j++) {
    const p = (t * 0.76 + j / 12) % 1;
    const side = j % 2 ? 1 : -1;
    const then = t - p * 1.31;
    const a = approach(lane, then);
    const force = (a.moving + 0.63 * a.braking) * sm((then - lane.start + 1) * 1.3);
    if (force < 0.01) continue;
    const spread = side * (1.1 + p * 1.08);
    const back = 1.85 + 0.38 * p;
    const x = a.x + spread * cos(a.yaw) - back * sin(a.yaw),
      z = a.z + spread * sin(a.yaw) + back * cos(a.yaw);
    const w = (0.61 + p * 2.61) * force * sm((1 - p) * 2);
    g.sprite(wisp(p < 0.55 ? 2 : 0), x + p * 0.78, 0.04 + p * p * 0.57, z, w * 1.45, w * 0.73);
  }
}

function shatter(g: G, lane: Lane, age: number, time: number, steady: boolean) {
  const { x, z } = lane;
  if (age < 0) return;
  if (age < 1.1) burst(g, x, 1.25, z, 2.64, age / 1.1, time, steady ? 0.07 : 0.55);
  // Throw six heavy slivers of armour and a shorter shower of hot chips.
  // Sample two ballistic arcs; after the second contact the plate stays
  // flat on the shoulder, including when re-entering at extraction.
  for (let i = 0; i < (age < 1.95 ? 16 : 6); i++) {
    const a = lane.slot * 0.51 + i * 2.39;
    const v = 3.4 + 2.15 * sin(a * 3.71);
    const stop = (v + Math.sqrt(v * v + 2 * 9.81 * 1.73)) / 9.81;
    const flight = min(age, stop);
    const rebound = 1.04 + 0.31 * cos(a * 2.13);
    const b = min(max(0, age - stop), (2 * rebound) / 9.81);
    const air = flight + b;
    const r = (flight + b * 0.47) * (2.88 + 1.23 * sin(a * 4));
    const u = x + cos(a) * r,
      w = z + sin(a) * r;
    const h = 1.73 + v * flight - 4.905 * flight * flight + b * (rebound - 4.905 * b);
    const hot = i >= 6;
    const d = (hot ? 0.103 * (1 - sm((age - 1.61) / 0.34)) : 0.271) + 0.04 * cos(2 * a) * (hot ? 0 : 1);
    const spin = a + air * (hot ? 20 : 9);
    const roll = sin(air * 14) * sm(h / 0.34);
    const y = surface(w) + 0.012 + max(0, h);
    const corner = (dx: number, dz: number): V => [
      u + d * (dx * cos(spin) - dz * sin(spin)),
      y + d * dz * roll,
      w + d * (dx * sin(spin) + dz * cos(spin)),
    ];
    const glare = age < 0.22 || (hot && age < 0.48);
    g.quad(
      corner(-1, -0.39),
      corner(0.52, -0.46),
      corner(1, 0.4),
      corner(-0.86, 0.34),
      glare ? '#ffb150' : i % 2 ? '#322927' : '#262628',
    );
  }
  // Trail smoke downwind, clear of the yard and the ring. Cohorts are
  // emitted after impact only, even when a frame skips the initial flash.
  for (let j = 0; j < 13; j++) {
    const p = ((time + lane.slot * 0.51) * 0.32 + j / 13) % 1;
    if (p > age * 0.32) continue;
    const a = lane.slot + 2.41 * j;
    const u = x + 0.75 * cos(a) + p * p * 6.7,
      h = 1.19 + p * (7 + 0.86 * sin(a)),
      w = z + 0.65 * sin(a) - p * 1.8;
    const r = (1.7 + 3.05 * p) * sm((1 - p) * 3.2) * sm(age * 6);
    g.sprite(wisp(p < 0.59 ? 4 : 1), u, h, w, r * 1.14, r);
  }
  const heat = 0.9 + 0.12 * sin(time * 7 + lane.slot) + 0.08 * cos(time * 11);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + lane.slot;
    const p = ((time + lane.slot * 0.51) * 1.16 + i * 0.2) % 1;
    const u = x + sin(a) * 0.88,
      w = z + cos(a) * 0.96;
    const r = (1 - p) * sm(age * 9) * heat;
    g.tri(
      [u - r * 0.43, 1.26, w],
      [u + r * 0.37, 1.26, w + 0.17],
      [u + p * 0.67, 1.52 + p * 1.97, w],
      i % 2 ? '#ffbe4d' : '#c44419',
    );
    g.glow(u, 1.64 + p * 0.42, w, 2.5 * r, '#ff5924', steady ? 0.38 : 0.91);
  }
}

// The articulated mesh is independent of transient smoke, light and sound.
export function mountPanther(g: G, rig: PantherRig, lane: Lane, a: ReturnType<typeof assaultPose>) {
  const { x, y, z, yaw, age } = a;
  const heading = turn(yaw);
  const body = compose(heading, compose(tilt(a.pitch), bank(a.roll)));
  const base: Point = [x, y, z];
  const hull = (u: number, v: number, w: number) => move(body, [u, v, w], base);
  const ground = (u: number, w: number): V => {
    const v = z + u * sin(yaw) + w * cos(yaw);
    return [x + u * cos(yaw) - w * sin(yaw), surface(v) + 0.01, v];
  };
  const dark = sm(age * 3);
  const tint: Point = [1.22 - dark * 0.69, 1.18 - dark * 0.74, 1.12 - dark * 0.72];
  // A chamfered contact shadow follows the running gear, including
  // the portions of the tyres outside the skid plate.
  g.quad(ground(-1.03, -2.24), ground(1.03, -2.24), ground(1.04, 2.07), ground(-1.04, 2.07), '#251e20');
  for (const side of [-1, 1]) {
    g.quad(
      ground(1.03 * side, -2.24),
      ground(1.28 * side, -1.91),
      ground(1.29 * side, 1.86),
      ground(1.04 * side, 2.07),
      '#251e20',
    );
  }
  place(g, rig.hull, body, base, tint);
  for (const [i, [id, u, w]] of hubs.entries()) {
    const { steer, travel, x: cx, z: cz } = wheel(a, i);
    const spin = tilt(travel / tyreRadius);
    const floor = tyreRadius + surface(cz);
    const pos: V = [cx, floor, cz];
    let axle = turn(yaw + steer);
    if (age >= 0) {
      // Limit droop while the sprung body jumps, then fold only the
      // loaded corners. A blown tyre can sink into the soft shoulder.
      const joint = hull(u, tyreRadius, w);
      const crush = cl((floor - joint[1]) / 0.2);
      const spread = 0.175 * crush * u;
      pos[0] = joint[0] + spread * cos(yaw);
      pos[1] = max(floor - 0.155 * crush, joint[1] - 0.091);
      pos[2] = joint[2] + spread * sin(yaw);
      axle = compose(turn(yaw + u * crush * 0.18), bank(u * crush * 0.33));
    }
    const [px, py, pz] = pos;
    if (py - floor < 0.12) {
      const corner = (dx: number, dz: number): V => [
        px + dx * axle[0][0] + dz * axle[2][0],
        surface(pz) + 0.017,
        pz + dx * axle[0][2] + dz * axle[2][2],
      ];
      g.quad(corner(-0.246, -0.26), corner(0.246, -0.26), corner(0.243, 0.31), corner(-0.243, 0.31), '#181416');
    }
    place(g, rig[id], compose(axle, spin), pos, tint, [u, tyreRadius, w]);
  }
  const traverse = compose(body, turn(a.gunYaw));
  const pivot = move(body, socket, base);
  pivot[1] -= (lane.x < 0 ? 0.23 : 0.105) * a.damage;
  place(g, rig.turret, traverse, pivot, tint, socket);
  const joint = move(traverse, [0, trunnion[1] - socket[1], trunnion[2] - socket[2]], pivot);
  const gun = compose(traverse, tilt(a.gunPitch));
  place(g, rig.barrel, gun, joint, tint, trunnion);
  return { hull, gun, joint };
}

export function assault(g: G, rig: PantherRig, time: number, steady: boolean, worldTime: number) {
  for (const [index, lane] of pantherLine.entries()) {
    const a = assaultPose(lane, time);
    if (Math.abs(a.x) > 143) continue;
    const { age, braking } = a;
    treadMarks(g, index, a.remaining);
    const { hull, gun, joint } = mountPanther(g, rig, lane, a);
    wake(g, lane, time);
    if (age >= 0) {
      shatter(g, lane, age, worldTime, steady);
      continue;
    }
    for (const s of [-1, 1]) {
      const head = hull(0.953 * s, 1.14, -2.676);
      const tail = hull(0.927 * s, 1.184, 2.535);
      g.glow(...head, 1.52, '#ffc073', 0.81 + 0.32 * a.moving);
      g.glow(...head, 0.58, '#ffe2ac', 1.14);
      g.glow(...tail, 0.64 + braking * 0.72, '#ff2d15', 0.57 + braking);
    }
    // The sight comes on as the mount slews, not a beam or a firing cue.
    const lock = cl((time - lane.stop + 0.66) / 0.87);
    if (lock > 0) {
      const eye = move(gun, [0.19, 0.12, -0.52], joint);
      g.glow(...eye, 0.73, '#ff532a', lock * 1.77);
    }
  }
}
