// A single passing lane over a busy junction. Only build it if the trunk has
// two long, gentle approaches. The other lane reaches all the original exits.
import type { G, Point } from '../render/g.ts';
import { mix, sm } from '../field/kit.ts';
import { highway } from './highways.ts';
import { nearPass } from './pass.ts';
import { distance, type XZ } from './land.ts';
import type { Road, Station } from './layout.ts';
import type { Region } from './regions.ts';
import { proud } from './roadBed.ts';
import type { Stand } from './structures.ts';

export type RampPoint = XZ & { y: number; nx: number; nz: number };
export type Interchange = {
  node: number;
  line: RampPoint[];
  deck: Stand[];
  piers: Stand[];
  curbs: Stand[];
  approaches: readonly Road[];
};
const cache = new WeakMap<Road[], Interchange | null>();
const half = 2.4,
  offset = 3.5,
  length = 27,
  /** Metres under the slab that let the tallest hull and its gun through, and with it everyone on foot. */
  headroom = 3.2,
  /** Metres from the line down to the deck the rules keep, on which the ramp is drawn. */
  sunk = 0.28;
const transverse = (p: RampPoint, side: number, rise = 0): Point => [p.x + side * p.nx, p.y + rise, p.z + side * p.nz];
function crossing(
  region: Region,
  node: number,
  line: readonly Station[],
  approaches: readonly Road[],
): Interchange | undefined {
  // A crossing needs a real exit. No portals, service tracks or bridge
  // railings are allowed anywhere in either merge.
  const branches = region.roads.filter((r) => !approaches.includes(r));
  if (!branches.some((r) => r.from === node || r.to === node)) return;
  if (
    line.some(
      (p, i) =>
        p.bridge ||
        p.roof ||
        (i % 3 === 0 && (nearPass(region, p, 36) || region.landmarks.some((h) => distance(h.access, p) < 18))),
    )
  )
    return;
  const spine: RampPoint[] = [];
  for (let i = 1; i < line.length - 1; i++) {
    const a = line[i - 1]!,
      p = line[i]!,
      b = line[i + 1]!,
      d = distance(a, b);
    const nx = (b.z - a.z) / d,
      nz = (a.x - b.x) / d;
    const bank = Math.abs(i - length - 1);
    if (d < 7.68 || Math.abs(b.y - a.y) / d > 0.105) return;
    // Ease a change of bearing into the wide, level crossing. Keep the
    // running deck slightly above the paving where the two surfaces merge.
    const r = sm((length - bank) / (length - 7));
    const q = { x: p.x + offset * nx, z: p.z + offset * nz, y: p.y + 0.085 + 6.1 * r, nx, nz };
    const last = spine.at(-1);
    if (last && (nx * last.nx + nz * last.nz < 0.986 || Math.abs(q.y - last.y) > 0.58)) return;
    for (const side of [-half, half]) {
      const [x, , z] = transverse(q, side);
      if (Math.abs(region.height(x, z) - (p.y - 0.22)) > 0.36) return;
    }
    spine.push(q);
  }
  // Exhaustively check incident roads, including oblique ones. A road
  // beneath the span needs clear height over both verges, not just its axis.
  const centre = spine[length]!;
  const other = branches.flatMap((r) =>
    r.line.filter((p) => Math.abs(p.x - centre.x) < 135 && Math.abs(p.z - centre.z) < 135),
  );
  for (const p of spine)
    for (const q of other) {
      if (Math.abs(p.x - q.x) < 12 && distance(p, q) < 12 && p.y - q.y < 5.9) return;
    }
  const deck: Stand[] = [],
    piers: Stand[] = [],
    curbs: Stand[] = [];
  for (let i = 1; i < spine.length; i++) {
    const a = spine[i - 1]!,
      b = spine[i]!,
      long = distance(a, b),
      yaw = Math.atan2(a.z - b.z, b.x - a.x);
    // The room accepts level boxes. Subdivide a grade until a single rise
    // costs under 10 cm, including the extra overlap on the outside of a turn.
    const n = Math.max(1, Math.ceil(Math.abs(b.y - a.y) / 0.087));
    const lap = 0.03 + half * Math.hypot(a.nx - b.nx, a.nz - b.nz);
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n,
        [x, y, z] = [mix(a.x, b.x, t), mix(a.y, b.y, t) - sunk - 0.21, mix(a.z, b.z, t)];
      deck.push({
        ...{ x, y, z },
        ...(y - 0.21 - region.height(x, z) > headroom ? { overhead: true } : {}),
        w: long / n + lap,
        h: 0.42,
        d: 2 * half,
        yaw,
      });
    }
    const end = Math.min(i, spine.length - i);
    if (end < 3) continue;
    for (const side of [-1, 1]) {
      const p = transverse(a, (half - 0.14) * side),
        q = transverse(b, (half - 0.14) * side);
      curbs.push({
        x: (p[0] + q[0]) / 2,
        z: (p[2] + q[2]) / 2,
        y: (a.y + b.y) / 2 + 0.27,
        h: 0.78,
        yaw: Math.atan2(p[2] - q[2], q[0] - p[0]),
        w: Math.hypot(p[0] - q[0], p[2] - q[2]) + 0.01,
        d: 0.28,
      });
    }
  }
  for (const index of [6, 12, 18, 36, 42, 48]) {
    const p = spine[index]!;
    if (other.some((q) => distance(p, q) < 13)) return;
    const floor = region.height(p.x, p.z) - 0.3,
      top = p.y - 0.34;
    if (top - floor < 0.35) return;
    piers.push({
      x: p.x,
      z: p.z,
      y: (floor + top) / 2,
      h: top - floor,
      w: 1.75,
      d: 2.6,
      yaw: Math.atan2(-p.nx, -p.nz),
    });
  }
  return { node, line: spine, deck, piers, curbs, approaches };
}

