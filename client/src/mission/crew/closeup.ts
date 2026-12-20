import { width, height } from './native.ts';

// At shoulder distance a single Commander texel covers most of a helmet
// seam. Carry the two adjacent edges into each corner of the 2x cell, using
// only the source palette. Keep the small straps and buttons one texel wide.
function close(a: number, b: number) {
  return (
    a === b ||
    (!!a &&
      !!b &&
      Math.abs((a & 255) - (b & 255)) +
        Math.abs(((a >>> 8) & 255) - ((b >>> 8) & 255)) +
        Math.abs(((a >>> 16) & 255) - ((b >>> 16) & 255)) <
        40)
  );
}

export function closeup(src: Uint32Array, dst: Uint32Array) {
  const stride = width * 2;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x,
        j = y * stride * 2 + x * 2;
      const pixel = src[i]!,
        up = src[i - width] ?? 0,
        down = src[i + width] ?? 0;
      const left = x ? src[i - 1]! : 0,
        right = x + 1 < width ? src[i + 1]! : 0;
      const edge = !close(left, right) && !close(up, down);
      dst[j] = edge && close(left, up) ? left : pixel;
      dst[j + 1] = edge && close(up, right) ? up : pixel;
      dst[j + stride] = edge && close(left, down) ? down : pixel;
      dst[j + stride + 1] = edge && close(down, right) ? right : pixel;
    }
}
