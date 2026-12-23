// A mission to hold a walled place, as the rules are given it: the ground round the place, what is solid on it, and
// where the machine, the gates and the way out are. The page and a room each make it from the mission's seed, in the
// whole numbers `land.rs` and `hold.rs` read, so both stand on the same ground to the bit.
import { apron, type CityPlace } from './cityPlace.ts';
import type { City } from './cityPlan.ts';
import { digs, fieldParts, solidKind, type FieldPart } from './fieldDamage.ts';
import { footing } from './footing.ts';
import { heldPlace, planHold } from './holdPlan.ts';
import { random, shuffled, type XZ } from './land.ts';
import { provinces } from './provinces.ts';
import { generateRegion, type Region } from './regions.ts';

const form = 1;
/** Metres of ground each way round the machine. A wave comes in from 62 m beyond a gate, and spreads 9 m. */
const reach = 192;
/** Metres between two samples of the ground: a creature's way round a corner needs them this near. */
const pitch = 2;
/** How far past the outer wall the mission's edge is: the barricades outside its gates stand 10 m out. */
const beyond = 12;
/** Water deeper than this, metres, is not walked through. */
const wade = 0.5;
/** The seconds a way out takes to arrive on Normal, the one difficulty there is so far. */
const arrival = 45;

export interface HoldGround {
  readonly region: Region;
  readonly place: CityPlace;
  /** The solids, in the order the rules number them. */
  readonly parts: readonly FieldPart[];
  readonly land: Uint8Array;
  readonly orders: Uint8Array;
}

/** Little-endian numbers, one after another. */
class Bytes {
  private readonly bytes: number[] = [];
  /** Whole numbers of four bytes. */
  whole(...values: number[]) {
    for (const value of values)
      for (let shift = 0; shift < 32; shift += 8) this.bytes.push((Math.round(value) >> shift) & 255);
    return this;
  }
  metres(...values: number[]) {
    return this.whole(...values.map((value) => value * 1000));
  }
  turn(radians: number) {
    return this.whole(radians * 1e6);
  }
  centimetres(metres: number) {
    const value = Math.max(-32768, Math.min(32767, Math.round(metres * 100)));
    this.bytes.push(value & 255, (value >> 8) & 255);
  }
  byte(value: number) {
    this.bytes.push(value);
  }
  done() {
    return Uint8Array.from(this.bytes);
  }
}

/** The way a vector points, clockwise from north. */
const bearing = ({ x, z }: XZ) => Math.atan2(x, -z);

/** A place's own directions out in the world. */
function compass({ world }: CityPlace) {
  const zero = world({ x: 0, z: 0 });
  return (x: number, z: number): XZ => {
    const to = world({ x, z });
    return { x: to.x - zero.x, z: to.z - zero.z };
  };
}

function landOf(region: Region, place: CityPlace, parts: readonly FieldPart[]) {
  const furthest = region.radius - reach,
    corner = (at: number) => Math.min(furthest, Math.max(-furthest, Math.round(at / pitch) * pitch)) - reach,
    [west, north] = [corner(place.x), corner(place.z)],
    side = (2 * reach) / pitch + 1,
    out = new Bytes(),
    steep = footing(region),
    toward = compass(place);
  out.whole(form).metres(west, north, pitch);
  out.whole(side, side);
  const heights: number[] = [],
    flags: number[] = [];
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const x = west + i * pitch,
        z = north + j * pitch,
        height = region.height(x, z);
      heights.push(height);
      flags.push(Number(height < -wade || steep(x, z)) + 2 * Number(!digs(region, x, z)));
    }
  for (const height of heights) out.centimetres(height);
  for (const flag of flags) out.byte(flag);
  const { half: wall } = place.plan;
  const edges: [number, number, number][] = [
    [0, 1, wall.z],
    [1, 0, wall.x],
    [0, -1, wall.z],
    [-1, 0, wall.x],
  ];
  out.whole(edges.length);
  for (const [x, z, far] of edges) {
    const way = toward(x, z);
    out.turn(bearing(way)).metres(way.x * place.x + way.z * place.z + far + beyond);
  }
  out.whole(parts.length);
  for (const { kind, x, y, z, w, h, d, yaw } of parts) out.whole(solidKind[kind]).metres(x, y, z, w, h, d).turn(yaw);
  return out.done();
}

function ordersOf(place: CityPlace, keep: City['gates'], seed: number) {
  const { plan, world } = place,
    toward = compass(place),
    r = random(seed ^ 0x40bd),
    out = new Bytes(),
    point = (at: XZ) => {
      const { x, z } = world(at);
      out.metres(x, z);
    };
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

/** The hold that `seed` makes on the world `province` names. The same two always make the same one. */
export function holdGround(province: number, seed: number): HoldGround {
  const region = generateRegion(provinces[province % provinces.length]!, seed, 'Fallen city', 1024, planHold),
    place = heldPlace(region)!,
    near = reach - apron / 2;
  // Only what stands on the ground the rules are given, a row of four rails by its first.
  const within = ({ x, z }: XZ) => Math.max(Math.abs(x - place.x), Math.abs(z - place.z)) < near;
  let rails = 0,
    row = false;
  const parts = fieldParts(region).filter((part) => {
    if (part.kind !== 'rail') return within(part);
    if (rails++ % 4 === 0) row = within(part);
    return row;
  });
  return {
    region,
    place,
    parts,
    land: landOf(region, place, parts),
    orders: ordersOf(place, place.plan.keep!.gates, seed),
  };
}
