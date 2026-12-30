// The CPU half of The Hollow Orbit's world renderer, line for line as ChatGPT's `src/render.js` builds it: colours
// parsed once, faces lit on the CPU as they are made, and every shape written as triangles of the one 32-byte vertex
// (position, colour, texture coordinate), then packed in the order the GPU draws them.
import { Floats, type Out } from './floats.ts';
import type { Bed, Camera, Colour, Model, Picture, Point, Projected, Soil } from './g.ts';

/** A colour's red, green and blue, each from 0 to 1. */
export type Rgb = readonly [number, number, number];

/** The camera's right, up and forward, and the projection's scale, `1/tan(fov/2)`. */
export interface Basis {
  readonly R: Point;
  readonly U: Point;
  readonly F: Point;
  readonly scale: number;
}

/** What a frame or a cached batch has made so far: plain faces, glows, and tiles and sprites by their picture, each
 *  as the vertices' floats, 8 a vertex. */
export interface Bucket {
  readonly plain: Floats;
  readonly glow: Floats;
  readonly contact: Map<Picture | null, Floats>;
  readonly cast: Map<Picture, Floats>;
  readonly sprite: Map<Picture, Floats>;
  readonly tile: Map<Picture, Floats>;
  /** Poses alone. The mesh's own vertices live outside the frame and its batches. */
  models?: Map<Model, number[]>;
}

/** Vertex modes: 0 plain, 1 tile, 2 sprite, 3 contact, 5 glow, 7 caster. The sky is never packed. */
export type Mode = 0 | 1 | 2 | 3 | 5 | 7;

/** One draw of a batch: its mode, its picture, and its first vertex and count. */
export interface Spec {
  readonly mode: Mode;
  readonly tex: Picture | null;
  readonly off: number;
  readonly len: number;
}

/** What a plain face is made of, for the field shader alone: a number colour's top byte. Other scenes draw every
 *  finish alike. */
export const FINISH = {
  glass: 1,
  light: 2,
  ground: 3,
  crystal: 4,
  stone: 5,
  concrete: 6,
  cloth: 7,
  polymer: 8,
} as const;

/** Where the texture coordinates of a plain box's faces begin, over every finish, and how finely each side's length
 *  is told in them: this many steps to a doubling, from a centimetre up. */
export const WORKED = { from: 10, steps: 32 } as const;

/** Where those round a drum begin, for one that stands and one that lies: a whole number to each plate of it, which is
 *  about this many metres wide. */
export const TURNED = { upright: 2048, lying: 3072, plate: 1.7 } as const;

/** The floats of one vertex. */
export const FLOATS = 8;

const colors = new Map<Colour, Rgb>();

/** `s` as red, green and blue from 0 to 1; a number is read as `0xrrggbb`, a finish above it left out. Each colour
 *  is parsed once. */
export function rgb(s: Colour): Rgb {
  const known = colors.get(s);
  if (known) return known;
  const n = typeof s === 'number' ? s : parseInt(s.slice(1), 16);
  const c: Rgb = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  colors.set(s, c);
  return c;
}

/** First person's view, radians high: 103° across a 16∶9 screen. */
export const EYE_FOV = 1.23;

/** The camera's basis, as `begin` makes it. */
export function basis(c: Camera): Basis {
  const co = Math.cos(c.yaw),
    si = Math.sin(c.yaw),
    cs = Math.cos(c.pitch),
    sn = Math.sin(c.pitch);
  const level: Basis = {
    R: [co, 0, si],
    U: [-si * sn, cs, co * sn],
    F: [si * cs, sn, -co * cs],
    scale: 1 / Math.tan((c.fov || EYE_FOV) / 2),
  };
  if (!c.roll) return level;
  const { R, U } = level,
    [cr, sr] = [Math.cos(c.roll), Math.sin(c.roll)];
  return {
    ...level,
    R: [R[0] * cr - U[0] * sr, R[1] * cr - U[1] * sr, R[2] * cr - U[2] * sr],
    U: [U[0] * cr + R[0] * sr, U[1] * cr + R[1] * sr, U[2] * cr + R[2] * sr],
  };
}

