// A city plan set down on a region: its frame, the ground inside its walls, and the streets its roads run on into.
import { cityBed, cutAway } from './cityCutting.ts';
import { cityGround, outside, planCity, spanX, middle, type City } from './cityPlan.ts';
import type { XZ } from './land.ts';
import { siteFrame } from './siteKit.ts';

/** How far the roads outside stop from the wall. The ground is level at least this far out. */
export const apron = 38;

/** A street the road network drives, from one numbered corner to another. Corners 0 to 3 stand outside the gates. */
export interface Drive {
  from: number;
  to: number;
  line: XZ[];
}

function drives({ gates, plaza, half }: City): { corners: XZ[]; streets: Drive[] } {
  const side = 7.5;
  const ring = { x0: plaza.x0 - side, x1: plaza.x1 + side, z0: plaza.z0 - side, z1: plaza.z1 + side };
  const [south, east, north, west] = gates;
  const corners = [
    { x: south.x, z: half.z + apron },
    { x: half.x + apron, z: east.z },
    { x: north.x, z: -half.z - apron },
    { x: -half.x - apron, z: west.z },
    { x: south.x, z: ring.z1 },
    { x: ring.x1, z: east.z },
    { x: north.x, z: ring.z0 },
    { x: ring.x0, z: west.z },
  ];
  const turns = [
    { x: ring.x1, z: ring.z1 },
    { x: ring.x1, z: ring.z0 },
    { x: ring.x0, z: ring.z0 },
    { x: ring.x0, z: ring.z1 },
  ];
  const streets: Drive[] = [];
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    streets.push({ from: i, to: i + 4, line: [corners[i]!, corners[i + 4]!] });
    streets.push({ from: i + 4, to: next + 4, line: [corners[i + 4]!, turns[i]!, corners[next + 4]!] });
  }
  return { corners, streets };
}

/** Local x runs along the south wall, z out of the south gate. A mirrored city swaps its east and its west. */
export function settle(at: XZ & { y: number }, angle: number, seed: number, scale: number, town = planCity) {
  const plan = town(seed, scale);
  const { x, y, z } = at;
  const { p, mirror } = siteFrame(x, y, z, angle, seed);
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const local = (u: number, v: number): XZ => ({
    x: mirror * ((u - x) * cos + (v - z) * sin),
    z: (v - z) * cos - (u - x) * sin,
  });
  const world = (q: XZ): XZ => {
    const [u, , v] = p(q.x, 0, q.z);
    return { x: u, z: v };
  };
  const { corners, streets } = drives(plan);
  return {
    x,
    y,
    z,
    angle,
    seed,
    mirror,
    plan,
    p,
    local,
    world,
    corners: corners.map(world),
    streets: streets.map((s) => ({ ...s, line: s.line.map(world) })),
    /** Metres outside the walls, 0 within them. */
    gap: (u: number, v: number) => {
      const q = local(u, v);
      return outside(plan.half, q.x, q.z);
    },
    /** The street or the cutting's bed under a point inside the walls. */
    floor: (u: number, v: number) => {
      const q = local(u, v);
      return y + cityGround(plan, q.x, q.z);
    },
    /** The same under every deck: the cutting's bed goes on beneath its bridges and the edges of the streets. */
    base: (u: number, v: number) => {
      const q = local(u, v);
      return y + cityBed(plan, q.x, q.z);
    },
    /** Whether the ground there is the cutting's bed. */
    sunk: (u: number, v: number) => {
      const q = local(u, v);
      return cutAway(plan, q.x, q.z);
    },
    /** Where the landscape itself lies under the paving, clear of every surface the city lays over it. */
    bed: (u: number, v: number) => {
      const q = local(u, v),
        { cut, inner } = plan;
      const under = Math.abs(q.x - middle(cut).x) < spanX(cut) / 2 + 6 && Math.abs(q.z) < inner.z + 6;
      return y - (under ? cut.depth + 1.4 : 0.35);
    },
  };
}
export type CityPlace = ReturnType<typeof settle>;