export function interchange(region: Region): Interchange | undefined {
  const found = cache.get(region.roads);
  if (found !== undefined) return found ?? undefined;
  const { legs } = highway(region);
  let plan: Interchange | undefined;
  for (let i = 1; i < legs.length && !plan; i++) {
    const left = legs[i - 1]!,
      right = legs[i]!;
    if (Math.min(left.road.line.length, right.road.line.length) < length + 17) continue;
    const leftLine = left.reverse
      ? left.road.line.slice(1, length + 2).reverse()
      : left.road.line.slice(-length - 2, -1);
    const rightLine = right.reverse
      ? right.road.line.slice(-length - 2).reverse()
      : right.road.line.slice(0, length + 2);
    // The incoming arm excludes the common vertex.
    plan = crossing(region, right.from, [...leftLine, ...rightLine], [left.road, right.road]);
  }
  cache.set(region.roads, plan ?? null);
  return plan;
}
export function drawInterchange(g: Pick<G, 'box' | 'quad' | 'rod' | 'tri'>, region: Region) {
  const plan = interchange(region);
  if (!plan) return;
  const box = (p: Stand, paint: number) => g.box(p.x, p.y, p.z, p.w, p.h, p.d, paint, p.yaw);
  for (const p of plan.piers) {
    box(p, 0x585955);
    g.box(p.x, p.y + p.h / 2 - 0.29, p.z, 2.1, 0.64, 4.7, 0x3d4441, p.yaw);
  }
  // A kerb's foot goes down to the deck.
  for (const p of plan.curbs) box({ ...p, y: p.y - sunk / 2, h: p.h + sunk }, 0x747772);
  // Keep the wheel marks in the wearing course itself. Their shared seam
  // moves with the lane instead of a decal cutting through a changing grade.
  const tread = (i: number) => 0.083 * Math.sin((i + (region.seed % 31)) * 0.29);
  const surface = [-half, -1.3, -0.68, 0.68, 1.3, half];
  for (let i = 1; i < plan.line.length; i++) {
    const a = plan.line[i - 1]!,
      b = plan.line[i]!;
    const p = (u: number, h = 0) => transverse(a, u, h - sunk + proud),
      q = (u: number, h = 0) => transverse(b, u, h - sunk + proud);
    const from = tread(i - 1),
      to = tread(i);
    for (let j = 1; j < surface.length; j++) {
      const low = surface[j - 1]!,
        high = surface[j]!;
      const left = (d: number) => (low === -half ? low : low + d);
      const right = (d: number) => (high === half ? high : high + d);
      const tone = j % 2 === 0 ? 0x3d403f : j === 3 ? 0x464947 : 0x4b4c4a;
      g.quad(p(left(from)), q(left(to)), q(right(to)), p(right(from)), tone - (i % 6 === 1 ? 0x020202 : 0));
    }
    g.quad(p(-half, -0.42), p(half, -0.42), q(half, -0.42), q(-half, -0.42), 0x262a2c);
    // Close off the exposed lip where the ramp first meets the old grade.
    if (i === 1 || i === plan.line.length - 1) {
      const cap = i === 1 ? p : q;
      g.quad(cap(-half), cap(half), cap(half, -0.42), cap(-half, -0.42), 0x464948);
    }
    for (const sign of [-1, 1]) {
      const side = half * sign;
      g.quad(p(side), p(side, -0.42), q(side, -0.42), q(side), 0x525b5e);
      if (i > 4 && i < plan.line.length - 4) {
        g.rod(p(side * 0.68, -0.47), q(side * 0.68, -0.47), 0.21, 0x383e41, 4);
        if (i % 4 === 1) g.rod(p(side * 0.92, 0.67 + sunk), p(side * 0.92, 0.79 + sunk), 0.16, 0xb5b9b0, 4);
      }
    }
    if (i === 2 || i === plan.line.length - 2) {
      const [base, end] = i === 2 ? [p, q] : [q, p];
      for (const side of [-1, 1])
        g.quad(base(side * 0.8, 0.013), base(side * 1.12, 0.013), end(side * 0.12, 0.013), end(0, 0.013), 0xa0a39b);
    }
  }
}

/** The surveyed lane for a through driver. Pull across for the ramp while
 * both lanes are still level. Local traffic continues on the original road. */
export function drivingLine(op: Region): readonly Station[] {
  const route = highway(op),
    plan = interchange(op);
  if (!plan) return route.line;
  let start = -length;
  for (const l of route.legs) {
    start += l.road.line.length - 1;
    if (l.to === plan.node) break;
  }
  return route.line.map((p, i) => {
    const at = plan.line[i - start];
    if (at) return { x: at.x, y: at.y, z: at.z, bridge: false };
    const a = route.line[i - 1] ?? p,
      b = route.line[i + 1] ?? p;
    const gap = Math.max(start - i, i - start - plan.line.length + 1);
    const side = mix(offset, -1.65, sm(gap / 11)) / distance(a, b);
    return { ...p, x: p.x + (b.z - a.z) * side, z: p.z + (a.x - b.x) * side };
  });
}