/** The way the player looks, whichever way their hands turn the picture: what is under the sight lies along it. */
export function gaze(c: Camera): Point {
  const [yaw, pitch] = c.look ?? [c.yaw, c.pitch];
  return basis({ ...c, yaw, pitch }).F;
}

/** The reference's shape, 16∶9, whose view every picture shows at least all of. */
export const WIDE = 16 / 9;

/**
 * How much a `width` by `height` picture narrows the reference's projection across and down, so it shows at least
 * the reference's 16∶9 view: a wider picture keeps the vertical field of view and sees more at the sides, a narrower
 * one keeps the horizontal and sees more above and below. Both 1 at 16∶9.
 */
export function zoom(width: number, height: number): readonly [number, number] {
  const shape = width / height;
  return shape >= WIDE ? [WIDE / shape, 1] : [1, shape / WIDE];
}

/** Where a world point falls on a `width` by `height` screen (the reference's 768×432 where not given) seen from
 *  `cam` with basis `m`. */
export function project(cam: Camera, m: Basis, x: number, y: number, z: number, width = 768, height = 432): Projected {
  const a = [x - cam.x, y - cam.y, z - cam.z] as const;
  const d = (v: Point) => v[0] * a[0] + v[1] * a[1] + v[2] * a[2];
  const depth = d(m.F),
    k = (m.scale * zoom(width, height)[1] * (height / 2)) / Math.max(depth, 0.04);
  return { x: width / 2 + k * d(m.R), y: height / 2 - k * d(m.U), depth, k };
}

// Model buffers stay in local coordinates. Cache the outer box with the
// immutable mesh, then test it against the actual viewport on each draw.
type Bounds = { low: Point; high: Point };
const bounds = new WeakMap<Model, Bounds>();
function localBox(mesh: Model): Bounds {
  if (mesh.stream) return mesh.stream;
  const known = bounds.get(mesh);
  if (known) return known;
  const data = mesh.vertices;
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < data.length; i += FLOATS) {
    for (let j = 0; j < 3; j++) {
      low[j] = Math.min(low[j]!, data[i + j]!);
      high[j] = Math.max(high[j]!, data[i + j]!);
    }
  }
  const box = { low, high };
  bounds.set(mesh, box);
  return box;
}

type Plane = readonly [number, number, number, number];

/** Inward facing planes of project_world in the shader. A small margin
 *  keeps grazing intersections visible across f32 rounding. */
export function modelPlanes(eye: Camera, { F, R, U, scale }: Basis, zx: number, zy: number): Plane[] {
  const plane = (x: number, y: number, z: number, d = 0): Plane => [
    x,
    y,
    z,
    d - eye.x * x - eye.y * y - eye.z * z + 0.01,
  ];
  const side = (v: Point, k: number) => plane(F[0] + k * v[0], F[1] + k * v[1], F[2] + k * v[2]);
  const width = (scale * zx) / WIDE;
  const height = scale * zy;
  return [
    plane(...F, -0.045),
    side(R, width),
    side(R, -width),
    side(U, height),
    side(U, -height),
    plane(-F[0], -F[1], -F[2], 750),
  ];
}

/** Whether anything within `r` metres of a point may show between `planes`. */
export const inView = (planes: readonly Plane[], x: number, y: number, z: number, r: number): boolean =>
  planes.every(([a, b, c, d]) => a * x + b * y + c * z + d + r * Math.hypot(a, b, c) >= 0);

/** A transformed box is invisible only if even its innermost corner
 *  falls outside a clipping plane. Works with off-centre pivots, rotation
 *  and scaling, including an axle or gun crossing just the screen edge. */
