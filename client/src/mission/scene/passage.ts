// The compass and wrist map share a visibility graph. Only the room defines the collision surfaces.
// Stand-off corners keep a player following a marker from snagging a bulkhead or a live guardrail.
import type { Run } from '../run.ts';
import { runs, section } from '../passages.ts';
import { deckLevel } from '../wreck/incline.ts';
import { bays } from './guidance.ts';
type State = Pick<Run, 'walls' | 'cover' | 'p'>;
type Place = [number, number];
type Box = [number, number, number, number];
type Edge = [number, number];
type Chart = { key: unknown[]; blocks: Box[]; nodes: Place[]; edges: Edge[][] };
let known: Chart | undefined;
// The last route to each end. A start under a quarter metre from where one was found reuses it on the same chart:
// the markers ask for every route every frame, and a search costs a visibility test per corner. Eight are kept, as a
// stop on a moving contact makes a new end each frame.
const recent = new Map<string, { chart: Chart; start: Place; path: Place[] }>();
const standOff = 0.36;

const span = ([ax, az]: Place, [bx, bz]: Place) => Math.hypot(ax - bx, az - bz);

function clear(blocks: Box[], [x, z]: Place, [u, v]: Place, first = false) {
  const dx = u - x,
    dz = v - z;
  for (const [lo, hi, top, base] of blocks) {
    if ((x < lo && u < lo) || (x > hi && u > hi) || (z < top && v < top) || (z > base && v > base)) continue;
    if (first && x >= lo && x <= hi && z >= top && z <= base) {
      // Exit only across a face the player is already outside. A wider tolerance here would
      // allow a diagonal straight through the steel at the end of a return wall.
      if (
        (x - lo <= standOff && dx <= 0) ||
        (hi - x <= standOff && dx >= 0) ||
        (z - top <= standOff && dz <= 0) ||
        (base - z <= standOff && dz >= 0)
      )
        continue;
    }
    const a = dx ? (lo - x) / dx : -Infinity,
      b = dx ? (hi - x) / dx : Infinity;
    const c = dz ? (top - z) / dz : -Infinity,
      d = dz ? (base - z) / dz : Infinity;
    if (Math.max(0, Math.min(a, b), Math.min(c, d)) <= Math.min(1, Math.max(a, b), Math.max(c, d))) return false;
  }
  return true;
}

function chart(run: State): Chart {
  const rails = run.cover.filter((p) => p.z > -48 && p.hp > 0);
  const key: unknown[] = [];
  for (const w of run.walls) key.push(w.x, w.z, w.w, w.d, w.kind, w.broken);
  for (const r of rails) key.push(r.x, r.z, r.side);
  const last = known;
  if (last?.key.length === key.length && key.every((v, i) => v === last.key[i])) return last;
  const nodes: Place[] = [],
    blocks: Box[] = [];
  for (const s of [-1, 1]) {
    const lo = s > 0 ? 2.7 : -32,
      hi = s > 0 ? 32 : -2.7;
    const [power, archive] = bays;
    blocks.push([lo, hi, power.near, 435], [lo, hi, archive.near, power.far], [lo, hi, -52.4, archive.far]);
    for (const bay of bays) for (const z of [bay.near - 1, bay.far + 1]) nodes.push([2 * s, z]);
  }
  const add = (x: number, z: number, w: number, d: number) => {
    const a = w * 0.5 + standOff,
      b = d * 0.5 + standOff;
    blocks.push([x - a, x + a, z - b, z + b]);
    for (const i of [-1, 1]) for (const j of [-1, 1]) nodes.push([x + (a + 0.47) * i, z + (b + 0.47) * j]);
  };
  // The marker leads to a usable lip or a demolition target. Only the surrounding frame blocks the route.
  for (const w of run.walls) if (w.kind === 'hull' && w.broken < 0) add(w.x, w.z, w.w, w.d);
  for (const p of rails) add(p.x, p.z, p.side ? 0.68 : 0.96, p.side ? 0.96 : 0.68);
  const valid = nodes.filter((pt) => clear(blocks, pt, pt));
  const edges: Edge[][] = valid.map(() => []);
  for (let i = 0; i < valid.length; i++)
    for (let j = 0; j < i; j++) {
      const a = valid[i]!,
        b = valid[j]!;
      if (!clear(blocks, a, b)) continue;
      const length = span(a, b);
      edges[i]!.push([j, length]);
      edges[j]!.push([i, length]);
    }
  known = { key, blocks, nodes: valid, edges };
  return known;
}

