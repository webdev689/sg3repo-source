/** Whether a picture, as RGBA bytes, is one flat colour: a scene that drew nothing pops nowhere, so it would pass as
 *  steady. */
export const isFlat = (pixels: Uint8ClampedArray): boolean =>
  pixels.every((value, index) => index % 4 === 3 || value === pixels[index % 4]);
