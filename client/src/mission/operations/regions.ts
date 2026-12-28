import { terrainHeight } from './outerLand.ts';
import { distance, random, step, type XZ } from './land.ts';
import { earthworks } from './missionEarthworks.ts';
import type { Road, Node, Site, Operation, Station } from './layout.ts';
import type { Province, SiteKind } from './provinces.ts';
import { planTrail } from './trails.ts';
import { approach, carriageway, lot } from './missionAlignments.ts';
import type { CityPlace } from './cityPlace.ts';
import type { planCity } from './cityPlan.ts';
import { geography } from './missionGeography.ts';
import { defaults, type Shape } from './geography.ts';
import type { LandmarkKind } from './settlements.ts';
import { yardKinds, type Town, type YardKind } from './townPlan.ts';
export type Landmark = XZ & {
  y: number;
  kind: LandmarkKind;
  angle: number;
  radius: number;
  seed: number;
  access: Station;
  city?: CityPlace;
  town?: Town;
};
/** Half the width of the graded way in to a place, and of the wheel tracks worn along it, metres. The foot of the bank
 *  on either side of it is too steep to stand on, so an army has some 12 m of it. */
const wayIn = 10,
  track = 6;
/** Metres from a landmark's edge: its circle, or a city's walls. */
export const gapTo = (h: XZ & { radius: number; city?: CityPlace }, x: number, z: number) =>
  h.city ? h.city.gap(x, z) : Math.hypot(x - h.x, z - h.z) - h.radius;
export type Outskirt = XZ & { y: number; radius: number; angle: number; seed: number; kind: YardKind };
export type Region = Operation & {
  shape: Shape;
  landmarks: Landmark[];
  reserved: Uint8Array;
  tunnel: Station[];
  /** The yards that have grown along a city's gate roads. */
  outskirts: Outskirt[];
  missionSeed?: number;
};
type Geo = ReturnType<typeof geography>;
export const landmarkNames: Record<LandmarkKind, string> = {
  village: 'Town',
  wreck: 'Crashed freighter',
  checkpoint: 'Abandoned checkpoint',
  mine: 'Mine',
  convoy: 'Stranded convoy',
  power: 'Power station',
  overrun: 'Overrun town',
  evac: 'Evacuation line',
  city: 'Walled city',
  platform: 'Offshore rig',
};

