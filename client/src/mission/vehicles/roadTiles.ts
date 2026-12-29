// The road as the chase drives it: forty metres of it to a tile, each built when it first comes into range and its
// memory used again for one farther on. The surface, its markings and posts, and what the war left beside it.
import type { RoadState } from '../../rules/vehicles.ts';
import { overgrow } from './turnedLand.ts';
import { cos, flora, floor, max, min, mix, R, rand, sin, species, withFieldSeed, type V } from '../field/kit.ts';
import { fringe, rooted } from '../field/fringes.ts';
import { crystal, rock } from '../field/terrain.ts';
import { FINISH } from '../render/geometry.ts';
import type { Camera, FieldG, G, Point } from '../render/g.ts';
import { clearance, crossings } from './wash.ts';
import { roadX, roadY, roadYaw, roughAt, wetAt } from './road.ts';
import { across, chance, landAt, landHeight, ROOT_COLUMNS, rowStep, TILE } from './roadLand.ts';

export { TILE };
/** The tiles in sight either way. */
const REACH = 17;

const glowing = (rgb: number) => (FINISH.light << 24) | rgb;

function surface(g: G, road: RoadState, z0: number, seed: number, grid: Corners) {
  const at = (u: number, z: number, h: number): V => {
    const x = roadX(road, z) + u;
    return [x, soilAt(grid, x, z)! + h, z];
  };
  const strip = (l: number, r: number, a: number, b: number, h: number, colour: string) =>
    g.quad(at(l, a, h), at(r, a, h), at(r, b, h), at(l, b, h), colour);
  const step = rowStep(seed);
  for (let z = z0; z > z0 - TILE; z -= step) {
    const end = z - step;
    for (const [i, [l, r]] of (
      [
        [-7, -3.5],
        [-3.5, 0],
        [0, 3.5],
        [3.5, 7],
      ] as const
    ).entries())
      strip(l, r, z, end, 0.03, ['#3d3b39', '#413f3b', '#3a3937', '#444039'][floor(chance(z, i) * 4)]!);
    strip(-9.3, -7, z, end, 0.022, chance(z, 7) < 0.5 ? '#5f5548' : '#574e43');
    strip(7, 9.3, z, end, 0.022, chance(z, 8) < 0.5 ? '#5f5548' : '#574e43');
    // Tyres have polished two paths down each lane.
    for (const u of [-4.7, -2.4, 2.4, 4.7]) strip(u - 0.32, u + 0.32, z, end, 0.036, '#353432');
    for (const s of [-1, 1])
      if (chance(z, s * 3) > 0.13) strip(6.5 * s - 0.08, 6.5 * s + 0.08, z, end, 0.045, '#a99f8b');
  }
  for (let z = z0; z > z0 - TILE; z -= 10) if (chance(z, 31) > 0.08) strip(-0.09, 0.09, z, z - 4.2, 0.045, '#c4a565');
  // Patches, and what shells have left in the surface.
  for (let i = 0; i < 3; i++) {
    const u = -6 + 11 * chance(seed, i + 40),
      z = z0 - 3 - 33 * chance(seed, i + 50),
      w = 0.8 + 1.7 * chance(seed, i + 60);
    strip(u, u + w, z, z - w * 1.3, 0.041, i % 2 ? '#2d2c2c' : '#4a463f');
  }
}

