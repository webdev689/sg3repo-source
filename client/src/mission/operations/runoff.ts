// The outlet arrows belong to the undisturbed catchment. A later bridge, cutting or pad can interrupt a reach.
// Derive short sections once, then build only those banks visible near the eye. The ocean is a separate mesh.
import type { FieldG, Point, Soil } from '../render/g.ts';
import { tone } from './ecology.ts';
import type { Region } from './regions.ts';
import type { XZ } from './land.ts';

const east = [-1, -1, 0, 1, 1, 1, 0, -1],
  south = [0, -1, -1, -1, 0, 1, 1, 1];
type Join = XZ & { dx: number; dz: number; depth: number; load: number; limit: number };
export interface Reach extends XZ {
  x1: number;
  z1: number;
  drop: number;
  depth: number;
  load: number;
  outlet: boolean;
  pipe: boolean;
  head: boolean;
  tail: boolean;
  enter?: Join;
  leave?: Join;
}
// Each deployment shares the fitted height buffer of the original survey. Querying
// a local footprint, a flood gauge and the drawing stage must not build three rivers.
const rivers = new WeakMap<Region['heights'], { region: Region; data: ReturnType<typeof collect> }>();
export function streams(op: Region) {
  const old = rivers.get(op.heights);
  if (old) {
    const a = old.region;
    if (
      a === op ||
      (a.province === op.province &&
        a.land.runoff === op.land.runoff &&
        a.lanes === op.lanes &&
        a.reserved === op.reserved &&
        a.sites === op.sites)
    )
      return old.data;
  }
  const data = collect(op);
  rivers.set(op.heights, { region: op, data });
  return data;
}
function collect(op: Region) {
  const n = op.radius / 2 + 1,
    span = n + 32,
    tiles = op.radius / 64;
  const byTile = Array.from({ length: tiles * tiles }, () => [] as Reach[]);
  const { flow } = op.land.runoff ?? {};
  const { climate } = op.province;
  const humid = climate === 'rain' || climate === 'gale',
    frost = climate === 'snow';
  const limit = humid ? 21 : frost ? 29 : 35;
  const drains: XZ[] = [];
  // Keep links across tile boundaries. A graded sill can leave an isolated pocket between two reaches.
  const sources = new Map<number, Reach>(),
    upstream = new Map<number, Reach>();
  if (flow)
    for (let j = 2; j < n - 2; j++)
      for (let i = 2; i < n - 2; i++) {
        const k = i + j * n,
          trace = flow[(j + 16) * span + i + 16]!,
          depth = trace >>> 8,
          dir = (trace & 15) - 1;
        if (dir < 0 || depth < limit || op.reserved[k] || op.heights[k]! < 0.13) continue;
        const dx = east[dir]!,
          dz = south[dir]!,
          next = k + dx + dz * n;
        if (op.reserved[next]) continue;
        const x = i * 4 - op.radius,
          z = j * 4 - op.radius;
        const near = op.lanes[k]!,
          far = op.lanes[next]!;
        const pipe = depth > 39 && near >= 10 && near < 16 && far < 10;
        if (!pipe && (near < 10 || far < 10)) continue;
        const high = op.heights[k]!,
          low = op.heights[next]!;
        if (
          low > high ||
          Math.abs(op.raw(x, z) - high) > 4 ||
          op.sites.some((p) => Math.abs(x - p.x) < 42 && Math.abs(z - p.z) < 42)
        )
          continue;
        if (pipe) {
          if (drains.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 225)) continue;
          drains.push({ x, z });
        }
        const a = Math.floor(i / 32),
          b = Math.floor(j / 32);
        const outlet = low < 0.15 || (depth > 65 && high - low > 2.5);
        const reach: Reach = {
          x,
          z,
          x1: x + 4 * dx,
          z1: z + 4 * dz,
          depth,
          drop: high - low,
          pipe,
          load: (trace >>> 4) & 15,
          outlet,
          head: false,
          tail: false,
        };
        byTile[a + b * tiles]!.push(reach);
        sources.set(k, reach);
        if ((upstream.get(next)?.depth ?? 0) < depth) upstream.set(next, reach);
      }
  for (const [source, reach] of sources) {
    const sink = (reach.x1 + op.radius + (reach.z1 + op.radius) * n) / 4;
    const prev = upstream.get(source);
    reach.head = !prev;
    reach.tail = !sources.has(sink) && !reach.outlet;
    if (!prev || reach.pipe || prev.outlet) continue;
    // Join the main stem on the bisector. A lesser feeder runs under the middle of
    // that stem. The same cross-section is drawn by both tiles, even on a bend.
    const a = Math.hypot(prev.x1 - prev.x, prev.z1 - prev.z),
      b = Math.hypot(reach.x1 - reach.x, reach.z1 - reach.z),
      dx = (prev.x1 - prev.x) / a + (reach.x1 - reach.x) / b,
      dz = (prev.z1 - prev.z) / a + (reach.z1 - reach.z) / b,
      length = Math.hypot(dx, dz);
    if (length < 0.01) continue;
    const join = {
      x: reach.x,
      z: reach.z,
      dx: dx / length,
      dz: dz / length,
      depth: (prev.depth + reach.depth) / 2,
      load: (prev.load + reach.load) / 2,
      // Limit the outside bank on sharp bends. Even at flood stage it must not
      // fold back across the preceding row. Half the vector length is cos(turn/2).
      limit: 0.45 * length * Math.min(a, b),
    };
    reach.enter = join;
    prev.leave = join;
  }
  return { byTile, humid, frost, limit };
}
export type Streams = ReturnType<typeof streams>;
export function stageOf(water: Streams, front: number, old: number) {
  if (!water.humid) return 0;
  return front > (old === 2 ? 0.77 : 0.85) ? 2 : front > (old > 0 ? 0.43 : 0.55) ? 1 : 0;
}

