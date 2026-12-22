// A pixel-art picture on the 2D layer at the size its distance or the screen gives it, seldom a whole multiple of its
// own. Drawn straight to that size, some of its rows and columns come out a pixel wider than others, and as it moves,
// which ones changes, so it crawls. It is drawn to the whole multiple just above that size first, its pixels
// repeated, and brought down smoothly from there: every pixel the same size, its edges blended over one pixel.
import { canvas, type Pen } from './pen.ts';

/** How many times over, at most: past it a picture's pixels are so wide that a softer edge does not show. */
const MOST = 8;
let large: Pen | undefined;

/** Draws `picture` on `ctx` at `x`,`y`, `w` by `h`. */
export function even(
  ctx: Pen,
  picture: OffscreenCanvas | ImageBitmap,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const { b, d } = ctx.getTransform();
  const times = Math.min(MOST, Math.max(1, Math.ceil((h * Math.hypot(b, d)) / picture.height)));
  const [width, height] = [picture.width * times, picture.height * times];
  if (!large || large.canvas.width < width || large.canvas.height < height)
    large = canvas(Math.max(width, large?.canvas.width ?? 0), Math.max(height, large?.canvas.height ?? 0)).getContext(
      '2d',
    )!;
  large.imageSmoothingEnabled = false;
  large.clearRect(0, 0, width, height);
  large.drawImage(picture, 0, 0, width, height);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(large.canvas, 0, 0, width, height, x, y, w, h);
  ctx.restore();
}
