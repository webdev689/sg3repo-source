// Opening kit v8, src/fleet.hpp. The film uses +Z forward, +X starboard. Fleet scenes
// use +X forward. Keep the original coordinates until the entire ship has been fitted.
export type Point = [number, number, number];
type Slice = [z: number, rx: number, ry: number, rise?: number, sweep?: number];
export type Detail = 'portrait' | 'formation' | 'sky';

export interface HullFace {
  readonly a: Point;
  readonly b: Point;
  readonly c: Point;
  readonly color: string;
  readonly lit?: boolean;
  readonly enamel?: number;
  readonly drive?: boolean;
  readonly drum?: number;
}

export interface CapitalHull {
  readonly faces: readonly HullFace[];
  readonly engines: readonly { at: Point; radius: number; color: string }[];
}

const finishes = {
  void: 0x070a12,
  black: 0x121822,
  iron: 0x2d3849,
  slate: 0x4f5e71,
  titan: 0x808f9b,
  silver: 0xb1bec7,
  bone: 0xdbcaa7,
  brass: 0xd59e44,
  glass: 0x0e2940,
  amber: 0xffcb70,
  lamp: 0xfdf6d6,
  teal: 0x7be5ed,
  red: 0xff4e31,
  jet0: 0x173f6f,
  jet1: 0x309de6,
  jet2: 0x80e9ff,
  jet3: 0xf9fff9,
  paint: 0,
  enamel: 0,
};
type Metal = keyof typeof finishes;
const marks = [0xb52d27, 0x3863b0, 0x278f53, 0x8466ae];
const glow = new Set<Metal>(['amber', 'lamp', 'teal', 'red', 'jet0', 'jet1', 'jet2', 'jet3']);
const hex = (color: number) => '#' + color.toString(16).padStart(6, '0');
const dim = (color: number, k: number) => {
  const channel = (offset: number) => Math.min(255, Math.round(((color >> offset) & 255) * k));
  return channel(16) * 65536 + channel(8) * 256 + channel(0);
};
const add = ([x, y, z]: Point, [rhsX, rhsY, w]: Point): Point => [x + rhsX, y + rhsY, z + w];
const sub = ([x, y, z]: Point, [rhsX, rhsY, w]: Point): Point => [x - rhsX, y - rhsY, z - w];
const cross = ([x, y, z]: Point, [rhsX, rhsY, w]: Point): Point => [
  y * w - z * rhsY,
  z * rhsX - x * w,
  x * rhsY - y * rhsX,
];
const mul = ([x, y, z]: Point, k: number): Point => [x * k, y * k, z * k];
const dot = ([x, y, z]: Point, [rhsX, rhsY, w]: Point) => x * rhsX + y * rhsY + z * w;

// fleet.hpp surface limits in original film units. Fine plates drop away at a distance.
// Measuring each reduced mesh separately would shift every drive when the detail changes.
const sections = [
  [-50.06, 51.35],
  [-50.06, 50.585],
  [-49.56, 51.09],
  [-50.06, 50.355],
] as const;

export class CapitalKit {
  private readonly limits: readonly [number, number];
  readonly detail: Detail;
  private readonly palette = { ...finishes };
  private readonly faces: HullFace[] = [];
  private readonly engines: { at: Point; radius: number; color: string }[] = [];
  private readonly fittings: HullFace[] = [];
  drum = 0;

  constructor(faction: number, detail: Detail) {
    this.detail = detail;
    this.limits = sections[faction]!;
    const paint = marks[faction]!;
    Object.assign(this.palette, { paint, enamel: dim(paint, 0.58) });
    if (faction === 2) Object.assign(this.palette, { jet0: 0x14414d, jet1: 0x4bbfbf, jet2: 0x9bf6dd });
    if (faction === 3) Object.assign(this.palette, { jet0: 0x322766, jet1: 0x6d80eb, jet2: 0xb8daff });
  }

