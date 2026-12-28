import { footing } from '../../client/src/mission/operations/footing.ts';
import { nearbyFooting } from './walker.ts';
import { throughRoad } from './throughRoad.ts';
// A road book contains only targets. The survey door owns the soldier's position, entry,
// collision, suspension, wheel angle, speed and brakes throughout the trip.
import { highway } from '../../client/src/mission/operations/highways.ts';
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';
import { pointOnFoot } from './fieldStops.ts';
import type { MotionInput, MotionState } from './movement.ts';

export const wrap = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const bearing = (a: XZ, b: XZ) => Math.atan2(b.x - a.x, a.z - b.z);
export interface RunPlan {
  start: Camera;
  path: XZ[];
  chain: number[];
  town: XZ;
  cross: number;
  shore: number;
  highway?: boolean;
  total: number;
}
export function roadBook(op: Region, option = 0): RunPlan | undefined {
  const plan = option >= 10 ? throughRoad(op, option - 10) : riverRoad(op, option);
  if (!plan) return;
  // The offset from the highway can land on a cliff. Select the real start before
  // the guide aims at the road, so the first physics step never has to move it.
  const steep = footing(op);
  const at = nearbyFooting(plan.start, (x, z) => {
    if (Math.max(Math.abs(x), Math.abs(z)) > op.radius - 2 || op.height(x, z) <= 0 || steep(x, z)) return;
    return { x, z };
  });
  if (!at) return;
  return { ...plan, start: pointOnFoot(at, plan.path[0]!, op) };
}
function riverRoad(op: Region, option: number): RunPlan | undefined {
  const route = highway(op);
  let best = -Infinity,
    chosen: RunPlan | undefined;
  for (const line of [route.line, route.line.toReversed()]) {
    const run = [0];
    for (let i = 1; i < line.length; i++) run.push(run[i - 1]! + distance(line[i - 1]!, line[i]!));
    for (const town of op.landmarks) {
      if (town.kind !== 'village' && town.kind !== 'overrun') continue;
      const exit = line.findIndex((p) => distance(p, town.access) < 0.1);
      if (exit < 10) continue;
      let crossing = -1;
      for (let i = 1; i < exit; i++)
        if (
          line[i]!.bridge &&
          run[i]! > 100 &&
          run[exit]! - run[i]! > 56 &&
          op.height(line[i]!.x, line[i]!.z) < op.water
        )
          crossing = i;
      if (crossing < 0) continue;
      let near = crossing,
        far = crossing;
      while (near > 0 && line[near]!.bridge) near--;
      while (far + 1 < exit && line[far]!.bridge) far++;
      const score = (town.kind === 'village' ? 100 : 0) - run[exit]! + run[near]!;
      if (score <= best || near < 8 || far >= exit - 4) continue;
      let first = near;
      const lead = 132 + (Math.floor(option / 2) % 5) * 28;
      while (first > 2 && run[near]! - run[first]! < lead) first--;
      if (line[first]!.bridge || run[near]! - run[first]! < 60) continue;
      const p = line[first]!,
        q = line[first + 3]!,
        yaw = bearing(p, q),
        side = option % 2 === 0 ? 1 : -1;
      const x = p.x + Math.cos(yaw) * side * 34 - Math.sin(yaw) * 14,
        z = p.z + Math.sin(yaw) * side * 34 + Math.cos(yaw) * 14;
      const start = pointOnFoot({ x, z }, p, op);
      const path: XZ[] = line.slice(first, exit + 1);
      const from = path.at(-1)!,
        len = distance(from, town);
      // An access point can already be inside the village. Never extend beyond the centre
      // or divide by zero when the last waypoint is the centre itself.
      const last = Math.min(len, Math.max(6, len - town.radius + 6));
      for (let j = 1; j <= Math.ceil(last / 3); j++) {
        const t = (last * j) / Math.ceil(last / 3) / len;
        path.push({ x: from.x + (town.x - from.x) * t, z: from.z + (town.z - from.z) * t });
      }
      const chain = [0];
      for (let i = 1; i < path.length; i++) chain.push(chain[i - 1]! + distance(path[i - 1]!, path[i]!));
      chosen = {
        start,
        path,
        town: { x: town.x, z: town.z },
        chain,
        cross: run[near]! - run[first]!,
        shore: run[far]! - run[first]!,
        total: chain.at(-1)!,
      };
      best = score;
    }
  }
  return chosen;
}
export type Journey = { phase: string; metres: number; fraction: number; done: boolean; failed: boolean };
export function pilot(plan: RunPlan) {
  const { path, chain, total, cross, shore, town } = plan;
  let time = 0,
    stopped = 0,
    waiting = 0,
    heading = plan.start.yaw,
    lastYaw = 0,
    change = 0,
    index = 0,
    drive = false,
    arrive = 0;
  let near = 0,
    travelled = 0,
    prev: XZ | undefined;
  const aim = (metres: number) => {
    let k = index;
    while (k < path.length - 1 && chain[k + 1]! < metres) k++;
    const a = path[k]!,
      b = path[k + 1] ?? a;
    const part = clamp((metres - chain[k]!) / Math.max(0.01, distance(a, b)), 0, 1);
    return { x: a.x + (b.x - a.x) * part, z: a.z + (b.z - a.z) * part };
  };
  return (eye: Camera, m: MotionState | undefined, dt: number) => {
    const at = m ?? eye;
    const step = prev ? distance(prev, at) : 0;
    if (m) prev = { x: at.x, z: at.z };
    travelled += step;
    time += dt;
    const input: MotionInput = { x: 0, z: 0, dt, brake: false, sprint: false, actions: [] };
    let phase = 'On foot',
      yaw = eye.yaw,
      pitch = eye.pitch;
    const dist = distance(at, path[0]!);
    const turn = (angle: number, rate: number) => (heading += clamp(wrap(angle - heading), -dt * rate, dt * rate));
    if (!m?.driving) {
      arrive = 0;
      if (dist > 1.1 && waiting === 0) {
        const look = bearing(at, path[0]!);
        yaw = turn(look, 2.75);
        pitch += (-0.105 - pitch) * Math.min(1, dt * 4);
        input.z = Math.max(0, Math.cos(yaw - look)) * clamp(dist * 0.55, 0.22, 1);
        input.sprint = dist > 10 && time > 1.4;
      } else {
        waiting += dt;
        phase = 'Board Panther';
        const look = bearing(path[0]!, aim(14));
        yaw = turn(look, 2.35);
        if (waiting > 0.85 && Math.abs(wrap(heading - look)) < 0.06 && !drive) {
          input.actions = ['vehicle'];
          drive = true;
          lastYaw = yaw;
        }
      }
    } else {
      let nearest = Infinity;
      // Freeze the search window before moving the cursor, especially on a switchback.
      const end = Math.min(path.length - 1, index + 9);
      for (let j = Math.max(0, index - 2); j < end; j++) {
        const a = path[j]!,
          b = path[j + 1]!,
          dx = b.x - a.x,
          dz = b.z - a.z;
        const f = clamp(((at.x - a.x) * dx + (at.z - a.z) * dz) / Math.max(0.001, dx * dx + dz * dz), 0, 1);
        const gap = Math.hypot(a.x + dx * f - at.x, a.z + dz * f - at.z);
        if (gap < nearest) {
          nearest = gap;
          index = j;
          near = chain[j]! + f * distance(a, b);
        }
      }
      const pace = Math.max(0, m.speed),
        range = Math.max(0, total - near);
      const ahead = near + 5 + pace * 0.55;
      const look = aim(ahead);
      const first = bearing(at, look);
      // Both look-ahead points coincide at the end. Their zero vector has no bearing.
      const bend = ahead >= total ? 0 : Math.abs(wrap(bearing(look, aim(near + 21 + pace * 0.85)) - first));
      let speed = Math.min(19, Math.sqrt(7 * Math.max(0, range - 2)), 4.2 + 15 * Math.exp(-bend * 3.4));
      if (range < 4) speed = 0;
      change += (wrap(m.yaw - lastYaw) / Math.max(0.015, dt) - change) * Math.min(1, 8 * dt);
      lastYaw = m.yaw;
      input.x = clamp(wrap(first - m.yaw) * 2.85 - change * 0.21, -1, 1);
      input.z = clamp(speed / 28 + (speed - pace) * 0.42, 0, 1);
      input.brake = speed === 0 || pace > speed + 1.85;
      const park = range < 5 && distance(at, path.at(-1)!) < 5;
      phase = park
        ? 'Settlement'
        : near < cross
          ? 'Mountain road'
          : near < shore
            ? 'River crossing'
            : range > 90
              ? 'Far bank'
              : 'Town approach';
      // Signed wheel speed misses lateral slip. A bounce or a roll restarts the dwell time.
      const still = Math.abs(m.speed) < 0.32 && step <= dt * 0.32;
      arrive = park && input.brake && still ? arrive + dt : 0;
      if (plan.highway) phase = park ? 'Highway stop' : range < 80 ? 'Slowing down' : 'Highway';
      const glance = park ? bearing(at, town) : m.yaw + clamp(wrap(first - m.yaw) * 0.42, -0.3, 0.3);
      yaw = m.yaw + clamp(wrap(turn(glance, 1.65) - m.yaw), -0.78, 0.78);
      pitch += (-0.215 - pitch) * Math.min(1, dt * 6);
    }
    const trying = m?.driving ? arrive === 0 : input.z > 0.22;
    stopped = step < 0.008 && dt > 0.005 && trying ? stopped + dt : 0;
    const failed = stopped > 4 || time > 175 || (!m?.driving && waiting > 2.2);
    const arrived = !failed && arrive >= 1.4;
    const info: Journey = {
      phase: failed ? 'Route blocked' : phase,
      metres: Math.round(travelled),
      fraction: arrived ? 1 : near / total,
      done: failed || arrived,
      failed,
    };
    return {
      input,
      cam: { ...eye, yaw, pitch },
      info,
      weather: 0.04 + 0.91 * clamp((near / total - 0.12) / 0.8, 0, 1),
    };
  };
}
