// Small additions to the Lattice's native 208 × 172 cels, in their own pixel coordinates. Flat
// cleavages and upper-left light follow the steel, ruby and bone in the Bulwark v3.3 rasterizer.
export type XY = readonly [number, number];
type Ramp = readonly number[];
const { abs, ceil, floor, hypot, max, min, round, sqrt } = Math;

const rgba = (s: string) => (0xff000000 | parseInt(s.slice(4) + s.slice(2, 4) + s.slice(0, 2), 16)) >>> 0;
const ramp = (s: string) => s.split(' ').map(rgba);
export const iron = ramp('0b0a12 141421 212432 313746 465262 66747e 919c9d c4c2ac f1d5b3');
export const basalt = ramp('100d17 1d1822 302932 48404a 615455 836e5d aa9478 d0b993 fde5b3');
export const bone = ramp('1a1019 382229 563234 814b40 ae7353 cd9c6c debc89 f2d8a8 fff4d2');
export const scar = ramp('100a13 251020 440f1d 681627 93222c b33634 d2533d fa7861 ffa778');
export const red = ramp('1e0d1c 391626 621526 842131 b12434 dc3341 ff5b4c ff8c6d ffc5a3');
export const horn = ramp('0b0b15 191826 2b2632 453641 61505b 8f7576 b7a092 dbbe99 ffe5ba');
export const marrow = ramp('170918 2e111d 5a1d28 7a3235 9f5151 c06f55 de9d74 f1c495 ffd8a8');
export const bile = ramp('10161e 1b242b 293a3c 4a5751 677968 8f9f78 b5c795 daebac fffbd5');
export const frost = ramp('090f18 111f2c 143349 1a495e 1d7180 349c9d 65cfc6 a4eedc f0fff3');
export const royal = ramp('0d0918 1e142f 37234c 533365 7a4787 a161af c787d2 efa7ed ffddff');
export const gold = ramp('140e1e 2a1a28 513233 774139 995a3e c18446 d19e5d ecc681 fce8b1');
export const flare = ramp('330f18 6a1426 b6252e da3a26 fc6a32 ffad51 fed683 ffeaca fffbe5');

