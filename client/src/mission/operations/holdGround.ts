// A mission to hold a walled place, as the rules are given it: the ground round the place, what is solid on it, and
// where the machine, the gates and the way out are. The page and a room each make it from the mission's seed, in the
// whole numbers `land.rs` and `hold.rs` read, so both stand on the same ground to the bit.
import { type Find, findsAt, pile } from '../../../../shared/missionPay.ts';
import { apron, type CityPlace } from './cityPlace.ts';
import type { City, Rect } from './cityPlan.ts';
import type { FieldPart } from './fieldDamage.ts';
import { heldPlace, planHold } from './holdPlan.ts';
import { distance, random, shuffled, type XZ } from './land.ts';
import { bearing, Bytes, partsWithin, Samples, type MissionGround } from './missionGround.ts';
import type { Province } from './provinces.ts';
import { generateRegion, type Region } from './regions.ts';
import { arrivals } from '../../platform/difficulty.ts';

const form = 1;
/** Metres of ground each way round the machine. A wave comes in from 62 m beyond a gate, and spreads 9 m. */
const reach = 192;
/** How far past the outer wall the mission's edge is: the barricades outside its gates stand 10 m out. */
const beyond = 12;
/** What there is to find keeps this far from the machine, a gate or the way out, from anything solid and, where there
 *  is room, from another. */
const aside = 9,
  bare = 1.1,
  strewn = 14;

/** A walled place as its mission is planned: where the squad lands and the way they face, the machine, the way out and
 *  the gates, each with the way out through it. */
export interface HoldPlan {
  readonly landing: XZ & { readonly turn: number };
  readonly core: XZ;
  readonly exit: XZ;
  readonly gates: readonly (XZ & { readonly turn: number; readonly inner: boolean })[];
  readonly finds: readonly Find[];
  /** The mission's edge: each way out over it, and how far off that is. */
  readonly sides: readonly (readonly [number, number])[];
}
export interface HoldGround extends MissionGround {
  readonly place: CityPlace;
  readonly hold: HoldPlan;
  readonly samples: Samples;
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

/** What there is to find: the Shards and the weapon case in the alleys between buildings, and the Alloy along the
 *  streets. */
function strew(
  { plan, world }: CityPlace,
  parts: readonly FieldPart[],
  kept: readonly XZ[],
  r: () => number,
  level: number,
) {
  const clear = (at: XZ) =>
    kept.every((other) => distance(other, at) > aside) &&
    parts.every(({ x, z, w, d, yaw }) => {
      const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)],
        [dx, dz] = [at.x - x, at.z - z];
      return (
        Math.hypot(
          Math.max(0, Math.abs(dx * cos - dz * sin) - w / 2),
          Math.max(0, Math.abs(dx * sin + dz * cos) - d / 2),
        ) > bare
      );
    });
  // Down the middle of each, every few metres.
  const along = ({ x0, x1, z0, z1 }: Rect) => {
    const long = Math.max(x1 - x0, z1 - z0),
      wide = x1 - x0 > z1 - z0;
    return Array.from({ length: Math.floor(long / 5) }, (_, n) => {
      const far = 2.5 + n * 5;
      return world(wide ? { x: x0 + far, z: (z0 + z1) / 2 } : { x: (x0 + x1) / 2, z: z0 + far });
    });
  };
  const spots = (all: readonly Rect[]) => shuffled(all.flatMap(along).filter(clear), r);
  const [streets, alleys] = [spots(plan.streets), spots(plan.blocks.flatMap((block) => block.alleys))],
    finds: Find[] = [];
  const lay = (kind: Find['kind'], from: readonly XZ[]) => {
    const off = (gap: number) => from.find((at) => finds.every((other) => distance(other, at) > gap)),
      at = off(strewn) ?? off(strewn / 3);
    if (at) finds.push({ kind, count: pile[kind], x: at.x, z: at.z });
  };
  const { alloy, shards, weapon } = findsAt(level);
  for (let n = 0; n < shards; n++) lay('shards', [...alleys, ...streets]);
  for (let n = 0; n < alloy; n++) lay('alloy', streets);
  for (let n = 0; n < weapon; n++) lay('weapon', [...alleys, ...streets]);
  return finds;
}

function planOf(
  place: CityPlace,
  keep: City['gates'],
  parts: readonly FieldPart[],
  seed: number,
  level: number,
): HoldPlan {
  const { plan, world } = place,
    toward = compass(place),
    r = random(seed ^ 0x40bd);
  const outward = ({ yaw }: City['gates'][number]): XZ => ({ x: -Math.sin(yaw), z: Math.cos(yaw) });
  const faces = (way: XZ) => bearing(toward(way.x, way.z));
  // The squad lands beside the machine, with an inner gate ahead.
  const ahead = outward(keep[0]);
  // The way out is on the road inside the outer wall, along from a gate as far as that gate's own use never covers it.
  const by = shuffled(plan.gates, r)[0]!,
    away = outward(by),
    along = r() < 0.5 ? -17 : 17;
  const [core, exit] = [
    world(plan.centre),
    world({ x: by.x - away.x * 10.5 - away.z * along, z: by.z - away.z * 10.5 + away.x * along }),
  ];
  const gates = [...plan.gates, ...keep].map((gate) => ({
    ...world(gate),
    turn: faces(outward(gate)),
    inner: keep.includes(gate),
  }));
  return {
    landing: { ...world({ x: plan.centre.x + ahead.x * 7, z: plan.centre.z + ahead.z * 7 }), turn: faces(ahead) },
    ...{ core, exit, gates, finds: strew(place, parts, [core, exit, ...gates], r, level) },
    sides: edges(place),
  };
}

/** Metres from the mission's edge, inside it. */
export const holdWithin =
  ({ sides }: HoldPlan) =>
  (x: number, z: number) =>
    Math.min(...sides.map(([turn, far]) => far - Math.sin(turn) * x + Math.cos(turn) * z));

/** The orders `hold.rs` reads. */
function ordersOf({ landing, core, exit, gates, finds }: HoldPlan, seed: number, level: number) {
  const out = new Bytes();
  out.whole(form, seed | 0, arrivals[level]!, level);
  out.point(landing).turn(landing.turn).point(core).point(exit).whole(gates.length);
  for (const gate of gates) out.point(gate).turn(gate.turn).whole(Number(gate.inner));
  return out.finds(finds).done();
}

/** The region that holds the walled place `seed` makes on a planet. */
export const holdRegion = (province: Province, seed: number): Region =>
  generateRegion(province, seed, 'Fallen city', 1024, planHold);

/** The hold of such a region at a difficulty, 0 to 4. The same region always makes the same one. */
export function holdGround(region: Region, level: number): HoldGround {
  const { seed } = region,
    place = heldPlace(region)!,
    near = reach - apron / 2;
  // Only what stands on the ground the rules are given.
  const parts = partsWithin(
    region,
    place,
    near * Math.SQRT2,
    ({ x, z }) => Math.max(Math.abs(x - place.x), Math.abs(z - place.z)) < near,
  );
  const hold = planOf(place, place.plan.keep!.gates, parts, seed, level),
    samples = new Samples(region, place, reach);
  return {
    ...{ region, place, parts, hold, samples, facing: hold.landing.turn },
    land: samples.land(hold.sides, parts),
    orders: ordersOf(hold, seed, level),
  };
}
