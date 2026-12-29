// A road lies on the ground the rules keep, a little over its hollows (`roadBed.ts`). Read the two triangles of each
// painted panel, including its shoulders and junctions. Interpolating a centreline puts the tread through the bank on
// bends.
import type { Point } from '../render/g.ts';

interface Face {
  a: Point;
  dx: number;
  dz: number;
  ex: number;
  ez: number;
  rise: number;
  lift: number;
}

const cell = (n: number) => Math.floor(n / 16);
const key = (i: number, j: number) => i + j * 65536;

export class RoadSkin {
  private readonly bins = new Map<number, Face[]>();
  private triangle(a: Point, b: Point, c: Point) {
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      ex = c[0] - a[0],
      ez = c[2] - a[2];
    const area = dx * ez - ex * dz;
    if (Math.abs(area) < 0.000001) return;
    const face = {
      a,
      dx: ez / area,
      dz: -ex / area,
      ex: -dz / area,
      ez: dx / area,
      rise: b[1] - a[1],
      lift: c[1] - a[1],
    };
    const east = cell(Math.max(a[0], b[0], c[0])),
      south = cell(Math.max(a[2], b[2], c[2]));
    for (let j = cell(Math.min(a[2], b[2], c[2])); j <= south; j++)
      for (let i = cell(Math.min(a[0], b[0], c[0])); i <= east; i++) {
        const id = key(i, j);
        const bin = this.bins.get(id);
        if (bin) bin.push(face);
        else this.bins.set(id, [face]);
      }
  }
  clear() {
    this.bins.clear();
  }
  record = (a: Point, b: Point, c: Point, d: Point) => {
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  };
  height(x: number, z: number, ground: number, ceiling = Infinity) {
    const bin = this.bins.get(key(cell(x), cell(z)));
    if (bin)
      for (const f of bin) {
        const u = x - f.a[0],
          v = z - f.a[2];
        const s = u * f.dx + v * f.dz,
          t = u * f.ex + v * f.ez;
        if (s < -1e-6 || t < -1e-6 || s + t > 1.000001) continue;
        const y = f.a[1] + f.rise * s + f.lift * t;
        if (y > ground && y < ceiling) ground = y;
      }
    return ground;
  }
}
