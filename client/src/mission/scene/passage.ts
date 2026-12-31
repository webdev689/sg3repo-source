// The compass and wrist map share a visibility graph. Only the room defines the collision surfaces.
// Stand-off corners keep a player following a marker from snagging a bulkhead or a live guardrail.
import { fieldKeys, type FieldControls } from '../../platform/keyBindings.ts';
import { atLine, throwLine } from '../demolition.ts';
import type { Run } from '../run.ts';
import { runs, section } from '../passages.ts';
import { deckLevel } from '../wreck/incline.ts';
import { airlockExit, airlockZ, bays, bow } from './guidance.ts';
type State = Pick<Run, 'walls' | 'cover' | 'p'>;
type Place = [number, number];
type Box = [number, number, number, number, panelHeight?: number | undefined];
type Edge = [number, number];
type Chart = { key: unknown[]; blocks: Box[]; islands: Box[]; nodes: Place[]; edges: Edge[][] };
type Origin = { map: Chart; start: Place; support: Box[] };
let known: Chart | undefined;
// The last route to each end. A start under a quarter metre from where one was found reuses it on the same chart:
// the markers ask for every route every frame, and a search costs a visibility test per corner. Eight are kept, as a
// stop on a moving contact makes a new end each frame.
const recent = new Map<string, Origin & { path: Place[] }>();
const standOff = 0.36;
const corner = 0.47;
const radius = 0.23 + 1e-9; // traversal.rs, wall_at

const span = ([ax, az]: Place, [bx, bz]: Place) => Math.hypot(ax - bx, az - bz);

// Match the centre and four footprint samples in traversal.rs. A player
// straddling a seam can leave both panels if the higher one supports them.
function footing(blocks: Box[], { x, z, motion }: Run['p']) {
  if (!motion || (motion.kind !== 'ground' && motion.kind !== 'slide') || !motion.height) return [];
  const panels = blocks.filter(([lo, hi, top, base, high]) => {
    if (high === undefined || high > motion.height) return false;
    const dx = Math.max(lo - x, x - hi) + standOff;
    const dz = Math.max(top - z, z - base) + standOff;
    return Math.min(dx, dz) <= 1e-9 && Math.max(dx, dz) <= radius;
  });
  return panels.some((b) => b[4] === motion.height) ? panels : [];
}

function crosses([x, z]: Place, [u, v]: Place, lo: number, hi: number, top: number, base: number) {
  if ((x < lo && u < lo) || (x > hi && u > hi) || (z < top && v < top) || (z > base && v > base)) return false;
  const dx = u - x,
    dz = v - z;
  const a = dx ? (lo - x) / dx : -Infinity,
    b = dx ? (hi - x) / dx : Infinity;
  const c = dz ? (top - z) / dz : -Infinity,
    d = dz ? (base - z) / dz : Infinity;
  return Math.max(0, Math.min(a, b), Math.min(c, d)) <= Math.min(1, Math.max(a, b), Math.max(c, d));
}

function clear(blocks: Box[], start: Place, end: Place, first?: Box[]) {
  const [x, z] = start;
  for (const block of blocks) {
    let [lo, hi, top, base] = block;
    if (first && x >= lo && x <= hi && z >= top && z <= base) {
      if (first.includes(block)) continue;
      // Inside the aiming margin the pilot may still walk clear of the
      // steel. Test the entire segment against the actual body radius.
      const trim = standOff - radius;
      lo += trim;
      hi -= trim;
      top += trim;
      base -= trim;
      if (block[4] !== undefined) {
        // Four footprint samples leave the corners outside the panel clear.
        if (crosses(start, end, lo + radius, hi - radius, top, base)) return false;
        if (crosses(start, end, lo, hi, top + radius, base - radius)) return false;
        continue;
      }
    }
    if (crosses(start, end, lo, hi, top, base)) return false;
  }
  return true;
}

