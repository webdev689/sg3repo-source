// What the testspace draws without a picture, gathered each frame as pixels on its view: the stars and the dust as
// points and lines, the bolts and the trails as lines, the beam and the readout's bars as triangles. Each vertex is
// its pixel, its depth (a share of the farthest the view draws, 0 nearest) and a palette colour.
import type { Rgb } from '../forge/palette.ts';

/** Numbers a vertex: x, y, depth, red, green, blue (0 to 1). */
export const VERTEX_FLOATS = 6;
/** The farthest the view draws, metres: past it, a thing is drawn at it. */
export const FARTHEST = 4000;

/** A depth along the look as a share of the farthest, in front of everything at 0, the stars at 1. */
export const depthShare = (metres: number): number => Math.max(0, Math.min(1, metres / FARTHEST));

class Batch {
  private values: number[] = [];

  /** Adds a vertex at (`x`, `y`), `metres` deep, coloured `rgb`. */
  add(x: number, y: number, metres: number, rgb: Rgb): void {
    this.values.push(x, y, depthShare(metres), rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
  }

  get count(): number {
    return this.values.length / VERTEX_FLOATS;
  }

  /** The vertices gathered, and the batch emptied for the next frame. */
  take(): Float32Array {
    const taken = new Float32Array(this.values);
    this.values = [];
    return taken;
  }
}

/** A frame's flat drawing: points, lines and triangles. */
export class Flat {
  readonly points = new Batch();
  readonly lines = new Batch();
  readonly triangles = new Batch();

  /** A line from one pixel to another, each end at its own depth. */
  line(from: readonly [number, number, number], to: readonly [number, number, number], rgb: Rgb): void {
    this.lines.add(from[0], from[1], from[2], rgb);
    this.lines.add(to[0], to[1], to[2], rgb);
  }

  /** A box on the view from (`x`, `y`), `width` by `height` pixels, in front of everything. */
  box(x: number, y: number, width: number, height: number, rgb: Rgb): void {
    for (const [cornerX, cornerY] of [
      [x, y],
      [x + width, y],
      [x + width, y + height],
      [x, y],
      [x + width, y + height],
      [x, y + height],
    ] as const)
      this.triangles.add(cornerX, cornerY, 0, rgb);
  }

  /** A band from one pixel to another `width` pixels across, at least one, each end at its own depth. */
  band(from: readonly [number, number, number], to: readonly [number, number, number], width: number, rgb: Rgb): void {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const half = Math.max(1, width) / 2;
    const [acrossX, acrossY] = [(-(to[1] - from[1]) / length) * half, ((to[0] - from[0]) / length) * half];
    const corner = (end: readonly [number, number, number], side: number) =>
      this.triangles.add(end[0] + acrossX * side, end[1] + acrossY * side, end[2], rgb);
    corner(from, 1);
    corner(to, 1);
    corner(to, -1);
    corner(from, 1);
    corner(to, -1);
    corner(from, -1);
  }
}