// The centre line follows every physical change of direction and grade.
// Each pair of cross-sections bounds a convex strip. Connecting their
// centres cannot skip the hull, even when backtracking around a hairpin.
const bends = runs.flat();
function thread(run: State, start: Place, end: Place) {
  const lo = Math.min(start[1], end[1]),
    hi = Math.max(start[1], end[1]);
  let turns = bends.filter((p) => p.z > lo && p.z < hi);
  if (start[1] < end[1]) turns.reverse();
  const result: Place[] = [];
  let from = start;
  // From the outer aisle, walk past the end cap before rejoining the painted
  // line. Otherwise an intermediate centre marker can point through the tank.
  const direction = Math.sign(end[1] - start[1]);
  for (const wall of run.walls ?? []) {
    if (wall.kind !== 'hull' || wall.broken >= 0 || !direction) continue;
    const room = section(wall.z);
    if (!room) continue;
    // Trace the actual first leg. Even a pilot well short of the end cap
    // can have a centre marker directly behind it. Use the near corner
    // when there is room to cross in front, the far corner once alongside.
    const first = turns[0];
    const target: Place = first ? [first.x, first.z] : end;
    const half = wall.w / 2,
      depth = wall.d / 2;
    // A guide may leave the wider aiming margin but must still clear the body.
    // The generic escape exception in clear() ignores the pilot's radius when
    // starting just inside this margin, especially on a diagonal past an end.
    const bounds = (pad: number): Box => [
      wall.x - half - pad,
      wall.x + half + pad,
      wall.z - depth - pad,
      wall.z + depth + pad,
    ];
    const radius = 0.23 + 1e-9; // traversal.rs, wall_at
    if (clear([bounds(standOff)], start, target, true) && clear([bounds(radius)], start, target)) continue;
    const side = Math.sign(wall.x - room.x);
    const near = wall.z - direction * (depth + 0.55);
    const far = wall.z + direction * (depth + 0.55);
    const outside = side * (start[0] - wall.x) > half + radius;
    if ((wall.z - start[1]) * direction >= depth + standOff || (!outside && (wall.z - start[1]) * direction >= depth)) {
      from = [wall.x - side * (half + 0.58), near];
    } else if (outside && (far - start[1]) * direction > 0 && (end[1] - far) * direction >= 0) {
      from = [wall.x + side * (half + 0.58), far];
    } else continue;
    result.push(from);
    turns = turns.filter((p) => (p.z - from[1]) * direction > 0);
    break;
  }
  function leg(to: Place) {
    const middle = (from[1] + to[1]) / 2;
    if (bays.some((bay) => middle >= bay.far - 1 && middle <= bay.near + 1)) result.push(...route(run, from, to));
    else result.push(to);
    from = to;
  }
  for (const turn of turns) leg([turn.x, turn.z]);
  leg(end);
  return result;
}

/** Ground beneath a route marker, including both types of sloping floor. */
export function routeFloor(run: Pick<Run, 'ramps'>, x: number, z: number): number {
  return section(z)?.y ?? deckLevel(run.ramps ?? [], x, z);
}

/** Distance along the walked path, accounting for the height of each bend. */
export function routeLength(run: Pick<Run, 'p' | 'ramps'>, path: Place[]) {
  let { x, z } = run.p;
  let height = routeFloor(run, x, z),
    distance = 0;
  for (const [u, v] of path) {
    const next = routeFloor(run, u, v);
    distance += Math.hypot(u - x, v - z, next - height);
    x = u;
    z = v;
    height = next;
  }
  return distance;
}

