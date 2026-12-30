// Four commanders, one set of walls. Outside a compartment the samples themselves are closed, so
// reinforcements and adaptive navigation cannot take a shortcut through the void between rooms.
import { After, AFTER_TAG } from '../../../../shared/war/aftermath.ts';
import type { Find } from '../../../../shared/missionPay.ts';
import { cacheCover, fitStores } from './shiftStorage.ts';
import { elevation, lift, floors, tier } from './shiftStrata.ts';
import { glassParts } from './shiftGlass.ts';
import { galleryParts } from './shiftGalleries.ts';
import { arrivals } from '../../platform/difficulty.ts';
import { deck, opening, planExpedition, wall, type ExpeditionPlan, type Side, type Role } from './expeditionPlan.ts';
import type { FieldPart } from './fieldDamage.ts';
import { landscape, step, type XZ } from './land.ts';
import { Bytes, Samples, type MissionGround } from './missionGround.ts';
import type { Province } from './provinces.ts';
import type { Region } from './regions.ts';

export interface ExpeditionGround extends MissionGround {
  readonly after?: number;
  readonly shift: ExpeditionPlan;
  readonly samples: Samples;
  readonly containers: readonly Find[];
  /** Separate from furniture. The room only reveals it when its cover is gone. */
  readonly secret?: Find;
}

const roles: Role[] = ['arrival', 'relay', 'roll', 'box', 'release'];
export function shiftArrival(level: number, after = 0) {
  if ((after & (After.engineers | After.infested)) !== after) throw new RangeError('Invalid Expedition conditions');
  return arrivals[level]! - (after & After.engineers ? 6 : 0);
}

function orders(p: ExpeditionPlan, containers: readonly Find[], after: number) {
  const bytes = new Bytes();
  const venue = { wreck: 0, cave: 1, derelict: 2 };
  bytes
    .whole(4, p.seed, shiftArrival(p.level, after), p.level, venue[p.site])
    .point(p.landing)
    .turn(0)
    .point(p.exit)
    .point(p.relay)
    .point(p.roll)
    .point(p.box)
    .point(p.release);
  for (const door of p.doors) bytes.point(door).whole(Number(door.acrossX));
  bytes.whole(p.rooms.length);
  for (const room of p.rooms) bytes.point(room).whole(roles.includes(room.role) ? roles.indexOf(room.role) : 5);
  bytes.finds([...p.finds, ...containers]);
  if (after) bytes.whole(AFTER_TAG, after);
  return bytes.done();
}

/** Stable through a correction or a second walk of the room for the warning painter. */
export const screenId = (room: number, index: number) => 'shift-cover-' + room + '-' + index;
export function structure(plan: ExpeditionPlan) {
  const { rooms, halls } = plan;
  let base = deck;
  const parts: FieldPart[] = [];
  function solid(x: number, z: number, w: number, d: number, h: number) {
    parts.push({ id: 'shift-' + parts.length, kind: 'shell', x, z, w, d, y: base + h / 2, h, yaw: 0, paint: 0x556066 });
  }
  for (const room of rooms) {
    const { x, z, w, d, h } = room;
    base = deck + elevation(plan, z);
    function side(face: Side, axis: number, width: number) {
      const across = face === 'N' || face === 'S';
      const piece = (off: number, len: number) =>
        across ? solid(x + off, axis, len, wall, h) : solid(axis, z + off, wall, len, h);
      if (!room.opens.includes(face)) return piece(0, width + wall);
      const span = (width + wall - opening) / 2;
      for (const sign of [-1, 1]) piece((sign * (opening + span)) / 2, span);
    }
    side('N', z - d / 2, w);
    side('S', z + d / 2, w);
    side('W', x - w / 2, d);
    side('E', x + w / 2, d);
    for (const [i, c] of room.cover.entries()) {
      solid(c.x, c.z, c.w, c.d, c.h);
      // Bolted machinery and loose furniture can be shot away throughout the site. Piers, load-bearing
      // rock, vault doors, lift gear and searchable furniture have their own enduring solids.
      if (!c.pier && c.kind !== 'rock' && c.kind !== 'pillar') {
        const part = parts[parts.length - 1]!;
        part.kind = 'bay';
        part.id = screenId(room.id, i);
        if (c.kind === 'bank') {
          if (room.role !== 'box') part.loose = 'console';
        } else part.loose = c.kind === 'crate' ? 'case' : c.kind;
      }
    }
    if (room.crossing) for (const pad of room.crossing.pads) solid(pad.x, pad.z, pad.w, pad.d, pad.h);
  }
  for (const { x, z, w, d, h, alongX } of halls) {
    const a = elevation(plan, z - d / 2),
      b = elevation(plan, z + d / 2);
    base = deck + Math.min(a, b);
    for (const sign of [-1, 1]) {
      const edge = (sign * (opening + wall)) / 2;
      if (alongX) solid(x, z + edge, w, wall, h);
      else solid(x + edge, z, wall, d, h + Math.abs(a - b));
    }
  }
  return parts;
}

