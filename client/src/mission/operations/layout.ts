import { cl, mix, sm } from '../field/kit.ts';
import { distance, extent, landscape, random, sample, step, type XZ } from './land.ts';
import type { Province, SiteKind } from './provinces.ts';
import { planTrail } from './trails.ts';
import { apron, type CityPlace } from './cityPlace.ts';

export interface Node extends XZ {
  y: number;
  id: number;
}
export interface Site extends Node {
  kind: SiteKind;
  angle: number;
  priority: 'Insertion' | 'Primary' | 'Optional' | 'Extraction';
}
export interface Station extends XZ {
  y: number;
  bridge: boolean;
}
export interface Road {
  from: number;
  to: number;
  minor: boolean;
  line: Station[];
  length: number;
  /** Inside a city's walls. The city lays its own surface. */
  street?: true;
}
export type Operation = ReturnType<typeof generateOperation>;
const lengthOf = (points: XZ[]) => points.reduce((d, v, i) => d + (i ? distance(points[i - 1]!, v) : 0), 0);

// Reserve a level apron at each junction, at both abutments and in front of each
// door. Every vertical change is budgeted on the straight run. A bend only buys
// extra room. The two sweeps limit the earthworks from either end independently.
function grade(line: Station[], first: number, last: number, run: number) {
  const rise = run * 0.185;
  for (let i = first + 1; i < last; i++) {
    const h = line[i - 1]!.y;
    line[i]!.y = Math.max(h - rise, Math.min(h + rise, line[i]!.y));
  }
  for (let i = last - 1; i > first; i--) {
    const h = line[i + 1]!.y;
    line[i]!.y = Math.max(h - rise, Math.min(h + rise, line[i]!.y));
  }
  // Round crests first, then ease the last graded station into the level road.
  const heights = new Float64Array(line.length);
  for (let pass = 0; pass < 15; pass++) {
    const margin = pass < 10 ? 1 : 0;
    for (let i = first - 1; i <= last + 1; i++) heights[i] = line[i]!.y;
    for (let i = first + margin; i <= last - margin; i++)
      line[i]!.y = heights[i]! * 0.5 + 0.25 * (heights[i - 1]! + heights[i + 1]!);
  }
}

type Span = { mid: number; reach: number; deck: number };
// Fit the least expensive sweep to a reserved strip. The along-axis coordinate
// is monotone and the lateral offset eases to zero derivative at both ends.
// This keeps the approaches square at a junction even between staggered pads.
function align(
  a: Node,
  b: Node,
  raw: (x: number, z: number) => number,
  r: () => number,
  axis: XZ,
  min: number,
  max: number,
  minor: boolean,
  span?: Span,
) {
  const along = axis.x * (b.x - a.x) + axis.z * (b.z - a.z);
  const offset = (p: XZ) => axis.x * p.z - axis.z * p.x;
  const left = offset(a),
    right = offset(b);
  const length = Math.abs(along),
    steps = Math.ceil(length / step),
    run = length / steps;
  let best = Infinity,
    line: Station[] = [];
  for (let attempt = 0; attempt < (span ? 1 : 11); attempt++) {
    // The unbowed alignment is always in the strip, even at its narrowest.
    const amp = span || attempt === 10 ? 0 : (0.05 + r() * 0.12) * length * (attempt % 2 ? 1 : -1);
    const elbow = span || attempt === 10 ? 0 : (r() - 0.5) * 0.095 * length;
    const path: Station[] = [];
    let cost = 0,
      last = a.y;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        bias = Math.sin(Math.PI * t) ** 2 * (amp + elbow * Math.cos(t * 2 * Math.PI));
      const across = mix(left, right, sm(t)) + bias;
      if (across < min || across > max) {
        cost = Infinity;
        break;
      }
      const x = a.x + axis.x * along * t - axis.z * (across - left),
        z = a.z + axis.z * along * t + axis.x * (across - left);
      const h = raw(x, z),
        goal = mix(a.y, b.y, t);
      cost += Math.abs(h - goal) + Math.abs(h - last) * 1.2 + Math.max(0, 4 - h) * 15;
      last = h;
      path.push({ x, z, y: Math.max(3, mix(goal, h, 0.56)), bridge: false });
    }
    cost += (attempt === 10 ? length * 0.032 : Math.abs(amp) * 0.125) * steps;
    if (cost < best) {
      line = path;
      best = cost;
    }
  }
  const first = Math.ceil(18 / run),
    end = steps - Math.ceil((minor ? 41 : 18) / run);
  for (let i = 0; i <= first; i++) line[i]!.y = a.y;
  for (let i = end; i <= steps; i++) line[i]!.y = b.y;
  if (span) {
    for (const p of line) p.bridge = Math.abs(axis.x * p.x + axis.z * p.z - span.mid) < span.reach;
    const begin = line.findIndex((v) => v.bridge) - 3,
      finish = line.findLastIndex((v) => v.bridge) + 3;
    for (let i = begin; i <= finish; i++) line[i]!.y = span.deck;
    grade(line, first, begin, run);
    grade(line, finish, end, run);
  } else grade(line, first, end, run);
  return { from: a.id, to: b.id, minor, line, length: lengthOf(line) };
}