export function modelVisible(mesh: Model, planes: Plane[], row: number[], at: number): boolean {
  const { low, high } = localBox(mesh);
  for (const [x, y, z, d] of planes) {
    let farthest = d + x * row[at + 9]! + y * row[at + 10]! + z * row[at + 11]!;
    for (let i = 0; i < 3; i++) {
      const col = at + 3 * i;
      const k = x * row[col]! + y * row[col + 1]! + z * row[col + 2]!;
      farthest += k * (k > 0 ? high[i]! : low[i]!);
    }
    if (farthest < 0) return false;
  }
  return true;
}

/** An empty bucket. */
export function bucket(): Bucket {
  return {
    ...{ plain: new Floats(), glow: new Floats() },
    ...{ contact: new Map(), cast: new Map(), sprite: new Map(), tile: new Map() },
  };
}

/** Empties a bucket that has been packed, for the next to fill. Its models' poses stay. */
export function emptied({ plain, glow, contact, cast, sprite, tile }: Bucket): void {
  for (const floats of [plain, glow]) floats.free();
  for (const kind of [contact, cast, sprite, tile]) for (const floats of kind.values()) floats.free();
}

function kept<T, List>(map: Map<T, List>, c: T, made: () => List): List {
  let f = map.get(c);
  if (!f) {
    f = made();
    map.set(c, f);
  }
  return f;
}
/** The vertices of one picture together. */
export const group = <T>(map: Map<T, Floats>, c: T): Floats => kept(map, c, () => new Floats());
/** The numbers under one key together, such as the poses of one model. */
export const listed = <T>(map: Map<T, number[]>, c: T): number[] => kept(map, c, () => []);

/** One vertex into `a`: its position, its colour (a sprite's size) and its texture coordinates. */
export function v(a: Out, p: Point, c: Rgb, u = 0, t = 0): void {
  a.push(p[0], p[1], p[2], c[0], c[1], c[2], u, t);
}

/** Two triangles from four corners round a texture, or round the part of it between `left`, `top`, `right` and
 *  `bottom`: p is its left top corner, q the right top one, r the right bottom one and s the left bottom one. */
export function sheet(
  a: Out,
  p: Point,
  q: Point,
  r: Point,
  s: Point,
  c: Rgb,
  [left, top, right, bottom]: readonly [number, number, number, number] = [0, 0, 1, 1],
): void {
  v(a, p, c, left, top);
  v(a, q, c, right, top);
  v(a, r, c, right, bottom);
  v(a, p, c, left, top);
  v(a, r, c, right, bottom);
  v(a, s, c, left, bottom);
}

/** A sprite `size` across and up, standing at `foot`. The strip of it below `deck` lies at the depth where the eye's
 *  ray meets the deck, or is folded out over a bed that the picture is laid along. `body` is the place among the
 *  strikes' own of what it went through, or 0: it travels in the texture's coordinates, in twos. */
export function billboard(a: Out, foot: Point, size: Rgb, eye: Camera, deck?: number | Bed, body = 0, slope = 0): void {
  const [near, far] = [2 * body, 2 * body + 1],
    [x, y, z] = foot,
    h = Math.abs(size[1]);
  const bed = typeof deck === 'object' ? deck : undefined,
    level = typeof deck === 'object' ? deck.y : deck;
  const lean = ((bed?.across ?? 0) * size[0]) / 2;
  /** From `top` to `bottom` of the picture, its foot at `p` above and `q` below. */
  const strip = (top: number, bottom: number, over: Rgb, under: Rgb, p = foot, q = foot) => {
    const at = ([u, v, w]: Point, side: number): Point => (lean ? [u, v + side * lean, w] : [u, v, w]);
    v(a, at(p, -1), over, near, top);
    v(a, at(p, 1), over, far, top);
    v(a, at(q, 1), under, far, bottom);
    v(a, at(p, -1), over, near, top);
    v(a, at(q, 1), under, far, bottom);
    v(a, at(q, -1), under, near, bottom);
  };
  const low = level === undefined ? 0 : level - y,
    away = (x - eye.x) * Math.sin(eye.yaw) - (z - eye.z) * Math.cos(eye.yaw),
    // The eye's height over the deck, were the deck to run on to it at its own lean.
    over = eye.y - y - low - (bed?.toward ?? 0) * away;
  if (slope) return strip(2 * slope, 2 * slope + 1, size, size);
  if (bed?.trim && low > 0) {
    if (low < h) strip(0, 1 - low / h, size, size);
    return;
  }
  if (!(low > 0 && low < h && over > 0)) return strip(0, 1, size, size);
  const line = 1 - low / h;
  if (bed?.across !== undefined && away > 0) {
    // The art looks down on the ground at some 26 degrees, so a row below the line lies about 2.4 times as far out.
    // Close to the eye its ray reaches the ground sooner than that, and there the picture stays as it was painted.
    const out = Math.min(2.4 * low, (away * low) / (over + low));
    strip(0, line, size, size);
    const end: Point = [x - Math.sin(eye.yaw) * out, y + low + bed.toward * out, z + Math.cos(eye.yaw) * out];
    return strip(line, 1, size, size, foot, end);
  }
  strip(0, 1, size, size);
  // The native camera sees the foremost claws below the billboard origin.
  // Keep the original triangles to preserve every UV above the floor.
  // Give the thin contact strip the depth of the ray/deck intersection.
  // 1/t=(eyeY-worldY)/(eyeY-deck) is affine along Y. Same texture and draw.
  strip(line, 1, size, [size[0], h, (over + low) / over]);
}

