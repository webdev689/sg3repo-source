import { inked, levels, shrunk, type Box } from '../../gpu/mipmaps.ts';
import type { Picture } from './g.ts';

/** Each repainted picture, with the pixels it was just filled from until its texture has them. */
const inMemory = new WeakMap<Picture, ImageData | null>();
/** Those with every smaller copy, as a picture drawn once from the canvas has. */
const whole = new WeakSet<Picture>();
/** Images already sent, by size, to paint the next pictures in: new ones for a crowd's every pose are slow to touch. */
const spare = new Map<string, ImageData[]>();
/** The part of each texture that anything is painted in. A new one is clear. */
const held = new WeakMap<GPUTexture, Box>();

/** A picture filled from pixels again and again as the game plays, such as a creature's each new pose. It is kept in
 *  memory: a canvas kept on the GPU makes every copy to a texture wait for the GPU, which a crowd can't. Not for one
 *  drawn turned, whose texels would land elsewhere (`arms/sheets.ts`). `every` gives it all its smaller copies, for one
 *  that is seen no larger than those. */
export function repainted(width: number, height: number, every = false): OffscreenCanvas {
  const picture = new OffscreenCanvas(width, height);
  // The first call sets how it is kept, for every later one.
  picture.getContext('2d', { willReadFrequently: true });
  inMemory.set(picture, null);
  if (every) whole.add(picture);
  return picture;
}

/** Fills a repainted `picture` with what `paint` puts in its clear pixels. Its texture is sent these, not a copy read
 *  back from the canvas, unless `finish` then draws over them. */
export function fill<Note>(
  picture: OffscreenCanvas,
  paint: (pixels: Uint32Array) => Note,
  finish?: (ctx: OffscreenCanvasRenderingContext2D) => void,
): Note {
  const { width, height } = picture;
  const ctx = picture.getContext('2d')!;
  // What it was last filled from is still here where it was never sent.
  const image = inMemory.get(picture) ?? spare.get(`${width}×${height}`)?.pop() ?? ctx.createImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  pixels.fill(0);
  const note = paint(pixels);
  ctx.putImageData(image, 0, 0);
  finish?.(ctx);
  if (finish) keep(image);
  inMemory.set(picture, finish ? null : image);
  return note;
}

function keep(image: ImageData): void {
  const size = `${image.width}×${image.height}`;
  const all = spare.get(size);
  if (all) all.push(image);
  else spare.set(size, [image]);
}

/** How many levels a picture's texture has. A repainted one stops at its smallest that still shows a body, each level
 *  below it one more thing sent for every new pose. */
export const steps = (picture: Picture, width: number, height: number): number =>
  inMemory.has(picture) && !whole.has(picture)
    ? Math.max(1, levels(1, Math.min(width, height)) - 2)
    : levels(width, height);

/** Sends `texture` a repainted `picture` and its smaller copies straight from memory, but for what is clear in both;
 *  false for any other picture. A copy from a canvas, and a pass of the GPU for each smaller one, is a few hundred
 *  passes a frame for a crowd. */
export function sent(queue: GPUQueue, picture: Picture, texture: GPUTexture): boolean {
  const filled = inMemory.get(picture);
  if (filled === undefined) return false;
  const { width: w, height: h } = picture;
  const { data } = filled ?? picture.getContext('2d')!.getImageData(0, 0, w, h);
  const count = steps(picture, w, h);
  // Every level is cut at whole pixels only where its sides halve evenly all the way.
  const grid = 1 << (count - 1);
  const even = w % grid === 0 && h % grid === 0;
  const box: Box = even ? inked(new Uint32Array(data.buffer), w, h, grid) : [0, 0, w, h];
  const was = held.get(texture) ?? box;
  held.set(texture, box);
  const [left, top] = [Math.min(box[0], was[0]), Math.min(box[1], was[1])];
  const [wide, high] = [Math.max(box[2], was[2]) - left, Math.max(box[3], was[3]) - top];
  if (wide && high)
    for (const [mipLevel, level] of shrunk(data, w, h, count, box).entries()) {
      const at = (size: number) => size >> mipLevel;
      const layout = { offset: 4 * (at(top) * level.width + at(left)), bytesPerRow: level.width * 4 };
      const size = even ? [at(wide), at(high)] : [level.width, level.height];
      queue.writeTexture({ texture, mipLevel, origin: [at(left), at(top)] }, level.data, layout, size);
    }
  if (filled) {
    keep(filled);
    inMemory.set(picture, null);
  }
  return true;
}