export function generateOperation(province: Province, seed: number) {
  const r = random(seed ^ 0xb96a2),
    land = landscape(province, seed);
  const turn = Math.floor(r() * 4),
    c = [1, 0, -1, 0][turn]!,
    s = [0, 1, 0, -1][turn]!;
  const rotate = (x: number, z: number) => ({ x: x * c - z * s, z: x * s + z * c });
  const raw = (x: number, z: number) => {
    const east = c * x + s * z;
    return land.raw(east, c * z - s * x - land.offsetZ(east));
  };
  const nodes: Node[] = [],
    roads: Road[] = [],
    sites: Site[] = [];
  const node = (x: number, z: number, y: number) => {
    const v = { ...rotate(x, z), y, id: nodes.length };
    nodes.push(v);
    return v;
  };
  // The banks follow independent shelves. Two or three cross-valley links
  // keep a way round even when a single span is lost.
  const rows = 3 + Math.floor(r() * 2),
    side = r() > 0.5 ? 1 : -1;
  const crossings = new Set([0, rows - 1]);
  const portage = land.region === 1 && province.terrain !== 'crystal';
  if (!portage && province.terrain !== 'crystal' && r() > 0.44) crossings.add(1 + Math.floor(r() * (rows - 2)));
  const zs = Array.from({ length: rows }, (_, i) => -512 + (1024 * i) / (rows - 1) + r() * 88 - 44);
  const deckLevel =
    province.terrain === 'ocean' ? 7 : province.terrain === 'crystal' || province.terrain === 'frost' ? 19 : 12;
  const spans = zs.map((z) => ({ mid: land.channel(z), reach: land.width(z) + 19, deck: deckLevel }));
  const banks = [-side, side].map((sign) =>
    zs.map((center, i) => {
      const z = center + (crossings.has(i) ? 0 : r() * 32 - 16);
      const x = sign * (265 + 110 * r()) + land.channel(z) * 0.35;
      let y = Math.max(7, Math.min(39, land.raw(x, z) * 0.67 + 4));
      if (crossings.has(i)) {
        // Move the common intersection, never just one road, when an approach
        // is too short to reach the deck from the natural bank elevation.
        const span = spans[i]!,
          limit = Math.max(0, Math.abs(x - span.mid) - span.reach - 40) * 0.175;
        y = Math.max(span.deck - limit, Math.min(span.deck + limit, y));
      }
      return node(x, z, y);
    }),
  );
  for (const bank of banks)
    for (let i = 1; i < rows; i++) {
      const a = bank[i - 1]!,
        b = bank[i]!,
        positive = c * a.x + s * a.z > 0;
      roads.push(align(a, b, raw, r, rotate(0, 1), positive ? -430 : 213, positive ? -213 : 430, false));
    }
  for (const i of crossings) {
    roads.push(align(banks[0]![i]!, banks[1]![i]!, raw, r, rotate(1, 0), -extent, extent, false, spans[i]));
  }
  const roles: SiteKind[] = ['relay', 'works', 'siphon', 'cache'];
  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [roles[i], roles[j]] = [roles[j]!, roles[i]!];
  }
  const start = r() < 0.5,
    branch = r() < 0.5,
    objective: SiteKind =
      province.terrain === 'frost' || province.terrain === 'cinder'
        ? 'works'
        : province.terrain === 'crystal'
          ? 'siphon'
          : r() < 0.5
            ? 'siphon'
            : 'works';
  const anchors = [0, 1].map((b) => [0, rows === 3 ? 1 : r() < 0.5 ? 1 : 2, rows - 1].map((j) => banks[b]![j]!));
  // In the collapsed basin, the only two transmat yards stand on the same rim.
  // Both primaries are across the fault. A squad can return by the other bridge.
  const roundTrip = land.region === 2;
  if (roundTrip) {
    const other = objective === 'works' ? 'siphon' : 'works';
    roles.splice(
      0,
      roles.length,
      ...(branch ? ([objective, 'cache', 'relay', other] as const) : (['relay', 'cache', objective, other] as const)),
    );
  }
  for (let bank = 0; bank < 2; bank++) {
    for (let j = 0; j < 3; j++) {
      const a = anchors[bank]![j]!,
        sign = bank === 0 ? -side : side;
      const insertion = bank === 0 && j === (start ? 0 : 2);
      const extraction = roundTrip ? bank === 0 && j === (start ? 2 : 0) : bank === 1 && j === (branch ? 0 : 2);
      const kind: SiteKind = insertion ? 'drop' : extraction ? 'dock' : roles.pop()!;
      const priority =
        kind === 'drop'
          ? 'Insertion'
          : kind === 'dock'
            ? 'Extraction'
            : kind === objective || kind === 'relay'
              ? 'Primary'
              : 'Optional';
      let score = Infinity,
        pad = { x: 0, y: 0, z: 0 };
      const az = c * a.z - s * a.x;
      const prev = nodes[a.id - 1],
        next = nodes[a.id + 1];
      const minZ = j === 0 ? -710 : (az + c * prev!.z - s * prev!.x) * 0.5 + 48;
      const maxZ = j === 2 ? 710 : (az + c * next!.z - s * next!.x) * 0.5 - 48;
      const lo = Math.max(minZ + 18, az - 125),
        hi = Math.min(maxZ - 18, az + 125);
      for (let k = 0; k < 24; k++) {
        const x = sign * (515 + r() * 147),
          z = mix(lo, hi, r());
        const h = land.raw(x, z),
          d = distance(a, rotate(x, z)),
          limit = (Math.abs(x - c * a.x - s * a.z) - 72) * 0.165;
        const y = Math.max(5, Math.min(a.y + limit, Math.max(a.y - limit, h)));
        const tilt = Math.abs(h - land.raw(x - 18, z + 14)) + Math.abs(h - land.raw(x + 21, z - 15));
        const value =
          tilt * 0.58 +
          Math.abs(y - h) +
          Math.max(0, 191 - d) * 0.7 +
          (kind === 'relay' ? -y * 0.65 : kind === 'works' ? y * 0.17 : 0) +
          r() * 8;
        if (value < score) {
          score = value;
          pad = { x, y, z };
        }
      }
      const b = node(pad.x, pad.z, pad.y);
      const route = align(a, b, raw, r, rotate(1, 0), minZ, maxZ, true);
      roads.push(route);
      const v = route.line[route.line.length - 6]!;
      sites.push({ ...b, kind, priority, angle: Math.atan2(b.x - v.x, v.z - b.z) });
    }
  }
  for (const road of roads) {
    if (!road.line.some((p) => p.bridge)) continue;
    for (const p of road.line) {
      const delta = land.offsetZ(c * p.x + s * p.z);
      p.x -= s * delta;
      p.z += c * delta;
    }
    road.length = lengthOf(road.line);
  }
  const { heights, lanes, low, high, field } = earthworks(roads, sites, raw, extent);
  const trails: XZ[][] = [];
  for (const i of [0, 1, 3, 4]) {
    const trail = planTrail(sites[i]!, sites[i + 1]!, field, seed + i);
    if (trail.length > 1) trails.push(trail);
  }
  if (portage) {
    const trail = planTrail(sites[1]!, sites[4]!, field, seed + 2);
    if (trail.length > 1) trails.push(trail);
  }
  const drop = sites.find((s) => s.kind === 'drop')!;
  const dock = sites.find((s) => s.kind === 'dock')!;
  const routes = sites.filter((s) => s.priority === 'Primary').sort((a, b) => distance(a, drop) - distance(b, drop));
  const itinerary = [drop, ...routes, dock];
  return { seed, province, land, raw, nodes, roads, sites, trails, itinerary, heights, lanes, low, high, ...field };
}