function chart(run: State): Chart {
  const rails = run.cover.filter((p) => p.z > -48 && p.hp > 0);
  const key: unknown[] = [];
  for (const w of run.walls) key.push(w.x, w.z, w.w, w.d, w.kind, w.broken, w.base);
  for (const r of rails) key.push(r.x, r.z, r.side, r.high);
  const last = known;
  if (last?.key.length === key.length && key.every((v, i) => v === last.key[i])) return last;
  const nodes: Place[] = [],
    islands: Box[] = [],
    blocks: Box[] = [];
  for (const s of [-1, 1]) {
    const lo = s > 0 ? 2.7 : -32,
      hi = s > 0 ? 32 : -2.7;
    const [power, archive] = bays;
    blocks.push([lo, hi, power.near, 435], [lo, hi, archive.near, power.far], [lo, hi, -52.4, archive.far]);
    for (const bay of bays) for (const z of [bay.near - 1, bay.far + 1]) nodes.push([2 * s, z]);
  }
  const add = (x: number, z: number, w: number, d: number, panelHeight?: number) => {
    const a = w * 0.5 + standOff,
      b = d * 0.5 + standOff;
    const block: Box = [x - a, x + a, z - b, z + b, panelHeight];
    blocks.push(block);
    for (const i of [-1, 1]) for (const j of [-1, 1]) nodes.push([x + (a + corner) * i, z + (b + corner) * j]);
    return block;
  };
  // The marker leads to a usable lip or a demolition target. Only the surrounding frame blocks the route.
  for (const w of run.walls) {
    if (w.kind !== 'hull' || w.broken >= 0 || w.base) continue;
    const block = add(w.x, w.z, w.w, w.d);
    // The bay chart closes off the sides of the ship. The winding connectors
    // run outside those bounds, but their freestanding cabinets remain solid.
    if (section(w.z)) islands.push(block);
  }
  for (const p of rails) add(p.x, p.z, p.side ? 0.68 : 0.96, p.side ? 0.96 : 0.68, p.high);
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
  known = { key, blocks, islands, nodes: valid, edges };
  return known;
}

// The centre line follows every physical change of direction and grade.
// Each pair of cross-sections bounds a convex strip. Connecting their
// centres cannot skip the hull, even when backtracking around a hairpin.
const bends = runs.flat();
function inBay(from: Place, to: Place) {
  const middle = (from[1] + to[1]) / 2;
  return bays.some((bay) => middle >= bay.far - 1 && middle <= bay.near + 1);
}

function thread(run: State, { map, start, support }: Origin, end: Place) {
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
    if (wall.kind !== 'hull' || wall.broken >= 0 || wall.base || !direction) continue;
    const room = section(wall.z);
    if (!room) continue;
    // Trace the actual first leg. Even a pilot well short of the end cap
    // can have a centre marker directly behind it. Use the near corner
    // when there is room to cross in front, the far corner once alongside.
    const first = turns[0];
    const target: Place = first ? [first.x, first.z] : end;
    const half = wall.w / 2,
      depth = wall.d / 2;
    const bounds: Box = [
      wall.x - half - standOff,
      wall.x + half + standOff,
      wall.z - depth - standOff,
      wall.z + depth + standOff,
    ];
    if (clear([bounds], start, target, [])) continue;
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
    if (inBay(from, to)) {
      const path = route(map, from, to, from === start ? support : undefined);
      if (!path.length) return false;
      result.push(...path);
    } else result.push(to);
    from = to;
    return true;
  }
  for (const turn of turns) if (!leg([turn.x, turn.z])) return [];
  return leg(end) ? result : [];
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

// A sealed breaker needs a safe throwing stance first. Include the stance
// in the route key so even a short step over the safety line updates the pin.
function breaker(run: State, start: Place, [x, z]: Place) {
  const seal = run.walls.find(
    (w) => w.kind === 'frag' && w.broken < 0 && x < w.x && start[0] > w.x && Math.abs(z - w.z) <= w.d * 0.5,
  );
  if (!seal) return;
  const line: Place = [throwLine(seal), seal.z];
  const plate: Place = [seal.x, seal.z];
  return { line, plate, ready: atLine(seal, ...start) };
}

function reusable(last: Origin & { path: Place[] }, { map, start, support }: Origin) {
  if (last.map !== map || last.support.length !== support.length || support.some((b, i) => last.support[i] !== b))
    return false;
  const moved = span(last.start, start);
  if (!moved) return true;
  const next = last.path[0];
  // Rebuild immediately on passing a turn. Otherwise a cached marker just
  // behind the pilot points back up the passage for as much as a full stride.
  if (next && (next[0] - start[0]) * (next[0] - last.start[0]) + (next[1] - start[1]) * (next[1] - last.start[1]) <= 0)
    return false;
  return moved < 0.25 && next && clear(inBay(start, next) ? map.blocks : map.islands, start, next, support);
}

