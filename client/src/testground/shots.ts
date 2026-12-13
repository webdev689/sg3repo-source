// The rifle's shots as No Shores draws a ball's: a tracer raced out from the muzzle to the point under the crosshair,
// its head a glint with a streak behind it and a thin trace back to the muzzle, breaking up once it arrives; the
// muzzle's flash in held frames (a star, then a cooler star and three tongues along the barrel, then sparks thrown
// ahead, the ground lit under it for the first two); and where the shot stops, a star for two frames, dust thrown off
// the ground or chips off a block, and a hole left in the ground. Pure: laid as mark vertices for `EffectsDraw`.
type Point = readonly [number, number, number];
/** A ramp's four stops, dark, body, light and white-hot, each red, green and blue from 0 to 1. */
export type Ramp = readonly (readonly [number, number, number])[];
/** The ramps the shots are drawn in: the shot's light, the ground's dust and a block's chips. */
export interface ShotRamps {
  readonly shot: Ramp;
  readonly dust: Ramp;
  readonly chips: Ramp;
}
/** What a shot stopped on. */
export type Surface = 'ground' | 'stone' | null;

const [CLEAR, DARK, BODY, LIGHT, HOT] = [-1, 0, 1, 2, 3] as const;
/** A frame of the drawing: 60 a second, every timing here in whole frames. A thing begun this frame is not aged by it,
 *  so its first frame is always seen. */
const FRAME_S = 1 / 60;
const UNSHOWN = -1;
/** A figure pixel, the cell bits and holes are drawn in (metres); and how near the eye a picture is left out. */
const CELL_M = 2 / 62;
const NEAR_M = 0.3;

/** A ball's tracer: its head races out this fast (m/s), a streak this long behind it (metres) breaking up over this
 *  long (seconds) once it arrives. */
const BALL = { speed: 350, streak: 6, fade: 0.32 } as const;
/** A tracer's ribbon: its width (metres), the least of the eye's view it keeps (radians: 2 and 4 pixels at 720p) and
 *  the most, its stop, and whether it is the core, drawn over its glow. */
interface Layer {
  readonly width: number;
  readonly least: number;
  readonly most: number;
  readonly stop: number;
  readonly core: boolean;
}
const CORE: Layer = { width: 0.03, least: 0.0026, most: 0.0075, stop: HOT, core: true };
const GLOW: Layer = { width: 0.11, least: 0.0052, most: 0.015, stop: BODY, core: false };
const TRACE: Layer = { ...GLOW, width: CORE.width, least: CORE.least, most: CORE.most };
/** A core stands this share of its distance nearer the eye than its glow, and at least this much (metres). */
const CORE_FRONT = { share: 0.004, least: 0.01 } as const;
/** A tracer breaks into pieces this long (metres), in this order four at a time, keeping this share of them through
 *  each quarter of its going. */
const PIECE_M = 0.35;
const PIECE_ORDER = [0, 2, 1, 3] as const;
const KEPT = [1, 0.75, 0.5, 0.25] as const;
/** The flash's star across (metres), its tongues' length, the most of the eye's view each may take (radians): a
 *  light gun's, as the chainbell's is. */
const STAR_M = 0.6;
const TONGUES_M = 0.9;
const MOST_VIEW = 0.25;
const STAR_REACH = 4;
const TONGUES = { across: 9, along: 15 } as const;
/** Sparks thrown ahead in frames 3 and 4: how many, how fast (m/s), how far off the shot's line (a share). */
const SPARKS = { count: 6, speed: 9, spread: 0.45 } as const;
/** The ground lit under the muzzle for the first two frames: its radius (metres), its three steps' light, and how
 *  high a muzzle may stand over the ground and still light it. */
const POOL = { radius: 0.9, light: [0.16, 0.24, 0.34], highest: 3 } as const;
/** Where a shot stops: its star (metres across) for two frames; the bits it throws (how many, how fast, how long);
 *  the hole it leaves in the ground (cells), kept this long (seconds), this many at most. */
const STOP_STAR_M = 0.3;
const THROWN = { dust: { count: 8, speed: 2.4, life: 0.5 }, chips: { count: 7, speed: 3.2, life: 0.45 } } as const;
const GRAVITY = 9.81;
const HOLE_CELLS = 5;
const KEPT_S = 8;
const MOST_KEPT = 24;
/** How near the ground or a block a stopped shot touches it (metres). */
export const TOUCH_M = 0.12;

/** A picture of cells, row by row from the top: each one a ramp's stop, or CLEAR. */
interface Sprite {
  readonly width: number;
  readonly height: number;
  readonly cells: Int8Array;
}

