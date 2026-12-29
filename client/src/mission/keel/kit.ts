// The shapes that parts of the vessel are built of here, where its art has none: each is skinned with the ship's own
// tiles, at the size they were painted for, and lit face by face as the art's bake lights them, darker where another
// shape stands close.
import { VERTEX_BYTES } from './frame.ts';

export type Point = readonly [number, number, number];
/** A tile's name for every side of a shape, or for each: by its ring, then by its side. `null` leaves a side out. */
type Skin = string | ((ring: number, side: number) => string | null);
interface Making {
  readonly ends?: Skin;
  readonly open?: boolean;
  readonly closed?: boolean;
  readonly inside?: boolean;
  readonly solid?: boolean;
}
/** The lowest and the highest corner of something solid. */
export type Solid = readonly [Point, Point];
type Axis = 'x' | 'y' | 'z';
interface Slot {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly metres?: number;
}
export interface Sheet {
  readonly size: readonly number[];
  readonly tiles: Readonly<Record<string, Slot>>;
}

/** How bright a ship's bake leaves a face with nothing by it, of 255: one that looks down, aside and up; and its
 *  tint. */
export interface Bake {
  readonly down: number;
  readonly aside: number;
  readonly up: number;
  readonly tint: Point;
}
/** The hull's under its orbit's sun, and the hangar's under its lamps. */
export const SPACE: Bake = { down: 112, aside: 152, up: 232, tint: [0.95, 1, 1.045] };
export const HANGAR: Bake = { down: 44, aside: 84, up: 150, tint: [0.9, 1, 1.06] };

/** The colours of a ship's windows, cold ones the most. */
const WINDOWS = ['litCold', 'litCold', 'litWindow', 'litWarm'];
/** The largest piece a face is cut into, metres, so the shade close to another shape stays close to it. */
const CELL = 0.5;
/** How far out from a face another shape is felt for, metres, and how much of the light one there takes. */
const CLOSE = [
  [0.07, 0.2],
  [0.24, 0.2],
  [0.6, 0.18],
] as const;

const { ceil, cos, floor, hypot, max, min, round, sin } = Math;
const plus = (a: Point, b: Point, share = 1): Point => [a[0] + b[0] * share, a[1] + b[1] * share, a[2] + b[2] * share];
const less = (a: Point, b: Point): Point => plus(a, b, -1);
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Point): Point => plus([0, 0, 0], a, 1 / (hypot(...a) || 1));
const between = (a: Point, b: Point, share: number): Point => plus(a, less(b, a), share);
const middle = (points: readonly Point[]): Point =>
  points.reduce<Point>((sum, point) => plus(sum, point, 1 / points.length), [0, 0, 0]);

/** A rectangle with its corners cut by `cut`, across `axis` at `at`: its middle and its size are in the order of the
 *  other two axes. Its eight sides are a corner, the second axis' far side, a corner, the first's near side, a corner,
 *  the second's near side, a corner and the first's far side. */
export function ring(
  axis: Axis,
  at: number,
  [first, second]: readonly [number, number],
  [wide, high]: readonly [number, number],
  cut = 0,
): Point[] {
  const [w, h] = [wide / 2, high / 2];
  const flat = [
    ...[
      [w, h - cut],
      [w - cut, h],
      [cut - w, h],
      [-w, h - cut],
    ],
    ...[
      [-w, cut - h],
      [cut - w, -h],
      [w - cut, -h],
      [w, cut - h],
    ],
  ] as const;
  return flat.map(([a, b]) => {
    const [one, two] = [first + a, second + b];
    return axis === 'x' ? [at, one, two] : axis === 'y' ? [one, at, two] : [one, two, at];
  });
}

interface Corner {
  readonly at: Point;
  readonly out: Point;
  readonly shape: number;
  readonly u: number;
  readonly v: number;
  readonly lit: boolean;
}

export class Kit {
  private readonly corners: Corner[] = [];
  private readonly solids: { readonly solid: Solid; readonly shape: number }[] = [];
  private readonly sheet: Sheet;
  private readonly bake: Bake;
  private shape = 0;
  private side = 1;
  private cuts = 0;

  /** `ship` is what of the ship itself may stand close by. */
  constructor(sheet: Sheet, bake: Bake, ship: readonly Solid[] = []) {
    [this.sheet, this.bake] = [sheet, bake];
    for (const solid of ship) this.solids.push({ solid, shape: 0 });
  }

  /** What `draw` draws, on both sides of the ship. */
  both(draw: (side: 1 | -1) => void): void {
    for (const side of [1, -1] as const) {
      this.side = side;
      draw(side);
    }
    this.side = 1;
  }

