// Only move corners by half a texel. A 2x rerender of the solids also resolves every bolt and
// brush mark. Here every output colour already belongs to one of the original neighbours.
export function refineReady(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  output: Uint8ClampedArray,
  protectedMask?: Uint8Array,
): void {
  const count = width * height;
  if (src.length !== count * 4 || output.length !== count * 16 || (protectedMask && protectedMask.length !== count))
    throw new RangeError('Ready plate size');
  const pixels = new Uint32Array(src.buffer, src.byteOffset, count);
  const out = new Uint32Array(output.buffer, output.byteOffset, count * 4);
  const stride = width * 2;
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const j = y * 2 * stride + 2 * x;
      const c = pixels[i]!;
      out[j] = out[j + 1] = out[j + stride] = out[j + stride + 1] = c;
      if (!x || x === width - 1 || !y || y === height - 1 || protectedMask?.[i]) continue;
      const l = pixels[i - 1]!,
        r = pixels[i + 1]!,
        t = pixels[i - width]!,
        b = pixels[i + width]!;
      // Opposite matches protect thin rails, front blades and the tips of illuminated strips.
      if (l === r || t === b) continue;
      // Keep the exact coverage where hands meet the gun and across live gauges.
      if (
        protectedMask &&
        (protectedMask[i - 1] || protectedMask[i + 1] || protectedMask[i - width] || protectedMask[i + width])
      )
        continue;
      if (l === t) out[j] = l;
      if (r === t) out[j + 1] = r;
      if (l === b) out[j + stride] = l;
      if (r === b) out[j + stride + 1] = r;
    }
  }
}
