// Choose buildable benches before there are any roads. The graph is small enough to try closing
// each proposed through road in turn, and only keep a system with a second way to every district.
import { cl, mix } from '../field/kit.ts';
import type { CityPlace } from './cityPlace.ts';
import type { Shape } from './geography.ts';
import { distance, random, type XZ } from './land.ts';

type Field = (x: number, z: number) => number;
type Bench = XZ & { y: number; cost: number };
type Link = [number, number];
export type Corridor = [XZ, XZ];

export function setback(p: XZ, [a, b]: Corridor) {
  const x = b.x - a.x,
    z = b.z - a.z;
  const t = cl(((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z));
  return Math.hypot(p.x - a.x - t * x, p.z - a.z - t * z);
}

export function crossing(a: XZ, b: XZ, c: XZ, d: XZ) {
  const side = (u: XZ, v: XZ, w: XZ) => (w.z - u.z) * (v.x - u.x) - (w.x - u.x) * (v.z - u.z);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function openAngle(a: XZ, b: XZ, c: XZ) {
  return (b.x - a.x) * (c.x - a.x) + (b.z - a.z) * (c.z - a.z) < 0.745 * distance(a, b) * distance(a, c);
}

// The first four junctions outside a walled city also connect through its streets.
// A yard only has one drive, so this check precedes the six private approaches.
function detours(links: Link[], count: number, city: boolean) {
  const all = (1 << count) - 1;
  for (let closed = -1; closed < links.length; closed++) {
    let from = city ? 15 : 1;
    for (;;) {
      const start = from;
      for (const [i, [a, b]] of links.entries()) {
        const both = (1 << a) | (1 << b);
        if (i !== closed && both & from) from |= both;
      }
      if (from === all) break;
      if (start === from) return false;
    }
  }
  return true;
}

/** Survey a crossing every forty metres. A ridge that can't be climbed in the distance
 * available asks for a deep cut. A long crossing over open water asks for a long bridge. */
function price(a: Bench, b: Bench, raw: Field, place: CityPlace | undefined) {
  const length = distance(a, b),
    steps = Math.ceil(length / 40);
  let cost = 0;
  for (let i = 1; i < steps; i++) {
    const t = i / steps,
      x = mix(a.x, b.x, t),
      z = mix(a.z, b.z, t);
    if (place && place.gap(x, z) < 112) return Infinity;
    const y = raw(x, z),
      cut = Math.max(0, y - a.y - 0.145 * length * t, y - b.y - 0.145 * length * (1 - t));
    cost += y < 0 ? 2.25 : 0.016 * Math.abs(y - mix(a.y, b.y, t)) + 0.0013 * cut * cut;
  }
  return length * (1 + cost / steps);
}

function join(at: Bench[], place: CityPlace | undefined, raw: Field, r: () => number) {
  const bids: { link: Link; cost: number }[] = [];
  for (const [i, a] of at.entries())
    for (let j = i + 1; j < at.length; j++) {
      const b = at[j]!;
      if (at.some((p) => p !== a && p !== b && setback(p, [a, b]) < 112)) continue;
      const cost = price(a, b, raw, place);
      if (Number.isFinite(cost)) bids.push({ link: [i, j], cost: cost * (0.92 + 0.16 * r()) });
    }
  bids.sort((a, b) => a.cost - b.cost);
  const links: Link[] = [];
  const neighbours: XZ[][] = at.map((_p, i) => (place && i < 4 ? [place.corners[i]!] : []));
  const bypass = (place ? 0 : 1) + Math.floor(r() * 3);
  for (const { link } of bids) {
    const [i, j] = link,
      a = at[i]!,
      b = at[j]!;
    if ([i, j].some((k) => neighbours[k]!.length >= 4)) continue;
    if (neighbours[i]!.some((p) => !openAngle(a, b, p)) || neighbours[j]!.some((p) => !openAngle(b, a, p))) continue;
    if (links.some(([u, v]) => crossing(a, b, at[u]!, at[v]!))) continue;
    if (place && place.corners.slice(0, 4).some((g, k) => crossing(a, b, g, at[k]!))) continue;
    neighbours[i]!.push(b);
    neighbours[j]!.push(a);
    links.push(link);
    if (links.length >= at.length + bypass && detours(links, at.length, !!place)) break;
  }
  if (!detours(links, at.length, !!place)) return;
  // Drop expensive short cuts that don't affect the detour or serve a busy district.
  for (let i = links.length - 1; i >= 0 && links.length > at.length + bypass; i--) {
    const rest = links.toSpliced(i, 1);
    if (detours(rest, at.length, !!place)) links.splice(i, 1);
  }
  // A cheap tree may have a last, ruinous link to close its only gap. Price the
  // deepest excavation on the whole graph, so a second survey can move both ends.
  let worst = 0,
    earth = 0;
  for (const [i, j] of links) {
    const a = at[i]!,
      b = at[j]!,
      span = distance(a, b),
      steps = Math.ceil(span / 24);
    for (let k = 1; k < steps; k++) {
      const t = k / steps,
        y = raw(mix(a.x, b.x, t), mix(a.z, b.z, t));
      const low = Math.min(a.y + Math.max(0, t * span - 30) * 0.14, b.y + Math.max(0, (1 - t) * span - 30) * 0.14);
      const depth = Math.max(0, y - low);
      worst = Math.max(worst, depth);
      earth += depth * depth;
    }
  }
  return { links, price: worst + 0.00023 * earth };
}

// A steep headland can leave almost every preferred bench on one long, thin strand.
// In this case survey one usable pass on each bearing. Keep the safer closed route
// round them if extra through roads would leave a crossing with no way round it.
function headland(
  bench: (x: number, z: number) => Bench,
  r: () => number,
  scale: number,
  place: CityPlace | undefined,
) {
  const count = place ? 8 : 7 + Math.floor(r() * 3),
    start = place ? 0 : r() * Math.PI * 2;
  const ring = Array.from({ length: count }, (_, i) => {
    const gate = !!place && i % 2 === 0;
    const rays = Array.from({ length: 52 }, () => {
      const angle = start + (2 * Math.PI * (i + (r() - 0.5) * (gate ? 0.11 : 0.26))) / count;
      const reach = (540 + r() * 144) * scale;
      const u = reach * Math.sin(angle),
        v = reach * Math.cos(angle);
      const { x, z } = place ? place.world({ x: u, z: v }) : { x: u, z: v };
      return bench(x, z);
    });
    return rays.sort((a, b) => a.cost - b.cost)[0]!;
  });
  const at = place ? [...ring.filter((_, i) => i % 2 === 0), ...ring.filter((_, i) => i % 2 === 1)] : ring;
  const links: Link[] = ring.map((p, i) => [at.indexOf(p), at.indexOf(ring[(i + 1) % count]!)]);
  return { at, links };
}

export function network(
  raw: Field,
  habitat: Field,
  shape: Shape,
  seed: number,
  radius: number,
  place: CityPlace | undefined,
  compact = false,
) {
  const r = random(seed ^ 0x6de234),
    scale = radius / 1024;
  const bench = (x: number, z: number): Bench => {
    const y = raw(x, z);
    let cost = 0;
    for (const span of [32, 71]) {
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ] as const) {
        const h = raw(x + span * dx, z + span * dz);
        cost += Math.abs(h - y) * 0.58 + Math.max(0, 3 - h) * 0.78;
      }
    }
    cost += Math.max(0, 6 - y) * 18 + Math.max(0, y - 75) * 1.6 + habitat(x, z) * 12;
    return { x, z, y, cost };
  };
  const pool: Bench[] = [];
  for (let i = 0; i < 980; i++) {
    const x = (r() - 0.5) * radius * 1.53,
      z = (r() - 0.5) * radius * 1.53;
    if (place && place.gap(x, z) < 181) continue;
    pool.push(bench(x, z));
  }
  // Let the river split two districts, but don't make a port in deep water.
  const breadth = compact ? 360 : shape === 'Archipelago' ? 425 : 528;
  function survey() {
    const count = compact ? 7 : 7 + Math.floor(r() * 3);
    const at: Bench[] = [];
    if (place) {
      // Leave a clear straight run for the existing guard booths and frontage yards.
      for (const [i, g] of place.corners.slice(0, 4).entries()) {
        const inside = place.corners[4 + i]!,
          len = distance(inside, g);
        const u = (g.x - inside.x) / len,
          v = (g.z - inside.z) / len;
        const parcels = Array.from({ length: 32 }, () => {
          const out = (250 + r() * 198) * scale,
            across = (r() - 0.5) * out * 0.53;
          const p = bench(g.x + out * u - across * v, g.z + out * v + across * u);
          p.cost += Math.max(0, Math.max(Math.abs(p.x), Math.abs(p.z)) - radius * 0.76) + r() * 31;
          return p;
        });
        at.push(parcels.sort((a, b) => a.cost - b.cost)[0]!);
      }
    }
    // A level spur on the far side of a mountain can require a second cutting
    // larger than the first. Look for two affordable approaches before settling it.
    const roads = (p: Bench) => {
      if (place || !at.length) return 0;
      let best = Infinity,
        other = Infinity;
      for (const q of at) {
        const length = distance(p, q);
        let cut = 0;
        for (let i = 1; i < 8; i++) {
          const t = i / 8,
            x = mix(p.x, q.x, t),
            z = mix(p.z, q.z, t),
            h = raw(x, z);
          const top = Math.min(p.y + 0.13 * length * t, q.y + 0.13 * length * (1 - t));
          cut = Math.max(cut, h - top);
        }
        const value = (compact ? 5 : 2.8) * cut + 0.12 * length;
        if (value < best) {
          other = best;
          best = value;
        } else if (value < other) other = value;
      }
      return at.length === 1 ? best : best * 0.4 + other * 0.6;
    };
    for (let n = at.length; n < count; n++) {
      let score = -Infinity,
        pick: Bench | undefined;
      for (const p of pool) {
        let spread = radius * radius;
        for (const q of at) spread = Math.min(spread, (q.x - p.x) ** 2 + (q.z - p.z) ** 2);
        const reach = Math.sqrt(spread) / scale;
        if (reach < (compact ? 270 : 310)) continue;
        const merit = Math.min(reach, breadth) + 0.07 * reach - p.cost * 2.6 + r() * 139;
        if (merit <= score) continue;
        const value = merit - roads(p);
        if (value > score) {
          score = value;
          pick = p;
        }
      }
      if (!pick) break;
      at.push(pick);
    }
    if (at.length < 7) return;
    const graph = join(at, place, raw, r);
    if (graph) return { at, ...graph };
    return undefined;
  }
  let found = survey();
  for (let repeat = 0; repeat < 7 && (!found || found.price > 49); repeat++) {
    const choice = survey();
    if (choice && (!found || choice.price < found.price)) found = choice;
  }
  const { at, links } = found ?? headland(bench, r, scale, place);
  const positions: XZ[] = at.map(({ x, z }) => ({ x, z }));
  if (place) {
    const gate = positions.length;
    for (let i = 0; i < 4; i++) links.push([i, gate + i]);
    positions.push(...place.corners);
  }
  // Reserve the widest, driest six entrances for mission sites. Busy junctions need room to turn.
  const pads = at.map((p, i) => ({
    i,
    cost: p.cost + links.filter((pair) => pair.includes(i)).length * 12 + r() * 19,
  }));
  const pad = pads
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 6)
    .map(({ i }) => i);
  return { positions, links, plan: { pad } };
}