/** The same bounds feed the vessel survey and the wide view of the field watch. */
export function boundsOf({ rooms }: ExpeditionPlan) {
  const west = Math.min(...rooms.map((r) => r.x - r.w / 2)),
    east = Math.max(...rooms.map((r) => r.x + r.w / 2)),
    north = Math.min(...rooms.map((r) => r.z - r.d / 2)),
    south = Math.max(...rooms.map((r) => r.z + r.d / 2));
  return { x: (west + east) / 2, z: (north + south) / 2, w: east - west, d: south - north };
}
export function interior(p: ExpeditionPlan) {
  // Butt-jointed rectangles have zero margin across the entire doorway. Carry each
  // hall one width into the rooms so the survey traces the jambs, not the threshold.
  // Both extensions lie inside the rooms and leave the closed samples unchanged.
  const spaces = [
    ...p.rooms,
    ...p.halls.map(({ x, z, w, d, alongX }) => ({
      x,
      z,
      w: alongX ? w + 2 * opening : w,
      d: alongX ? d : d + 2 * opening,
    })),
  ];
  return (x: number, z: number) => {
    let margin = -Infinity;
    for (const space of spaces)
      margin = Math.max(margin, Math.min(space.w / 2 - Math.abs(space.x - x), space.d / 2 - Math.abs(space.z - z)));
    return margin;
  };
}
function regionOf(province: Province, plan: ExpeditionPlan): Region {
  const { seed } = plan;
  const radius = 288,
    side = (2 * radius) / step + 1,
    n = side ** 2;
  const height = (_x: number, z: number) => deck + elevation(plan, z);
  const heights = new Float32Array(n);
  for (let j = 0; j < side; j++) heights.fill(height(0, j * step - radius), j * side, (j + 1) * side);
  const shape = 'Impact basin';
  return {
    province,
    seed,
    radius,
    shape,
    land: { ...landscape(seed), formation: shape },
    low: deck,
    high: deck + lift * (floors(plan) - 1),
    water: 0,
    nodes: [],
    roads: [],
    trails: [],
    sites: [],
    landmarks: [],
    itinerary: [],
    outskirts: [],
    tunnel: [],
    otherPasses: [],
    reserved: new Uint8Array(n),
    heights,
    lanes: new Float32Array(n),
    height,
    bed: height,
    raw: height,
    roadDistance: () => Infinity,
  };
}

function falseBottom(shift: ExpeditionPlan, parts: FieldPart[]): Find | undefined {
  const room = shift.rooms.find((r) => r.role === 'box');
  const index = cacheCover(shift);
  if (!room || index < 0) return undefined;
  const solid = parts.findIndex((part) => part.id === screenId(room.id, index) && part.kind === 'bay');
  if (solid < 0) return undefined;
  const { x, z } = room.cover[index]!;
  return {
    x,
    z,
    kind: 'alloy',
    count: 1,
    container: 'crate',
    cache: 'hold',
    solid,
    storey: tier(shift, z) - 1,
    y: deck + elevation(shift, z),
    yaw: Math.atan2(room.x - x, room.z - z),
  };
}

export function expeditionGround(
  province: Province,
  seed: number,
  level: number,
  at?: string,
  after = 0,
): ExpeditionGround {
  const shift = planExpedition(seed, level, province, at),
    parts = [...structure(shift), ...galleryParts(shift), ...glassParts(shift)],
    containers = fitStores(shift, parts),
    secret = falseBottom(shift, parts),
    region = regionOf(province, shift);
  const center = boundsOf(shift),
    reach = 2 * Math.ceil(Math.max(center.w, center.d) / 4) + 10;
  const samples = new Samples(region, center, reach),
    within = interior(shift);
  for (let id = 0; id < samples.shut.length; id++) {
    const { x, z }: XZ = samples.place(id);
    samples.shut[id] = Number(within(x, z) < 0);
  }
  const sides = Array.from({ length: 4 }, (_, n) => {
    const yaw = (n * Math.PI) / 2;
    return [yaw, Math.sin(yaw) * center.x - Math.cos(yaw) * center.z + reach - 2] as const;
  });
  const { land } = samples.survey(sides, parts, new Uint8Array(samples.shut.length).fill(1), true);
  return {
    region,
    shift,
    samples,
    parts,
    containers,
    ...(secret ? { secret } : {}),
    land,
    facing: 0,
    ...(after && { after }),
    orders: orders(shift, secret ? [...containers, secret] : containers, after),
  };
}
