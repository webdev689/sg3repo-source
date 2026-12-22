// What every part of the Keel's painter shares: its canvases, which the game's thread paints with OffscreenCanvas,
// and the small colour sums of ChatGPT's pixel library (`pixelLibrary` in The Hollow Orbit's `assets/keel.js`).

/** A canvas the painter draws on, `w` by `h` pixels. */
export const newCanvas = (w: number, h: number): OffscreenCanvas => new OffscreenCanvas(w, h);

/** The 2D context of `canvas`, which paints pictures the GPU then draws. */
export function paper(canvas: OffscreenCanvas): OffscreenCanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('This browser cannot paint the Keel on a canvas');
  return ctx;
}

/** `'#rrggbb'` as its red, green and blue. */
export function rgb(s: string): number[] {
  return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
}

/** Red, green and blue as `'#rrggbb'`, each rounded into a byte. */
export function hex(a: readonly number[]): string {
  return (
    '#' +
    a
      .map((x) =>
        Math.max(0, Math.min(255, Math.round(x)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

/** `c` scaled by `s`. */
export function tone(c: string, s: number): string {
  return hex(rgb(c).map((x) => x * s));
}

/** `c` moved toward `b` by `t`. */
export function mix(c: string, b: string, t: number): string {
  const d = rgb(b);
  return hex(rgb(c).map((v, i) => v + (d[i]! - v) * t));
}

/** `x` rounded and held within 0 and `max`. */
export const cap = (x: number, max = 255): number => Math.min(max, Math.max(0, Math.round(x)));

/** A canvas holding the RGBA `data`, `w` by `h`. */
export function wrapMap(data: Uint8ClampedArray, w: number, h: number): OffscreenCanvas {
  const c = newCanvas(w, h),
    b = paper(c),
    im = b.createImageData(w, h);
  im.data.set(data);
  b.putImageData(im, 0, 0);
  return c;
}
