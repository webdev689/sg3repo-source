import { climb } from './climb.ts';
import { estimate } from './roadBudget.ts';
import { mix, sm } from '../field/kit.ts';
import { distance, step, type XZ } from './land.ts';
import type { Road, Node, Station } from './layout.ts';
import { crossing, setback, type Corridor } from './network.ts';
import type { geography } from './geography.ts';
type Bed = ReturnType<typeof geography>;
type Geo = Pick<Bed, 'habitat' | 'scale' | 'place'> & {
  land: Pick<Bed['land'], 'formation' | 'grain'>;
  raw: (x: number, z: number) => number;
};
type Alignment = 'trunk' | 'spur';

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

function fit(path: XZ[], a: Node, b: Node, geo: Geo, alignment: Alignment): Road {
  const minor = alignment === 'spur';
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
    // Fit from both ends. A single forward clamp can pull a deep hollow up
    // onto the next ridge, then have to bury that ridge to reach the far end.
    const upper = new Float64Array(finish - first + 1);
    const lower = new Float64Array(upper.length);
    for (let i = first; i <= finish; i++) {
      const k = i - first,
        left = k * run,
        right = (finish - i) * run;
      const goal = mix(low, high, k / (finish - first));
      const target = mix(goal, Math.max(3.6, line[i]!.y), 0.91);
      const ideal = Math.max(low - left, high - right, Math.min(low + left, high + right, target));
      upper[k] = k ? Math.max(ideal, upper[k - 1]! - run) : low;
      lower[k] = k ? Math.min(ideal, lower[k - 1]! + run) : low;
    }
    for (let i = finish - 1; i > first; i--) {
      const k = i - first;
      upper[k] = Math.max(upper[k]!, upper[k + 1]! - run);
      lower[k] = Math.min(lower[k]!, lower[k + 1]! + run);
      line[i]!.y = (upper[k] + lower[k]) * 0.5;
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
    const interval = (first = lo, last = hi) =>
      [
        Math.max(a.y - run * (first - start), b.y - run * (end - last), 6),
        Math.min(a.y + run * (first - start), b.y + run * (end - last)),
      ] as const;
    while (interval()[0] > interval()[1] && hi - lo > 9) {
      lo++;
      hi--;
    }
    const [floor, ceiling] = interval();
    // Of two flows far apart, a deck drawn in until the road can climb to it may have only the ridge between left.
    if (ceiling >= floor && hi - lo >= 8 && line.slice(lo, hi + 1).some(wet)) {
      let deck = Math.max(floor, Math.min(ceiling, 9));
      // Compare a low crossing against seats farther up both banks. A tall
      // viaduct costs more steel, but can save paired approach cuts and fills.
      const burden = (first: number, last: number, height: number) => {
        let price = 0;
        for (let i = start; i <= end; i++) {
          const h = line[i]!.y;
          if (i >= first && i <= last) {
            const depth = h - height;
            const abutment = Math.min(i - first, last - i) < 3;
            price += 5 + Math.abs(depth) * 0.16 + (abutment || depth > 0 ? depth * depth : 0);
          } else {
            const near = i < first ? a.y : b.y;
            const left = (i < first ? i - start : end - i) * run;
            const right = (i < first ? first - i : i - last) * run;
            const delta = Math.max(0, Math.abs(h - near) - left, Math.abs(height - h) - right);
            price += delta * (delta + 1);
          }
        }
        return price;
      };
      let best = burden(lo, hi, deck);
      const rim = Math.min(a.y, b.y);
      for (const target of [mix(9, rim, 0.5), rim, (a.y + b.y) / 2, Math.max(a.y, b.y)]) {
        if (target < 12) continue;
        let first = left,
          last = right;
        while (first > start + 5 && line[first]!.y < target - 5) first--;
        while (last < end - 5 && line[last]!.y < target - 5) last++;
        const [low, high] = interval(first, last);
        if (low > high || last - first < 8) continue;
        const h = Math.max(low, Math.min(high, target));
        const score = burden(first, last, h);
        if (score < best) {
          best = score;
          lo = first;
          hi = last;
          deck = h;
        }
      }
      anchor(lo, hi, deck, true);
      slope(start, lo);
      slope(hi, end);
    } else slope(start, end);
  } else slope(start, end);
  return { from: a.id, to: b.id, length: path.slice(1).reduce((v, p, i) => v + distance(p, path[i]!), 0), line, minor };
}

/** A trunk road that swings round to meet a city gate square on, `via` standing out along the gate's own axis. */
export function approach(geo: Geo, a: Node, via: XZ, gate: Node) {
  const bend = { x: mix(a.x, via.x, 0.62), z: mix(a.z, via.z, 0.62) };
  return fit(interpolate([a, bend, via, gate]), a, gate, geo, 'trunk');
}

