import { cl, mix, sm } from '../field/kit.ts';
import { distance, step, type XZ } from './land.ts';
import type { Road, Node, Station } from './layout.ts';
import type { geography } from './missionGeography.ts';
type Geo = ReturnType<typeof geography>;

function interpolate(handles: XZ[]) {
  const points: XZ[] = [];
  for (let i = 1; i < handles.length; i++) {
    const a = handles[i - 1]!,
      b = handles[i]!,
      prev = handles[i - 2] ?? a,
      after = handles[i + 1] ?? b;
    const steps = Math.ceil(distance(a, b) / 2);
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const axis = (k: 'x' | 'z') =>
        mix(a[k], b[k], sm(t)) + 0.5 * t * (1 - t) * ((1 - t) * (b[k] - prev[k]) - t * (after[k] - a[k]));
      points.push({ x: axis('x'), z: axis('z') });
    }
  }
  points.push(handles.at(-1)!);
  // Uniform arc-length spacing lets the vertical solver round curves without
  // over-budgeting the short approach to a hairpin.
  const walk = [0];
  for (let i = 1; i < points.length; i++) walk.push(walk[i - 1]! + distance(points[i - 1]!, points[i]!));
  const L = walk.at(-1)!,
    m = Math.ceil(L / step);
  let j = 1;
  const result: XZ[] = [];
  for (let i = 0; i <= m; i++) {
    const d = (L * i) / m;
    while (j < walk.length - 1 && walk[j]! < d) j++;
    const t = (d - walk[j - 1]!) / (walk[j]! - walk[j - 1]!);
    const a = points[j - 1]!,
      b = points[j]!;
    result.push({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) });
  }
  result[0] = { x: handles[0]!.x, z: handles[0]!.z };
  result[m] = { x: handles.at(-1)!.x, z: handles.at(-1)!.z };
  return result;
}

function fit(path: XZ[], a: Node, b: Node, geo: Geo, minor: boolean): Road {
  const line: Station[] = path.map(({ x, z }) => ({ x, z, y: geo.raw(x, z), bridge: false }));
  const last = line.length - 1;
  const start = minor ? 6 : 7,
    end = last - (minor ? 11 : 7);
  const gap = Math.min(...path.slice(1).map((p, i) => distance(p, path[i]!)));
  const run = gap * 0.176;
  function anchor(i: number, j: number, height: number, bridge = false) {
    for (let k = i; k <= j; k++) {
      line[k]!.y = height;
      line[k]!.bridge = bridge;
    }
  }
  function slope(first: number, finish: number) {
    const low = line[first]!.y,
      high = line[finish]!.y;
    for (let i = first + 1; i < finish; i++) {
      const goal = mix(low, high, (i - first) / (finish - first));
      const ideal = mix(goal, Math.max(3.6, line[i]!.y), 0.72);
      const reach = line[i - 1]!.y;
      line[i]!.y = Math.max(reach - run, Math.min(reach + run, ideal));
    }
    for (let i = finish - 1; i > first; i--) {
      const next = line[i + 1]!.y;
      line[i]!.y = Math.max(next - run, Math.min(next + run, line[i]!.y));
    }
    for (let j = 0; j < 18; j++) {
      let prev = low;
      for (let i = first + 1; i < finish; i++) {
        const current = line[i]!.y;
        line[i]!.y = 0.25 * (prev + 2 * current + line[i + 1]!.y);
        prev = current;
      }
    }
  }
  anchor(0, start, a.y);
  anchor(end, last, b.y);
  const wet = ({ y }: Station) => y <= -0.7;
  let begin = -1,
    finish = -1;
  if (!minor) {
    for (let i = start + 6; i <= end - 6; i++) {
      if (!wet(line[i]!)) continue;
      if (begin < 0) begin = i;
      finish = i;
    }
  }
  if (begin >= 0 && finish - begin >= 2) {
    const left = Math.max(start + 4, begin - 3),
      right = Math.min(end - 4, finish + 3);
    let lo = left,
      hi = right;
    const interval = () =>
      [
        Math.max(a.y - run * (lo - start), b.y - run * (end - hi), 6),
        Math.min(a.y + run * (lo - start), b.y + run * (end - hi)),
      ] as const;
    while (interval()[0] > interval()[1] && hi - lo > 9) {
      lo++;
      hi--;
    }
    const [floor, ceiling] = interval();
    // Of two flows far apart, a deck drawn in until the road can climb to it may have only the ridge between left.
    if (ceiling >= floor && hi - lo >= 8 && line.slice(lo, hi + 1).some(wet)) {
      anchor(lo, hi, Math.max(floor, Math.min(ceiling, 9)), true);
      slope(start, lo);
      slope(hi, end);
    } else slope(start, end);
  } else slope(start, end);
  return { from: a.id, to: b.id, length: path.slice(1).reduce((v, p, i) => v + distance(p, path[i]!), 0), line, minor };
}