function plots(geo: Geo, roads: Road[], sites: Site[], seed: number) {
  const r = random(seed ^ 0xcd29812);
  const land: Landmark[] = [];
  const kinds: LandmarkKind[] = ['village', 'mine', 'power', 'wreck', 'overrun', 'convoy', 'evac', 'checkpoint'];
  const all = roads.flatMap((road) => road.line.filter((_, i) => i % 5 === 0));
  const range = geo.scale * 1024;
  const access = roads.flatMap((road) =>
    road.line.flatMap((p, i, line) => {
      if (i < 12 || i >= line.length - 14 || p.bridge || i % 5) return [];
      const a = line[i - 1]!,
        b = line[i + 1]!;
      const angle = Math.atan2(b.z - a.z, b.x - a.x);
      return [{ p, angle }];
    }),
  );
  for (const kind of kinds) {
    let parcel: Landmark | undefined;
    // A town asks for the widest ground the country has. Everything else needs one clearing.
    for (const radius of kind === 'village' || kind === 'overrun' ? [68, 56, 42] : [42]) {
      if (parcel) break;
      let best = Infinity;
      for (let i = 0; i < 430; i++) {
        const { p, angle } = access[Math.floor(r() * access.length)]!;
        const yaw = angle + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.5;
        const reach = radius + 32 + r() * (kind === 'checkpoint' ? 24 : 94);
        const x = p.x + Math.sin(yaw) * reach,
          z = p.z - Math.cos(yaw) * reach;
        if (Math.max(Math.abs(x), Math.abs(z)) > range - radius - 22) continue;
        const v = { x, z };
        if (geo.place && geo.place.gap(x, z) < radius + 64) continue;
        if (
          sites.some((s) => distance(s, v) < radius + 84) ||
          land.some((s) => distance(s, v) < s.radius + radius + 69)
        )
          continue;
        if (all.some((q) => distance(q, v) < radius + 32)) continue;
        const natural = geo.raw(x, z);
        const slope = Math.abs(natural - geo.raw(x + 32, z + 6)) + Math.abs(natural - geo.raw(x - 14, z - 26));
        const value =
          3 * Math.abs(natural - p.y) +
          0.61 * slope +
          Math.max(0, 6 - natural) * 15 +
          r() * 10 +
          (kind === 'mine' ? -p.y * 0.32 : 0);
        if (value >= best) continue;
        best = value;
        const height = Math.max(4, Math.min(p.y + 6, Math.max(p.y - 6, natural)));
        parcel = { x, z, y: height, access: p, kind, angle: yaw, radius, seed: seed + land.length * 1879 };
      }
    }
    if (parcel) land.push(parcel);
  }
  if (geo.land.formation === 'Sea cliffs' || geo.land.formation === 'Archipelago') {
    let best = Infinity;
    let rig: Landmark | undefined;
    for (let i = 0; i < 310; i++) {
      const { p } = access[Math.floor(r() * access.length)]!,
        yaw = r() * 6.28318,
        dist = 197 + 245 * r();
      const x = p.x + Math.sin(yaw) * dist,
        z = p.z - Math.cos(yaw) * dist;
      if (Math.max(Math.abs(x), Math.abs(z)) > range - 76) continue;
      if (
        geo.raw(x, z) > -6 ||
        [0, 1, 2, 3, 4, 5, 6, 7].some(
          (j) => geo.raw(x + 64 * Math.sin(j * 0.7854), z + 64 * Math.cos(j * 0.7854)) > -0.5,
        )
      )
        continue;
      if ([...all, ...sites, ...land].some((q) => distance({ x, z }, q) < 124)) continue;
      if (dist >= best) continue;
      best = dist;
      rig = { x, z, y: 5, kind: 'platform', radius: 43, angle: yaw, seed: seed + 711, access: p };
    }
    if (rig) land.push(rig);
  }
  return land;
}
/** Two yards to a gate where the ground allows, one on either side of its road and level with it. */
function roadside(
  place: CityPlace,
  roads: Road[],
  sites: Site[],
  land: Landmark[],
  raw: Geo['raw'],
  seed: number,
): Outskirt[] {
  const r = random(seed ^ 0x51d0ad);
  const yards: Outskirt[] = [];
  const first = Math.floor(r() * yardKinds.length);
  const far = roads.filter((road) => !road.street).flatMap((road) => road.line);
  place.corners.slice(0, 4).forEach((gate, i) => {
    const inner = place.corners[i + 4]!,
      l = distance(gate, inner),
      ux = (gate.x - inner.x) / l,
      uz = (gate.z - inner.z) / l;
    for (const s of [-1, 1])
      for (const [radius, out] of [
        [31, 54],
        [31, 72],
        [25, 48],
        [25, 80],
      ] as const) {
        const along = { x: gate.x + ux * out, z: gate.z + uz * out },
          reach = radius + 16;
        const x = along.x - uz * s * reach,
          z = along.z + ux * s * reach;
        const y = far.reduce((a, b) => (distance(a, along) < distance(b, along) ? a : b)).y;
        // Floors at two heights need the bank between them that `earthworks` lays.
        const near = (p: XZ & { y: number }, size: number) =>
          distance(p, { x, z }) < radius + size + (Math.abs(p.y - y) < 0.02 ? 12 : 33);
        if (
          raw(x, z) < 1 ||
          Math.abs(raw(x, z) - y) > 26 ||
          far.some((p) => distance(p, { x, z }) < radius + 14) ||
          sites.some((p) => near(p, 28)) ||
          land.some((p) => !p.city && near(p, p.radius)) ||
          yards.some((p) => near(p, p.radius))
        )
          continue;
        const kind = yardKinds[(first + yards.length) % yardKinds.length]!;
        // Its front, +z in its own frame, is turned to the road.
        yards.push({
          x,
          z,
          y,
          radius,
          kind,
          angle: Math.atan2(along.x - x, -(along.z - z)) + Math.PI,
          seed: seed + 4001 * (yards.length + 1),
        });
        break;
      }
  });
  return yards;
}
// A street is level and straight between its corners, at the same 4 m stations as a road.
function street(from: number, to: number, corners: XZ[], y: number): Road {
  const line: Station[] = [{ ...corners[0]!, y, bridge: false }];
  let length = 0;
  for (let i = 1; i < corners.length; i++) {
    const a = corners[i - 1]!,
      b = corners[i]!,
      run = distance(a, b),
      n = Math.ceil(run / 4);
    length += run;
    for (let j = 1; j <= n; j++)
      line.push({ x: a.x + ((b.x - a.x) * j) / n, z: a.z + ((b.z - a.z) * j) / n, y, bridge: false });
  }
  return { from, to, line, length, minor: false, street: true };
}