  /** A skin stretched over `rings`, each of as many points, and over its two ends unless they are left `open`. `closed`
   *  joins the last to the first. `inside` lights it from within, as a bowl's is. */
  loft(
    rings: readonly (readonly Point[])[],
    skin: Skin,
    { ends = skin, open = false, closed = false, inside = false, solid = !closed && !inside }: Making = {},
  ): void {
    const placed = rings.map((points) => points.map(([x, y, z]): Point => [x, y, z * this.side]));
    this.shape += 1;
    if (solid) this.solids.push({ solid: around(placed.flat()), shape: this.shape });
    const named = (from: Skin, at: number, side: number) => (typeof from === 'string' ? from : from(at, side));
    for (let i = 0; i < placed.length - (closed ? 0 : 1); i++) {
      const [near, far] = [placed[i]!, placed[(i + 1) % placed.length]!];
      const heart = middle([...near, ...far]);
      for (let k = 0; k < near.length; k++) {
        const next = (k + 1) % near.length;
        const tile = named(skin, i, k);
        if (tile) this.patch([near[k]!, near[next]!, far[next]!, far[k]!], heart, inside, tile);
      }
    }
    if (open || closed) return;
    const heart = middle(placed.flat());
    for (const [end, points] of [placed[0]!, placed.at(-1)!].entries()) {
      const tile = named(ends, end ? placed.length - 2 : 0, -1);
      if (tile) this.cap(points, heart, tile);
    }
  }

  /** A box about `centre`, its edges eased by `cut`. */
  block([x, y, z]: Point, [w, h, d]: Point, skin: Skin, cut = min(0.035, w / 4, h / 4, d / 4)): void {
    const at = (rise: number, inset: number) => ring('y', y + rise, [x, z], [w - inset, d - inset], cut);
    this.loft([at(-h / 2, cut * 2), at(cut - h / 2, 0), at(h / 2 - cut, 0), at(h / 2, cut * 2)], skin);
  }

  /** What a lathe turns about the line from `from` along `way`: a ring for each `[along, radius]`. */
  turned(
    from: Point,
    way: Point,
    sections: readonly (readonly [number, number])[],
    skin: Skin,
    {
      sides = 12,
      ...rest
    }: { readonly sides?: number; readonly inside?: boolean; readonly open?: boolean; readonly solid?: boolean } = {},
  ): void {
    const [along, right, up] = axesOf(way);
    this.loft(
      sections.map(([far, radius]) =>
        Array.from({ length: sides }, (_none, k) => {
          const turn = ((k + 0.5) / sides) * 2 * Math.PI;
          return plus(plus(plus(from, along, far), right, radius * cos(turn)), up, radius * sin(turn));
        }),
      ),
      skin,
      rest,
    );
  }

  /** A square bar from one point to another. */
  beam(from: Point, to: Point, thick: number, skin: Skin, deep = thick): void {
    const [, right, up] = axesOf(less(to, from));
    const ends = [from, to].map((end) =>
      [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ].map(([a, b]) => plus(plus(end, right, (a! * thick) / 2), up, (b! * deep) / 2)),
    );
    this.loft(ends, skin);
  }

  /** A hoop about the ship's length, from one turn to another of a whole one: `section` is its cut, each corner by how
   *  far aft of `centre` and how far beyond `radius` it is. */
  hoop(
    centre: Point,
    radius: number,
    section: readonly (readonly [number, number])[],
    skin: Skin,
    { from = 0, to = 1, parts = 24 } = {},
  ): void {
    const closed = to - from >= 1;
    this.loft(
      Array.from({ length: closed ? parts : parts + 1 }, (_none, k) => {
        const turn = (from + ((to - from) * k) / parts) * 2 * Math.PI;
        return section.map(([aft, out]): Point => [
          centre[0] + aft,
          centre[1] + (radius + out) * cos(turn),
          centre[2] + (radius + out) * sin(turn),
        ]);
      }),
      skin,
      { closed, solid: false },
    );
  }

  /** One whole tile on a flat surface. A stencil or a luminous tick on a
   *  gauge needs two triangles, and keeps its edges at the tile boundary. */
  inlay(centre: Point, right: Point, down: Point, tile: string): void {
    const { x, y, w, h } = this.slot(tile);
    const out = this.mirrored(unit(cross(down, right)));
    const lit = tile.startsWith('lit');
    const shape = ++this.shape;
    const corner = (u: number, v: number): Corner => ({
      at: this.mirrored(plus(plus(centre, right, u - 0.5), down, v - 0.5)),
      out,
      shape,
      lit,
      u: x + w * u,
      v: y + h * v,
    });
    const a = corner(0, 0),
      b = corner(1, 0),
      c = corner(1, 1),
      d = corner(0, 1);
    this.corners.push(a, b, c, a, c, d);
  }