/** Turns ahead, ending at the selected station or exit. Outside the wreck the bearing is direct. */
export function passage(run: State, x: number, z: number): Place[] {
  const end: Place = [x, z],
    start: Place = [run.p.x, run.p.z];
  if (z < -53 || start[1] < -53) return [end];
  const map = chart(run),
    key = `${x},${z}`;
  let last = recent.get(key);
  recent.delete(key);
  if (last?.chart !== map || span(last.start, start) >= 0.25)
    last = { chart: map, start, path: turns(run, start, end) };
  recent.set(key, last);
  if (recent.size > 8) recent.delete(recent.keys().next().value!);
  return last.path;
}

function turns(run: State, start: Place, end: Place): Place[] {
  const [x, z] = end;
  // A sealed breaker needs a safe throwing stance first. Once on the line, point at the seam.
  const seal = run.walls?.find(
    (w) => w.kind === 'frag' && w.broken < 0 && x < w.x && start[0] > w.x && Math.abs(z - w.z) <= w.d * 0.5,
  );
  if (seal) {
    const line: Place = [seal.x + 5, seal.z];
    const plate: Place = [seal.x, seal.z];
    if (span(start, line) <= 1.23 && start[0] - seal.x >= 4.8) return [plate, end];
    return [...thread(run, start, line), plate, end];
  }
  return thread(run, start, end);
}

function route(run: State, start: Place, end: Place) {
  const { nodes, edges, blocks } = chart(run);
  if (clear(blocks, start, end, true)) return [end];
  const dist = nodes.map((pt) => (clear(blocks, start, pt, true) ? span(start, pt) : Infinity));
  const prev = new Int32Array(nodes.length).fill(-1),
    closed = new Uint8Array(nodes.length);
  let best = Infinity,
    last = -1;
  for (;;) {
    let k = -1,
      low = best;
    for (let i = 0; i < nodes.length; i++)
      if (!closed[i] && dist[i]! < low) {
        k = i;
        low = dist[i]!;
      }
    if (k < 0) break;
    closed[k] = 1;
    const cost = low + span(nodes[k]!, end);
    if (cost < best && clear(blocks, nodes[k]!, end)) {
      last = k;
      best = cost;
    }
    for (const [j, weight] of edges[k]!)
      if (low + weight < dist[j]!) {
        dist[j] = low + weight;
        prev[j] = k;
      }
  }
  const path = [end];
  while (last >= 0) {
    path.push(nodes[last]!);
    last = prev[last]!;
  }
  return path.reverse();
}

/** Context hint for the aperture in this aisle. Only show it on approach, before stepping up. */
export function passageHint(run: State, touch: boolean, pad: boolean) {
  const lift = touch ? '' : pad ? 'LB    /    ' : 'Space    /    ';
  const motion = run.p.motion;
  if (motion && motion.ledge > 0) return lift + (motion.ledge > 1.35 ? 'Climb' : 'Mantle');
  if ((motion?.height ?? 0) > 0.12) return '';
  for (const w of run.walls ?? []) {
    if (w.kind === 'hull' || w.broken >= 0 || Math.abs(run.p.z - w.z) > w.d * 0.5 + 0.7) continue;
    const dx = w.x - run.p.x;
    if (Math.abs(dx) > (w.kind === 'frag' ? 7.1 : 4.7) || Math.sin(run.p.yaw) * Math.sign(dx) < 0.37) continue;
    if (w.kind === 'frag') {
      if (Math.abs(dx) < 4.8) return 'Back up    /    Throw from the yellow line';
      return (touch ? 'THROW' : pad ? 'RB' : 'G') + '    /    Blast the striped seal';
    }
    if (motion) return motion.kind === 'ground' ? 'Approach the yellow ledge' : '';
    return lift + (w.kind === 'mantle' ? 'Mantle the yellow ledge' : 'Climb the yellow ledge');
  }
  return '';
}
