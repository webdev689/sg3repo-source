/** A picture filled from pixels again and again as the game plays, such as a creature's each new pose. It is kept in
 *  memory: a canvas kept on the GPU makes every copy to a texture wait for the GPU, which a crowd can't. Not for one
 *  drawn turned, whose texels would land elsewhere (`arms/sheets.ts`). */
export function repainted(width: number, height: number): OffscreenCanvas {
  const picture = new OffscreenCanvas(width, height);
  // The first call sets how it is kept, for every later one.
  picture.getContext('2d', { willReadFrequently: true });
  return picture;
}