function furniture(g: G, road: RoadState, z0: number, seed: number) {
  for (let z = z0; z > z0 - TILE; z -= 10)
    for (const s of [-1, 1]) {
      const luck = chance(z, s * 17);
      if (luck < 0.12) continue;
      const x = roadX(road, z) + s * 8.9,
        y = roadY(road, z),
        lean = luck < 0.3 ? s * 0.35 : 0.02;
      g.box(x, y + 0.5, z, 0.13, 1.1, 0.1, '#8d8574', 0, 0, lean);
      for (const face of [-1, 1])
        g.box(x - lean * 0.9, y + 0.88, z + face * 0.056, 0.1, 0.17, 0.02, glowing(s < 0 ? 0xff9a45 : 0xffd08a));
    }
  // Blast walls stand along one shoulder for a stretch, with gaps where something went through.
  const walled = chance(floor(seed / 3), 5);
  if (walled < 0.42) {
    const s = walled < 0.21 ? -1 : 1;
    for (let z = z0 - 1.6; z > z0 - TILE; z -= 3.3) {
      if (chance(z, 77) < 0.16) continue;
      const yaw = -roadYaw(road, z),
        x = roadX(road, z) + s * 10.4,
        y = roadY(road, z);
      g.box(x, y + 0.2, z, 0.72, 0.42, 3.1, '#57524b', yaw);
      g.box(x, y + 0.72, z, 0.36, 0.75, 3.1, chance(z, 4) < 0.5 ? '#716a5f' : '#676158', yaw);
      if (chance(z, 9) < 0.3) g.box(x - s * 0.2, y + 0.8, z, 0.02, 0.3, 1.2, '#b98238', yaw);
    }
  }
}

/** A lattice mast, and the cables to the next one. */
const MAST = 3;
function mast(g: G, road: RoadState, z: number) {
  const foot = (at: number): V => {
    const x = roadX(road, at) + 27;
    return [x, landHeight(road, x, at), at];
  };
  const [x, y, zz] = foot(z);
  const h = 23;
  const leg = (sx: number, sz: number, k: number): V => [
    x + sx * (2.1 - 1.65 * k),
    y - 1 + (h + 1) * k,
    zz + sz * (2.1 - 1.65 * k),
  ];
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    g.rod(leg(sx, sz, 0), leg(sx, sz, 1), 0.13, '#38393b', 4);
    for (let i = 0; i < 5; i++) {
      const [a, b] = [i / 5, (i + 1) / 5];
      const [ox, oz] = sx === sz ? [-sx, sz] : [sx, -sz];
      g.rod(leg(sx, sz, a), leg(ox, oz, b), 0.06, '#45423f', 3);
    }
  }
  for (const [up, span] of [
    [h - 1, 4.4],
    [h - 5, 6],
  ] as const) {
    g.rod([x - span, y + up, zz], [x + span, y + up, zz], 0.14, '#3c3c3d', 4);
    for (const s of [-1, 1]) g.rod([x + s * span, y + up, zz], [x + s * span, y + up - 1.3, zz], 0.09, '#7a6d5c', 5);
  }
  g.box(x, y + h + 0.3, zz, 0.3, 0.3, 0.3, glowing(0xff5136));
  if (clearance(z - TILE * MAST, 1) >= 12) return;
  const next = foot(z - TILE * MAST);
  for (const [up, span] of [
    [h - 2.3, 4.4],
    [h - 6.3, 6],
  ] as const)
    for (const s of [-1, 1]) {
      let last: V = [x + s * span, y + up, zz];
      for (let i = 1; i <= 8; i++) {
        const k = i / 8;
        const p: V = [
          x + s * span + (next[0] - x) * k,
          y + up + (next[1] - y) * k - 20 * k * (1 - k),
          zz + (next[2] - zz) * k,
        ];
        g.rod(last, p, 0.045, '#232326', 3);
        last = p;
      }
    }
}

/** A sign gantry over the road, high enough for a gunner to pass under. */
function gantry(g: G, road: RoadState, z: number) {
  const x = roadX(road, z),
    y = roadY(road, z);
  for (const s of [-1, 1]) {
    g.box(x + s * 9.9, y + 4.6, z, 0.7, 9.4, 0.7, '#4b4a49');
    g.box(x + s * 9.9, y + 0.5, z, 1.5, 1, 1.5, '#6a645a');
    g.rod([x + s * 9.9, y + 6.2, z], [x + s * 6.6, y + 9.1, z], 0.13, '#3e3e40', 4);
  }
  g.box(x, y + 9.3, z, 20.6, 0.5, 0.6, '#454546');
  g.box(x, y + 10.4, z, 20.6, 0.24, 0.4, '#3b3c3e');
  for (let i = -6; i <= 6; i++) g.rod([x + i * 1.6, y + 9.4, z], [x + i * 1.6 + 0.8, y + 10.3, z], 0.07, '#3b3c3e', 3);
  for (const [u, w, hue] of [
    [-4.2, 5.6, 0xffb45a],
    [3.6, 4.4, 0x8fd9dd],
  ] as const) {
    g.box(x + u, y + 9.9, z, w, 2.1, 0.8, '#20272c');
    for (const face of [-1, 1]) {
      g.box(x + u, y + 10.5, z + face * 0.42, w - 0.8, 0.16, 0.02, glowing(hue));
      for (let i = 0; i < 6; i++)
        if (chance(z + i, u) > 0.25)
          g.box(x + u - w / 2 + 0.9 + i * 0.72, y + 9.85, z + face * 0.42, 0.42, 0.5, 0.02, '#a79f8d');
    }
  }
}

