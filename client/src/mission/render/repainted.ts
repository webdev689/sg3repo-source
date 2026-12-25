import { shrunk } from '../../gpu/mipmaps.ts';
import type { Picture } from './g.ts';

const inMemory = new WeakSet<Picture>();

/** A picture filled from pixels again and again as the game plays, such as a creature's each new pose. It is kept in
 *  memory: a canvas kept on the GPU makes every copy to a texture wait for the GPU, which a crowd can't. Not for one
 *  drawn turned, whose texels would land elsewhere (`arms/sheets.ts`). */
export function repainted(width: number, height: number): OffscreenCanvas {
  const picture = new OffscreenCanvas(width, height);
  // The first call sets how it is kept, for every later one.
  picture.getContext('2d', { willReadFrequently: true });
  inMemory.add(picture);
  return picture;
}

/** Sends `texture` a repainted `picture` and its smaller copies straight from memory; false for any other picture. A
 *  copy from a canvas, and a pass of the GPU for each smaller one, is a few hundred passes a frame for a crowd. */
export function sent(queue: GPUQueue, picture: Picture, texture: GPUTexture): boolean {
  if (!inMemory.has(picture)) return false;
  const { data } = picture.getContext('2d')!.getImageData(0, 0, picture.width, picture.height);
  for (const [mipLevel, { data: pixels, width, height }] of shrunk(data, picture.width, picture.height).entries())
    queue.writeTexture({ texture, mipLevel }, pixels, { bytesPerRow: width * 4 }, [width, height]);
  return true;
}
