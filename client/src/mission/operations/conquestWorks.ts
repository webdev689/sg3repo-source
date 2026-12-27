// Conquest's fieldworks. The shelter, the gap a soldier fires through, and what is left after a shell hits all have
// just one shape. The mission, the route planner, both maps and the painter use these same pieces.
import type { Foundry } from '../../../../shared/armory.ts';
import type { Sides } from '../../../../shared/war/cause.ts';
import { liveries } from '../../platform/liveries.ts';
import { FALLEN, makes, TORN, WHOLE, type Piece } from './breakable.ts';
import { barricade, type FieldPart } from './fieldDamage.ts';
import { distance, type XZ } from './land.ts';
import { bearing, pitch } from './missionGround.ts';
import { siteFrame } from './siteKit.ts';
import type { OpenGround } from './sortiePlan.ts';

/** The military finish of each Foundry is the one on the hull from its yard. */
export const colours = (army: Foundry) => liveries.find(({ palette }) => palette === army.toLowerCase())!;

const spans = {
  bunker: [8, 5.8, 1.45],
  hangar: [10.6, 7.6, 1.8],
  cabin: [7.7, 5.7, 1.6],
  relay: [2.6, 2.6, 0.92],
  freight: [3.5, 1.6, 0.69],
} as const;
type Kind = keyof typeof spans;
export interface Outpost extends XZ {
  readonly y: number;
  readonly angle: number;
  readonly seed: number;
  readonly kind: Kind;
  readonly army: Foundry;
  readonly post: number;
  readonly id: string;
  readonly radius: number;
  readonly parts: readonly FieldPart[];
}

/** The lintels and roofs go first. The foot of a wall stays when the rest comes down. Walls extend to the lowest
 * point of the pad, never a floating slab on a downhill slope. */
export function frameOf(kind: Kind, bottom: number): Piece[] {
  const standing = WHOLE | TORN,
    always = standing | FALLEN;
  switch (kind) {
    case 'bunker': {
      const walls: Piece[] = [
        [[0, 2.4, 7.4, 0.6, bottom, 1.02], always],
        [[0, 2.4, 7.4, 0.6, 2.14, 3.18], WHOLE],
        [[0, 0, 8, 5.8, 3.18, 3.58], WHOLE],
      ];
      for (const sign of [-1, 1]) {
        walls.push(
          [[sign * 3.3, 0, 0.8, 4.2, bottom, 1.1], always],
          [[sign * 3.3, 0, 0.8, 4.2, 1.1, 3.18], sign < 0 ? standing : WHOLE],
          [[sign * 3.05, 2.4, 1.3, 0.6, 1.02, 2.14], standing],
          [[sign * 2.58, -2.4, 2.24, 0.6, bottom, 3.18], sign < 0 ? standing : WHOLE],
        );
      }
      return walls;
    }
    case 'hangar': {
      // A covered drive-through with space for tracks between the two lift banks.
      const walls: Piece[] = [
        [[-4.4, 0, 1.16, 6.8, bottom, 1.2], always],
        [[-4.4, 0, 1.16, 6.8, 1.2, 4.95], standing],
        [[4.4, 0, 1.16, 6.8, bottom, 1.2], standing],
        [[0, 0, 10.6, 7.6, 4.95, 5.46], WHOLE],
      ];
      for (const s of [-1, 1]) walls.push([[4.4, 2.8 * s, 1.16, 1.2, 1.2, 4.95], WHOLE]);
      return walls;
    }
    case 'cabin':
      return [
        [[0, 0, 6.88, 4.8, bottom, 3.47], WHOLE],
        [[-1.55, 0, 3.78, 4.8, bottom, 1.12], TORN | FALLEN],
        [[-1.55, 0, 3.78, 4.8, 1.12, 2.17], TORN],
        [[1.58, 0, 2.42, 4.8, bottom, 0.87], TORN],
      ];
    case 'relay':
      return [
        [[0, 0, 2.24, 2.24, bottom, 0.71], always],
        [[0, 0, 1.85, 1.85, 0.71, 2.17], standing],
        [[0, 0, 0.68, 0.68, 2.17, 6.65], WHOLE],
      ];
    case 'freight':
      return [
        [[-0.87, 0, 1.68, 1.32, bottom, 1], always],
        [[-0.87, 0, 1.68, 1.32, 1, 2], WHOLE],
        [[0.87, 0, 1.68, 1.32, bottom, 1], standing],
      ];
  }
}

