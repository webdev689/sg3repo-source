import type { FieldOrder } from '../../../../shared/war/cause.ts';
// The ground of a mission as the rules are given it: a patch of a region's land, what is solid on it and the mission's
// edge, in the whole numbers `land.rs` reads. The page and a room each make it from the mission's seed. A page whose
// own comes out otherwise takes the room's.
import { caches, containers, type Find, type FindKind } from '../../../../shared/missionPay.ts';
import type { Make } from './breakable.ts';
import { digs, fieldParts, partCode, type FieldPart } from './fieldDamage.ts';
import { equipRows } from './fieldFixtures.ts';
import { flightGround } from './flightGround.ts';
import { footing } from './footing.ts';
import { distance, type XZ } from './land.ts';
import type { Region } from './regions.ts';
import { structures, type Standing } from './structures.ts';

const form = 2;
/** Packet limits shared by all fieldworks, as land.rs reads them. */
export const solids = 65535,
  buildings = 1024;
/** Metres between two samples of the ground: a creature's way round a corner needs them this near. */
export const pitch = 2;
/** A Panther at the downhill limit (28 m/s in vehicle/drive.rs) for ten seconds, plus room for the hull. */
const returnSpace = 288;
/** Water deeper than this, metres, is not walked through. */
const wade = 0.5;
/** The kinds of finds, by the number the rules know each by (`spoils.rs`). */
const findKinds: readonly FindKind[] = ['alloy', 'shards', 'weapon'];

/** What a mission is played on, and what the rules are given of it. */
export interface MissionGround {
  readonly field?: FieldOrder;
  /** The way the squad faces as it lands. */
  readonly facing: number;
  readonly region: Region;
  /** The solids, in the order the rules number them. */
  readonly parts: readonly FieldPart[];
  readonly land: Uint8Array;
  readonly orders: Uint8Array;
}

/** Little-endian numbers, one after another. */
export class Bytes {
  // A dense city's thousands of solids used to allocate one JavaScript number per byte.
  private bytes = new Uint8Array(512);
  private length = 0;
  private reserve(count: number) {
    if (this.length + count <= this.bytes.length) return;
    const next = new Uint8Array(Math.max(this.length + count, 2 * this.bytes.length));
    next.set(this.bytes);
    this.bytes = next;
  }
  /** Whole numbers of four bytes. */
  whole(...values: number[]) {
    this.reserve(4 * values.length);
    for (const value of values) {
      const word = Math.round(value);
      for (let shift = 0; shift < 32; shift += 8) this.bytes[this.length++] = word >> shift;
    }
    return this;
  }
  metres(...values: number[]) {
    return this.whole(...values.map((value) => value * 1000));
  }
  point({ x, z }: XZ) {
    return this.metres(x, z);
  }
  turn(radians: number) {
    return this.whole(radians * 1e6);
  }
  /** What there is to find, as `Finds::read` takes it. */
  finds(all: readonly Find[]) {
    this.whole(all.length);
    for (const find of all) {
      const code = find.container
        ? findKinds.length + containers.indexOf(find.container)
        : findKinds.indexOf(find.kind);
      // A second range of container codes adds floor and solid identity. Piles and old ground caches keep their format.
      const fixed = find.container && find.y !== undefined && find.solid !== undefined;
      // Two further ranges keep the floor distinction and append a stock profile.
      // Ground without a profile still serialises byte for byte as before.
      const profile = find.container && find.cache;
      this.whole(code + (fixed ? containers.length : 0) + (profile ? containers.length * 2 : 0), find.count).point(
        find,
      );
      if (find.container) this.turn(find.yaw ?? 0);
      if (fixed) this.metres(find.y).whole(find.storey ?? 0, find.solid);
      if (profile) this.whole(caches.indexOf(profile));
    }
    return this;
  }
  centimetres(metres: number) {
    const value = Math.max(-32768, Math.min(32767, Math.round(metres * 100)));
    this.reserve(2);
    this.bytes[this.length++] = value;
    this.bytes[this.length++] = value >> 8;
  }
  byte(value: number) {
    this.reserve(1);
    this.bytes[this.length++] = value;
  }
  done() {
    return this.bytes.slice(0, this.length);
  }
}