const sub = (p: Point, q: Point): Point => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const cross = (p: Point, q: Point): Point => [
  p[1] * q[2] - p[2] * q[1],
  p[2] * q[0] - p[0] * q[2],
  p[0] * q[1] - p[1] * q[0],
];
function norm(p: Point): Point {
  const l = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) || 1;
  return [p[0] / l, p[1] / l, p[2] / l];
}

/** A flat triangle `pqr`, or with `s` the quad `pqrs`, lit once for its whole face: brighter as it faces up, south
 *  and a fixed sky, and a colour's bright channels lifted more than its dark ones. */
export function face(
  out: Out,
  p: Point,
  q: Point,
  r: Point,
  s: Point | null,
  color: Colour,
  settle = 0,
  finish = typeof color === 'number' ? color >>> 24 : 0,
): void {
  const c = faceLight(p, q, r, color);
  v(out, p, c, finish);
  v(out, q, c, finish);
  v(out, r, c, finish, settle);
  if (s) {
    v(out, r, c, finish);
    v(out, s, c, finish);
    v(out, p, c, finish);
  }
}

/** A colour as a whole flat face through three corners shows it. */
function faceLight(p: Point, q: Point, r: Point, color: Colour): Rgb {
  const n = norm(cross(sub(q, p), sub(r, p))),
    k = 0.76 + Math.abs(n[1]) * 0.32 + Math.abs(n[2]) * 0.13 + Math.abs(n[0] * 0.14 + n[2] * 0.11 + n[1] * 0.05);
  const lit = (x: number) => x * (k + (1 - k) * Math.max(0, x - 0.45));
  const [red, green, blue] = rgb(color);
  return [lit(red), lit(green), lit(blue)];
}

/** Where a side `long` metres long begins in the coordinates: two apart for each length, and its face runs from half
 *  to one and a half over that, so that no sample beside an edge reads another length. */
const sideCode = (long: number) => Math.max(0, Math.round(WORKED.steps * Math.log2(Math.abs(long) * 100 + 0.01)));
const sided = (long: number) => WORKED.from + 0.5 + 2 * sideCode(long);

/** A triangle of open ground. Its corners bring their own light and slope, so the shader runs both across the seams. */
export function ground(out: Out, p: Point, q: Point, r: Point, a: Soil, b: Soil, c: Soil): void {
  // The finish has room either side of its number for how squarely the corner faces the sun.
  const lit = ({ sun }: Soil) => FINISH.ground - 0.4 + 0.8 * sun;
  // Recover the original signed slope in the vertex shader before interpolation.
  const bed = (s: Soil) => s.slope + (s.puddle ? 4 * Math.round(255 * s.puddle) : 0);
  v(out, p, a.light, lit(a), bed(a));
  v(out, q, b.light, lit(b), bed(b));
  v(out, r, c.light, lit(c), bed(c));
}

