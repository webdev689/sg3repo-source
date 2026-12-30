/** What a stand-in's 2D context needs for a picture filled from pixels (`fill`), which it keeps nowhere. */
export const PIXELS = {
  createImageData: (width: number, height: number) => ({
    width,
    height,
    data: new Uint8ClampedArray(4 * width * height),
  }),
  putImageData: () => undefined,
};