/** The way a vector points, clockwise from north. */
export const bearing = ({ x, z }: XZ) => Math.atan2(x, -z);

/** A square of a region's land, a sample every `pitch` metres each way. */
export class Samples {
  readonly region: Region;
  readonly west: number;
  readonly north: number;
  readonly side: number;
  readonly heights: Float64Array;
  /** Closed to planned routes. 1 is a mountainside, and 2 is water over the knees. */
  readonly shut: Uint8Array;

  private readonly terrain: boolean;

  /** The square `reach` metres each way round a point, or as near it as the region's own edge allows. */
  constructor(region: Region, at: XZ, reach: number, terrain = false) {
    this.terrain = terrain;
    const furthest = region.radius - reach,
      corner = (v: number) => Math.min(furthest, Math.max(-furthest, Math.round(v / pitch) * pitch)) - reach,
      steep = footing(region);
    [this.region, this.west, this.north] = [region, corner(at.x), corner(at.z)];
    this.side = (2 * reach) / pitch + 1;
    this.heights = new Float64Array(this.side * this.side);
    this.shut = new Uint8Array(this.side * this.side);
    for (let id = 0; id < this.heights.length; id++) {
      const { x, z } = this.place(id);
      this.heights[id] = region.bed(x, z);
      this.shut[id] = this.heights[id]! < -wade ? 2 : Number(steep(x, z));
    }
  }
  place(id: number): XZ {
    return { x: this.west + (id % this.side) * pitch, z: this.north + Math.floor(id / this.side) * pitch };
  }
  /** The sample nearest a point, or -1 off the square. */
  near({ x, z }: XZ) {
    const [i, j] = [Math.round((x - this.west) / pitch), Math.round((z - this.north) / pitch)];
    return Math.min(i, j) < 0 || Math.max(i, j) >= this.side ? -1 : j * this.side + i;
  }

