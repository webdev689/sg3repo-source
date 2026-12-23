// A trail is a chain of actual terrain edges. Diagonals across a face pair are split at
// their shared edge for grading. Keep every bend when laying the path on the field.
import { extent, step, type XZ as Point } from './land.ts';
type Field = {
  height: (x: number, z: number) => number;
  roadDistance: (x: number, z: number) => number;
  water: number;
  radius?: number;
};

/** A* over the operation's 4 m grid. Costs favour dry folds, penalise long walks on
 * the carriageway, and allow a short steep scramble only when a pass is far away. */
export function planTrail(start: Point, goal: Point, field: Field, seed: number): Point[] {
  const radius = field.radius ?? extent,
    side = (radius * 2) / step + 1;
  const count = side * side;
  const east = [1, 0, -1, 0, 1, -1, -1, 1];
  const south = [0, 1, 0, -1, 1, 1, -1, -1];
  const at = (p: Point) => Math.round((p.x + radius) / step) + side * Math.round((p.z + radius) / step);
  const xOf = (id: number) => (id % side) * step - radius;
  const zOf = (id: number) => Math.floor(id / side) * step - radius;

  // The exact pad centre can be off-grid. Its nearest vertex lies on the same triangle,
  // or on its boundary. Keep the short link subject to the same grade and flood checks.
  function pad(field: Field, p: Point): boolean {
    if (!(Math.abs(p.x) <= radius && Math.abs(p.z) <= radius)) return false;
    const id = at(p),
      x = xOf(id),
      z = zOf(id);
    const h = field.height(p.x, p.z),
      y = field.height(x, z);
    return h > field.water && y > field.water && Math.abs(y - h) <= 0.85 * Math.hypot(x - p.x, z - p.z);
  }

  if (!pad(field, start) || !pad(field, goal)) return [];
  const origin = at(start),
    end = at(goal),
    tx = xOf(end),
    tz = zOf(end);
  const best = new Float64Array(count).fill(Infinity);
  const rank = new Float64Array(count),
    previous = new Int32Array(count);
  const heights = new Float64Array(count).fill(NaN),
    terrain = new Float32Array(count);
  const heap = new Int32Array(count + 1),
    slot = new Int32Array(count);
  let size = 0;

  // Each vertex gets at most one heap slot. A better approach moves it up in place.
  // The seed breaks exact ties without making the search depend on traversal order.
  const before = (a: number, b: number) => rank[a]! < rank[b]! || (rank[a] === rank[b] && (a ^ seed) < (b ^ seed));
  function offer(id: number, cost: number, from: number) {
    const dx = Math.abs(tx - xOf(id)),
      dz = Math.abs(tz - zOf(id));
    best[id] = cost;
    previous[id] = from;
    rank[id] = cost + Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
    let i = slot[id]! || ++size;
    while (i > 1 && before(id, heap[i >> 1]!)) {
      heap[i] = heap[i >> 1]!;
      slot[heap[i]!] = i;
      i >>= 1;
    }
    heap[i] = id;
    slot[id] = i;
  }
  function pop() {
    const first = heap[1]!,
      last = heap[size--]!;
    slot[first] = -1;
    if (size === 0) return first;
    let i = 1;
    while (2 * i <= size) {
      let child = i * 2;
      if (child < size && before(heap[child + 1]!, heap[child]!)) child++;
      if (!before(heap[child]!, last)) break;
      heap[i] = heap[child]!;
      slot[heap[i]!] = i;
      i = child;
    }
    heap[i] = last;
    slot[last] = i;
    return first;
  }

  function height(id: number) {
    if (Number.isNaN(heights[id])) heights[id] = field.height(xOf(id), zOf(id));
    return heights[id]!;
  }
  function price(id: number, x: number, z: number, y: number) {
    if (terrain[id]) return terrain[id];
    // Sample the nearby skyline. A bank tall enough to hide a soldier is preferable
    // to the bare crest above it. Low wet margins and the road shoulder cost more.
    const bank = Math.max(
      x >= -radius + 12 ? height(id - 3) : y,
      x <= radius - 12 ? height(id + 3) : y,
      z >= -radius + 12 ? height(id - 3 * side) : y,
      z <= radius - 12 ? height(id + 3 * side) : y,
    );
    const exposure = Math.max(0, Math.min(1, 1 - (bank - y) / 3));
    const shoulder = Math.max(0, 1 - field.roadDistance(x, z) / 20);
    const marsh = Math.max(0, 1 - (y - field.water) / 1.2);
    // Coherent 32 m patches vary the choice of equally good saddles, not each footfall.
    const patch = Math.imul(x >> 5, 73856093) ^ Math.imul(z >> 5, 19349663) ^ seed;
    const grain = (Math.imul(patch ^ (patch >>> 16), 0x7feb352d) >>> 0) / 4294967296;
    terrain[id] = 1 + 0.23 * exposure + 4 * shoulder * shoulder + 2 * marsh + 0.09 * grain;
    return terrain[id];
  }

  offer(origin, 0, origin);
  while (size) {
    const id = pop();
    if (id === end) {
      const path: Point[] = [];
      for (let p = end; ; p = previous[p]!) {
        path.push({ x: xOf(p), z: zOf(p) });
        if (p === origin) break;
      }
      path.reverse();
      if (start.x !== xOf(origin) || start.z !== zOf(origin)) path.unshift({ x: start.x, z: start.z });
      if (goal.x !== tx || goal.z !== tz) path.push({ x: goal.x, z: goal.z });
      return path;
    }
    const x = xOf(id),
      z = zOf(id),
      y = height(id);
    for (let j = 0; j < 8; j++) {
      const dx = east[j]!,
        dz = south[j]!,
        u = x + dx * step,
        v = z + dz * step;
      if (Math.abs(u) > radius || Math.abs(v) > radius) continue;
      const next = id + dx + dz * side,
        length = j < 4 ? step : step * Math.SQRT2;
      if (slot[next] === -1 || best[id]! + length >= best[next]!) continue;
      const h = height(next);
      if (!(h > field.water)) continue;
      let grade = Math.abs(h - y) / length;
      if (j >= 4) {
        const mid = field.height((x + u) / 2, (z + v) / 2);
        if (!(mid > field.water)) continue;
        grade = (2 * Math.max(Math.abs(mid - y), Math.abs(h - mid))) / length;
      }
      if (!(grade <= 0.85)) continue;
      const slope = 2 * grade * grade + (grade > 0.65 ? 18 : 0);
      const cost = best[id]! + length * (price(next, u, v, h) + slope);
      if (cost < best[next]!) offer(next, cost, id);
    }
  }
  return [];
}
