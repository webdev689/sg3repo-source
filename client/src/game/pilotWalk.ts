import type { Pilot } from '../../../shared/commanders.ts';
import { shortest } from '../gpu/raumData.ts';
import type { Visitor } from '../net/courtLink.ts';
import { visiting } from './pilotTraffic.ts';

export type Position = { x: number; z: number };
export type Stop = Position & { yaw: number; sit?: boolean };
// The native rig advances by metres walked. Position on the route runs backwards on the way home.
export type Walker = Visitor & { distance: number; along: number };
export const separation = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.z - b.z);
export const toward = (a: Position, b: Position) => Math.atan2(b.x - a.x, a.z - b.z);

const smooth = (part: number) => {
  const amount = Math.min(1, Math.max(0, part));
  return amount * amount * (3 - 2 * amount);
};

// The feet and the direction of the rig use the same walk. Slow at either end and anticipate a turn on
// the last half-step. The time of day and the pilot seed keep people in step across separate browsers.
export function pilotWalk(pilot: Pilot, points: Position[], destination: Stop, aboard = false) {
  const seed = pilot.seed >>> 0;
  const identity = visiting(pilot);
  const sprint = !aboard && (pilot.trait === 'Restless' || pilot.task === 'Returning to ship');
  const speed = (sprint ? 4.45 : aboard ? 1.64 : 2.13) + (seed % 12) / 16;
  const legs = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = separation(a, b);
    if (length < 0.001) continue;
    const from = total;
    total += length;
    legs.push({ a, b, from, length, to: total, yaw: toward(a, b) });
  }
  if (!legs.length) return;
  const route = legs;
  const ramp = Math.min(0.35, total / speed);
  const duration = total / speed + ramp;
  const wait = (destination.sit ? 24 : aboard ? 15 : 6) + ((seed >>> 4) % 11);
  const rest = 1.5 + ((seed >>> 11) % (aboard ? 12 : 5));
  const period = 2 * duration + wait + rest;
  const first = route[0]!;
  const last = route.at(-1)!;
  const offset = (seed % 65521) / 65521;
  function step(along: number, returning: boolean) {
    const index = route.findIndex((leg) => leg.to >= along);
    const leg = route[index] ?? last;
    const fraction = (along - leg.from) / leg.length;
    const heading = shortest(route[index - 1]?.yaw ?? leg.yaw, leg.yaw, smooth(0.5 + (along - leg.from) / 0.8));
    const facing = shortest(heading, route[index + 1]?.yaw ?? leg.yaw, smooth(0.5 - (leg.to - along) / 0.8));
    return {
      x: leg.a.x + fraction * (leg.b.x - leg.a.x),
      z: leg.a.z + fraction * (leg.b.z - leg.a.z),
      yaw: returning ? facing + Math.PI : facing,
    };
  }

  function sample(seconds: number, joined?: number): Walker {
    const time = (joined === undefined ? seconds + offset * period : Math.max(0, seconds - joined)) % period;
    const common = { ...identity, when: seconds * 1000 };
    const returning = time >= duration + wait;
    const age = returning ? time - duration - wait : time;
    const left = duration - age;
    if (left <= 0) {
      const spot = returning ? first.a : destination;
      const heading = returning ? first.yaw + Math.PI : last.yaw;
      const leave = returning ? first.yaw : last.yaw + Math.PI;
      const facing = returning ? first.yaw + Math.PI * 0.45 : destination.yaw;
      const remaining = (returning ? rest : wait) + left;
      const turn = shortest(heading, facing, smooth(-left / 0.56));
      const yaw = shortest(turn, leave, smooth(1 - remaining / 0.55));
      const sit = !returning && destination.sit && left < -0.8 && remaining > 0.8;
      const salute = !returning && pilot.task === 'Paying respects' && left < -1 && left > -3;
      return {
        ...common,
        x: spot.x,
        z: spot.z,
        yaw,
        distance: returning ? 0 : total,
        along: returning ? 0 : total,
        walking: false,
        ...(sit ? { gesture: 'sit' as const } : salute ? { gesture: 'salute' as const, gestureAge: -left - 1 } : {}),
      };
    }
    const start = Math.min(age, left);
    const moved = speed * (start < ramp ? (start * start) / (2 * ramp) : start - ramp / 2);
    const distance = age <= left ? moved : total - moved;
    const along = returning ? total - distance : distance;
    return { ...common, ...step(along, returning), distance, along, walking: age > 0, sprint };
  }

  // On reassignment turn back from the actual point along the route, even halfway round a corner.
  // Drop the Inspect handle immediately. A departing visitor can no longer receive a local interaction.
  function leave(pose: Walker, started: number) {
    const pace = sprint ? speed : 3.2;
    const pivot = pose.walking ? 0.35 : 0.65;
    return (seconds: number): Walker | undefined => {
      const elapsed = Math.max(0, seconds - started);
      const moved = Math.max(0, elapsed - pivot) * pace;
      if (moved > pose.along + pace * 0.55) return;
      const along = Math.max(0, pose.along - moved);
      const { x, z, yaw } = step(along, true);
      return {
        ...identity,
        id: 'departing:' + pilot.id,
        when: seconds * 1000,
        x,
        z,
        yaw: shortest(pose.yaw, yaw, smooth(elapsed / pivot)),
        along,
        distance: pose.distance + Math.min(moved, pose.along),
        walking: moved > 0 && along > 0,
        sprint,
      };
    };
  }
  return Object.assign(sample, { leave });
}