/** Turns ahead, or an empty path when blocked. */
export function passage(run: State, x: number, z: number): Place[] {
  const end: Place = [x, z],
    start: Place = [run.p.x, run.p.z];
  // From behind the bow, walk clear before turning across the projecting machinery.
  if (start[1] <= bow.rear && start[1] > bow.front && z <= bow.front) {
    const crossing = start[0] + (x - start[0]) * ((bow.front - start[1]) / (z - start[1]));
    const blocked =
      Math.abs(start[0]) <= bow.inner ? Math.abs(crossing) > bow.inner : Math.sign(start[0]) * crossing < bow.flank;
    if (blocked) return [[start[0], bow.front - 0.25], end];
  }
  // Leave the vault through its 4.26 m opening, even from a far corner.
  if (z === airlockExit && start[1] > airlockZ) {
    const crossing = start[0] * ((airlockZ - z) / (start[1] - z));
    if (Math.abs(crossing) > 2.13) return [[Math.sign(crossing) * 1.9, airlockZ], end];
  }
  // The Vault objective lies past the collar, but the pilot can still
  // backtrack through all four winding passages until the encounter begins.
  if (z < airlockZ || start[1] < -53) return [end];
  const map = chart(run),
    origin = { map, start, support: footing(map.blocks, run.p) },
    seal = breaker(run, start, end),
    key = `${x},${z},${seal?.ready}`;
  let last = recent.get(key);
  recent.delete(key);
  if (!last || !reusable(last, origin)) last = { ...origin, path: turns(run, origin, end, seal) };
  recent.set(key, last);
  if (recent.size > 8) recent.delete(recent.keys().next().value!);
  return last.path;
}

/** A transit bearing may look beyond a nearby marker only when the shortcut clears the bay. */
export function transitTurn(run: State, path: Place[]) {
  const start: Place = [run.p.x, run.p.z];
  const first = path[0];
  const next = path.find((p) => span(start, p) > 1.6) ?? path.at(-1);
  if (!first || !next || first === next) return next;
  const { blocks, islands } = chart(run);
  const obstacles = inBay(start, first) ? blocks : islands;
  return clear(obstacles, start, next, footing(obstacles, run.p)) ? next : first;
}

function turns(run: State, origin: Origin, end: Place, seal: ReturnType<typeof breaker>): Place[] {
  if (seal) {
    const { line, plate, ready } = seal;
    const { blocks } = origin.map;
    if (!clear(blocks, plate, end)) return [];
    if (ready && clear(blocks, origin.start, plate, origin.support)) return [plate, end];
    if (!clear(blocks, line, plate)) return [];
    const approach = thread(run, origin, line);
    return approach.length ? [...approach, plate, end] : [];
  }
  return thread(run, origin, end);
}

function route(map: Chart, start: Place, end: Place, support?: Box[]): Place[] {
  const { nodes, edges, blocks } = map;
  if (clear(blocks, start, end, support)) return [end];
  const dist = nodes.map((pt) => (clear(blocks, start, pt, support) ? span(start, pt) : Infinity));
  const prev = new Int32Array(nodes.length).fill(-1),
    closed = new Uint8Array(nodes.length);
  let best = Infinity,
    last = -1;
  // Price short steps off the panel alongside visible corners. The only visible corner can be
  // behind the pilot, even when a sidestep opens the way directly toward the objective.
  const via: (Place | undefined)[] = [];
  let direct: Place | undefined;
  if (support?.length) {
    const exits: Place[] = [];
    const [x, z] = start;
    for (const [lo, hi, top, base] of support)
      exits.push([lo - corner, z], [hi + corner, z], [x, top - corner], [x, base + corner]);
    for (const exit of exits) {
      if (!clear(blocks, exit, exit) || !clear(blocks, start, exit, support)) continue;
      const step = span(start, exit);
      const cost = step + span(exit, end);
      if (cost < best && clear(blocks, exit, end)) {
        best = cost;
        direct = exit;
      }
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i]!;
        const length = step + span(exit, node);
        if (length < dist[i]! && length < best && clear(blocks, exit, node)) {
          dist[i] = length;
          via[i] = exit;
        }
      }
    }
  }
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
  if (last < 0) return direct ? [direct, end] : [];
  const path = [end];
  for (;;) {
    path.push(nodes[last]!);
    const parent = prev[last]!;
    if (parent < 0) break;
    last = parent;
  }
  const exit = via[last];
  if (exit) path.push(exit);
  return path.reverse();
}

/** Show a prompt only when approaching a ledge or rail. */
export function passageHint(run: State, touch: boolean, pad: boolean, prefs?: FieldControls) {
  const lift = touch ? '' : pad ? 'LB   ' : fieldKeys(prefs).jump + '   ';
  const motion = run.p.motion;
  if (!motion) return '';
  if (motion.ledge > 0) return lift + 'Climb';
  if (motion.height > 0.12) return '';
  for (const w of run.walls ?? []) {
    if (w.kind !== 'climb' && w.kind !== 'mantle') continue;
    if (w.broken >= 0 || Math.abs(run.p.z - w.z) > w.d * 0.5 + 0.7) continue;
    const dx = w.x - run.p.x;
    if (Math.abs(dx) > 4.7 || Math.sin(run.p.yaw) * Math.sign(dx) < 0.37) continue;
    return motion.kind === 'ground' ? 'Approach the yellow ledge' : '';
  }
  return '';
}