const strength = { bunker: makes.low, hangar: makes.home, cabin: makes.hut, relay: makes.hut, freight: makes.frame };
function pieces(at: Omit<Outpost, 'parts'>, low: number): FieldPart[] {
  const { kind, angle, seed, army, id: of } = at,
    { p } = siteFrame(at.x, at.y, at.z, angle, seed);
  return frameOf(kind, low - at.y - 0.15).map(([[u, v, w, d, b, t], stages], i) => {
    const [x, y, z] = p(u, (b + t) / 2, v);
    return {
      id: of + '-' + i,
      x,
      y,
      z,
      w,
      d,
      h: t - b,
      yaw: -angle,
      kind: 'piece',
      built: { of, make: strength[kind], stages },
      paint: colours(army).paint,
    };
  });
}

/** Keep the soil beneath a foundation intact, as the region does at its permanent sites. */
export function foundations(ground: OpenGround, outposts: readonly Outpost[]) {
  const paved = new Uint8Array(ground.room.length);
  for (const at of outposts) {
    const centre = ground.near(at),
      reach = Math.ceil(at.radius / pitch) + 1;
    for (let j = -reach; j <= reach; j++)
      for (let i = -reach; i <= reach; i++) {
        const id = ground.step(centre, i, j);
        if (id >= 0 && distance(ground.place(id), at) <= at.radius + pitch / 2) paved[id] = 1;
      }
  }
  return paved;
}

type Reserve = (at: XZ, radius: number) => boolean;
interface Plot extends XZ {
  radius: number;
}

/** Every post has a clear approach for armour and another for a crew on foot. Cluster the large structures away
 * from those approaches. The little ones sit among the fighting positions, or on the walk to the next flag. */