export function streamWidth(flow: number, level: number, fan = false) {
  return Math.min(2.05, (0.18 + 1.62 * Math.min(1, flow / 122) + (fan ? 0.27 : 0)) * (0.74 + level * 0.32));
}

type StreamMesh = Pick<FieldG, 'ground' | 'quad' | 'rod' | 'tri' | 'box'>;
function pour(
  g: StreamMesh,
  op: Region,
  reach: Reach,
  level: number,
  wet: boolean,
  frost: boolean,
  bed: Region['height'],
) {
  const { x, z, x1, z1, depth, drop, load, outlet, pipe } = reach;
  const dx = x1 - x,
    dz = z1 - z,
    length = Math.hypot(dx, dz),
    ux = dx / length,
    uz = dz / length;
  const province = op.province;
  const wash = tone(province.land[0], province.land[4], load / 24, 0.83);
  const foam = tone(province.water, 0xdde4d8, frost ? 0.88 : 0.6);
  const color = wet ? tone(province.water, foam, Math.min(0.57, drop * 0.14 + level * 0.04), 0.9) : frost ? foam : wash;
  const span = (flow: number, fan = false) => streamWidth(flow, level, fan);
  const width = span(depth, outlet);
  const outer = width + 0.21 + load * 0.032;
  const splash = wet && drop > 1.1 && depth > 32;
  if (pipe) {
    const y = bed(x, z),
      yaw = Math.atan2(ux, uz);
    const face = (t: number, w: number, h: number, col: number) =>
      g.box(x + t * ux, y + h * 0.28, z + t * uz, w, h, 0.32, col, yaw);
    face(0.23, 2.7, 1.23, 0x554e42);
    face(0, 1.89, 0.92, 0x1d2020);
    for (const shift of [-0.76, -0.38, 0, 0.38, 0.76]) {
      const a = x - uz * shift - ux * 0.19,
        b = z + ux * shift - uz * 0.19;
      g.rod([a, y - 0.12, b], [a, y + 0.72, b], 0.045, 0x685e52, 4);
    }
    return;
  }
  // Never draw a rise across exposed stone, even when a crater changes the local drainage.
  const high = bed(x, z),
    lower = bed(x1, z1);
  if (high < lower) return;
  const low = Math.max(0, lower);
  const startX = reach.enter?.dx ?? ux,
    startZ = reach.enter?.dz ?? uz,
    turnX = (reach.leave?.dx ?? ux) - startX,
    turnZ = (reach.leave?.dz ?? uz) - startZ;
  const limit = Math.min(reach.enter?.limit ?? Infinity, reach.leave?.limit ?? Infinity);
  const at = (t: number, across: number, height: number): Point => {
    const fan = 1 + t * (outlet ? 0.65 : 0.09);
    // Turn gradually through the section, including the two interior bank strips.
    const shrink = Math.min(1, limit / (outer * fan * 1.14 + 0.17));
    const shift = (fan * across + Math.sin(Math.PI * t) * 0.17 * Math.sin(x * 3.1 + z * 1.7)) * shrink;
    const a = x + dx * t - (startZ + turnZ * t) * shift,
      b = z + dz * t + (startX + turnX * t) * shift;
    const y = bed(a, b);
    const surface = high + (low - high) * t;
    return [a, Math.max(-0.03, Math.min(y + height, surface + height + 0.055)), b];
  };
  const h = wet ? 0.065 + level * 0.03 : 0.026;
  // Unconnected ends feather into the bed. Keep connected rows wide, including across the tile seam.
  const phase = x * 1.71 + z * 0.81;
  const joined = (j: Join) => {
    const full = span(j.depth),
      outside = full + 0.21 + j.load * 0.032,
      edge = Math.min(outside, j.limit),
      w = full * (edge / outside);
    const centre = bed(j.x, j.z);
    const corner = (lateral: number, rise: number): Point => {
      const a = j.x - j.dz * lateral,
        b = j.z + j.dx * lateral;
      return [a, Math.max(-0.03, Math.min(bed(a, b), centre + 0.055) + rise), b];
    };
    return [corner(-edge, -0.03), corner(-w, h), corner(0, h + 0.01), corner(w, h), corner(edge, -0.03)];
  };
  const row = (t: number) => {
    const cap = Math.min(1, reach.head ? (t + 0.12) * 2.7 : 1, reach.tail ? (1.12 - t) * 2.7 : 1);
    const taper = Math.sqrt(Math.max(0.002, cap * (2 - cap)));
    const left = taper * (1 + 0.14 * Math.sin(phase + 9 * t));
    const right = taper * (1 + 0.12 * Math.sin(phase - 7 * t));
    const lip = h * taper - 0.035 * (1 - taper);
    return [
      at(t, -outer * left, 0.025 * taper - 0.055),
      at(t, -width * left, lip),
      at(t, 0, lip + 0.01),
      at(t, width * right, lip),
      at(t, outer * right, 0.025 * taper - 0.055),
    ];
  };
  // The negative slope band below the ordinary soil range transports bank distance in the
  // same vertex stream. No second texture, render pass or extra faces for moving shallows.
  const light = [(wash >> 16) / 255, ((wash >> 8) & 255) / 255, (wash & 255) / 255] as const;
  const sediment = (shore: number): Soil => ({ light, sun: 1, slope: -0.5 - 0.35 * shore });
  const bank = sediment(1.33),
    lip = sediment(0.78),
    deep = sediment(0.06);
  const cross = [bank, lip, deep, lip, bank],
    end = [bank, bank, bank, bank, bank];
  const shallows = tone(wash, color, 0.49);
  let last = reach.enter ? joined(reach.enter) : row(reach.head ? -0.12 : -0.04);
  let material = reach.head ? end : cross;
  const advance = (t: number, edge: boolean, plunge: boolean, seam?: Join) => {
    const next = seam ? joined(seam) : row(t);
    const layer = t > 1.1 ? end : cross;
    for (let i = 0; i < 4; i++) {
      const tint = i === 0 || i === 3 ? wash : plunge ? foam : edge ? shallows : color;
      if (wet && !plunge) {
        g.ground(last[i]!, last[i + 1]!, next[i + 1]!, material[i]!, material[i + 1]!, layer[i + 1]!);
        g.ground(last[i]!, next[i + 1]!, next[i]!, material[i]!, layer[i + 1]!, layer[i]!);
      } else g.quad(last[i]!, last[i + 1]!, next[i + 1]!, next[i]!, tint);
    }
    last = next;
    material = layer;
  };
  if (reach.head) advance(0.01, true, false);
  for (let j = 1; j <= 3; j++) advance(j * 0.25, false, false);
  advance(reach.tail ? 0.99 : 1.04, false, splash, reach.leave);
  if (reach.tail) advance(1.12, true, false);
  if (splash) {
    // Broken lips, plunging white water and a flared pool over the lower bed.
    for (const s of [-0.67, 0.06, 0.52]) {
      const a = at(0.12, s * width, h),
        b = at(0.93, (s + 0.07) * width, h);
      if (a[1] - b[1] < 0.8) continue;
      const crest: Point = [a[0] + dx * 0.24, a[1] - 0.24, a[2] + dz * 0.24];
      g.rod(a, crest, width * 0.11, foam, 4);
      g.rod(crest, b, width * 0.12, foam, 5);
    }
    const centre = at(0.9, 0, h + 0.04);
    for (let i = 0; i < 11; i++) {
      const edge = (k: number) =>
        at(0.9 + 0.24 * Math.cos((k * 2 * Math.PI) / 11), 1.42 * width * Math.sin((k * 2 * Math.PI) / 11), h);
      g.tri(centre, edge(i + 1), edge(i), i % 4 ? color : foam);
    }
  }
}

export function channelTile(
  g: StreamMesh,
  op: Region,
  water: Streams,
  id: number,
  level: number,
  bed: Region['height'],
) {
  for (const reach of water.byTile[id]!) pour(g, op, reach, level, water.humid, water.frost, bed);
}