/** The box's six faces, as corner indices: bit 0 is +x, bit 1 +y, bit 2 +z. Then which of its lengths each runs along
 *  and up: an upright face's second is always the box's height. */
const SIDES = [
  [0, 1, 3, 2, 0, 1],
  [4, 5, 7, 6, 0, 1],
  [0, 1, 5, 4, 0, 2],
  [2, 3, 7, 6, 0, 2],
  [0, 4, 6, 2, 2, 1],
  [1, 5, 7, 3, 2, 1],
] as const;

/** A box centred on (x, y, z), `w` by `h` by `d`, turned by `rz`, then `rx`, then `ry` (radians). */
export function box(
  out: Out,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: Colour,
  ry = 0,
  rx = 0,
  rz = 0,
): void {
  const X = Math.cos(rx),
    Y = Math.cos(ry),
    Z = Math.cos(rz),
    A = Math.sin(rx),
    B = Math.sin(ry),
    C = Math.sin(rz);
  const a: Point[] = [];
  for (let i = 0; i < 8; i++) {
    const u = w * (i & 1 ? 0.5 : -0.5),
      v = h * (i & 2 ? 0.5 : -0.5),
      r = d * (i & 4 ? 0.5 : -0.5);
    const t = u * Z - v * C,
      k = u * C + v * Z,
      m = k * A + r * X;
    a.push([x + t * Y + m * B, y + k * X - r * A, z - t * B + m * Y]);
  }
  // A plain box tells each pixel where on its face it is, and how large that face is, so the field shader can work
  // its edges.
  const finish = typeof c === 'number' ? c >>> 24 : 0,
    plain = finish === 0,
    pour = finish === FINISH.concrete,
    long = plain ? [sided(w), sided(h), sided(d)] : pour ? [sideCode(w), sideCode(h), sideCode(d)] : [];
  for (const [i, j, k, l, along, up] of SIDES) {
    const [p, q, r, s] = [a[i]!, a[j]!, a[k]!, a[l]!];
    if (pour) {
      // Preserve the concrete finish tag. Pack both 11-bit lengths and two corner
      // bits into the spare coordinate, decoded in world_vertex before interpolation.
      const lit = faceLight(p, q, r, c);
      const base = (long[along]! + 2048 * long[up]!) * 4;
      v(out, p, lit, finish, base);
      v(out, q, lit, finish, base + 1);
      v(out, r, lit, finish, base + 3);
      v(out, r, lit, finish, base + 3);
      v(out, s, lit, finish, base + 2);
      v(out, p, lit, finish, base);
      continue;
    }
    if (!plain) {
      face(out, p, q, r, s, c);
      continue;
    }
    const lit = faceLight(p, q, r, c),
      [u, t] = [long[along]!, long[up]!];
    v(out, p, lit, u, t);
    v(out, q, lit, u + 1, t);
    v(out, r, lit, u + 1, t + 1);
    v(out, r, lit, u + 1, t + 1);
    v(out, s, lit, u, t + 1);
    v(out, p, lit, u, t);
  }
}

/** Below this radius, metres, a prism is a pole or a pipe, and is drawn plain. */
const drum = 0.3;

/** How many sides a prism of `N` is seen with: a drum has twice as many, so that it is round. */
export const roundly = (r: number, N = 6): number => (N > 4 && r >= drum ? Math.max(N, Math.min(2 * N, 20)) : N);