  private tri(a: Point, b: Point, third: Point, metal: Metal, facing: Point, trim = false) {
    let n = cross(sub(b, a), sub(third, a));
    const length = Math.hypot(...n);
    if (length < 1e-7) return;
    if (dot(n, facing) < 0) {
      [b, third] = [third, b];
      n = mul(n, -1);
    }
    const lit = glow.has(metal);
    const level = lit ? 1 : 0.78 + 0.38 * Math.max(-0.75, dot(n, [0.46, 0.82, 0.33]) / length);
    const color = hex(dim(this.palette[metal], level));
    const drive = metal.startsWith('jet');
    (trim ? this.fittings : this.faces).push({
      a,
      b,
      c: third,
      color,
      lit,
      drive,
      drum: this.drum,
      ...((metal === 'paint' || metal === 'enamel') && { enamel: level * (metal === 'paint' ? 1 : 0.58) }),
    });
  }

  private quad(a: Point, b: Point, third: Point, fourth: Point, metal: Metal, side: Point, trim = false) {
    this.tri(a, b, third, metal, side, trim);
    this.tri(a, third, fourth, metal, side, trim);
  }

  // Swept octagonal stations in the close view, a four-corner section in the distance.
  hull(x: number, y: number, metal: Metal, spans: Slice[], cham = 0.3) {
    const far = this.detail === 'sky';
    if (far && Math.max(...spans.map(([, a, b]) => a * b)) < 5.7) return;
    if (this.detail === 'formation' && Math.max(...spans.map(([, a, b]) => a * b)) < 1.4) return;
    let last: Point[] = [];
    const end = spans[spans.length - 1]!;
    for (const slice of spans) {
      const [z, w, h, rise = 0, sweep = 0] = slice;
      const cut = Math.min(w, h) * cham;
      const centre: Point = [x + sweep, y + rise, z];
      const shape: Point[] = far
        ? [
            [w, h, 0],
            [-w, h, 0],
            [-w, -h, 0],
            [w, -h, 0],
          ]
        : [
            [w, h - cut, 0],
            [w - cut, h, 0],
            [cut - w, h, 0],
            [-w, h - cut, 0],
            [-w, cut - h, 0],
            [cut - w, -h, 0],
            [w - cut, -h, 0],
            [w, cut - h, 0],
          ];
      const ring = shape.map((offset) => add(centre, offset));
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length;
        if (!last.length) this.tri(centre, ring[i]!, ring[j]!, metal, [0, 0, -1]);
        else this.quad(last[i]!, ring[i]!, ring[j]!, last[j]!, metal, add(shape[i]!, shape[j]!));
      }
      last = ring;
      if (slice === end)
        for (let i = 0; i < ring.length; i++)
          this.tri(centre, ring[i]!, ring[(i + 1) % ring.length]!, metal, [0, 0, 1]);
    }
  }

  box(x: number, y: number, z: number, w: number, h: number, length: number, metal: Metal) {
    const area = Math.max(w * h, w * length, h * length);
    if (this.detail === 'sky' && area < 31) return;
    if (this.detail === 'formation' && area < 6 && !glow.has(metal)) return;
    const i = w / 2,
      j = h / 2,
      k = length / 2;
    const a: Point = [x - i, y - j, z - k],
      b: Point = [x + i, y - j, z - k],
      third: Point = [x + i, y + j, z - k],
      fourth: Point = [x - i, y + j, z - k];
    const delta: Point = [0, 0, length],
      backA = add(a, delta),
      backB = add(b, delta),
      backC = add(third, delta),
      backD = add(fourth, delta);
    this.quad(a, b, third, fourth, metal, [0, 0, -1]);
    this.quad(backA, backB, backC, backD, metal, [0, 0, 1]);
    this.quad(a, fourth, backD, backA, metal, [-1, 0, 0]);
    this.quad(b, third, backC, backB, metal, [1, 0, 0]);
    this.quad(fourth, third, backC, backD, metal, [0, 1, 0]);
    this.quad(a, b, backB, backA, metal, [0, -1, 0]);
  }

  // Preserve the cut-through centres of the ark's paired habitats at every range.
  ring(
    x: number,
    y: number,
    z: number,
    outer: number,
    inner: number,
    depth: number,
    metal: Metal,
    count = 12,
    drive = false,
  ) {
    const far = this.detail === 'sky';
    if (!drive && far && (outer < 4 || depth < 1.5 || (outer > 12 && metal === 'iron'))) return;
    if (!drive && this.detail === 'formation' && depth < 0.7) return;
    const n = this.detail === 'portrait' ? count : Math.min(count, outer > 12 ? (far ? 12 : 18) : far ? 5 : 8);
    const axis = (i: number): Point => [
      Math.cos(((i + 0.5) * 2 * Math.PI) / n),
      Math.sin(((i + 0.5) * 2 * Math.PI) / n),
      0,
    ];
    const centre: Point = [x, y, z - depth / 2],
      shift: Point = [0, 0, depth];
    for (let i = 0; i < n; i++) {
      const start = axis(i),
        end = axis(i + 1);
      const outerA = add(centre, mul(start, outer)),
        outerB = add(centre, mul(end, outer)),
        innerB = add(centre, mul(end, inner)),
        innerA = add(centre, mul(start, inner));
      this.quad(outerA, outerB, innerB, innerA, metal, [0, 0, -1]);
      this.quad(add(outerA, shift), add(outerB, shift), add(innerB, shift), add(innerA, shift), metal, [0, 0, 1]);
      this.quad(outerA, outerB, add(outerB, shift), add(outerA, shift), metal, add(start, end));
      if (inner > 0) this.quad(innerA, innerB, add(innerB, shift), add(innerA, shift), metal, mul(add(start, end), -1));
    }
  }

  spoke(cosine: number, sine: number, z: number, radius: number) {
    const rib = (distance: number, w: number): Point[] =>
      [
        [w, 2.21],
        [-w, 2.21],
        [-w, -2.21],
        [w, -2.21],
      ].map(([side, h]) => [cosine * distance + sine * side!, sine * distance - cosine * side!, z + h!]);
    const inner = rib(2, 1.8),
      outer = rib(radius - 4, 0.73);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(
        outer[i]!,
        outer[j]!,
        inner[j]!,
        inner[i]!,
        i % 2 ? 'iron' : 'slate',
        sub(add(outer[i]!, outer[j]!), mul([cosine * (radius - 4), sine * (radius - 4), z], 2)),
      );
    }
  }

  rod(a: Point, b: Point, metal: Metal, minimum = 45) {
    if (this.detail !== 'portrait' && (this.detail === 'sky' || minimum > 50)) return;
    const dir = sub(b, a);
    const axis = cross(dir, Math.abs(dir[1]) > Math.abs(dir[0]) ? [1, 0, 0] : [0, 1, 0]);
    for (const n of [axis, cross(dir, axis)]) {
      const delta = mul(n, 0.119 / Math.max(0.001, Math.hypot(...n)));
      this.quad(add(a, delta), add(b, delta), sub(b, delta), sub(a, delta), metal, cross(dir, n), true);
    }
  }

  light(point: Point, metal: Metal = 'lamp', radius = 0.7, blink = false) {
    if (this.detail === 'sky' || (this.detail === 'formation' && !blink)) return;
    const half = radius * 0.49;
    for (const [x, y] of [
      [
        [half, 0, 0],
        [0, half, 0],
      ],
      [
        [0, 0, half],
        [0, half, 0],
      ],
    ] as [Point, Point][]) {
      this.quad(add(point, x), add(point, y), sub(point, x), sub(point, y), metal, cross(x, y), true);
    }
  }

  engine(x: number, y: number, z: number, radius: number, band: Metal = 'paint') {
    this.engines.push({ at: [x, y, z - 0.11], radius, color: hex(this.palette.jet2) });
    if (this.detail !== 'portrait') {
      this.ring(x, y, z + radius, radius, 0, radius * 2, 'iron', 8, true);
      if (this.detail === 'formation')
        this.ring(x, y, z + radius * 1.79, radius * 1.12, 0, radius * 0.44, band, 8, true);
      this.ring(x, y, z - 0.04, radius * 0.71, 0, 0.04, 'jet2', 8, true);
      return;
    }
    this.ring(x, y, z + radius * 1.54, radius * 1.08, 0, radius * 1.12, 'iron');
    this.ring(x, y, z + radius * 1.79, radius * 1.12, 0, radius * 0.44, band);
    this.ring(x, y, z + radius * 0.7, radius * 0.88, 0, radius * 0.77, 'black');
    this.ring(x, y, z + radius * 0.48, radius * 0.96, 0, radius * 0.17, 'slate');
    this.ring(x, y, z + radius * 0.24, radius * 0.97, radius * 0.78, radius * 0.48, 'titan');
    this.ring(x, y, z + radius * 0.16, radius * 0.825, radius * 0.68, radius * 0.32, 'void');
    this.ring(x, y, z + 0.08, radius * 0.71, 0, 0.05, 'jet0');
    this.ring(x, y, z + 0.04, radius * 0.58, 0, 0.05, 'jet1');
    this.ring(x, y, z, radius * 0.39, 0, 0.04, 'jet2');
    this.ring(x, y, z - 0.04, radius * 0.25, 0, 0.04, 'jet3');
  }

  mast(x: number, y: number, z: number, h: number, signal = true) {
    this.box(x, y + h * 0.12, z, 0.76, h * 0.24, 0.85, 'iron');
    this.rod([x, y, z], [x, y + h, z], 'titan', 35);
    if (signal) {
      this.rod([x - 1.6, y + h * 0.72, z], [x + 1.6, y + h * 0.72, z], 'slate', 90);
      this.light([x, y + h, z], 'red', 0.55, true);
    }
  }
  row(x: number, y: number, z: number, n: number, step: number, metal: Metal = 'amber') {
    for (let i = 0; i < n; i++) if (i % 7 !== 3) this.light([x, y, z + i * step], metal, 0.45);
  }
  bridge(y: number, z: number, w: number, h: number) {
    this.hull(0, y, 'slate', [
      [z - 5, w * 0.82, h * 0.45, h * 0.31],
      [z - 2, w, h * 0.56, h * 0.42],
      [z + 3, w * 0.76, h * 0.51, h * 0.37],
      [z + 6, w * 0.66, h * 0.26, h * 0.14],
    ]);
    this.hull(0, y + h, 'iron', [
      [z - 5, w * 0.89, 0.76],
      [z + 3, w * 1.27, 0.83],
      [z + 6, w * 0.84, 0.66],
    ]);
    this.hull(0, y + h + 1.18, 'glass', [
      [z - 4, w * 0.89, 0.7],
      [z + 3, w * 1.16, 0.7],
      [z + 5.7, w * 0.8, 0.6],
    ]);
    this.hull(0, y + h + 2.1, 'silver', [
      [z - 4, w * 0.88, 0.49],
      [z + 3, w * 1.16, 0.48],
      [z + 5.7, w * 0.81, 0.32],
    ]);
    this.box(0, y + h + 2.7, z, w, 0.9, 3, 'titan');
    for (let i = -2; i <= 2; i++) this.light([w * 0.29 * i, y + h + 1.21, z + 5.84], 'amber', 0.48);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++)
        this.light([side * w * (0.976 + 0.069 * i), y + h + 1.15, z - 2 + 1.82 * i], 'amber', 0.49);
      this.mast(side * w * 0.52, y + h + 0.5, z - 2, side < 0 ? 6 : 4, side < 0);
    }
    this.mast(0, y + h + 2.7, z + 0.5, 6.8);
  }
  mount(x: number, y: number, z: number, length: number) {
    this.box(x, y + 0.5, z, 4, 1.65, 5, 'black');
    this.hull(x, y + 1.5, 'titan', [
      [z - 2.6, 1.92, 1.1],
      [z + 0.9, 1.82, 1.1],
      [z + 2.6, 1.2, 0.56],
    ]);
    for (const offset of [-0.69, 0.69])
      this.rod([x + offset, y + 1.68, z + 0.5], [x + offset, y + 2, z + length], 'slate', 85);
  }

  finish(): CapitalHull {
    const faces = this.faces.concat(this.fittings);
    const [low, high] = this.limits;
    const scale = 32 / (high - low),
      mid = (high + low) / 2;
    // Adjacent plates share corners. Preserve those references when turning the film
    // model into world coordinates, especially on the two moving habitat drums.
    const placed = new Map<Point, Point>();
    const place = (point: Point): Point => {
      const existing = placed.get(point);
      if (existing) return existing;
      const [x, y, z] = point;
      const result: Point = [(z - mid) * scale, y * scale, -x * scale];
      placed.set(point, result);
      return result;
    };
    return {
      faces: faces.map(({ a, b, c: third, ...rest }) => ({ a: place(a), b: place(b), c: place(third), ...rest })),
      engines: this.engines.map((drive) => ({ at: place(drive.at), color: drive.color, radius: scale * drive.radius })),
    };
  }
}
