// The weapon cel's pixels before it is drawn, as The Hollow Orbit's `arms/arms.js` prepares them: the fluid gun's
// reservoir drains with its rounds, and the cel gains its edge coverage for wide views.
import { clamp } from './painter.ts';

/** The wide view's padding either side of the 192-pixel cel, and its row length. */
export const LEFT_PAD = 16,
  RIGHT_PAD = 96,
  VIEW_STRIDE = 192 + LEFT_PAD + RIGHT_PAD;

/** Drains the reservoir of the RGBA cel `a` to `level`, percent of the magazine: each `[texel, level, colour]` of
 *  `ref` whose own level is above it takes its empty colour, `0xrrggbb`. */
export function fluid(a: Uint8ClampedArray, ref: readonly number[], level: number): void {
  for (let j = 0; j < ref.length; j += 3)
    if (level < ref[j + 1]!) {
      const idx = ref[j]! * 4,
        col = ref[j + 2]!;
      a[idx] = col >> 16;
      a[idx + 1] = (col >> 8) & 255;
      a[idx + 2] = col & 255;
    }
}

/** Add edge coverage at native size before the one display draw.
 *  Input is a private 192×108 RGBA cel after reservoir fill. The source sheet is immutable.
 *  Output is a reusable VIEW_STRIDE × 108 RGBA buffer. (96,54) becomes (LEFT_PAD+96,54). */
export function prepareWeaponCel(src: Uint8ClampedArray, out: Uint8ClampedArray, scope: boolean): void {
  const pixels = new Uint32Array(src.buffer, src.byteOffset, 192 * 108);
  const dst = new Uint32Array(out.buffer, out.byteOffset, VIEW_STRIDE * 108);
  out.fill(0);
  for (let y = 0; y < 108; y++) dst.set(pixels.subarray(y * 192, (y + 1) * 192), y * VIEW_STRIDE + LEFT_PAD);
  if (scope) return;
  const opaque = (x: number, y: number) => src[4 * (192 * y + x) + 3] !== 0;
  const edge = (y: number) => {
    let x = 0;
    while (x < 192 && !opaque(x, y)) x++;
    return x;
  };
  const foot = edge(107);
  // The parity exporter pads upward motion with repeated scanlines. Only reconstruct
  // the duplicated forearm outline. Never translate the grip, sight or fluid texels.
  if (foot > 0 && foot < 113) {
    let first = 107;
    while (first > 104 && edge(first - 1) === foot) {
      let j = 0;
      while (j < 10 && pixels[192 * first + foot + j] === pixels[192 * (first - 1) + foot + j]) j++;
      if (j !== 10) break;
      first--;
    }
    if (first < 107) {
      const slope = clamp((edge(first - 5) - foot) / 5, 1, 2.6);
      for (let y = first + 1; y <= 107; y++) {
        const step = Math.min(foot, Math.round((y - first) * slope));
        // Continue the existing palette ramp along the outside of the arm.
        const from = first * 192 + foot,
          to = y * VIEW_STRIDE + LEFT_PAD + foot - step;
        for (let j = 0; j < step + 7; j++) dst[to + j] = pixels[from + j]!;
      }
    }
  }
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