/** Whether a tile has a hauler beside its road, and on which side. */
const hulked = (index: number) => chance(index, 81) < 0.24 && clearance(-index * TILE - 22, hulkSide(index)) < 12;
const hulkSide = (index: number) => (chance(index, 82) < 0.5 ? -1 : 1);

/** What still burns along the road in sight: most of the haulers, and a town or a battery beyond every fifth tile.
 *  Each is a place and how high its smoke stands. */
export function* fires(
  road: RoadState,
  cam: Camera,
): Generator<readonly [x: number, y: number, z: number, high: number]> {
  const here = floor(-cam.z / TILE),
    [ahead, aside] = [cos(cam.yaw), sin(cam.yaw)];
  for (let index = here - REACH; index <= here + REACH; index++) {
    const z = -index * TILE - 22;
    const at = (out: number, high: number) => {
      const x = roadX(road, z) + out;
      return [x, landHeight(road, x, z), z, high] as const;
    };
    const spots = [];
    if (hulked(index) && chance(index, 83) < 0.7) spots.push(at(hulkSide(index) * 12.4, 13 + 11 * chance(index, 84)));
    if (index % 5 === 3)
      spots.push(at((index % 2 ? -1 : 1) * (110 + 120 * chance(index, 85)), 58 + 45 * chance(index, 86)));
    for (const spot of spots) if ((spot[0] - cam.x) * aside - (z - cam.z) * ahead > 0) yield spot;
  }
}

/** A hauler that burned where it stopped. */
function hulk(g: G, road: RoadState, z: number, s: number, seed: number) {
  const x = roadX(road, z) + s * 12.4,
    y = roadY(road, z);
  const yaw = 0.3 * s + 0.5 * (chance(seed, 3) - 0.5);
  const part = (u: number, v: number, w: number, a: number, b: number, c: number, colour: string, tip = 0) =>
    g.box(x + u * cos(yaw) + w * sin(yaw), y + v, z - u * sin(yaw) + w * cos(yaw), a, b, c, colour, yaw, tip);
  part(0, 0.75, 0, 2.3, 0.5, 8.2, '#241f1e');
  part(0, 1.9, -3, 2.3, 2.1, 1.9, '#3a2d27');
  part(0, 2.35, -3.3, 2, 0.7, 1.5, '#141416');
  part(-1.1, 2.1, 1.2, 0.12, 2.4, 5.1, '#4a352a', 0.04);
  part(1.1, 1.6, 1.8, 0.12, 1.5, 3.4, '#3d2d26', -0.07);
  part(0, 1.1, 1.2, 2.2, 0.2, 5.1, '#2b2523');
  for (const w of [-2.8, 1.4, 2.8]) for (const u of [-1.1, 1.1]) part(u, 0.42, w, 0.4, 0.84, 0.84, '#171516', 0.5);
  for (let i = 0; i < 5; i++)
    g.box(x + R(-3.4, 3.4), y + 0.12, z + R(-6, 6), R(0.3, 1), 0.2, R(0.3, 1.1), '#2f2826', R(0, 3), R(-0.2, 0.2));
}

