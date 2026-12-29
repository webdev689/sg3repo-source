// What a Panther with no turret carries in its place: a hatch over the ring in its roof, and at its tail the rack of
// supplies, whose crates go one by one as they are taken. All of it is cut from the paint sheet the hull wears.
import type { Model, Picture, Point } from '../render/g.ts';
import { cos, sin, tau } from '../field/kit.ts';

/** Where on the sheet each stuff is: its corner, pixels. */
const stuffs = {
  crate: [396, 0],
  lid: [528, 0],
  steel: [660, 0],
  plate: [396, 264],
  mint: [0, 396],
  strap: [792, 132],
  camo: [40, 600],
} as const;
type Stuff = keyof typeof stuffs;
/** The sheet's side, and how many of its pixels go to a metre, as on the hull. */
const [SHEET, FINE] = [1024, 150];
/** How bright a face is by the way it looks, as the hull's own light is baked: up, down, and its four sides. */
const LIT = { up: 1.12, down: 0.42, back: 0.95, front: 0.72, side: 0.82 } as const;

/** Crates side by side, the size of one with the gap round it, and where the lowest stand. */
const ACROSS = 4;
const CRATE = [0.35, 0.235, 0.66] as const;
const FOOT = [0, 1.56, 2] as const;

type Triangles = number[];
function face(out: Triangles, corners: readonly [Point, Point, Point, Point], stuff: Stuff, light: number) {
  const [a, b, , d] = corners;
  const long = (p: Point, q: Point) => Math.min(120, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * FINE);
  const [left, top] = [stuffs[stuff][0] + 6, stuffs[stuff][1] + 6];
  const [u, v] = [left + long(a, b), top + long(a, d)];
  const at: readonly (readonly [number, number])[] = [
    [left, top],
    [u, top],
    [u, v],
    [left, v],
  ];
  for (const i of [0, 1, 2, 0, 2, 3])
    out.push(...corners[i]!, light, light, light, at[i]![0] / SHEET, at[i]![1] / SHEET);
}

/** A box from one corner to the other. */
function box(out: Triangles, [x, y, z]: Point, [X, Y, Z]: Point, stuff: Stuff, top = stuff) {
  const of = (light: number, kind: Stuff, ...corners: [Point, Point, Point, Point]) => face(out, corners, kind, light);
  of(LIT.up, top, [x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]);
  of(LIT.down, stuff, [x, y, Z], [X, y, Z], [X, y, z], [x, y, z]);
  of(LIT.back, stuff, [x, Y, Z], [X, Y, Z], [X, y, Z], [x, y, Z]);
  of(LIT.front, stuff, [X, Y, z], [x, Y, z], [x, y, z], [X, y, z]);
  of(LIT.side, stuff, [X, Y, Z], [X, Y, z], [X, y, z], [X, y, Z]);
  of(LIT.side, stuff, [x, Y, z], [x, Y, Z], [x, y, Z], [x, y, z]);
}

/** The hatch: a plate over the ring, its rim, the cross on it that is seen from above, and its handle. */
function hatch(out: Triangles) {
  const [y, high, z, sides] = [2.24, 2.31, 0.303, 12];
  const at = (i: number, r: number, h: number): Point => [
    r * sin(((i + 0.5) * tau) / sides),
    h,
    z + r * cos(((i + 0.5) * tau) / sides),
  ];
  for (let i = 0; i < sides; i++) {
    const [a, b] = [at(i, 0.53, y), at(i + 1, 0.53, y)];
    const [c, d] = [at(i, 0.47, high), at(i + 1, 0.47, high)];
    face(out, [c, d, b, a], 'steel', LIT.side + 0.16 * cos(((i + 1) * tau) / sides));
    face(out, [[0, high, z], [0, high, z], d, c], 'camo', LIT.up);
  }
  box(out, [-0.21, high, z - 0.055], [0.21, high + 0.012, z + 0.055], 'mint');
  box(out, [-0.055, high, z - 0.21], [0.055, high + 0.013, z + 0.21], 'mint');
  box(out, [-0.14, high, z + 0.3], [0.14, high + 0.05, z + 0.35], 'steel');
}

/** The rack for so many crates: its tray, its posts and the rails between them. */
function frame(out: Triangles, layers: number) {
  const [half, near, far] = [(ACROSS * CRATE[0]) / 2 + 0.045, FOOT[2] - CRATE[2] / 2, FOOT[2] + CRATE[2] / 2 + 0.03];
  const [low, high] = [FOOT[1], FOOT[1] + layers * CRATE[1] + 0.05];
  box(out, [-half, low - 0.1, near], [half, low, far], 'steel', 'plate');
  for (const x of [-half, half - 0.05]) {
    for (const z of [near, far - 0.05]) box(out, [x, low, z], [x + 0.05, high, z + 0.05], 'steel');
    box(out, [x, high - 0.05, near], [x + 0.05, high, far], 'steel');
    box(out, [x, low + CRATE[1] * 0.5, near], [x + 0.03, low + CRATE[1] * 0.5 + 0.035, far], 'steel');
  }
  // The bar that stops them sliding out is low enough to lift one over.
  box(out, [-half, high - 0.05, near], [half, high, near + 0.05], 'steel');
  box(out, [-half, low, far - 0.03], [half, low + 0.045, far], 'strap');
}

/** One crate: its body, its lid, two straps and the cross on its end. */
function crate(out: Triangles, column: number, layer: number) {
  const [wide, high, long] = CRATE;
  const x = (column - (ACROSS - 1) / 2) * wide;
  const y = FOOT[1] + layer * high;
  const [left, right] = [x - wide / 2 + 0.012, x + wide / 2 - 0.012];
  const [near, far] = [FOOT[2] - long / 2 + 0.055, FOOT[2] + long / 2 - 0.02];
  box(out, [left + 0.012, y + 0.004, near], [right - 0.012, y + high * 0.72, far], 'crate');
  box(out, [left, y + high * 0.72, near - 0.005], [right, y + high - 0.012, far + 0.01], 'lid');
  for (const z of [near + 0.12, far - 0.16])
    box(out, [left - 0.004, y, z], [right + 0.004, y + high, z + 0.04], 'steel');
  const [middle, back] = [y + high * 0.37, far + 0.008];
  box(out, [x - 0.06, middle - 0.02, far], [x + 0.06, middle + 0.02, back], 'mint');
  box(out, [x - 0.02, middle - 0.06, far], [x + 0.02, middle + 0.06, back + 0.001], 'mint');
}

const made = new Map<string, Model>();
/** All of it with `left` crates of the `all` it came with: the highest are taken first, from the right. */
export function supplyRack(texture: Picture, left: number, all: number): Model {
  const name = `${left} of ${all}`;
  const before = made.get(name);
  if (before?.texture === texture) return before;
  const out: Triangles = [];
  hatch(out);
  frame(out, Math.max(1, Math.ceil(all / ACROSS)));
  for (let i = 0; i < left; i++) crate(out, i % ACROSS, Math.floor(i / ACROSS));
  const model = { texture, vertices: new Float32Array(out) };
  made.set(name, model);
  return model;
}
