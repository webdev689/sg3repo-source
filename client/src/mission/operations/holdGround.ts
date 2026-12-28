// A mission to hold a walled place, as the rules are given it: the ground round the place, what is solid on it, and
// where the machine, the gates and the way out are. The page and a room each make it from the mission's seed, in the
// whole numbers `land.rs` and `hold.rs` read. A page whose own comes out otherwise takes the room's.
import type { FieldOrder } from '../../../../shared/war/cause.ts';
import { fieldOrders, localLine, sections } from './fieldOrders.ts';
import { searchPlaces } from './searchPlaces.ts';
import { type Find, findsAt, pile } from '../../../../shared/missionPay.ts';
import { apron, type CityPlace } from './cityPlace.ts';
import type { City, Rect } from './cityPlan.ts';
import { standsWhole, type FieldPart } from './fieldDamage.ts';
import { heldPlace, planHold } from './holdPlan.ts';
import { distance, random, shuffled, type XZ } from './land.ts';
import { OpenGround } from './sortiePlan.ts';
import { bearing, Bytes, partsWithin, type MissionGround } from './missionGround.ts';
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
  readonly containers: readonly Find[];
  /** The mission's edge: each way out over it, and how far off that is. */
  readonly sides: readonly (readonly [number, number])[];
}
export interface HoldGround extends MissionGround {
  readonly field: FieldOrder;
  readonly positions: readonly XZ[];
  readonly place: CityPlace;
  readonly hold: HoldPlan;
  readonly samples: OpenGround;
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

/** What there is to find: the Shards and the weapon in the alleys between buildings, and the Alloy along the
 *  streets. */
function strew(
  { plan, world }: CityPlace,
  parts: readonly FieldPart[],
  samples: OpenGround,
  kept: readonly XZ[],
  r: () => number,
  level: number,
) {
  const street = parts.filter((part) => standsWhole(part) && !samples.aboveStreet(part));
  const clear = (at: XZ) =>
    samples.outdoors(samples.near(at)) &&
    kept.every((other) => distance(other, at) > aside) &&
    street.every(({ x, z, w, d, yaw }) => {
      const span = (w + d) / 2 + bare;
      if (Math.abs(x - at.x) > span || Math.abs(z - at.z) > span) return true;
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
  samples: OpenGround,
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
  samples.flood(samples.near(core), 1, 2);
  const finds = strew(place, parts, samples, [core, exit, ...gates], r, level);
  const sides = edges(place);
  const inside = (margin: number) => (at: XZ) =>
    sides.every(([turn, far]) => far - Math.sin(turn) * at.x + Math.cos(turn) * at.z > margin);
  const containers = searchPlaces(
    samples,
    parts,
    [...gates, ...finds],
    [core, exit, ...gates, ...finds],
    seed ^ level,
    inside(13),
    inside(0.5),
  );
  return {
    landing: { ...world({ x: plan.centre.x + ahead.x * 7, z: plan.centre.z + ahead.z * 7 }), turn: faces(ahead) },
    ...{ core, exit, gates, finds, containers, sides },
  };
}

/** Metres from the mission's edge, inside it. */
export const holdWithin =
  ({ sides }: HoldPlan) =>
  (x: number, z: number) =>
    Math.min(...sides.map(([turn, far]) => far - Math.sin(turn) * x + Math.cos(turn) * z));

/** The orders `hold.rs` reads. */
function ordersOf(
  { landing, core, exit, gates, finds, containers }: HoldPlan,
  seed: number,
  level: number,
  field: FieldOrder,
  positions: readonly XZ[],
) {
  const out = new Bytes();
  out.whole(form, seed | 0, arrivals[level]!, level);
  out.point(landing).turn(landing.turn).point(core).point(exit).whole(gates.length);
  for (const gate of gates) out.point(gate).turn(gate.turn).whole(Number(gate.inner));
  return fieldOrders(out.finds([...finds, ...containers]), field, positions);
}

/** The region that holds the walled place `seed` makes on a planet. */
export const holdRegion = (province: Province, seed: number): Region =>
  generateRegion(province, seed, 'Fallen city', 1024, planHold);

/** The hold of such a region at a difficulty, 0 to 4. The same region always makes the same one. */
export function holdGround(region: Region, level: number, field = localLine(region.seed)): HoldGround {
  const { seed } = region,
    place = heldPlace(region)!,
    near = reach - apron / 2;
  // Plan the town before adding the terrain and cover beyond its mission line.
  const parts = partsWithin(
    region,
    place,
    near * Math.SQRT2,
    ({ x, z }) => Math.max(Math.abs(x - place.x), Math.abs(z - place.z)) < near,
  );
  const samples = new OpenGround(region, place, parts, reach),
    hold = planOf(place, place.plan.keep!.gates, parts, samples, seed, level),
    within = holdWithin(hold),
    positions = sections(
      samples,
      hold.gates
        .filter((g) => !g.inner)
        .slice(0, 4)
        .map((gate) => [hold.core, gate]),
      [hold.landing, hold.exit, hold.core, ...hold.gates, ...hold.finds, ...hold.containers],
      ({ x, z }) => within(x, z) > 18,
      true,
    );
  return {
    ...{ field, positions, region, place, hold, samples, facing: hold.landing.turn },
    ...samples.survey(hold.sides, parts),
    orders: ordersOf(hold, seed, level, field, positions),
  };
}