function ruinAt(road: RoadState, index: number) {
  if (chance(index, 91) >= 0.2) return undefined;
  const z = -index * TILE - 20;
  const x = roadX(road, z) + (chance(index, 92) < 0.5 ? -1 : 1) * (33 + 15 * chance(index, 6));
  if (clearance(z, x - roadX(road, z)) > 24) return undefined;
  return { x, z, w: 8 + 5 * chance(index, 7), d: 7 + 6 * chance(index, 8) };
}

/** What is left of a house or a store: its walls broken off at different heights. */
function ruin(g: G, road: RoadState, grid: Corners, seed: number) {
  const at = ruinAt(road, seed);
  if (!at) return;
  const { x, z, w, d } = at;
  const y = soilAt(grid, x, z)! - 0.8;
  const wall = (ax: number, az: number, bx: number, bz: number, high: number) => {
    const long = Math.hypot(bx - ax, bz - az),
      count = max(2, floor(long / 2.1));
    for (let i = 0; i < count; i++) {
      const [a, b] = [i / count, (i + 1) / count];
      const h = high * (0.42 + 0.58 * chance(i + seed, ax + az));
      const p = (k: number, v: number): Point => [ax + (bx - ax) * k, y + v, az + (bz - az) * k];
      const hue = ['#5d554c', '#665c50', '#554f49'][i % 3]!;
      if (i % 2 || h < 3.2) g.quad(p(a, 0), p(b, 0), p(b, h), p(a, h * 0.92), hue);
      else {
        const m = (b - a) * 0.24;
        g.quad(p(a, 0), p(b, 0), p(b, 1.2), p(a, 1.2), hue);
        g.quad(p(a, 1.2), p(a + m, 1.2), p(a + m, h), p(a, h), hue);
        g.quad(p(b - m, 1.2), p(b, 1.2), p(b, h), p(b - m, h), hue);
        g.quad(p(a + m, 2.7), p(b - m, 2.7), p(b - m, h), p(a + m, h), hue);
        g.quad(p(a + m, 1.2), p(b - m, 1.2), p(b - m, 1.3), p(a + m, 1.3), '#8a7c68');
      }
    }
  };
  const [l, r, t, b] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
  wall(l, t, r, t, 6.4);
  wall(r, t, r, b, 5.2);
  wall(r, b, l, b, 3.6);
  wall(l, b, l, t, 7.4);
  g.quad([l, y + 0.86, t], [r, y + 0.86, t], [r, y + 0.86, b], [l, y + 0.86, b], '#3a3530');
  for (let i = 0; i < 9; i++)
    g.box(
      x + R(-w, w) * 0.7,
      y + 1,
      z + R(-d, d) * 0.7,
      R(0.5, 1.8),
      R(0.4, 1.2),
      R(0.5, 1.8),
      '#5b534a',
      R(0, 3),
      R(-0.4, 0.4),
    );
}

/** Towers on the skyline, dark against the haze with a few lights still on. */
function skyline(g: G, road: RoadState, z: number, s: number, seed: number) {
  for (let i = 0; i < 5; i++) {
    const x = roadX(road, z) + s * (270 + 120 * chance(seed, i)),
      zz = z - 34 * i + 40 * chance(seed, i + 9);
    const y = landHeight(road, x, zz) - 12,
      h = 54 + 78 * chance(seed, i + 20),
      w = 11 + 13 * chance(seed, i + 30);
    g.box(x, y + h / 2, zz, w, h, w * 0.8, i % 2 ? '#3a3b40' : '#43403f');
    if (chance(seed, i + 40) < 0.6) g.box(x + w * 0.2, y + h * 0.54, zz + 1, w * 0.6, h * 1.2, w * 0.5, '#35363b');
    for (let j = 0; j < 7; j++)
      if (chance(seed + j, i + 50) < 0.3)
        g.box(x - s * w * 0.51, y + h * (0.3 + j * 0.09), zz + w * 0.2 * (j % 3) - 2, 0.3, 1.2, 2.2, glowing(0xffb870));
  }
}