  /** A lamp: a small box of the light `tile`. */
  lamp(centre: Point, size: Point, tile: string): void {
    this.block(centre, size, tile, 0);
  }

  /** A row of `count` windows on dark glass from `from` to `to`, `high` high, on a face that looks `out`. Some are
   *  dark. */
  windows(from: Point, to: Point, high: number, count: number, out: Point, lights = WINDOWS): void {
    const [along, away] = [less(to, from), unit(out)];
    const up = unit(cross(away, along)[1] < 0 ? cross(along, away) : cross(away, along));
    const sheet = (a: number, b: number, tall: number, off: number, tile: string) => {
      const corner = (share: number, rise: number) =>
        this.mirrored(plus(plus(plus(from, along, share), up, rise), away, off));
      this.shape += 1;
      const corners = [corner(a, -tall), corner(b, -tall), corner(b, tall), corner(a, tall)] as const;
      this.patch(corners, plus(middle(corners), this.mirrored(away), -1), false, tile);
    };
    sheet(0, 1, high / 2, 0.012, 'darkGlass');
    for (let i = 0; i < count; i++) {
      const light = lights[floor(this.chance() * (lights.length + 1))];
      if (light) sheet((i + 0.2) / count, (i + 0.8) / count, high * 0.28, 0.02, light);
    }
  }

  /** Every shape so far, in the ship's own vertices. */
  finish(): ArrayBuffer {
    const buffer = new ArrayBuffer(this.corners.length * VERTEX_BYTES);
    const [places, sheet, lights] = [new Float32Array(buffer), new Uint16Array(buffer), new Uint8Array(buffer)];
    const [width = 1, height = 1] = this.sheet.size;
    const { down, aside, up, tint } = this.bake;
    let [near, last]: [readonly Solid[], number] = [[], 0];
    for (let index = 0; index < this.corners.length; index++) {
      const { at, out, shape, u, v, lit } = this.corners[index]!;
      if (shape !== last) [near, last] = [this.near(index), shape];
      const byte = index * VERTEX_BYTES;
      for (let axis = 0; axis < 3; axis++) places[byte / 4 + axis] = at[axis]!;
      sheet[byte / 2 + 6] = round((u / width) * 65535);
      sheet[byte / 2 + 7] = round((v / height) * 65535);
      const level = (aside + (out[1] > 0 ? up - aside : aside - down) * out[1]) * (lit ? 1 : open(at, out, near));
      for (let ink = 0; ink < 3; ink++) lights[byte + 16 + ink] = lit ? 255 : min(255, level * tint[ink]!);
      lights[byte + 19] = lit ? 255 : 0;
    }
    return buffer;
  }

  /** The other solids close enough to shade the shape whose first corner is at `from`. */
  private near(from: number): Solid[] {
    const { shape } = this.corners[from]!;
    let to = from;
    while (this.corners[to]?.shape === shape) to += 1;
    const [low, high] = around(this.corners.slice(from, to).map(({ at }) => at));
    const reach = CLOSE.at(-1)![0];
    return this.solids.flatMap(({ solid, shape: other }) =>
      other !== shape &&
      low.every((least, axis) => solid[1][axis]! > least - reach && solid[0][axis]! < high[axis]! + reach)
        ? [solid]
        : [],
    );
  }

  private mirrored([x, y, z]: Point): Point {
    return [x, y, z * this.side];
  }

  /** A number from 0 to 1, the same in the same place each time the ship is built. */
  private chance(): number {
    this.cuts += 1;
    const wild = sin(this.cuts * 12.9898) * 43758.5453;
    return wild - floor(wild);
  }

  private slot(tile: string): Slot & { readonly metres: number } {
    const slot = this.sheet.tiles[tile];
    if (!slot) throw new Error(`The vessel's sheet has no tile named ${tile}`);
    return { metres: 1, ...slot };
  }

