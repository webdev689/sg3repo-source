import type { View } from '../platform/messages.ts';

/**
 * The canvas's drawing size for `view`, shrunk, keeping its shape, so neither side passes `most` device pixels (the
 * device's widest texture, `maxTextureDimension2D`): a wider canvas fails to draw at all. The ratio shrinks with it,
 * so what is placed by CSS pixels still lands under the pointer. Never below one pixel, so a hidden canvas still has a
 * valid buffer; a broken ratio counts as one.
 */
export function fitted(view: View, most: number): View {
  const ratio = Number.isFinite(view.ratio) && view.ratio > 0 ? view.ratio : 1;
  const shrink = Math.min(1, most / Math.max(view.width, view.height));
  return {
    width: Math.max(1, Math.round(view.width * shrink)),
    height: Math.max(1, Math.round(view.height * shrink)),
    ratio: ratio * shrink,
  };
}

/** Sizes `canvas` for `view`, fitted to `most`, and answers the size; the canvas is set only where its size changed. */
export function sizeCanvas(canvas: { width: number; height: number }, view: View, most: number): View {
  const size = fitted(view, most);
  if (canvas.width !== size.width || canvas.height !== size.height)
    [canvas.width, canvas.height] = [size.width, size.height];
  return size;
}