function scenery(g: G, road: RoadState, z0: number, index: number, grid: Corners) {
  const clear = (u: number, z: number): [number, number, number] => {
    const x = roadX(road, z) + u;
    return [x, soilAt(grid, x, z)!, z];
  };
  // Alternating shelves of broken rock give the gunners a close reference for speed.
  // Leave the feeder and viaduct clear. Down in the fords only the low shingle remains.
  if (roughAt(z0 - 20) > 0.5)
    withFieldSeed(index * 769 + 91, () => {
      const side = rand() < 0.5 ? -1 : 1;
      const z = z0 - R(9, 31);
      if (clearance(z, side) > 20) return;
      const water = wetAt(z);
      const offset = R(16, 21) - 3 * water;
      for (let i = 0; i < 8; i++) {
        const row = z + R(-8, 8);
        if (clearance(row, side) > 20) continue;
        const [x, y] = clear(side * (offset + R(-1, 2)), row);
        const size = R(0.42, 1.84) * (1 - i * 0.084) * (1 - 0.42 * water);
        rock(g, x, y - 0.25 * size, row, size, size * R(0.94, 1.83), size * 1.25, true);
      }
    });
  for (let i = 0; i < 9; i++) {
    const s = rand() < 0.5 ? -1 : 1,
      [x, y, z] = clear(s * (15 + 80 * rand() ** 1.7), z0 - TILE * rand()),
      r = R(0.5, 2.6);
    if (Math.abs(x - roadX(road, z)) < clearance(z, s) + r + 1) continue;
    rock(g, x, y - 0.3, z, r, r * R(0.7, 1.7), r * R(0.7, 1.2), true);
  }
  // Tall stacks close enough to sweep by.
  if (chance(index, 61) < 0.46) {
    const s = chance(index, 62) < 0.5 ? -1 : 1;
    for (let i = 0; i < 3; i++) {
      const [x, y, z] = clear(
        s * (max(24, clearance(z0 - 20, s) + 12) + 13 * i + 30 * chance(index, i + 63)),
        z0 - TILE * chance(index, i + 66),
      );
      const h = R(11, 31) * (i ? 0.7 : 1);
      rock(g, x, y - 2.5, z, h * R(0.2, 0.34), h, h * R(0.2, 0.32));
    }
  }
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? -1 : 1,
      [x, y, z] = clear(s * R(120, 330), z0 - TILE * rand()),
      h = R(16, 60);
    rock(g, x, y - 6, z, h * 0.42, h, h * 0.46);
  }
  // The growth that already has a hold on this moon.
  if (chance(index, 71) < 0.2) {
    const [x, , z] = clear((chance(index, 72) < 0.5 ? -1 : 1) * R(19, 40), z0 - 20);
    if (Math.abs(x - roadX(road, z)) < clearance(z, x - roadX(road, z)) + 4) return;
    for (let i = 0; i < 6; i++) {
      const px = x + R(-3, 3),
        pz = z + R(-3, 3);
      crystal(g, px, soilAt(grid, px, pz)!, pz, R(1.4, 6.4), R(0.24, 0.7), R(-1.3, 1.3), R(-1.3, 1.3), i < 3);
    }
  }
}

type Corner = ReturnType<typeof landAt>;
type Corners = readonly (readonly Corner[])[];
/** A tile's ground, corner by corner: as the war left it, or `turned`. */
function corners(road: RoadState, index: number, turned = 0): Corners {
  const step = rowStep(index);
  return Array.from({ length: TILE / step + 1 }, (_, j) => {
    const z = -index * TILE - j * step,
      middle = roadX(road, z);
    return across.map((u) => landAt(road, middle + u, z, turned));
  });
}
/** Lays the columns of a tile that `from` has corners for. */
function lay(g: FieldG, from: (column: number) => Corners | undefined) {
  for (let i = 1; i < across.length; i++) {
    const grid = from(i - 1);
    if (!grid) continue;
    for (let j = 1; j < grid.length; j++) {
      const [a, b, c, d] = [grid[j - 1]![i - 1]!, grid[j - 1]![i]!, grid[j]![i]!, grid[j]![i - 1]!];
      g.ground(a.p, b.p, d.p, a.soil, b.soil, d.soil);
      g.ground(b.p, c.p, d.p, b.soil, c.soil, d.soil);
    }
  }
}

