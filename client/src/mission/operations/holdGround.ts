// A mission to hold a walled place, as the rules are given it: the ground round the place, what is solid on it, and
// where the machine, the gates and the way out are. The page and a room each make it from the mission's seed, in the
// whole numbers `land.rs` and `hold.rs` read, so both stand on the same ground to the bit.
import { apron, type CityPlace } from './cityPlace.ts';
import type { City } from './cityPlan.ts';
import { heldPlace, planHold } from './holdPlan.ts';
import { random, shuffled, type XZ } from './land.ts';
import { bearing, Bytes, partsWithin, Samples, type MissionGround } from './missionGround.ts';
import type { Province } from './provinces.ts';
import { generateRegion } from './regions.ts';

const form = 1;
/** Metres of ground each way round the machine. A wave comes in from 62 m beyond a gate, and spreads 9 m. */
const reach = 192;
/** How far past the outer wall the mission's edge is: the barricades outside its gates stand 10 m out. */
const beyond = 12;
/** The seconds a way out takes to arrive on Normal, the one difficulty there is so far. */
const arrival = 45;

export interface HoldGround extends MissionGround {
  readonly place: CityPlace;
}

/** A place's own directions out in the world. */
function compass({ world }: CityPlace) {
  const zero = world({ x: 0, z: 0 });
  return (x: number, z: number): XZ => {
    const to = world({ x, z });
    return { x: to.x - zero.x, z: to.z - zero.z };
  };
}

/** The mission's edge, outside each of the place's outer walls. */
function edges(place: CityPlace) {
  const { half: wall } = place.plan,
    toward = compass(place);
  const sides: [number, number, number][] = [
    [0, 1, wall.z],
    [1, 0, wall.x],
    [0, -1, wall.z],
    [-1, 0, wall.x],
  ];
  return sides.map(([x, z, far]) => {
    const way = toward(x, z);
    return [bearing(way), way.x * place.x + way.z * place.z + far + beyond] as const;
  });
}

function ordersOf(place: CityPlace, keep: City['gates'], seed: number) {
  const { plan, world } = place,
    toward = compass(place),
    r = random(seed ^ 0x40bd),
    out = new Bytes(),
    point = (at: XZ) => out.point(world(at));
  const outward = ({ yaw }: City['gates'][number]): XZ => ({ x: -Math.sin(yaw), z: Math.cos(yaw) });
  out.whole(form, seed | 0, arrival);
  // The squad lands beside the machine, with an inner gate ahead.
  const ahead = outward(keep[0]);
  point({ x: plan.centre.x + ahead.x * 7, z: plan.centre.z + ahead.z * 7 });
  out.turn(bearing(toward(ahead.x, ahead.z)));
  point(plan.centre);
  // The way out is on the road inside the outer wall, along from a gate as far as that gate's own use never covers it.
  const by = shuffled(plan.gates, r)[0]!,
    away = outward(by),
    along = r() < 0.5 ? -17 : 17;
  point({ x: by.x - away.x * 10.5 - away.z * along, z: by.z - away.z * 10.5 + away.x * along });
  const gates = [...plan.gates, ...keep];
  out.whole(gates.length);
  for (const gate of gates) {
    const way = outward(gate);
    point(gate);
    out.turn(bearing(toward(way.x, way.z))).whole(Number(keep.includes(gate)));
  }
  return out.done();
}

/** The hold that `seed` makes on a planet. The same two always make the same one. */
export function holdGround(province: Province, seed: number): HoldGround {
  const region = generateRegion(province, seed, 'Fallen city', 1024, planHold),
    place = heldPlace(region)!,
    near = reach - apron / 2;
  // Only what stands on the ground the rules are given.
  const parts = partsWithin(region, ({ x, z }) => Math.max(Math.abs(x - place.x), Math.abs(z - place.z)) < near);
  return {
    region,
    place,
    parts,
    land: new Samples(region, place, reach).land(edges(place), parts),
    orders: ordersOf(place, place.plan.keep!.gates, seed),
  };
}