export function earthworks(
  roads: Road[],
  sites: (XZ & { y: number; radius?: number; city?: CityPlace })[],
  raw: (x: number, z: number) => number,
  extent: number,
) {
  const count = (2 * extent) / step + 1;
  const N = count * count,
    heights = new Float32Array(N),
    lanes = new Float32Array(N).fill(128);
  const deck = new Float32Array(N),
    causeway = new Float32Array(N);
  // Distance field is rasterised only within the right of way. Preserve the bed
  // below every bridge. Terrain and deck remain separate at the same x/z.
  for (const { line } of roads) {
    const begin = line.findIndex((v) => v.bridge),
      finish = line.findLastIndex((v) => v.bridge);
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!,
        b = line[i]!,
        dx = b.x - a.x,
        dz = b.z - a.z,
        q = dx * dx + dz * dz;
      const u = Math.round((a.x + extent) / step),
        v = Math.round((a.z + extent) / step);
      for (let j = Math.max(0, v - 12); j <= Math.min(count - 1, v + 12); j++)
        for (let l = Math.max(0, u - 12); l <= Math.min(count - 1, u + 12); l++) {
          const x = l * step - extent - a.x,
            z = j * step - extent - a.z,
            t = cl((x * dx + z * dz) / q);
          const dist = Math.sqrt((x - t * dx) ** 2 + (z - t * dz) ** 2),
            id = j * count + l;
          if (dist >= lanes[id]!) continue;
          lanes[id] = dist;
          deck[id] = mix(a.y, b.y, t);
          causeway[id] = a.bridge && b.bridge ? Math.min(i - 1 + t - begin, finish - i + 1 - t) * Math.sqrt(q) : 0;
        }
    }
  }
  // How far each pad shapes the land round it. Past that, nothing of it is worked out.
  const pads = sites.map((pad) => {
    const { city, y } = pad,
      r = city ? apron + 6 : pad.radius ? pad.radius + 9 : 37,
      reach = city ? 60 : 24,
      most = r + reach + 58;
    return { pad, city, y, r, reach, most, far: most + (city ? pad.radius! : 0) + 1 };
  });
  const yards: { y: number; past: number; reach: number }[] = [];
  let low = Infinity,
    high = -Infinity;
  for (let j = 0; j < count; j++) {
    const row = pads.filter(({ pad, far }) => Math.abs(j * step - extent - pad.z) <= far);
    for (let i = 0; i < count; i++) {
      const x = i * step - extent,
        z = j * step - extent,
        id = j * count + i;
      const base = raw(x, z),
        d = lanes[id]!,
        grade = deck[id]!;
      // Level a facility before cutting in its approach. Outside the flat pad
      // the road must still control the shoulder, not an average with the yard.
      let ground = base,
        padWeight = 0;
      yards.length = 0;
      for (const { pad, city, y, r, reach, most, far } of row) {
        if (Math.abs(x - pad.x) > far) continue;
        const gap = city ? city.gap(x, z) : Math.hypot(x - pad.x, z - pad.z);
        if (gap > most) continue;
        // The deeper the cut, the further back its face is laid, so a yard under a mountain is not left in a well.
        ground = mix(y, ground, sm((gap - r) / (reach + 58 * sm((Math.abs(base - y) - 12) / 70))));
        padWeight = Math.max(padWeight, 1 - sm((gap - (r - 6)) / 6));
        yards.push({ y, past: gap - r, reach });
      }
      // No yard's long face may cut into the floor of another.
      if (yards.length > 1) for (const { y, past, reach } of yards) ground = mix(y, ground, sm(past / reach));
      let val = mix(grade - 0.22, ground, sm((d - 12) / (16 + Math.min(20, Math.abs(ground - grade) * 0.55))));
      val = mix(val, ground, padWeight);
      // Reference the actual ends of the span, not a second shoreline estimate
      // on a different row. No part of the river bank may emerge through the deck.
      if (causeway[id])
        val = mix(val, Math.min(base, val), sm((causeway[id] - 6) / 11) * (extent === 768 ? 1 : sm((31 - d) / 13)));
      heights[id] = val;
      low = Math.min(low, val);
      high = Math.max(high, val);
    }
  }
  const height = (x: number, z: number) => sample(heights, x, z, count);
  const roadDistance = (x: number, z: number) => sample(lanes, x, z, count);
  const field = { height, roadDistance, water: 0, radius: extent };
  return { heights, lanes, low, high, field };
}
