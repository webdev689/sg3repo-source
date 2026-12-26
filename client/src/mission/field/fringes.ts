// Low wind-combed growth and chips of exposed stone in the basin and on the road out of it.
import type { G } from '../render/g.ts';
import { routes, track } from './apron.ts';
import { apron, height, roadZ } from './ground.ts';
import { abs, cos, floor, pick, R, rand, sin, species, withFieldSeed } from './kit.ts';
import { plant, scree, sprig } from './understory.ts';

type Foot = (x: number, z: number, room?: number) => number | undefined;
export type Footprints = readonly { readonly x: number; readonly z: number }[];
let sockets: Footprints = [],
  version = 0;

/** Warm-up has no panels. On a room snapshot, only a change of footprint invalidates the yard. */
export function yardRevision(panels: Footprints) {
  if (panels.length !== sockets.length || panels.some((p, i) => sockets[i]!.x !== p.x || sockets[i]!.z !== p.z)) {
    sockets = panels.map(({ x, z }) => ({ x, z }));
    version++;
  }
  return version;
}
const heights = [0.22, 0.34, 0.18, 0.28] as const;
const chips = [0x63574f, 0x837364, 0x494449, 0x75685e] as const;
const tainted = [0x512534, 0x8d4641, 0x5b3335, 0x492733] as const;

/** Use each leaf's own triangle. A one-sided sample keeps the slope at the rim of a tile or an exclusion. */
function grade(foot: Foot, x: number, y: number, z: number) {
  const slope = (l: number | undefined, r: number | undefined) =>
    ((r ?? y) - (l ?? y)) / (l === undefined || r === undefined ? 0.15 : 0.3);
  const dx = slope(foot(x - 0.15, z, 0), foot(x + 0.15, z, 0));
  const dz = slope(foot(x, z - 0.15, 0), foot(x, z + 0.15, 0));
  return [dx, dz] as const;
}

/** The room is half the widest this specimen can turn, including the herbarium's width variation. */
export function rooted(g: G, kind: number, x: number, z: number, h: number, foot: Foot) {
  const { rect } = species[kind]!;
  const y = foot(x, z, (h * rect[2] * 0.54) / rect[3]);
  if (y === undefined) return false;
  const [dx, dz] = kind % 4 ? grade(foot, x, y, z) : [0, 0];
  const shade = cos(x * 0.51 - z * 0.28) + sin(z * 0.33 + x * 0.1);
  plant(g, kind, x, y, z, h, shade < -0.6 ? 0xd6d9dd : shade > 0.8 ? 0xfff1de : 0xffffff, dx, dz);
  return true;
}

/** A small stand broken into a dense head and a tapering tail. Its own seed keeps it from changing either
 *  the wreck or the next patch. Sample the ground for each root independently, after rolling its appearance. */
export function fringe(
  g: Pick<G, 'sprite' | 'tri'>,
  x: number,
  z: number,
  family: number,
  foot: Foot,
  scale = 1,
  flat = false,
) {
  const seed = Math.imul(Math.round(x * 100), 73856093) ^ Math.imul(Math.round(z * 100), 19349663);
  withFieldSeed(seed, () => {
    const angle = R(-0.65, 0.65) + 0.42 * sin(z * 0.11 + x * 0.17),
      dx = cos(angle),
      dz = sin(angle),
      count = 3 + floor(3 * rand()),
      gravel = rand() < 0.33;
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1),
        along = (f - 0.37) * 1.7 + R(-0.12, 0.12),
        across = R(-0.46, 0.46) * (1 - 0.53 * f),
        u = x + (dx * along - dz * across) * scale,
        v = z + (dz * along + dx * across) * scale;
      const kind = i === count - 1 ? 0 : pick([0, 0, 1, 2, 3] as const);
      const size = R(0.77, 1.21) * (1.15 - f * 0.53) * scale;
      const colour = pick(family === 8 ? tainted : chips),
        tint = pick([0xfff4df, 0xe0d6c8, 0xebebdf, 0xffffff]);
      const stony = gravel && i < count - 1;
      const y = foot(u, v, (stony ? 0.23 : 0.4) * size);
      if (y === undefined) continue;
      if (stony) {
        // Tilt the foot of each chip into its own facet. Skip stones straddling a cut or the edge of a bed.
        const radius = 0.23 * size;
        const l = foot(u - radius, v, 0),
          r = foot(u + radius, v, 0),
          a = foot(u, v - radius, 0),
          b = foot(u, v + radius, 0);
        if (l === undefined || r === undefined || a === undefined || b === undefined) continue;
        scree(g, u, y, v, 0.25 * size, colour, seed + i, (r - l) / (2 * radius), (b - a) / (2 * radius));
      } else {
        const [dx, dz] = flat ? [0, 0] : grade(foot, u, y, v);
        sprig(g, family + kind, u, y, v, heights[kind] * size, tint, dx, dz);
      }
    }
  });
}