export function fortify(
  ground: OpenGround,
  posts: readonly XZ[],
  sides: Pick<Sides, 'ours' | 'theirs'>,
  clear: Reserve,
  left: number,
  r: () => number,
) {
  const plots: Plot[] = [],
    outposts: Outpost[] = [],
    parts: FieldPart[] = [];
  const free = (at: XZ, radius: number) =>
    plots.every((p) => distance(p, at) > p.radius + radius + 1.7) && clear(at, radius);
  const floor = (x: number, z: number) => ground.region.height(x, z) - 0.035;
  const yard = (n: number, half: number) => (n < 2 || (n === 2 && half % 2 === 0) ? sides.ours : sides.theirs);

  const place = (at: XZ, angle: number, kind: Kind, post: number, army: Foundry) => {
    const [w, d, rise] = spans[kind],
      radius = Math.hypot(w, d) * 0.5;
    if (!free(at, radius)) return false;
    const id = ground.near(at),
      steps = Math.ceil(radius / pitch);
    if (id < 0 || ground.region.roadDistance(at.x, at.z) < radius + 3.2) return false;
    let [low, high] = [Infinity, -Infinity];
    // Include cell edges. A thin wall may not occupy either of its neighbouring samples.
    for (let j = -steps; j <= steps; j++)
      for (let i = -steps; i <= steps; i++) {
        const next = ground.step(id, i, j);
        if (next < 0 || distance(ground.place(next), at) > radius + 1.3) continue;
        if (!ground.outdoors(next) || !ground.clear(next, 1, 1)) return false;
      }
    const { p } = siteFrame(at.x, 0, at.z, angle, 0);
    for (const i of [-1, -0.5, 0, 0.5, 1])
      for (const j of [-1, 0, 1]) {
        const [x, , z] = p((i * w) / 2, 0, (j * d) / 2),
          y = floor(x, z);
        [low, high] = [Math.min(low, y), Math.max(high, y)];
      }
    if (low < 0.1 || high - low > rise) return false;
    // Set a bunker’s firing slit from the shooter’s feet at its inside ledge, even on a sloping site.
    const [sx, , sz] = p(0, 0, 1.45);
    const lot = {
      ...at,
      y: kind === 'bunker' ? Math.max(high - 0.65, floor(sx, sz)) : high,
      angle,
      radius,
      seed: (r() * 2 ** 31) | 0,
      kind,
      post,
      army,
      id: 'fort-' + outposts.length,
    };
    const solids = pieces(lot, low);
    if (parts.length + solids.length > left) return false;
    plots.push(lot);
    parts.push(...solids);
    outposts.push({ ...lot, parts: solids });
    return true;
  };
  const wall = (at: XZ, angle: number, army: Foundry, tight = false) => {
    const radius = 2;
    if (parts.length + 4 > left || !free(at, tight ? 0.65 : radius)) return false;
    const ends = [-2, -1, 0, 1, 2].map((k) => ({ x: at.x + k * Math.cos(angle), z: at.z + k * Math.sin(angle) })),
      heights = ends.map(({ x, z }) => floor(x, z));
    if (ends.some((end) => !ground.outdoors(ground.near(end))) || Math.max(...heights) - Math.min(...heights) > 1.1)
      return false;
    if (tight && ends.some((end) => !free(end, 0.65))) return false;
    const row = barricade('cover-' + plots.length, at.x, floor, at.z, angle);
    row[0]!.paint = row[3]!.paint = colours(army).paint;
    plots.push({ ...at, radius });
    parts.push(...row);
    return true;
  };
  const around = ({ x, z }: XZ, a: number, d: number) => ({ x: x + d * Math.sin(a), z: z - d * Math.cos(a) });
  const offsets = posts.map(() => r() * Math.PI * 2);
  // Try a shelter facing each flag, starting with a service bay at the centre where it fits.
  for (const [n, post] of posts.entries()) {
    const first = offsets[n]!;
    for (const kind of n === 2 ? (['hangar', 'bunker', 'cabin'] as const) : (['bunker', 'cabin'] as const)) {
      let built = false;
      for (let i = 0; i < 60 && !built; i++) {
        const angle = first + i * 2.4;
        built = place(around(post, angle, 16 + (i % 5) * 3), angle, kind, n, yard(n, 0));
      }
      if (built) break;
    }
  }
  for (const [n, post] of posts.entries()) {
    const first = offsets[n]!;
    // Stagger high and low panels. A second pass fills gaps left by cliffs and buildings in the first.
    let walls = 0;
    for (let i = 0; i < 24 && (i < 8 || walls < 3); i++) {
      const angle = first + (i * Math.PI) / 4 + (r() - 0.5) * 0.44,
        out = i % 2 ? 7.2 + r() * 1.8 : 11.5 + r() * 2.1;
      if (wall(around(post, angle, out), angle + (r() - 0.5) * 0.54, yard(n, i))) walls++;
    }
    // In a tight bend the enclosing circle can be in the road while the wall itself is clear. Test the
    // panels along their full length and rotate them to fit between the earthworks and the wheels.
    for (let i = 0; !walls && i < 144; i++) {
      const angle = first + i * 2.4;
      const spot = around(post, angle, 6.4 + (i % 9));
      if (wall(spot, angle, yard(n, i), true) || wall(spot, angle + Math.PI / 2, yard(n, i), true)) walls++;
    }
    if (!walls) return undefined;
    const kit: Kind[] =
      n === 1 || n === 3 ? ['relay', 'freight', 'freight', 'relay'] : ['cabin', 'relay', 'freight', 'freight'];
    for (const [index, kind] of kit.entries()) {
      for (let i = 0; i < 30; i++) {
        const angle = first + Math.PI + index * 1.65 + i * 2.4;
        const out = (kind === 'cabin' ? 18 : 9.6) + (i % 6) * 2;
        if (place(around(post, angle, out), angle, kind, n, yard(n, index + 1))) break;
      }
    }
  }
  // Interlocking fire positions on alternate sides of each crossing, keeping the middle free to drive.
  for (const [n, from] of posts.entries())
    for (const [j, to] of posts.slice(n + 1, n + 3).entries()) {
      const far = distance(from, to),
        way = { x: (to.x - from.x) / far, z: (to.z - from.z) / far },
        across = bearing(way);
      for (let k = 30 + r() * 7, i = 0; k < far - 26; k += 16 + r() * 8, i++) {
        const post = k < far / 2 ? n : n + j + 1,
          army = yard(post, i),
          turn = across + (r() - 0.5) * 0.8;
        const side = i % 2 ? 1 : -1;
        for (const aside of [side * (9 + 5 * r()), -side * 10, side * 18]) {
          const at = { x: from.x + way.x * k - way.z * aside, z: from.z + way.z * k + way.x * aside };
          if (i % 3 === 1 && place(at, turn, i % 2 ? 'freight' : 'relay', post, army)) break;
          if (wall(at, turn, army)) break;
        }
      }
    }
  return { parts, outposts };
}