/** A sprite whose cell `across` and `up` from its middle (cells, up positive) is `stopAt`'s. */
function sprite(width: number, height: number, stopAt: (across: number, up: number) => number): Sprite {
  const cells = new Int8Array(width * height);
  for (let row = 0; row < height; row++)
    for (let column = 0; column < width; column++)
      cells[row * width + column] = stopAt(column - (width - 1) / 2, (height - 1) / 2 - row);
  return { width, height, cells };
}

/** A star of four arms `reach` cells long: white-hot in the middle, each arm a stop cooler by thirds. */
function crossStar(reach: number): Sprite {
  const size = 2 * reach + 1;
  return sprite(size, size, (across, up) => {
    if (across !== 0 && up !== 0) return Math.abs(across) + Math.abs(up) <= 1 ? HOT : CLEAR;
    const out = Math.abs(across) + Math.abs(up);
    if (out <= reach / 3) return HOT;
    return out <= (2 * reach) / 3 ? LIGHT : BODY;
  });
}

/** `picture` a stop cooler `cooled` times, never below the dark. */
const cooled = (picture: Sprite, steps: number): Sprite => ({
  ...picture,
  cells: picture.cells.map((stop) => (stop >= 0 ? Math.max(DARK, stop - steps) : stop)),
});

const FLASH_STARS = [0, 1].map((steps) => cooled(crossStar(STAR_REACH), steps));
const STOP_STARS = [0, 1].map((steps) => cooled(crossStar(3), steps));
/** Three tongues from the muzzle (the picture's foot) along the barrel, white-hot at the root, cooling to the tips. */
const TONGUE_SPRITE = sprite(TONGUES.across, TONGUES.along, (across, up) => {
  const along = up + (TONGUES.along - 1) / 2;
  const share = along / (TONGUES.along - 1);
  const middle = Math.abs(across) <= Math.max(0, 1.5 * (1 - share)) + 0.25;
  const sides = along > 1 && along < TONGUES.along * 0.6 && Math.abs(Math.abs(across) - along * 0.55) < 0.6;
  if (!middle && !sides) return CLEAR;
  if (share < 0.2) return HOT;
  return share < 0.55 ? LIGHT : BODY;
});
const HEAD_GLINT = sprite(3, 3, (across, up) =>
  across === 0 && up === 0 ? HOT : across === 0 || up === 0 ? LIGHT : -1,
);
const HEAD_CELL = { metres: 0.04, least: 0.0026 } as const;
const HOLE = sprite(HOLE_CELLS, HOLE_CELLS, (across, up) => {
  const apart = Math.hypot(across, up);
  if (apart > 2.3) return CLEAR;
  return apart > 1.4 ? BODY : DARK;
});
const BITS = [DARK, BODY, LIGHT, HOT].map((stop) => sprite(1, 1, () => stop));

const add = (point: Point, other: Point, share = 1): Point => [
  point[0] + other[0] * share,
  point[1] + other[1] * share,
  point[2] + other[2] * share,
];
const minus = (point: Point, other: Point): Point => [point[0] - other[0], point[1] - other[1], point[2] - other[2]];
const crossOf = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (way: Point): Point => {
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

/** One mark vertex into `out`: its place and colour (a cover below 0 is light added). */
const vertex = (out: number[], point: Point, colour: readonly number[]) => out.push(...point, ...colour);

/** Lays `picture` with its middle at `middle`, turned to `eye` about its up (the world's unless given, its right
 *  then given too), each cell `cell` metres in `ramp`'s stop. */
function layPicture(
  out: number[],
  picture: Sprite,
  ramp: Ramp,
  middle: Point,
  eye: Point,
  laying: { readonly cell: number; readonly up?: Point; readonly right?: Point },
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
      for (const index of [0, 1, 2, 0, 2, 3]) vertex(out, quad[index] ?? middle, [...rgb, 1]);
    }
}