/** Leave the convoy, the three attackers' turns and the repaired Panther's way through the fence bare. */
export const shoulder: Foot = (x, z, room = 0) => {
  if (
    apron(x, z, Math.max(1, room)) ||
    abs(z - roadZ) < 6 + room ||
    (z < -145 + room && z > -151 - room && (abs(x) < 15 + room || abs(x - 40) < 6 + room))
  )
    return undefined;
  return height(x, z);
};

// The same two curves that the peat and the cables follow, sampled at about a metre.
const ruts = routes.flatMap(([x, z]) => Array.from({ length: 45 }, (_, j) => track(x, z, j / 44)));

/** The service yard is mostly trampled flat. Small islands survive along the windbreak and in the lee of the
 *  wreck, outside the wheel tracks, the relay rings and the space to repair and drive off in the Panther. */
export function yardEdges(g: G, depth: (x: number, z: number) => number, panels: Footprints = []) {
  const root: Foot = (x, z, room = 0) => {
    if (x + room > 35 || abs(x) + room > 44.5 || z - room < -141.5 || z + room > -86.5) return undefined;
    if (abs(x) < 12.5) {
      const betweenRuts = z < -110 && z > -139 && abs(x) > 2.7 && abs(x) < 4;
      const underLights = z > -93 && abs(x) > 7.5;
      if (!betweenRuts && !underLights) return undefined;
    }
    if (z > -133 && z < -97 && ruts.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (3.1 + room) ** 2)) return undefined;
    if (routes.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < (5 + room) ** 2)) return undefined;
    // A broken panel leaves its footing and the rubble of its wall. Never sprout through it on a hit.
    if (panels.some((p) => abs(x - p.x) < 0.55 + room && abs(z - p.z) < 0.55 + room)) return undefined;
    // A tuft can still hang over the lip of a crater even when its centre has escaped.
    if (depth(x, z) || (room && (depth(x - room, z) || depth(x + room, z) || depth(x, z - room) || depth(x, z + room))))
      return undefined;
    return 0;
  };
  // The blown-out lamps and the untracked strip between the ruts collect drifts of different lengths.
  for (const [x, z, family, scale] of [
    [-8.6, -91.4, 4, 0.83],
    [9.2, -90.3, 4, 0.68],
    [10.8, -91, 4, 0.5],
    [-3.3, -112.2, 4, 0.58],
    [3.3, -115.6, 4, 0.73],
    [3.2, -117.7, 4, 0.48],
    [-3.5, -124.9, 0, 0.68],
    [3.5, -131.1, 0, 0.59],
  ] as const)
    fringe(g, x, z, family, root, scale, true);
  withFieldSeed(382719, () => {
    for (let i = 0; i < 92; i++) {
      const x = R(-44, 35),
        z = i < 34 ? R(-141, -135) : i < 65 ? R(-96, -87) : R(-136, -96);
      const u = i >= 65 && i % 2 ? R(-44, -39) : x;
      const family = u < -37 && z > -112 ? 8 : z < -134 || u < -37 ? 0 : 4;
      fringe(g, u, z, family, root, R(0.52, 0.85), true);
    }
    // Small shelters of dead grass and grit between the trampled lanes. Keep the central lines of fire low.
    for (let i = 0; i < 36; i++) {
      const x = (i % 2 ? -1 : 1) * R(13, 34),
        z = R(-134, -98);
      fringe(g, x, z, z < -126 ? 0 : 4, root, R(0.44, 0.72), true);
    }
  });
}
