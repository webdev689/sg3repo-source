import type { Pilot } from '../../../shared/commanders.ts';
import { shortest } from '../gpu/raumData.ts';
import type { Visitor } from '../net/courtLink.ts';
import { visiting } from './pilotTraffic.ts';

export type Position = { x: number; z: number };
export type Stop = Position & { yaw: number; sit?: boolean };
/** Where a walk sets off from: a stop, or wherever the feet are when one is called away halfway. */
type Start = Position & { readonly yaw?: number; readonly distance?: number };
// The native rig advances by metres walked, which go on from one walk to the next.
export type Walker = Visitor & { readonly ai: true; yaw: number; distance: number };
export const separation = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.z - b.z);
export const toward = (a: Position, b: Position) => Math.atan2(b.x - a.x, a.z - b.z);

/** Seconds of turning on the spot before the first step. */
const PIVOT = 0.6;
const smooth = (part: number) => {
  const amount = Math.min(1, Math.max(0, part));
  return amount * amount * (3 - 2 * amount);
};

/** One walk along `points` to `end`, where the pilot stays until they are given another: nobody paces back and forth.
 *  The feet and the direction of the rig use the same walk, slow at either end, and turn on the last half-step. */
export function pilotWalk(
  pilot: Pilot,
  points: readonly Position[],
  end: Stop,
  began: number,
  from: Start = points[0]!,
  pace = 2.13,
) {
  const identity = visiting(pilot);
  const speed = pace + ((pilot.seed >>> 0) % 12) / 16;
  const route: { a: Position; b: Position; from: number; length: number; to: number; yaw: number }[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = separation(a, b);
    if (length < 0.001) continue;
    route.push({ a, b, from: total, length, to: (total += length), yaw: toward(a, b) });
  }
  const [first, last] = [route[0], route.at(-1)];
  if (!first || !last) return;
  const walked = from.distance ?? 0;
  const ramp = Math.min(0.35, total / speed);
  const duration = total / speed + ramp;

  function step(along: number) {
    const index = route.findIndex((leg) => leg.to >= along);
    const leg = route[index] ?? last!;
    const fraction = Math.min(1, (along - leg.from) / leg.length);
    const heading = shortest(route[index - 1]?.yaw ?? leg.yaw, leg.yaw, smooth(0.5 + (along - leg.from) / 0.8));
    return {
      x: leg.a.x + fraction * (leg.b.x - leg.a.x),
      z: leg.a.z + fraction * (leg.b.z - leg.a.z),
      yaw: shortest(heading, route[index + 1]?.yaw ?? leg.yaw, smooth(0.5 - (leg.to - along) / 0.8)),
    };
  }

  return (seconds: number): Walker => {
    const common = { ...identity, when: seconds * 1000 };
    const age = seconds - began - PIVOT;
    const left = duration - age;
    if (age <= 0) {
      const yaw = shortest(from.yaw ?? first.yaw, first.yaw, smooth(1 + age / PIVOT));
      return { ...common, x: first.a.x, z: first.a.z, yaw, distance: walked, walking: false };
    }
    if (left <= 0) {
      const salutes = pilot.task === 'Paying respects' && left < -1 && left > -3;
      return {
        ...common,
        x: end.x,
        z: end.z,
        yaw: shortest(last.yaw, end.yaw, smooth(-left / 0.56)),
        distance: walked + total,
        walking: false,
        ...(end.sit && left < -0.8
          ? { gesture: 'sit' as const }
          : salutes && { gesture: 'salute' as const, gestureAge: -left - 1 }),
      };
    }
    const start = Math.min(age, left);
    const moved = speed * (start < ramp ? (start * start) / (2 * ramp) : start - ramp / 2);
    const along = age <= left ? moved : total - moved;
    return { ...common, ...step(along), distance: walked + along, walking: true };
  };
}