/** A ring flat on the ground about `centre`, from `inner` to `outer` metres, in `colour`. */
function groundRing(out: number[], centre: Point, inner: number, outer: number, colour: readonly number[]) {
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

/** The share of a tracer kept `since` seconds after it began to break up over `fade`: whole before, then a step down
 *  each quarter, then none. */
export function keptShare(since: number, fade: number): number {
  if (since < 0) return 1;
  return KEPT[Math.floor((since / fade) * 4)] ?? 0;
}

/** The pieces of a line kept from `start` to `end` (metres along it) at `kept`: whole, or every piece the order
 *  keeps. */
export function piecesAlong(start: number, end: number, kept: number): [number, number][] {
  if (kept >= 1) return end > start ? [[start, end]] : [];
  const pieces: [number, number][] = [];
  for (let index = Math.floor(start / PIECE_M); index * PIECE_M < end; index++) {
    if ((PIECE_ORDER[index % 4] ?? 0) >= kept * 4) continue;
    const [low, high] = [Math.max(start, index * PIECE_M), Math.min(end, (index + 1) * PIECE_M)];
    if (high > low) pieces.push([low, high]);
  }
  return pieces;
}

/** A ribbon from `from` to `to` turned to face `eye`, as `layer` is seen there: as wide as it is, held between its
 *  least and most of the view; a core brought nearer the eye than its glow. */
function ribbon(out: number[], eye: Point, from: Point, to: Point, layer: Layer, ramp: Ramp): void {
  const shown = (place: Point) => {
    const distance = Math.hypot(...minus(place, eye));
    const front = layer.core ? Math.max(CORE_FRONT.least, distance * CORE_FRONT.share) / (distance || 1) : 0;
    const width = Math.min(distance * layer.most, Math.max(layer.width, distance * layer.least));
    return { at: add(place, minus(eye, place), Math.min(0.5, front)), width };
  };
  const [near, far] = [shown(from), shown(to)];
  const side = unit(crossOf(minus(far.at, near.at), minus(eye, near.at)));
  const colour = [...(ramp[layer.stop] ?? [1, 1, 1]), 1];
  const corner = (end: typeof near, sign: number) => add(end.at, side, (sign * end.width) / 2);
  const quad = [corner(near, -1), corner(far, -1), corner(far, 1), corner(near, 1)];
  for (const index of [0, 1, 2, 0, 2, 3]) vertex(out, quad[index] ?? near.at, colour);
}

interface Line {
  readonly from: Point;
  readonly to: Point;
  readonly surface: Surface;
  age: number;
}
interface Flash {
  readonly muzzle: Point;
  readonly way: Point;
  readonly seed: number;
  readonly ground: number;
  age: number;
}
interface Bit {
  readonly from: Point;
  readonly velocity: Point;
  readonly life: number;
  readonly ramp: 'dust' | 'chips';
  age: number;
}
interface Stopped {
  readonly at: Point;
  age: number;
}

/** The rifle's shots in flight, their flashes, and what they left where they stopped. */
export class Shots {
  private lines: Line[] = [];
  private flashes: Flash[] = [];
  private bits: Bit[] = [];
  private stops: Stopped[] = [];
  private holes: Stopped[] = [];
  private fired = 0;

  /** A shot leaving `muzzle` for `to`, stopping there on `surface`, the ground `ground` high under the muzzle. */
  fire(muzzle: Point, to: Point, surface: Surface, ground: number): void {
    this.fired += 1;
    this.lines.push({ from: muzzle, to, surface, age: 0 });
    this.flashes.push({ muzzle, way: unit(minus(to, muzzle)), seed: this.fired, ground, age: UNSHOWN });
  }

  /** Whether anything still shows. */
  get showing(): boolean {
    return this.lines.length + this.flashes.length + this.bits.length + this.stops.length + this.holes.length > 0;
  }

  /** Runs everything on by `seconds`: a tracer arriving strikes where it stops. */
  update(seconds: number): void {
    for (const line of this.lines) {
      const arrives = Math.hypot(...minus(line.to, line.from)) / BALL.speed;
      if (line.age < arrives && line.age + seconds >= arrives) this.strike(line);
      line.age += seconds;
    }
    this.lines = this.lines.filter(
      (line) => line.age < Math.hypot(...minus(line.to, line.from)) / BALL.speed + BALL.fade,
    );
    for (const each of [...this.flashes, ...this.bits, ...this.stops, ...this.holes])
      each.age = each.age === UNSHOWN ? 0 : each.age + seconds;
    this.flashes = this.flashes.filter((flash) => flash.age < 4 * FRAME_S);
    this.bits = this.bits.filter((bit) => bit.age < bit.life);
    this.stops = this.stops.filter((stop) => stop.age < 2 * FRAME_S);
    this.holes = this.holes.filter((hole) => hole.age < KEPT_S);
  }

  private strike(line: Line): void {
    if (!line.surface) return;
    this.stops.push({ at: line.to, age: UNSHOWN });
    const look = line.surface === 'ground' ? THROWN.dust : THROWN.chips;
    const way = unit(minus(line.to, line.from));
    for (let bit = 0; bit < look.count; bit++) {
      const random = (axis: number) => hashOf(line.to[0] * 97, line.to[1] * 89, bit, axis);
      const speed = look.speed * (0.6 + 0.8 * random(0));
      // Back the way the shot came, and up.
      const velocity: Point = [
        (-way[0] + (random(1) - 0.5) * 1.6) * speed * 0.6,
        (-way[1] + (random(2) - 0.5) * 1.6) * speed * 0.6,
        (0.6 + random(3)) * speed,
      ];
      const ramp = line.surface === 'ground' ? 'dust' : 'chips';
      this.bits.push({ from: line.to, velocity, life: look.life * (0.7 + 0.6 * random(4)), ramp, age: UNSHOWN });
    }
    if (line.surface !== 'ground') return;
    this.holes.push({ at: line.to, age: UNSHOWN });
    if (this.holes.length > MOST_KEPT) this.holes.shift();
  }

  /** Every shot's marks seen from `eye`, in `ramps`. */
  mesh(eye: Point, ramps: ShotRamps): Float32Array {
    const out: number[] = [];
    for (const line of this.lines) this.lineMesh(out, eye, line, ramps.shot);
    for (const flash of this.flashes) this.flashMesh(out, eye, flash, ramps.shot);
    for (const bit of this.bits) {
      const time = Math.max(0, bit.age);
      const place: Point = add(add(bit.from, bit.velocity, time), [0, 0, -(GRAVITY * time * time) / 2]);
      const stop = 3 - Math.min(3, Math.floor((time / bit.life) * 4));
      const picture = BITS[stop];
      if (picture) layPicture(out, picture, ramps[bit.ramp], place, eye, { cell: CELL_M });
    }
    for (const stop of this.stops) {
      const star = STOP_STARS[Math.floor(Math.max(0, stop.age) / FRAME_S + 1e-6)];
      if (star) layPicture(out, star, ramps.shot, stop.at, eye, { cell: STOP_STAR_M / star.width });
    }
    for (const hole of this.holes) {
      const lifted: Point = [hole.at[0], hole.at[1], hole.at[2] + 0.01];
      layPicture(out, HOLE, ramps.dust, lifted, eye, { cell: CELL_M, up: [0, 1, 0], right: [1, 0, 0] });
    }
    return new Float32Array(out);
  }

  /** A ball's line: its head raced out as a glint with a streak behind it and a thin trace back to the muzzle, both
   *  breaking up once the head arrives. */
  private lineMesh(out: number[], eye: Point, line: Line, ramp: Ramp): void {
    const length = Math.hypot(...minus(line.to, line.from));
    if (length < 1e-6) return;
    const along = (distance: number) => add(line.from, minus(line.to, line.from), distance / length);
    const head = Math.min(length, line.age * BALL.speed);
    const arrives = length / BALL.speed;
    const kept = keptShare(line.age - arrives, BALL.fade);
    if (kept <= 0) return;
    const tail = Math.max(0, head - BALL.streak);
    for (const [layer, start] of [
      [TRACE, 0],
      [GLOW, tail],
      [CORE, tail],
    ] as const)
      for (const [low, high] of piecesAlong(start, head, kept)) ribbon(out, eye, along(low), along(high), layer, ramp);
    if (line.age >= arrives) return;
    const place = along(head);
    const cell = Math.max(HEAD_CELL.metres, Math.hypot(...minus(place, eye)) * HEAD_CELL.least);
    layPicture(out, HEAD_GLINT, ramp, place, eye, { cell });
  }

  /** The muzzle's flash in its held frames, each size held to a share of the eye's view. */
  private flashMesh(out: number[], eye: Point, flash: Flash, ramp: Ramp): void {
    const frame = Math.floor(Math.max(0, flash.age) / FRAME_S + 1e-6);
    const distance = Math.hypot(...minus(flash.muzzle, eye));
    const held = (metres: number) => Math.min(metres, distance * MOST_VIEW);
    if (frame < 2) {
      const picture = FLASH_STARS[frame];
      const star = held(STAR_M) * (frame === 0 ? 1 : 0.7);
      if (picture) layPicture(out, picture, ramp, flash.muzzle, eye, { cell: star / picture.width });
      if (flash.muzzle[2] - flash.ground <= POOL.highest)
        POOL.light.forEach((light, step) => {
          const rgb = ramp[step + 1] ?? ramp[3] ?? [1, 1, 1];
          const [inner, outer] = [(POOL.radius * (2 - step)) / 3, (POOL.radius * (3 - step)) / 3];
          const centre: Point = [flash.muzzle[0], flash.muzzle[1], flash.ground];
          groundRing(out, centre, inner, outer, [rgb[0] * light, rgb[1] * light, rgb[2] * light, -1]);
        });
    }
    if (frame === 1) {
      const length = held(TONGUES_M);
      const middle = add(flash.muzzle, flash.way, length / 2);
      layPicture(out, TONGUE_SPRITE, ramp, middle, eye, { cell: length / TONGUES.along, up: flash.way });
    }
    if (frame === 2 || frame === 3) {
      const cell = held(STAR_M) / (2 * STAR_REACH + 1);
      for (let spark = 0; spark < SPARKS.count; spark++) {
        const off = (axis: number) => (hashOf(flash.seed, spark, axis) - 0.5) * 2 * SPARKS.spread;
        const way: Point = [flash.way[0] + off(0), flash.way[1] + off(1), flash.way[2] + off(2) + 0.1];
        const place = add(flash.muzzle, way, SPARKS.speed * Math.max(0, flash.age));
        layPicture(out, BITS[BODY] as Sprite, ramp, place, eye, { cell });
      }
    }
  }
}