  /** The ground the rules read and the very same solids to draw. Each side gives the bearing out and how far. `indoors`
   *  nothing lies beyond the walls and nothing flies. */
  survey(
    sides: readonly (readonly [number, number])[],
    planned: readonly FieldPart[],
    paved?: Uint8Array,
    indoors = false,
  ) {
    // Extend only the physical ground. Keep map pixels, landing candidates, routes and foundations on their
    // original grid. The extra rows and columns use the same region heights, mountains, water and soil.
    const out = new Bytes(),
      padding = indoors ? 0 : returnSpace / pitch,
      side = this.side + 2 * padding,
      west = this.west - padding * pitch,
      north = this.north - padding * pitch,
      east = west + (side - 1) * pitch,
      south = north + (side - 1) * pitch,
      flags = new Uint8Array(side * side),
      steep = footing(this.region),
      city = this.region.landmarks.find((place) => place.city)?.city;
    out.whole(form).metres(west, north, pitch).whole(side, side);
    // Both grids have the same pitch. Reuse the original samples by index, without a point lookup at every cell.
    for (let row = 0; row < side; row++) {
      const j = row - padding,
        z = north + row * pitch;
      for (let col = 0; col < side; col++) {
        const i = col - padding,
          x = west + col * pitch,
          inside = i >= 0 && i < this.side && j >= 0 && j < this.side,
          sample = j * this.side + i,
          height = inside ? this.heights[sample]! : this.region.bed(x, z),
          shut = inside ? this.shut[sample]! : height < -wade ? 2 : Number(steep(x, z)),
          // Above the packet's centimetre range a clipped peak would otherwise be walkable from underneath.
          high = !inside && height > 327.67;
        out.centimetres(height);
        // The route graph keeps bit 0. Physical contacts can refine coarse cliff
        // and water samples on their actual triangle. Authored closures stay hard.
        const terrain = this.terrain && !high ? (shut === 1 ? 8 : shut === 2 ? 32 : 0) : 0;
        flags[row * side + col] =
          Number(shut > 0 || high) +
          2 * Number((inside && paved?.[sample]) || !digs(this.region, x, z, height)) +
          terrain +
          // Whoever drops into a city's cutting goes out beneath its bridges, which no planned route does.
          16 * Number(!!city?.sunk(x, z));
      }
    }
    for (const flag of flags) out.byte(flag);
    out.whole(sides.length);
    for (const [turn, far] of sides) out.turn(turn).metres(far);
    // Append cover after the fieldworks so the solid numbers in orders, cabinets and damage stay valid.
    const at = { x: (west + east) / 2, z: (north + south) / 2 },
      far = Math.hypot(east - at.x + 8, south - at.z + 8),
      near = ({ x, z }: XZ) => x > west - 8 && z > north - 8 && x < east + 8 && z < south + 8,
      known = new Set(planned.map(({ id }) => id)),
      parts = indoors
        ? planned
        : equipRows(planned.concat(partsWithin(this.region, at, far, near).filter(({ id }) => !known.has(id))), solids);
    out.whole(parts.length);
    for (const part of parts) {
      const { x, y, z, w, h, d, yaw } = part;
      out.whole(partCode(part)).metres(x, y, z, w, h, d).turn(yaw);
    }
    const buildings = new Map<string, { first: number; make: Make; stages: number[] }>();
    for (const [first, { built }] of parts.entries()) {
      if (!built) continue;
      const known = buildings.get(built.of);
      if (known) known.stages.push(built.stages);
      else buildings.set(built.of, { first, make: built.make, stages: [built.stages] });
    }
    out.whole(buildings.size);
    for (const { first, make, stages } of buildings.values())
      out
        .whole(first, stages.length, make.strength, make.least, Number(!!make.metal) + 2 * Number(!!make.stays))
        .whole(...stages);
    // Indoors there are no aircraft. Land::read ends here without the optional AIR1 flight grid.
    if (indoors) return { parts, land: out.done() };
    const bounds = [west, north, east, south] as const;
    out.whole(0x31524941); // AIR1
    for (const peak of flightGround(this.region, bounds, parts, solidsOf(this.region))) {
      out.byte(peak & 255);
      out.byte(peak >> 8);
    }
    return { parts, land: out.done() };
  }
}

const everything = new WeakMap<Region, { fixed: readonly FieldPart[]; open: readonly Standing[] }>();
/** All that is solid in a region: what can be broken and the city, and what stands in open country, place by place. */
function solidsOf(region: Region) {
  const solids = everything.get(region) ?? { fixed: fieldParts(region), open: structures(region) };
  everything.set(region, solids);
  return solids;
}

/** What stands on a mission's part of a region, none of which is over `far` metres from `at`: a row of four rails and
 *  a building each by its first. */
export function partsWithin(region: Region, at: XZ, far: number, within: (at: XZ) => boolean): FieldPart[] {
  const { fixed, open } = solidsOf(region),
    near = open.filter((place) => distance(place.at, at) <= far + place.far);
  const included = new Map<string, boolean>();
  // A searchable building brings its complete floor plan even when one cabinet lies over the survey edge.
  const grouped = (owner: string, part: XZ) => {
    if (!included.has(owner)) included.set(owner, within(part));
    return included.get(owner)!;
  };
  let rails = 0,
    row = false;
  return [
    ...fixed.filter((part) => {
      const owner = part.built?.of ?? part.building;
      if (owner) return grouped(owner, part);
      if (part.kind !== 'rail') return within(part);
      if (rails++ % 4 === 0) row = within(part);
      return row;
    }),
    ...near.flatMap(({ of, tile = '', stands }) =>
      stands.flatMap((stand, i): FieldPart[] =>
        (stand.building ? grouped(stand.building, stand) : within(stand))
          ? [{ ...stand, id: `${of}${tile}-stand-${i}`, kind: of === 'deck' ? of : 'shell', paint: 0x858581 }]
          : [],
      ),
    ),
  ];
}