// Walk a belt of possible alignments from one junction to the next. Each state remembers
// the price to reach one crossing and the direction it arrived from. This lets a road
// wind to a pass away from the straight line, while charging for abrupt changes of heading.
type Crossing = XZ & { y: number; price: number; direction: number; offset: number; from?: Crossing };
export function carriageway(
  geo: Geo,
  a: Node,
  b: Node,
  lines: Corridor[],
  sites: XZ[],
  alignment: Alignment = 'trunk',
) {
  const minor = alignment === 'spur';
  const length = distance(a, b),
    dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length;
  const highland = geo.land.formation === 'Switchbacks' || Math.abs(a.y - b.y) > length * 0.064;
  const count = Math.max(4, Math.round(length / (minor ? 43 : highland ? 39 : 49))),
    spacing = length / count;
  const stride = spacing * (highland ? 0.32 : 0.28);
  const near = lines.filter(([p, q]) => p !== a || q !== b);
  let row: Crossing[] = [{ ...a, price: 0, direction: 0, offset: 0 }];
  for (let i = 1; i <= count; i++) {
    const t = i / count,
      centre = { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) };
    // Each road stays on its own side of the boundary halfway to any other right of way.
    // The first and last tangents face the next junction, so the approaches stay separate.
    let width =
      i === 1 || i >= count - 1
        ? 0
        : Math.min(highland ? 244 : 210, geo.scale * 985 - Math.max(Math.abs(centre.x), Math.abs(centre.z)));
    if (width > 0) {
      for (const line of near) width = Math.min(width, 0.435 * setback(centre, line) - 11);
      for (const p of sites) if (p !== b) width = Math.min(width, distance(p, centre) - 89);
      if (geo.place) width = Math.min(width, geo.place.gap(centre.x, centre.z) - 74);
    }
    const reach = Math.max(0, Math.floor(width / stride)),
      next: Crossing[] = [];
    for (let k = -reach; k <= reach; k++) {
      const offset = k * stride,
        x = centre.x - offset * dz,
        z = centre.z + offset * dx,
        y = i === count ? b.y : geo.raw(x, z);
      const cost = (h: number, along: number) => {
        if (h < 0) return 32 + Math.min(8, -h);
        const unreach = Math.max(
          0,
          Math.abs(h - a.y) - 0.15 * Math.max(0, along - 26),
          Math.abs(h - b.y) - 0.15 * Math.max(0, length - along - 26),
        );
        return unreach * 1.42 + 0.083 * unreach ** 2 + 0.18 * Math.abs(h - mix(a.y, b.y, along / length));
      };
      // A pass needs room at both verges, even where the centreline
      // happens to clip the right contour of a very narrow shelf.
      const left = geo.raw(x - dz * 15, z + dx * 15);
      const right = geo.raw(x + dz * 15, z - dx * 15);
      const bank = Math.abs(left - y) + Math.abs(right - y);
      const crossSlope = cost(left, i * spacing) + cost(right, i * spacing);
      const cell: Crossing = { x, y, z, offset, price: Infinity, direction: 0 };
      for (const p of row) {
        const direction = (offset - p.offset) / stride;
        if (Math.abs(direction) > 3.01) continue;
        const middle = geo.raw((p.x + x) / 2, (p.z + z) / 2);
        const change = Math.abs(middle - Math.max(0, p.y)) + Math.abs(middle - Math.max(0, y));
        const rise = Math.max(0, change - 0.155 * Math.hypot(spacing, offset - p.offset));
        const price =
          p.price +
          cost(middle, spacing * (i - 0.5)) +
          0.64 * cost(y, i * spacing) +
          0.18 * crossSlope +
          0.5 * bank +
          0.5 * change +
          0.19 * rise ** 2 +
          9 * geo.habitat(x, z) +
          3 * geo.land.grain(x, z) +
          (highland ? 0.35 : 0.77) * direction ** 2 +
          (highland ? 1.12 : 1.55) * (direction - p.direction) ** 2;
        if (price < cell.price) {
          cell.price = price;
          cell.direction = direction;
          cell.from = p;
        }
      }
      if (cell.from) next.push(cell);
    }
    row = next;
  }
  const controls: XZ[] = [];
  for (let p: Crossing | undefined = row[0]; p; p = p.from) controls.unshift(p);
  const smooth = controls.map((p, i) => {
    if (i < 2 || i >= count - 1) return p;
    const prev = controls[i - 1]!,
      next = controls[i + 1]!;
    const rounding = highland ? 0.17 : 0.21;
    return { x: mix(p.x, (prev.x + next.x) / 2, 2 * rounding), z: mix(p.z, (prev.z + next.z) / 2, 2 * rounding) };
  });
  let best = fit(interpolate(smooth), a, b, geo, alignment);
  if (minor || length < 408 || geo.place || best.line.some((p) => p.bridge)) return best;
  let peak = 0,
    centre = 0;
  for (let i = 10; i + 10 < best.line.length; i += 3) {
    const p = best.line[i]!;
    const cut = Math.abs(geo.raw(p.x, p.z) - p.y);
    if (cut > peak) {
      peak = cut;
      centre = (p.x - a.x) * dx + (p.z - a.z) * dz;
    }
  }
  if (peak < (highland ? 5 : 12)) return best;
  // Only pay for a longer climbing traverse if it actually fits the natural
  // shelf better and does not displace the next road or its buildings.
  let bid = estimate([best], [], geo.raw);
  // A long high embankment can take a wider-radius pair of shelves. Compare
  // both sides of the hill, including the extra length in the price.
  for (const pass of highland && peak > 12 && length > 480 ? [-1, 1, -2, 2] : [-1, 1]) {
    const route = climb(a, b, centre, Math.sign(pass), near, sites, geo.scale * 985, Math.abs(pass) === 2);
    if (!route || route.some((p) => geo.raw(p.x, p.z) < 1)) continue;
    const trial = fit(interpolate(route), a, b, geo, alignment);
    if (trial.line.some((p) => p.bridge)) continue;
    const proposal = estimate([trial], [], geo.raw);
    if (
      proposal.cost + Math.max(0, trial.length - best.length) * 0.006 < bid.cost &&
      proposal.mean * trial.length < bid.mean * best.length * 1.1
    ) {
      best = trial;
      bid = proposal;
    }
  }
  return best;
}