export const shade = (pal: Ramp, f: number) => pal[max(0, min(8, round(f)))]!;
export const mix = (a: XY, b: XY, t: number): XY => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export class Ink {
  readonly w: number;
  readonly h: number;
  readonly cells: Uint32Array;
  // A short-lived stencil keeps the simulation's complete hit discs and their scars intact.
  readonly reserved: Uint8Array;

  constructor(cells: Uint32Array, w: number, h: number, sites: readonly XY[]) {
    this.w = w;
    this.h = h;
    this.cells = cells;
    const protect = (this.reserved = new Uint8Array(w * h));
    const radius = 13.6;
    for (const [x, y] of sites) {
      for (let j = -13; j <= 13; j++) {
        const r = floor(sqrt(radius * radius - j * j));
        const start = (y + j) * w + x;
        protect.fill(1, start - r, start + r + 1);
      }
    }
  }

  dot(x: number, y: number, c: number) {
    const i = round(x),
      j = round(y),
      k = j * this.w + i;
    if (i > 0 && i < this.w - 1 && j > 0 && j < this.h - 5 && !this.reserved[k]) this.cells[k] = c;
  }

  line([x, y]: XY, [a, b]: XY, c: number) {
    const dx = a - x,
      dy = b - y,
      count = max(1, ceil(max(abs(dx), abs(dy))));
    for (let j = 0; j <= count; j++) this.dot(x + (dx * j) / count, y + (dy * j) / count, c);
  }

  triangle([x, y]: XY, [a, b]: XY, [u, v]: XY, c: number) {
    const dx = a - x,
      dy = b - y,
      ex = u - x,
      ey = v - y,
      det = dx * ey - dy * ex;
    if (abs(det) < 0.001) return;
    const x0 = ceil(min(x, a, u)),
      x1 = max(x, a, u),
      y0 = ceil(min(y, b, v)),
      y1 = max(y, b, v);
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const along = ((i - x) * ey - (j - y) * ex) / det,
          across = ((j - y) * dx - (i - x) * dy) / det;
        if (along >= -0.0001 && across >= -0.0001 && along + across <= 1.0001) this.dot(i, j, c);
      }
  }

  // A bevel sits on a dark socket. Use two different slopes so the crystals read even at distance.
  shard(a: XY, b: XY, r: number, p: Ramp, light = 0, skew = 1) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      length = hypot(dx, dy);
    if (length < 1) return;
    const axis = (t: number, u: number): XY => [
      a[0] + dx * t - (u * r * dy) / length,
      a[1] + dy * t + (u * r * dx) / length,
    ];
    const l = axis(0.27, -0.94),
      rgt = axis(0.22, 1),
      m = axis(0.52, 0.17 * skew);
    const far = axis(0.72, -0.55),
      edge = axis(0.61, 0.67);
    const side = dy * 0.8 < dx * 0.5 ? -1 : 1;
    const left = 3.6 + side * 1.6 + light,
      right = 3.7 - side * 1.5 + light;
    this.triangle(a, l, m, shade(p, left - 1.7));
    this.triangle(a, m, rgt, shade(p, right - 1.2));
    this.triangle(l, far, m, shade(p, left));
    this.triangle(rgt, m, edge, shade(p, right));
    this.triangle(m, far, b, shade(p, left + 0.8));
    this.triangle(m, b, edge, shade(p, right + 0.54));
    this.line(a, l, shade(p, 1.4 + light));
    this.line(l, far, shade(p, left + 0.5));
    this.line(rgt, edge, shade(p, right + 0.7));
    this.line(side > 0 ? far : edge, b, shade(p, 6.6 + light));
    this.line(mix(m, b, 0.33), b, shade(p, 5.5 + light));
    if (r > 4) {
      const chip = mix(far, l, 0.46);
      this.line(chip, mix(chip, m, 0.49), shade(p, left - 1.6));
      this.line(mix(l, m, 0.34), m, shade(p, left + 0.6));
      this.line(mix(rgt, m, 0.26), mix(rgt, m, 0.71), shade(p, right - 1));
    }
  }

  oval([x, y]: XY, w: number, h: number, p: Ramp, light = 0) {
    for (let j = ceil(y - h); j <= y + h; j++)
      for (let i = ceil(x - w); i <= x + w; i++) {
        const u = (i - x) / w,
          v = (j - y) / h,
          z = 1 - u * u - v * v;
        if (z >= 0)
          this.dot(
            i,
            j,
            shade(p, 0.79 + light + 4.05 * (-0.42 * u - 0.74 * v + 0.49 * sqrt(z)) - (z < 0.09 ? 0.55 : 0)),
          );
      }
  }

  // Tapered sections. The lit ridge stays on the same side through either direction of a bend.
  limb(a: XY, b: XY, root: number, tip: number, p: Ramp, light = 0) {
    const [x, y] = a,
      [u, v] = b;
    const dx = u - x,
      dy = v - y,
      length = dx * dx + dy * dy,
      r = max(root, tip);
    const x0 = ceil(min(x, u) - r),
      x1 = max(x, u) + r,
      y0 = ceil(min(y, v) - r),
      y1 = max(y, v) + r;
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const t = length > 0.01 ? min(1, max(0, ((i - x) * dx + (j - y) * dy) / length)) : 0;
        const width = max(0.64, root + (tip - root) * t),
          nx = (i - x - dx * t) / width,
          ny = (j - y - dy * t) / width;
        const z = 1 - nx * nx - ny * ny;
        if (z < 0) continue;
        const facing = -0.42 * nx - 0.77 * ny + 0.54 * sqrt(z);
        this.dot(i, j, shade(p, 0.8 + light + facing * 3.6 + (facing > 0.965 ? 0.75 : 0) - (z < 0.11 ? 0.5 : 0)));
      }
    if (min(root, tip) < 0.76) this.line(a, b, shade(p, light + 2.65));
  }

  chain(path: readonly XY[], radii: readonly number[], p: Ramp, light = 0) {
    for (let i = 1; i < path.length; i++) this.limb(path[i - 1]!, path[i]!, radii[i - 1]!, radii[i]!, p, light);
  }
}