/** The noise surface can miss a rock by centimetres and a tuft by its whole height. Undo the road's bend
 *  between rows, then interpolate the particular triangle that lay() submitted, on either side of b–d. */
function soilAt(grid: Corners, x: number, z: number) {
  const row = ((grid[0]![0]!.p[2] - z) * (grid.length - 1)) / TILE;
  if (row < 0 || row > grid.length - 1) return undefined;
  const j = min(floor(row), grid.length - 2),
    v = row - j,
    near = grid[j]!,
    far = grid[j + 1]!;
  const lateral = x - mix(near[0]!.p[0], far[0]!.p[0], v) + across[0]!;
  let i = 0;
  while (i + 2 < across.length && lateral > across[i + 1]!) i++;
  const u = (lateral - across[i]!) / (across[i + 1]! - across[i]!),
    b = near[i + 1]!.p[1],
    d = far[i]!.p[1];
  return u + v <= 1
    ? near[i]!.p[1] * (1 - u - v) + b * u + d * v
    : far[i + 1]!.p[1] * (u + v - 1) + b * (1 - v) + d * (1 - u);
}

/** No growth through the hard shoulder, the hauler, a ruined building or the ring. */
function verge(road: RoadState, index: number, grid: Corners, turned: boolean, spared?: Wave['spared']) {
  const z0 = -index * TILE;
  const wreck = hulked(index),
    hulkX = hulkSide(index) * 12.4;
  const wall = turned ? undefined : ruinAt(road, index);
  return (x: number, z: number, room = 0) => {
    const out = x - roadX(road, z);
    if (Math.abs(out) < max(road.half + 3.9, clearance(z, out)) + room) return undefined;
    if (spared && Math.hypot(x - spared[0], z - spared[1]) < spared[2] + room) return undefined;
    if (wreck && Math.abs(z - z0 + 22) < 6 + room && Math.abs(out - hulkX) < 4 + room) return undefined;
    if (wall && Math.abs(x - wall.x) < wall.w * 0.5 + room && Math.abs(z - wall.z) < wall.d * 0.5 + room)
      return undefined;
    return soilAt(grid, x, z);
  };
}

type Stand = { x: number; z: number; kind: number; scale: number }[];
// Exactly one set of origins per cache slot. The wave can lift them without rebuilding the hauler and ruins.
const stands = new WeakMap<G, Stand[]>();

function populate(stand: Stand, road: RoadState, index: number, turned: boolean) {
  const z0 = -index * TILE;
  // Keep the original draws, including rejected roots. They precede the hauler and ruin in this tile's seed.
  if (flora.length)
    for (let i = 0; i < (turned ? 26 : 30); i++) {
      const u = (rand() < 0.5 ? -1 : 1) * (turned ? 5 + 62 * rand() ** 1.7 : 10.6 + 60 * rand() ** 2),
        z = z0 - TILE * rand(),
        x = roadX(road, z) + u;
      const kind = turned ? floor(rand() * 4) : min(3, floor(rand() * 4 + (i % 3 ? 1 : 0)));
      stand.push({ x, z, kind, scale: R(0.7, turned ? 1.5 : 1.35) });
    }
}

/** A stand changes as the front reaches it. The lengths outside the wave stay cached. */
function bank(
  g: G,
  road: RoadState,
  index: number,
  grid: Corners,
  stand: Stand,
  turned: boolean,
  close: boolean,
  wave?: Wave,
) {
  const z0 = -index * TILE,
    foot = verge(road, index, grid, turned, wave?.spared);
  const family = (x: number, z: number) => ((wave ? wave.front > Math.hypot(x - wave.x, z - wave.z) : turned) ? 8 : 4);
  for (const { x, z, kind, scale } of stand) {
    const id = family(x, z) + kind;
    rooted(g, id, x, z, species[id]!.meters * scale, foot);
  }
  if (!close) return;
  withFieldSeed(index * 7919 + 1513, () => {
    const count = 8 + floor(7 * chance(index, 112));
    for (let i = 0; i < count; i++) {
      const z = z0 - R(1.5, TILE - 1.5),
        x = roadX(road, z) + (i % 2 ? -1 : 1) * (road.half + 5.3 + 8 * rand() ** 2);
      fringe(g, x, z, family(x, z), foot, R(0.86, 1.36));
    }
  });
}