/** A trunk road that swings round to meet a city gate square on, `via` standing out along the gate's own axis. */
export function approach(geo: Geo, a: Node, via: XZ, gate: Node) {
  const bend = { x: mix(a.x, via.x, 0.62), z: mix(a.z, via.z, 0.62) };
  return fit(interpolate([a, bend, via, gate]), a, gate, geo, false);
}

export function carriageway(geo: Geo, a: Node, b: Node, r: () => number, minor = false) {
  const length = distance(a, b),
    dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length;
  if (geo.land.formation === 'Switchbacks' && a.id === 0 && b.id === 1 && !minor) {
    const bends = [
      [-496, 317],
      [-381, 247],
      [-432, 174],
      [-653, 82],
      [-678, -2],
      [-549, -91],
      [-381, -171],
      [-407, -268],
      [-562, -342],
    ];
    return fit(
      interpolate([a, ...bends.map(([x, z]) => geo.rotate(x! + r() * 16, z! + r() * 18)), b]),
      a,
      b,
      geo,
      false,
    );
  }
  const sweep = geo.land.formation === 'Fallen city' ? 0.032 : minor ? 0.115 : 0.177;
  const mid = geo.land.formation === 'Impact basin' ? -0.11 : 0;
  let result = [a, b] as XZ[],
    best = Infinity;
  for (let k = 0; k < 9; k++) {
    const amp = length * (k === 8 ? 0 : mid + (r() - 0.5) * sweep * 1.7),
      bend = length * (r() - 0.5) * sweep * 1.05;
    const points: XZ[] = [a];
    for (let j = 1; j < 6; j++) {
      const t = j / 6,
        v = (j === 1 || j === 5 ? 0.12 : 1) * (amp + bend * Math.cos(t * Math.PI * 2.6)) * Math.sin(t * Math.PI) ** 2;
      points.push({ x: mix(a.x, b.x, t) - dz * v, z: mix(a.z, b.z, t) + dx * v });
    }
    const path = interpolate([...points, b]);
    let price = 0,
      last = a.y;
    for (let j = 3; j < path.length - 3; j += 4) {
      const p = path[j]!,
        h = geo.raw(p.x, p.z);
      price += Math.abs(h - mix(a.y, b.y, j / path.length)) + 0.84 * Math.abs(h - last) + 2 * Math.max(0, -h);
      last = h;
    }
    price *= 0.925 + r() * 0.15;
    if (price < best) {
      best = price;
      result = path;
    }
  }
  return fit(result, a, b, geo, minor);
}

// Find the lowest-cost service entrance by testing the local benches all the
// way around the junction. The approach must clear neighbouring links.
export function lot(geo: Geo, a: Node, nodes: Node[], roads: Road[], r: () => number, high: boolean) {
  const angle = Math.atan2(a.z, a.x);
  let best = Infinity,
    pick = { x: 0, z: 0, y: 0 };
  const limit = geo.scale * 921;
  for (let i = 0; i < 72; i++) {
    const t = angle + i * 2.3999632,
      length = (148 + 104 * r()) * geo.scale;
    const x = a.x + Math.cos(t) * length,
      z = a.z + Math.sin(t) * length;
    const extent = Math.max(Math.abs(x), Math.abs(z)),
      h = geo.raw(x, z);
    const y = Math.max(5, Math.min(a.y + (length - 82) * 0.132, Math.max(a.y - (length - 82) * 0.132, h)));
    let cost =
      Math.abs(y - h) * 1.22 +
      Math.max(0, 4 - h) * 7 +
      Math.abs(h - geo.raw(x - 22, z + 20)) * 0.4 +
      (high ? -0.65 * y : 0.12 * y) +
      r() * 16 -
      11 * Math.cos(t - angle);
    if (extent > limit) cost += 2e5 + extent;
    if (geo.place && geo.place.gap(x, z) < 92) cost += 1e5;
    for (const b of nodes) if (a !== b && distance({ x, z }, b) < 153) cost += 3000;
    for (const road of roads) {
      for (let j = 0; j < road.line.length; j += 4) {
        const p = road.line[j]!,
          u = cl(((p.x - a.x) * (x - a.x) + (p.z - a.z) * (z - a.z)) / (length * length));
        const gap = Math.hypot(p.x - mix(a.x, x, u), p.z - mix(a.z, z, u));
        if (gap < 76 && distance(p, { x, z }) < 84) cost += 2000;
        if (u * length > 38 && gap < 34) cost += 500;
      }
    }
    if (cost < best) {
      best = cost;
      pick = { x, z, y };
    }
  }
  return pick;
}