export function generateRegion(
  province: Province,
  seed: number,
  shape: Shape = defaults[province.terrain],
  radius: 1024 | 1472 = 1024,
  /** Plans the walled place of a fallen city's region. */
  town?: typeof planCity,
): Region {
  const geo = geography(province, seed, shape, radius, town);
  const { land, raw, positions, links, plan, place } = geo;
  const gate = place ? positions.length - place.corners.length : Infinity;
  const r = random(seed ^ 0xb4524);
  const nodes: Node[] = positions.map((p, id) => ({
    ...p,
    id,
    y:
      place && id >= gate
        ? place.y
        : Math.max(8, Math.min(shape === 'Archipelago' ? 17 : 92, raw(p.x, p.z) * 0.83 + 2)),
  }));
  // Reserve an approach at both ends and lower neighbouring junctions together.
  for (let k = 0; k < nodes.length; k++) {
    for (const [first, second] of links) {
      const a = nodes[first]!,
        b = nodes[second]!;
      const reach = (distance(a, b) - 65) * 0.126;
      a.y = Math.min(a.y, b.y + reach);
      b.y = Math.min(b.y, a.y + reach);
    }
  }
  const roads = links.map(([a, b]) => {
    if (!place || b < gate || b >= gate + 4) return carriageway(geo, nodes[a]!, nodes[b]!, r);
    const from = nodes[b]!,
      inner = place.corners[b - gate + 4]!,
      k = 96 / distance(from, inner);
    return approach(geo, nodes[a]!, { x: from.x + (from.x - inner.x) * k, z: from.z + (from.z - inner.z) * k }, from);
  });
  const sites: Site[] = [];
  const roles: SiteKind[] = ['works', 'siphon', 'relay', 'cache'];
  for (let i = 3; i >= 1; i--) {
    const j = Math.floor(r() * (i + 1));
    [roles[i], roles[j]] = [roles[j]!, roles[i]!];
  }
  const first = Math.floor(r() * 6),
    last = (first + 2 + Math.floor(r() * 3)) % 6;
  for (const [k, index] of plan.pad.entries()) {
    const a = nodes[index]!,
      kind = k === first ? 'drop' : k === last ? 'dock' : roles.pop()!;
    const point = { ...lot(geo, a, nodes, roads, r, kind === 'relay'), id: nodes.length };
    const road = carriageway(geo, a, point, r, true);
    const p = road.line.at(-6)!;
    const priority =
      kind === 'drop'
        ? 'Insertion'
        : kind === 'dock'
          ? 'Extraction'
          : kind === 'relay' || kind === 'works'
            ? 'Primary'
            : 'Optional';
    const s: Site = { ...point, kind, priority, angle: Math.atan2(point.x - p.x, p.z - point.z) };
    sites.push(s);
    nodes.push(s);
    roads.push(road);
  }
  const landmarks = plots(geo, roads, sites, seed);
  if (place) {
    const { x, y, z, angle, plan: town } = place;
    const access = { ...place.corners[0]!, y, bridge: false };
    const radius = Math.hypot(town.half.x, town.half.z);
    landmarks.unshift({ x, y, z, angle, radius, kind: 'city', seed: place.seed, access, city: place });
    for (const { from, to, line } of place.streets) roads.push(street(gate + from, gate + to, line, y));
  }
  const outskirts = place ? roadside(place, roads, sites, landmarks, raw, seed) : [];
  // Later pads cut into earlier ones. The city comes first, as its slopes run out under the sites and yards round it.
  const pads = [
    ...landmarks.filter((h) => h.city),
    ...sites,
    ...landmarks.filter((h) => !h.city && h.kind !== 'platform'),
    ...outskirts,
  ];
  const { field: open, low, high, heights, lanes } = earthworks(roads, pads, raw, radius);
  const count = radius / 2 + 1,
    reserved = new Uint8Array(count * count);
  /** Every corner of the grid within `far` metres of a point, each way. */
  const round = (at: XZ, far: number, each: (x: number, z: number, k: number) => void) => {
    const first = (v: number) => Math.max(0, Math.ceil((v - far + radius) / step)),
      last = (v: number) => Math.min(count - 1, Math.floor((v + far + radius) / step));
    for (let j = first(at.z); j <= last(at.z); j++)
      for (let i = first(at.x); i <= last(at.x); i++) each(i * step - radius, j * step - radius, j * count + i);
  };
  if (place)
    round(place, Math.hypot(place.plan.half.x, place.plan.half.z) + 11, (x, z, k) => {
      const gap = place.gap(x, z);
      if (gap < 10) reserved[k] = 2;
      if (gap === 0) heights[k] = place.bed(x, z);
    });
  for (const h of outskirts)
    round(h, h.radius + 7, (x, z, k) => {
      if (Math.hypot(x - h.x, z - h.z) < h.radius + 6) reserved[k] = 2;
    });
  const within = (x: number, z: number) => place !== undefined && place.gap(x, z) === 0;
  const field = { ...open, height: (x: number, z: number) => (within(x, z) ? place!.floor(x, z) : open.height(x, z)) };
  for (const h of landmarks) {
    if (h.kind === 'platform' || h.city) continue;
    const span = h.radius + 8;
    const dir = Math.sin(h.angle),
      back = Math.cos(h.angle);
    const reach = distance(h, h.access);
    round(h, reach + 6, (x, z, k) => {
      const u = x - h.x,
        v = z - h.z,
        down = -u * dir + v * back,
        across = Math.abs(u * back + v * dir);
      if (u * u + v * v < span * span) reserved[k] = 2;
      if (
        down > h.radius &&
        down < reach &&
        across < wayIn &&
        lanes[k]! > 11 &&
        !pads.some((p) => p !== h && Math.hypot(p.x - x, p.z - z) < ('radius' in p ? p.radius : 37) + 6)
      ) {
        reserved[k] = across < track ? 3 : 2;
        const t = Math.min(1, Math.max(0, (down - h.radius) / (reach - h.radius - 10)));
        heights[k] = h.y + (h.access.y - h.y) * t * t * (3 - 2 * t);
      }
    });
  }
  const candidates = sites
    .map((s, i) => ({ a: s, b: sites[(i + 1) % 6]! }))
    .sort((a, b) => distance(a.a, a.b) - distance(b.a, b.b));
  const trails: XZ[][] = [];
  // A footpath goes round the walls. The gates are for roads.
  const walk = { ...field, height: (x: number, z: number) => (place && place.gap(x, z) < 7 ? -1 : field.height(x, z)) };
  for (const { a, b } of candidates) {
    if (trails.length === 4) break;
    const trail = planTrail(a, b, walk, seed + a.id);
    if (trail.length) trails.push(trail);
  }
  const drop = sites[first]!,
    dock = sites[last]!;
  const primary = sites.filter((s) => s.priority === 'Primary').sort((a, b) => distance(a, drop) - distance(b, drop));
  const itinerary = [drop, ...primary, dock];
  let tunnel: Station[] = [];
  if (shape === 'Switchbacks') {
    const passage = roads[2]!.line;
    let score = -Infinity;
    for (let i = 17; i < passage.length - 34; i++) {
      const p = passage[i]!,
        height = raw(p.x, p.z) - p.y;
      if (height > score) {
        score = height;
        tunnel = passage.slice(i - 9, i + 19);
      }
    }
  }
  const height = terrainHeight(radius, field.height, raw);
  return {
    province,
    seed,
    land,
    shape,
    raw,
    nodes,
    roads,
    sites,
    trails,
    itinerary,
    heights,
    lanes,
    low,
    high,
    ...field,
    height,
    bed: (x, z) => (within(x, z) ? place!.base(x, z) : height(x, z)),
    radius,
    landmarks,
    reserved,
    tunnel,
    outskirts,
  };
}