function build(g: FieldG, road: RoadState, index: number, grid: Corners, stand: Stand) {
  const z0 = -index * TILE;
  const open = [z0, z0 - 20, z0 - TILE].every((z) => max(clearance(z, 1), clearance(z, -1)) < 12);
  if (!roughAt(z0 - 20)) surface(g, road, z0, index, grid);
  if (open) furniture(g, road, z0, index);
  crossings(g, road, z0, TILE, rowStep(index), (x, z) => soilAt(grid, x, z)!);
  scenery(g, road, z0, index, grid);
  populate(stand, road, index, false);
  if (index % MAST === 0 && clearance(z0, 1) < 12) mast(g, road, z0);
  if (index % 6 === 2 && open) gantry(g, road, z0 - 12);
  if (hulked(index)) hulk(g, road, z0 - 22, hulkSide(index), index);
  ruin(g, road, grid, index);
  if (index % 5 === 1) skyline(g, road, z0, index % 2 ? 1 : -1, index);
}

/** A wave crossing the land: its middle, and how far out its front has run. Everything behind the front is turned. */
export interface Wave {
  readonly x: number;
  readonly z: number;
  readonly front: number;
  /** A place it goes round and leaves as it was: x, z and how far across from its middle. */
  readonly spared?: readonly [x: number, z: number, r: number];
}
/** Metres behind the front over which the ground changes colour, and how high the front lifts it. */
const BLEND = 10;
const HEAVE = 2.6;
/** Metres before the front and behind it that the ground lies still. */
const [BEFORE, AFTER] = [10, 26];

/** A tile whose every column the front has yet to reach. */
const UNTOUCHED = '0'.repeat(across.length - 1);

// The Axis front expands from a fixed point. Find the entry and exit radius
// of each column once, including the extra rows around the ridgeline.
const radii = new Map<string, Float64Array>();
function columnRadii(road: RoadState, index: number, x: number, z: number) {
  const key = [index, x, z, road.bends].join();
  const saved = radii.get(key);
  if (saved) return saved;
  const bounds = new Float64Array(2 * (across.length - 1));
  let [lastNear, lastFar] = [0, 0];
  const step = rowStep(index);
  for (let i = 0; i < across.length; i++) {
    let [near, far] = [Infinity, 0];
    for (let j = 0; j <= TILE / step; j++) {
      const row = -index * TILE - j * step,
        aside = roadX(road, row) + across[i]! - x;
      const away = Math.sqrt(aside * aside + (row - z) * (row - z));
      near = min(near, away);
      far = max(far, away);
    }
    if (i) {
      bounds[2 * i - 2] = min(near, lastNear) - BEFORE;
      bounds[2 * i - 1] = max(far, lastFar) + AFTER;
    }
    [lastNear, lastFar] = [near, far];
  }
  if (radii.size > 90) radii.clear();
  radii.set(key, bounds);
  return bounds;
}

/** What the front has done to each of a tile's columns: 0 it is yet to come, 1 it is crossing, 2 it has gone by. */
export function phases(road: RoadState, index: number, { x, z, front }: Wave): string {
  const bounds = columnRadii(road, index, x, z);
  let phase = '';
  for (let i = 0; i < bounds.length; i += 2) phase += front <= bounds[i]! ? 0 : front >= bounds[i + 1]! ? 2 : 1;
  return phase;
}

/** The ground of the tiles a front is near, before it and after it, kept while it crosses them. */
const known = new Map<string, Corners>();
function ground(road: RoadState, index: number, line: string, turned: 0 | 1): Corners {
  const key = [index, turned, line].join();
  let grid = known.get(key);
  if (!grid) {
    if (known.size > 90) known.clear();
    known.set(key, (grid = corners(road, index, turned)));
  }
  return grid;
}