  /** A four-sided face that looks away from `heart`, cut into pieces no larger than its tile. */
  private patch(corners: readonly Point[], heart: Point, inside: boolean, tile: string): void {
    const [a, b, c, d] = corners as [Point, Point, Point, Point];
    const [wide, high] = [
      max(hypot(...less(b, a)), hypot(...less(c, d))),
      max(hypot(...less(d, a)), hypot(...less(c, b))),
    ];
    if (wide < 1e-4 || high < 1e-4) return;
    let out = unit(cross(less(c, a), less(d, b)));
    if (dot(out, less(middle(corners), heart)) < 0 !== inside) out = plus([0, 0, 0], out, -1);
    const { x, y, w, h, metres } = this.slot(tile);
    const lit = tile.startsWith('lit');
    // The two percent tolerance is for the last repeat. It must never
    // remove the only face of a thin strip, bezel or light.
    const [across, down] = [max(1, ceil(wide / metres - 0.02)), max(1, ceil(high / metres - 0.02))];
    const [spanU, spanV] = [min(1, wide / across / metres), min(1, high / down / metres)];
    const [offU, offV] = [this.chance() * (1 - spanU), this.chance() * (1 - spanV)];
    const [cellsU, cellsV] = [ceil(wide / across / CELL), ceil(high / down / CELL)];
    const at = (u: number, v: number) => between(between(a, b, u), between(d, c, u), v);
    for (let i = 0; i < across * cellsU; i++)
      for (let k = 0; k < down * cellsV; k++) {
        const corner = (du: number, dv: number): Corner => ({
          at: at((i + du) / (across * cellsU), (k + dv) / (down * cellsV)),
          ...{ out, shape: this.shape, lit },
          u: x + w * (offU + (((i % cellsU) + du) / cellsU) * spanU),
          v: y + h * (offV + (((k % cellsV) + dv) / cellsV) * spanV),
        });
        const [one, two, three, four] = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
        this.corners.push(one, two, three, one, three, four);
      }
  }

  /** The flat end of a shape about `heart`. */
  private cap(points: readonly Point[], heart: Point, tile: string): void {
    const centre = middle(points);
    let out = unit(cross(less(points[0]!, centre), less(points[floor(points.length / 3)]!, centre)));
    if (dot(out, less(centre, heart)) < 0) out = plus([0, 0, 0], out, -1);
    const [, right, up] = axesOf(out);
    const { x, y, w, h, metres } = this.slot(tile);
    const flat = points.map((point): readonly [number, number] => {
      const off = less(point, centre);
      return [dot(off, right), dot(off, up)];
    });
    const reach = max(metres / 2, ...flat.flat().map(Math.abs));
    const lit = tile.startsWith('lit');
    const corner = (at: Point, [a, b]: readonly [number, number]): Corner => ({
      ...{ at, out, shape: this.shape, lit },
      u: x + (w / 2) * (1 + a / reach),
      v: y + (h / 2) * (1 - b / reach),
    });
    for (let k = 0; k < points.length; k++) {
      const next = (k + 1) % points.length;
      if (hypot(...less(points[k]!, points[next]!)) < 1e-4) continue;
      this.corners.push(...[corner(centre, [0, 0]), corner(points[k]!, flat[k]!), corner(points[next]!, flat[next]!)]);
    }
  }
}

/** The lowest and the highest corner of `points`. */
function around(points: readonly Point[]): Solid {
  const edge = (pick: typeof min, axis: 0 | 1 | 2) => pick(...points.map((point) => point[axis]));
  return [
    [edge(min, 0), edge(min, 1), edge(min, 2)],
    [edge(max, 0), edge(max, 1), edge(max, 2)],
  ];
}

/** How much of the light reaches `at`, on a face that looks `out`, past the solids `near` it. What already holds `at`
 *  in it, as a room does, takes none. */
function open(at: Point, out: Point, near: readonly Solid[]): number {
  let light = 1;
  for (const [far, share] of CLOSE) {
    const there = plus(at, out, far);
    if (near.some((solid) => holds(solid, there) && !holds(solid, at))) light -= share;
  }
  return light;
}

/** Read by index, as this runs a million times while the ship is built, and unpacking the corners takes three times as
 *  long. */
function holds(solid: Solid, at: Point): boolean {
  const low = solid[0];
  const high = solid[1];
  return at[0] > low[0] && at[0] < high[0] && at[1] > low[1] && at[1] < high[1] && at[2] > low[2] && at[2] < high[2];
}

/** `way` as a unit, and two more square to it and to each other, the last the more upright. */
function axesOf(way: Point): readonly [Point, Point, Point] {
  const along = unit(way);
  const right = unit(Math.abs(along[1]) > 0.95 ? cross(along, [1, 0, 0]) : cross(along, [0, 1, 0]));
  return [along, right, cross(right, along)];
}