// Reserve a whole dry building footprint and its service entrance before any road is cut.
export function lot(geo: Geo, a: Node, nodes: Node[], lines: Corridor[], r: () => number) {
  const angle = Math.atan2(a.z, a.x),
    limit = geo.scale * 932;
  let best = Infinity,
    pick = { x: 0, z: 0, y: 0 };
  for (let i = 0; i < 156; i++) {
    const t = angle + i * 2.3999632,
      length = (142 + 109 * r()) * geo.scale;
    const x = a.x + Math.cos(t) * length,
      z = a.z + Math.sin(t) * length;
    const p = { x, z },
      extent = Math.max(Math.abs(x), Math.abs(z));
    const h = geo.raw(x, z);
    const levels = [
      geo.raw(x + 35, z),
      geo.raw(x - 35, z),
      geo.raw(x, z + 35),
      geo.raw(x, z - 35),
      geo.raw(x + 26, z + 26),
      geo.raw(x - 26, z + 26),
      geo.raw(x + 26, z - 26),
      geo.raw(x - 26, z - 26),
    ];
    const centre = (4 * h + levels.reduce((u, v) => u + v, 0)) / 12;
    const y = Math.max(5, Math.min(a.y + (length - 82) * 0.132, Math.max(a.y - (length - 82) * 0.132, centre)));
    let cost = Math.abs(y - h) * 1.25 + Math.max(0, 5 - h) * 20 + geo.habitat(x, z) * 9 + r() * 12;
    for (const level of levels)
      cost += 0.24 * Math.abs(y - level) + 0.011 * (y - level) ** 2 + 0.5 * Math.max(0, 2 - level);
    for (let j = 1; j < 5; j++) {
      const land = geo.raw(mix(a.x, x, j / 5), mix(a.z, z, j / 5));
      cost += 0.6 * Math.abs(mix(a.y, y, j / 5) - land) + Math.max(0, -land) * 2;
    }
    if (extent > limit) cost += 1e6 + extent;
    if (geo.place && geo.place.gap(x, z) < 107) cost += 1e6;
    if (nodes.some((q) => q !== a && distance(q, p) < 151)) cost += 1e5;
    const spur: Corridor = [a, p];
    for (const line of lines) {
      const [u, v] = line,
        to = u === a ? v : v === a ? u : undefined;
      if (to) {
        const cosine = ((to.x - a.x) * (x - a.x) + (to.z - a.z) * (z - a.z)) / (length * distance(a, to));
        if (cosine > 0.72) cost += 5000 * cosine;
      } else if (crossing(a, p, u, v) || setback(u, spur) < 70 || setback(v, spur) < 70) cost += 1e5;
      if (setback(p, line) < 91) cost += 1e5;
      if (cost >= best) break;
    }
    if (cost < best) {
      best = cost;
      pick = { x, y, z };
    }
  }
  return pick;
}