/** The columns the front is crossing: each corner between its two colours, and heaved up at the front. */
const crossed = (was: Corners, will: Corners, phase: string, wave: Wave): Corners =>
  was.map((row, j) =>
    row.map((a, i) => {
      if (phase[i - 1] !== '1' && phase[i] !== '1') return a;
      const [x, y, z] = a.p;
      const past = wave.front - Math.hypot(x - wave.x, z - wave.z);
      const k = min(1, max(0, past / BLEND)),
        up = HEAVE * Math.exp(-(((past - 3) / 7) ** 2));
      const light = a.soil.light.map((v, n) => v + (will[j]![i]!.soil.light[n]! - v) * k) as unknown as V;
      return { p: [x, y + up, z] as V, soil: { ...a.soil, light } };
    }),
  );

let frames = 0;
/** Draws the road and its land around the camera, but for the tiles wholly behind it. One of those is made ready on
 *  each frame, so that the camera can turn round on them. */
export function drawRoad(g: FieldG, road: RoadState, cam: Camera, wave?: Wave) {
  let beds = stands.get(g);
  if (!beds) stands.set(g, (beds = []));
  const origins = beds;
  const here = floor(-cam.z / TILE),
    slots = 2 * REACH + 1,
    line = [road.base, road.half, road.bends, road.hills].join();
  const [ahead, aside] = [cos(cam.yaw), sin(cam.yaw)];
  const next = here - REACH + (frames++ % slots);
  for (let index = here - REACH; index <= here + REACH; index++) {
    const z0 = -index * TILE;
    const nearest = max(-(z0 - cam.z) * ahead, -(z0 - TILE - cam.z) * ahead) + 640 * Math.abs(aside);
    const behind = nearest < -30;
    if (behind && index !== next) continue;
    const slot = ((index % slots) + slots) % slots,
      use = behind ? 'visible' : 'both';
    const phase = wave ? phases(road, index, wave) : UNTOUCHED;
    let bed: Corners | undefined;
    const land = (turned: 0 | 1) => (wave ? ground(road, index, line, turned) : (bed ??= corners(road, index)));
    const still = () => {
      const was = phase.includes('0') ? land(0) : undefined,
        will = phase.includes('2') ? land(1) : undefined;
      lay(g, (i) => (phase[i] === '2' ? will : phase[i] === '1' ? undefined : was));
    };
    g.cache('road-' + slot, still, [index, phase, line].join(), use);
    const turned = !!wave && Math.hypot(roadX(road, z0 - 20) - wave.x, z0 - 20 - wave.z) < wave.front - 6;
    const side = () => {
      const stand: Stand = [];
      origins[slot] = stand;
      if (!turned) return build(g, road, index, land(0), stand);
      overgrow(g, road, index, wave.spared);
      populate(stand, road, index, true);
    };
    const revision = [index, turned, line, turned && wave.spared].join();
    g.cache('roadside-' + slot, () => withFieldSeed(index * 7919 + 13, side), revision, use);
    // The tallest plants end before the 97 m columns. Only the nearby tiles need the short grass and chips.
    const middle = (across.length - 1) / 2;
    const close = Math.abs(cam.z - z0 + TILE * 0.5) < 120;
    const moving = wave && !behind && phase.includes('1') ? crossed(land(0), land(1), phase, wave) : undefined;
    if (moving) lay(g, (i) => (phase[i] === '1' ? moving : undefined));
    if (wave && phase.slice(middle - ROOT_COLUMNS, middle + ROOT_COLUMNS).includes('1')) {
      // A tile being prepared behind the camera must not save a half-converted bank as its settled state.
      if (moving) bank(g, road, index, moving, origins[slot]!, turned, close, wave);
    } else {
      g.cache(
        'road-bank-' + slot,
        () => bank(g, road, index, land(turned ? 1 : 0), origins[slot]!, turned, close, wave),
        [revision, close].join(),
        use,
      );
    }
  }
}
