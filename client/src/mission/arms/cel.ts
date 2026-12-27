// An ordnance weapon's cel before it is drawn, as The Hollow Orbit's `arms/arms.js` prepares it: it gains its edge
// coverage for wide views.
import { clamp } from './painter.ts';

/** The wide view's padding either side of the 192-pixel cel, and its row length. */
export const LEFT_PAD = 16,
  RIGHT_PAD = 96,
  VIEW_STRIDE = 192 + LEFT_PAD + RIGHT_PAD;

/** Add edge coverage at native size before the one display draw.
 *  Input is a 192×108 RGBA cel.
 *  Output is a reusable VIEW_STRIDE × 108 RGBA buffer. (96,54) becomes (LEFT_PAD+96,54). */
export function prepareWeaponCel(src: Uint8ClampedArray, out: Uint8ClampedArray): void {
  const pixels = new Uint32Array(src.buffer, src.byteOffset, 192 * 108);
  const dst = new Uint32Array(out.buffer, out.byteOffset, VIEW_STRIDE * 108);
  out.fill(0);
  for (let y = 0; y < 108; y++) dst.set(pixels.subarray(y * 192, (y + 1) * 192), y * VIEW_STRIDE + LEFT_PAD);
  const opaque = (x: number, y: number) => src[4 * (192 * y + x) + 3] !== 0;
  // An ultrawide display can reveal the sides of the original viewport.
  // Carry the cut edges down to the bottom using their local direction.
  function top(x: number) {
    let y = 58;
    while (y < 108 && !opaque(x, y)) y++;
    return y;
  }
  for (const side of [-1, 1]) {
    const x = side === 1 ? 191 : 0,
      limit = side === 1 ? RIGHT_PAD : LEFT_PAD;
    const start = top(x);
    if (start >= 108) continue;
    const slope = clamp((start - top(x - side * 8)) / 8, 0.42, 1.25);
    for (let dx = 1; dx <= limit; dx++) {
      const drop = Math.round(dx * slope);
      if (start + drop >= 108) break;
      for (let y = start + drop; y < 108; y++) {
        dst[y * VIEW_STRIDE + LEFT_PAD + x + dx * side] = pixels[(y - drop) * 192 + x]!;
      }
    }
  }
}
