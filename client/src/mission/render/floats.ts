// The vertices of a frame as its shapes are written. A battle's frame writes a million floats, and new arrays for them
// each frame are slow to fill, to copy and to let go of, so a frame hands its own back for the next to fill.

/** Where a shape's vertices go, each its eight floats: `Floats`, or a plain array of numbers. */
export interface Out {
  push(x: number, y: number, z: number, r: number, g: number, b: number, u: number, t: number): unknown;
}

/** Those handed back, by how many floats they hold. */
const spare = new Map<number, Float32Array<ArrayBuffer>[]>();
const none = new Float32Array(0);
/** How many floats the smallest holds: a sprite's vertices five times over. */
const LEAST = 256;

export class Floats implements Out {
  length = 0;
  private all = none;

  push(x: number, y: number, z: number, r: number, g: number, b: number, u: number, t: number): void {
    const at = this.length;
    if (at + 8 > this.all.length) this.grow();
    const { all } = this;
    all[at] = x;
    all[at + 1] = y;
    all[at + 2] = z;
    all[at + 3] = r;
    all[at + 4] = g;
    all[at + 5] = b;
    all[at + 6] = u;
    all[at + 7] = t;
    this.length = at + 8;
  }

  /** What is written in it so far. */
  get written(): Float32Array<ArrayBuffer> {
    return this.all.subarray(0, this.length);
  }

  /** Empties it, and hands its floats back. */
  free(): void {
    if (this.all.length) spare.get(this.all.length)!.push(this.all);
    [this.all, this.length] = [none, 0];
  }

  private grow(): void {
    const { all, length } = this,
      size = 2 * all.length || LEAST;
    if (!spare.has(size)) spare.set(size, []);
    const more = spare.get(size)!.pop() ?? new Float32Array(size);
    more.set(all);
    this.free();
    [this.all, this.length] = [more, length];
  }
}
