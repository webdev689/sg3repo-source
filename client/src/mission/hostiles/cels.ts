// Painted cells on a fixed number of canvases, the one shown longest ago painted over first. Discarding the canvas
// itself would make the GPU keep a new texture per exposure for ten seconds, even after its cell is gone.
import type { G } from '../render/g.ts';
import { fill, repainted } from '../render/repainted.ts';

export interface Cel<Note> {
  readonly ink: OffscreenCanvas;
  readonly note: Note;
}

export class Cels<Note> {
  private readonly kept = new Map<string, Cel<Note>>();
  private readonly width: number;
  private readonly height: number;
  private readonly capacity: number;

  /** `capacity` is at least as many cells as one frame can show. */
  constructor(width: number, height: number, capacity: number) {
    this.width = width;
    this.height = height;
    this.capacity = capacity;
  }

  /** The cell under `key`. `paint` fills its clear pixels when it is not in hand, and `finish` draws over them. */
  get(
    g: Pick<G, 'dirty'>,
    key: string,
    paint: (pixels: Uint32Array) => Note,
    finish?: (ctx: OffscreenCanvasRenderingContext2D) => void,
  ): Cel<Note> {
    let cel = this.kept.get(key);
    if (cel) {
      this.kept.delete(key);
      this.kept.set(key, cel);
      return cel;
    }
    let ink: OffscreenCanvas;
    if (this.kept.size >= this.capacity) {
      const [oldest, last] = this.kept.entries().next().value!;
      ink = last.ink;
      this.kept.delete(oldest);
      g.dirty(ink);
    } else ink = repainted(this.width, this.height);
    cel = { ink, note: fill(ink, paint, finish) };
    this.kept.set(key, cel);
    return cel;
  }
}
