// Four commanders, one set of walls. Outside a compartment the samples themselves are closed, so
// reinforcements and adaptive navigation cannot take a shortcut through the void between rooms.
import { elevation, lift, floors } from './shiftStrata.ts';
import { arrivals } from '../../platform/difficulty.ts';
import { deck, opening, planExpedition, wall, type ExpeditionPlan, type Side, type Role } from './expeditionPlan.ts';
import type { FieldPart } from './fieldDamage.ts';
import { landscape, step, type XZ } from './land.ts';
import { Bytes, Samples, type MissionGround } from './missionGround.ts';
import type { Province } from './provinces.ts';
import type { Region } from './regions.ts';

export interface ExpeditionGround extends MissionGround {
  readonly shift: ExpeditionPlan;
  readonly samples: Samples;
}

const roles: Role[] = ['arrival', 'relay', 'roll', 'box', 'release'];
function orders(p: ExpeditionPlan) {
  const bytes = new Bytes();
  const venue = { wreck: 0, cave: 1, derelict: 2 };
  bytes
    .whole(4, p.seed, arrivals[p.level]!, p.level, venue[p.site])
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
  return bytes.finds(p.finds).done();
}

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
    for (const c of room.cover) solid(c.x, c.z, c.w, c.d, c.h);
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
    reserved: new Uint8Array(n),
    heights,
    lanes: new Float32Array(n),
    height,
    raw: height,
    roadDistance: () => Infinity,
  };
}

export function expeditionGround(province: Province, seed: number, level: number): ExpeditionGround {
  const shift = planExpedition(seed, level),
    parts = structure(shift),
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
  const land = samples.land(sides, parts, new Uint8Array(samples.shut.length).fill(1), true);
  return { region, shift, samples, parts, land, facing: 0, orders: orders(shift) };
}
