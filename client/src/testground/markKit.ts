// The marks the testground's effects are drawn in, as No Shores lays its spells' and shots' pixels: pictures of a
// ramp's stops laid cell by cell in the world, turned to the eye; rings flat on the ground; and ribbons turned to face
// the eye, kept between the least and the most of its view. Each mark vertex is a place and a premultiplied colour,
// laid over what is behind at its cover or, with a cover below 0, added to it as light.
export type Point = readonly [number, number, number];
/** A ramp's four stops, dark, body, light and white-hot, each red, green and blue from 0 to 1. */
export type Ramp = readonly (readonly [number, number, number])[];

export const [CLEAR, DARK, BODY, LIGHT, HOT] = [-1, 0, 1, 2, 3] as const;
/** A frame of the drawing: 60 a second, every timing here in whole frames. A thing begun this frame is not aged by it,
 *  so its first frame is always seen. */
export const FRAME_S = 1 / 60;
export const UNSHOWN = -1;
/** A figure pixel, the cell bits and holes are drawn in (metres); and how near the eye a picture is left out. */
export const CELL_M = 2 / 62;
export const NEAR_M = 0.3;
/** A tracer's ribbon: its width (metres), the least of the eye's view it keeps (radians: 2 and 4 pixels at 720p) and
 *  the most, its stop, and whether it is the core, drawn over its glow. */
export interface Layer {
  readonly width: number;
  readonly least: number;
  readonly most: number;
  readonly stop: number;
  readonly core: boolean;
}
/** A core stands this share of its distance nearer the eye than its glow, and at least this much (metres). */
export const CORE_FRONT = { share: 0.004, least: 0.01 } as const;

/** A picture of cells, row by row from the top: each one a ramp's stop, or CLEAR. */
export interface Sprite {
  readonly width: number;
  readonly height: number;
  readonly cells: Int8Array;
}

/** A sprite whose cell `across` and `up` from its middle (cells, up positive) is `stopAt`'s. */
export function sprite(width: number, height: number, stopAt: (across: number, up: number) => number): Sprite {
  const cells = new Int8Array(width * height);
  for (let row = 0; row < height; row++)
    for (let column = 0; column < width; column++)
      cells[row * width + column] = stopAt(column - (width - 1) / 2, (height - 1) / 2 - row);
  return { width, height, cells };
}

/** A star of four arms `reach` cells long: white-hot in the middle, each arm a stop cooler by thirds. */
export function crossStar(reach: number): Sprite {
  const size = 2 * reach + 1;
  return sprite(size, size, (across, up) => {
    if (across !== 0 && up !== 0) return Math.abs(across) + Math.abs(up) <= 1 ? HOT : CLEAR;
    const out = Math.abs(across) + Math.abs(up);
    if (out <= reach / 3) return HOT;
    return out <= (2 * reach) / 3 ? LIGHT : BODY;
  });
}

/** `picture` a stop cooler `cooled` times, never below the dark. */
export const cooled = (picture: Sprite, steps: number): Sprite => ({
  ...picture,
  cells: picture.cells.map((stop) => (stop >= 0 ? Math.max(DARK, stop - steps) : stop)),
});

export const add = (point: Point, other: Point, share = 1): Point => [
  point[0] + other[0] * share,
  point[1] + other[1] * share,
  point[2] + other[2] * share,
];
export const minus = (point: Point, other: Point): Point => [
  point[0] - other[0],
  point[1] - other[1],
  point[2] - other[2],
];
export const crossOf = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (way: Point): Point => {
  const length = Math.hypot(...way) || 1;
  return [way[0] / length, way[1] / length, way[2] / length];
};

/** A number from 0 to 1 for `parts`, the same each time. */
export function hashOf(...parts: readonly number[]): number {
  let mixed = 0x811c9dc5;
  for (const part of parts) {
    mixed = Math.imul(mixed ^ (Math.floor(part) | 0), 0x01000193);
    mixed ^= mixed >>> 15;
    mixed = Math.imul(mixed, 0x2c1b3c6d);
    mixed ^= mixed >>> 12;
  }
  return (mixed >>> 0) / 4294967296;
}

