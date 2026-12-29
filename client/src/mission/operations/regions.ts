import type { Bunker } from './bunker.ts';
import { weatherRock, underfoot, type Detail } from './rockRelief.ts';
import type { SharedLand } from './watershed.ts';
import { terrainHeight } from './outerLand.ts';
import { mix, sm } from '../field/kit.ts';
import { distance, random, step, type XZ } from './land.ts';
import { earthworks, type Road, type Node, type Site, type Operation, type Station } from './layout.ts';
import type { Province, SiteKind } from './provinces.ts';
import { planTrail } from './trails.ts';
import { estimate, junctionLevels } from './roadBudget.ts';
import { network } from './network.ts';
import { approach, carriageway, lot } from './alignments.ts';
import type { CityPlace } from './cityPlace.ts';
import type { planCity } from './cityPlan.ts';
import { geography, defaults, type Shape } from './geography.ts';
import type { LandmarkKind } from './settlements.ts';
import { yardKinds, type Town, type YardKind } from './townPlan.ts';
import { bench, foundation, onSlope, terraces } from './foundation.ts';
import { coveredPasses } from './pass.ts';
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
  /** Only the active survey has a service cut, never the region shared across modes. */
  shelter?: Bunker;
  shape: Shape;
  landmarks: Landmark[];
  reserved: Uint8Array;
  /** The continuous passage used by the survey camera, then any independent bores. */
  tunnel: Station[];
  otherPasses: Station[][];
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
  const works = sites.find((s) => s.kind === 'works')!;
  for (const kind of kinds) {
    let parcel: Landmark | undefined;
    let best = Infinity;
    // Leave a town room to grow. A cramped valley can support a smaller
    // settlement without sacrificing the entire hillside for its outer houses.
    for (const radius of kind === 'village' || kind === 'overrun' ? [68, 56, 42] : [42]) {
      if (parcel && best < 30) break;
      const count = radius === 68 ? 1260 : 630;
      for (let i = 0; i < count; i++) {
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
        if (all.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < (radius + 32) ** 2)) continue;
        const { y, cost } = bench(geo.raw, x, z, radius, p.y, reach);
        const midX = (x + p.x) / 2,
          midZ = (z + p.z) / 2;
        const entry = geo.raw(midX, midZ);
        const approach = Math.abs(entry - (p.y + y) / 2) * 1.5 + Math.max(0, 2 - entry) * 7;
        const wet = geo.habitat(x, z);
        // Farms need moisture. A power station values a short line to the works. Mines look for a rock face.
        const fit =
          kind === 'village'
            ? Math.abs(0.65 - wet) * 18
            : kind === 'power'
              ? distance(works, v) * 0.012
              : kind === 'mine'
                ? -Math.min(36, geo.raw(x + Math.sin(yaw) * 96, z - Math.cos(yaw) * 96) - y) * 0.47
                : Math.max(0, wet - 0.65) * 16;
        const size = kind === 'village' || kind === 'overrun' ? (68 - radius) * 0.62 : 0;
        const value = cost + approach + fit + size + r() * 3;
        if (value >= best) continue;
        best = value;
        parcel = { x, z, y, access: p, kind, angle: yaw, radius, seed: seed + land.length * 1879 };
      }
    }
    if (parcel?.kind === 'village') parcel.town = onSlope(parcel, geo.raw);
    if (parcel) land.push(parcel);
  }
  if (geo.land.formation === 'Sea cliffs' || geo.land.formation === 'Archipelago') {
    let best = Infinity;
    let rig: Landmark | undefined;
    for (let i = 0; i < 1200; i++) {
      const { p } = access[Math.floor(r() * access.length)]!,
        yaw = r() * 6.28318,
        dist = 197 + (i < 310 ? 245 : 720) * r();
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
    for (const s of [-1, 1]) {
      let best = Infinity;
      let yard: Outskirt | undefined;
      for (const [radius, out] of [
        [31, 64],
        [31, 82],
        [25, 56],
        [25, 78],
        [25, 98],
        [25, 112],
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
          place.gap(x, z) < radius + 53 ||
          far.some((p) => distance(p, { x, z }) < radius + 14) ||
          sites.some((p) => near(p, 28)) ||
          land.some((p) => !p.city && near(p, p.radius)) ||
          yards.some((p) => near(p, p.radius))
        )
          continue;
        const kind = yardKinds[(first + yards.length) % yardKinds.length]!;
        // Its front, +z in its own frame, is turned to the road.
        const score = bench(raw, x, z, radius, y, 0).cost + (31 - radius) * 0.9 + out * 0.035;
        if (score >= best) continue;
        best = score;
        yard = {
          x,
          z,
          y,
          radius,
          kind,
          angle: Math.atan2(along.x - x, -(along.z - z)) + Math.PI,
          seed: seed + 4001 * (yards.length + 1),
        };
      }
      if (yard) yards.push(yard);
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

function survey(geo: Geo, seed: number) {
  const { raw, positions, links, plan, place } = geo;
  const gate = place ? positions.length - place.corners.length : Infinity;
  const r = random(seed ^ 0xb4524);
  const nodes: Node[] = positions.map((p, id) => ({
    ...p,
    id,
    y: place && id >= gate ? place.y : Math.max(7, raw(p.x, p.z)),
  }));
  junctionLevels(nodes, links, gate);
  const lines: [XZ, XZ][] = [];
  const trunks = links.map(([i, j]) => {
    const a = nodes[i]!,
      b = nodes[j]!;
    if (!place || j < gate) {
      lines.push([a, b]);
      return { a, b };
    }
    const inner = place.corners[j - gate + 4]!,
      k = 96 / distance(b, inner);
    const via = { x: b.x + (b.x - inner.x) * k, z: b.z + (b.z - inner.z) * k };
    lines.push([a, via], [via, b]);
    return { a, b, via };
  });
  const parcels = plan.pad.map((i) => {
    const a = nodes[i]!;
    const point = { ...lot(geo, a, nodes, lines, r), id: nodes.length };
    lines.push([a, point]);
    nodes.push(point);
    return point;
  });
  const roads = trunks.map(({ a, b, via }) =>
    via ? approach(geo, a, via, b) : carriageway(geo, a, b, lines, parcels),
  );
  const spurs = parcels.map((point, i) => carriageway(geo, nodes[plan.pad[i]!]!, point, lines, parcels, 'spur'));
  roads.push(...spurs);

  // Choose the order only after all six places and their approaches are known.
  const available = parcels.map((_p, i) => i),
    roles: SiteKind[] = [];
  const assign = (kind: SiteKind, score: (p: Node, i: number) => number) => {
    const best = available.reduce((a, b) => (score(parcels[a]!, a) >= score(parcels[b]!, b) ? a : b));
    roles[best] = kind;
    available.splice(available.indexOf(best), 1);
    return best;
  };
  const broad = (p: Node) => -Math.abs(raw(p.x, p.z) - p.y) - geo.habitat(p.x, p.z) * 6;
  const first = assign('drop', broad);
  const last = assign('dock', (p) => distance(p, parcels[first]!) + broad(p) * 13);
  assign('relay', (p) => p.y);
  assign('siphon', (p) => geo.habitat(p.x, p.z) * 28 - p.y);
  assign('works', (_p, i) => links.filter((link) => link.includes(plan.pad[i]!)).length);
  assign('cache', () => 0);
  const sites: Site[] = parcels.map((point, i) => {
    const kind = roles[i]!;
    const p = spurs[i]!.line.at(-6)!;
    const priority =
      kind === 'drop'
        ? 'Insertion'
        : kind === 'dock'
          ? 'Extraction'
          : kind === 'relay' || kind === 'works'
            ? 'Primary'
            : 'Optional';
    const site: Site = { ...point, kind, priority, angle: Math.atan2(point.x - p.x, p.z - point.z) };
    nodes[point.id] = site;
    return site;
  });
  return { nodes, roads, sites, first, last, gate, impact: estimate(roads, sites, raw) };
}

/** Keep the same recessed streets and rock detail underfoot when a finished
 * survey arrives from another thread. Only the queries need to be rebuilt. */
export function streetFloor(surface: Operation['height'], place?: CityPlace, bed = false): Operation['height'] {
  if (!place) return surface;
  const sampleCity = bed ? place.base : place.floor;
  return (x, z) => (place.gap(x, z) === 0 ? sampleCity(x, z) : surface(x, z));
}

export function regionHeight(radius: number, detail: Detail, floor: Operation['height'], raw: Operation['raw']) {
  return terrainHeight(radius, underfoot(detail, radius, floor), raw);
}

export function generateRegion(
  province: Province,
  seed: number,
  shape: Shape = defaults[province.terrain],
  radius: 1024 | 1472 = 1024,
  /** Plans the walled place of a fallen city's region. */
  town?: typeof planCity,
  saved?: SharedLand,
): Region {
  const geo = geography(province, seed, shape, radius, town, saved);
  const { land, raw, place } = geo;
  // Resolve alternate rights of way before levelling any ground or allocating
  // another height map. Reuse the same geology, watershed and city throughout.
  let best = survey(geo, seed);
  const crossing = shape === 'Archipelago' && best.impact.crossings > 0;
  for (let n = 1; n <= 5 && best.impact.cost > 36; n++) {
    const { cost, deep, crossings } = best.impact;
    if (n > 1 && cost < 49 && (deep < 1600 || crossings < 2)) break;
    if (n > 3 && cost < 64) break;
    if (n > 4 && cost < 75) break;
    const district = network(raw, geo.habitat, shape, seed + n * 7919, radius, place, n >= 4);
    const choice = survey({ ...geo, ...district }, seed);
    if (crossing && !choice.impact.crossings) continue;
    if (choice.impact.cost < best.impact.cost) best = choice;
  }
  // A cliff can still force a very deep cut in an otherwise inexpensive
  // district. Only then compare up to five more compact plans on the same rock.
  if (!place && best.impact.peak > 54) {
    const score = ({ cost, peak }: typeof best.impact) => cost + 0.18 * Math.max(0, peak - 43) ** 2;
    for (let n = 6; n <= 10 && best.impact.peak >= 50; n++) {
      const district = network(raw, geo.habitat, shape, seed + n * 7919, radius, place, true);
      const choice = survey({ ...geo, ...district }, seed);
      if (crossing && !choice.impact.crossings) continue;
      // A smaller outlier must not be bought with a whole valley of new earthworks.
      if (
        choice.impact.peak < best.impact.peak &&
        choice.impact.mean <= best.impact.mean * 1.16 &&
        score(choice.impact) < score(best.impact)
      )
        best = choice;
    }
  }
  const { nodes, roads, sites, first, last, gate } = best;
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
  const terrain = earthworks(roads, pads, raw, radius, land.grain);
  const { field: open, low, high, heights, lanes } = terrain;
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
  for (const h of outskirts) {
    const { gap } = foundation(h);
    round(h, h.radius + 10, (x, z, k) => {
      if (gap(x, z) < h.radius + 6) reserved[k] = 2;
    });
  }
  const field = { ...open, height: streetFloor(open.height, place) };
  for (const h of landmarks) {
    if (h.kind === 'platform' || h.city) continue;
    terraces(h, heights, radius);
    const { gap } = foundation(h);
    const dir = Math.sin(h.angle),
      back = Math.cos(h.angle);
    const reach = distance(h, h.access);
    round(h, reach + 28, (x, z, k) => {
      const u = x - h.x,
        v = z - h.z,
        down = -u * dir + v * back,
        across = Math.abs(u * back + v * dir);
      if (gap(x, z) < h.radius + 5 + 6 * land.grain(x, z)) reserved[k] = 2;
      if (
        down > h.radius &&
        down < reach &&
        across < wayIn + 18 &&
        lanes[k]! > 11 &&
        !pads.some((p) => p !== h && Math.hypot(p.x - x, p.z - z) < ('radius' in p ? p.radius : 37) + 6)
      ) {
        if (across < wayIn) reserved[k] = across < track ? 3 : 2;
        const t = Math.min(1, Math.max(0, (down - h.radius) / (reach - h.radius - 10)));
        const grade = mix(h.y, h.access.y, sm(t));
        const limit = wayIn + 8 + 10 * land.grain(x, z);
        const weight = 1 - sm((across - wayIn) / (limit - wayIn));
        heights[k] = mix(heights[k]!, grade, weight);
      }
    });
  }
  const detail = weatherRock(province, seed, heights, lanes, reserved, sites, raw.data, radius, place);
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
  const [tunnel = [], ...otherPasses] = coveredPasses(roads, landmarks, raw, shape === 'Switchbacks');
  const height = regionHeight(radius, detail, field.height, raw);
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
    detail,
    height,
    bed: streetFloor(height, place, true),
    radius,
    landmarks,
    reserved,
    tunnel,
    otherPasses,
    outskirts,
  };
}