/** A prism of `N` sides and radius `r` from `p` to `q`: its sides as quads, its ends as fans. */
export function rod(out: Out, p: Point, q: Point, r: number, c: Colour, N = 6): void {
  const n = norm(sub(q, p)),
    e = norm(cross(n, Math.abs(n[1]) < 0.89 ? [0, 1, 0] : [1, 0, 0])),
    f = cross(n, e);
  // Thin triangular conductors carry their radius in the plain face's unused
  // material coordinate. Keep deliberate finishes, including lights, intact.
  const finish = typeof c === 'number' ? c >>> 24 : 0;
  const coating = !finish && N === 3 && r <= 0.07 ? -r : finish;
  // A drum tells each pixel how far round and how far up it is, as a box does.
  const worked = r >= drum && N > 4 && (typeof c !== 'number' || c >>> 24 === 0),
    plates = Math.round((6.2831853 * r) / TURNED.plate),
    from = Math.abs(n[1]) > 0.7 ? TURNED.upright : TURNED.lying,
    up = sided(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])),
    [low, high] = n[1] < 0 ? [up + 1, up] : [up, up + 1];
  let a: Point = p,
    b: Point = q;
  for (let i = 0; i <= N; i++) {
    const ang = (i * 6.2831853) / N,
      co = Math.cos(ang),
      si = Math.sin(ang);
    const delta: Point = [r * (e[0] * co + f[0] * si), r * (e[1] * co + f[1] * si), r * (e[2] * co + f[2] * si)];
    const l: Point = [p[0] + delta[0], p[1] + delta[1], p[2] + delta[2]],
      k: Point = [q[0] + delta[0], q[1] + delta[1], q[2] + delta[2]];
    if (i) {
      if (worked) {
        const lit = faceLight(a, l, k, c),
          [u, w] = [from + ((i - 1) * plates) / N, from + (i * plates) / N];
        v(out, a, lit, u, low);
        v(out, l, lit, w, low);
        v(out, k, lit, w, high);
        v(out, k, lit, w, high);
        v(out, b, lit, u, high);
        v(out, a, lit, u, low);
      } else face(out, a, l, k, b, c, 0, coating);
      face(out, p, a, l, null, c, 0, coating);
      face(out, q, b, k, null, c, 0, coating);
    }
    a = l;
    b = k;
  }
}

/** A disc of radius `r` at (x, y, z) facing the camera of basis `m`, its colour scaled by `intensity`. */
export function glow(
  out: Out,
  m: Basis,
  x: number,
  y: number,
  z: number,
  r: number,
  color: Colour,
  intensity = 1,
): void {
  const f = (u: number, v: number): Point => [
    x + r * (m.R[0] * u + m.U[0] * v),
    y + r * (m.R[1] * u + m.U[1] * v),
    z + r * (m.R[2] * u + m.U[2] * v),
  ];
  const [red, green, blue] = rgb(color);
  sheet(out, f(-1, 1), f(1, 1), f(1, -1), f(-1, -1), [red * intensity, green * intensity, blue * intensity]);
}

/** A batch packed for the GPU: its specs in drawing order, and its `count` floats at the start of `data`. */
export interface Packed {
  readonly specs: readonly Spec[];
  readonly data: Float32Array;
  readonly count: number;
}

/** `o`'s specs, plain first, then tiles and sprites by picture in the order each was first drawn, then glow, and
 *  their vertices packed into `spare` where it has room, else into new floats (twice `spare`'s, when given, so a
 *  growing frame is not given new ones each time). */
export function pack(o: Bucket, spare: Float32Array | null = null): Packed {
  const specs: Spec[] = [],
    arrays: Floats[] = [];
  let count = 0;
  function add(mode: Mode, tex: Picture | null, arr: Floats): void {
    if (!arr.length) return;
    specs.push({ mode, tex, off: count / FLOATS, len: arr.length / FLOATS });
    arrays.push(arr);
    count += arr.length;
  }
  add(0, null, o.plain);
  for (const [c, a] of o.tile) add(1, c, a);
  for (const [c, a] of o.sprite) add(2, c, a);
  for (const [c, a] of o.contact) add(3, c, a);
  add(5, null, o.glow);
  for (const [c, a] of o.cast) add(7, c, a);
  const data =
    spare && spare.length >= count ? spare : new Float32Array(spare ? Math.max(count, spare.length * 2) : count);
  let at = 0;
  for (const arr of arrays) {
    data.set(arr.written, at);
    at += arr.length;
  }
  return { specs, data, count };
}