/** A colour laid at `strength` of itself: fainter below 1, laid over less of what is behind; brighter above. */
const strong = (rgb: readonly number[], strength = 1) => [...rgb.map((part) => part * strength), Math.min(1, strength)];

/** One mark vertex into `out`: its place and colour (a cover below 0 is light added). */
export const vertex = (out: number[], point: Point, colour: readonly number[]) => out.push(...point, ...colour);

/** Lays `picture` with its middle at `middle`, turned to `eye` about its up (the world's unless given, its right
 *  then given too), each cell `cell` metres in `ramp`'s stop. */
export function layPicture(
  out: number[],
  picture: Sprite,
  ramp: Ramp,
  middle: Point,
  eye: Point,
  laying: { readonly cell: number; readonly up?: Point; readonly right?: Point; readonly strength?: number },
): void {
  const toEye = minus(eye, middle);
  if (Math.hypot(...toEye) < NEAR_M) return;
  const up = laying.up ?? ([0, 0, 1] as const);
  let right = laying.right ?? crossOf(up, toEye);
  let length = Math.hypot(...right);
  if (length < 1e-6) [right, length] = [Math.abs(up[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], 1];
  const across: Point = [
    (right[0] / length) * laying.cell,
    (right[1] / length) * laying.cell,
    (right[2] / length) * laying.cell,
  ];
  const upward: Point = [up[0] * laying.cell, up[1] * laying.cell, up[2] * laying.cell];
  for (let row = 0; row < picture.height; row++)
    for (let column = 0; column < picture.width; column++) {
      const stop = picture.cells[row * picture.width + column] ?? CLEAR;
      const rgb = ramp[stop];
      if (stop < 0 || !rgb) continue;
      const [x, y] = [column - picture.width / 2, picture.height / 2 - row];
      const corner = (right: number, down: number) => add(add(middle, across, x + right), upward, y - down);
      const quad = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
      for (const index of [0, 1, 2, 0, 2, 3]) vertex(out, quad[index] ?? middle, strong(rgb, laying.strength));
    }
}

/** A ring flat on the ground about `centre`, from `inner` to `outer` metres, in `colour`. */
export function groundRing(out: number[], centre: Point, inner: number, outer: number, colour: readonly number[]) {
  const steps = 24;
  const pointAt = (radius: number, turn: number): Point => [
    centre[0] + Math.sin(turn) * radius,
    centre[1] - Math.cos(turn) * radius,
    centre[2] + 0.03,
  ];
  for (let step = 0; step < steps; step++) {
    const [from, to] = [(step / steps) * 2 * Math.PI, ((step + 1) / steps) * 2 * Math.PI];
    for (const [radius, turn] of [
      [inner, from],
      [outer, from],
      [outer, to],
      [inner, from],
      [outer, to],
      [inner, to],
    ] as const)
      vertex(out, pointAt(radius, turn), colour);
  }
}

/** A ribbon from `from` to `to` turned to face `eye`, as `layer` is seen there: as wide as it is, held between its
 *  least and most of the view, both `narrow` of it as the view zooms; a core brought nearer the eye than its glow. */
export function ribbon(
  out: number[],
  eye: Point,
  from: Point,
  to: Point,
  layer: Layer,
  ramp: Ramp,
  strength = 1,
  narrow = 1,
) {
  const shown = (place: Point) => {
    const distance = Math.hypot(...minus(place, eye));
    const front = layer.core ? Math.max(CORE_FRONT.least, distance * CORE_FRONT.share) / (distance || 1) : 0;
    const width = Math.min(distance * layer.most * narrow, Math.max(layer.width, distance * layer.least * narrow));
    return { at: add(place, minus(eye, place), Math.min(0.5, front)), width };
  };
  const [near, far] = [shown(from), shown(to)];
  const side = unit(crossOf(minus(far.at, near.at), minus(eye, near.at)));
  const colour = strong(ramp[layer.stop] ?? [1, 1, 1], strength);
  const corner = (end: typeof near, sign: number) => add(end.at, side, (sign * end.width) / 2);
  const quad = [corner(near, -1), corner(far, -1), corner(far, 1), corner(near, 1)];
  for (const index of [0, 1, 2, 0, 2, 3]) vertex(out, quad[index] ?? near.at, colour);
}
