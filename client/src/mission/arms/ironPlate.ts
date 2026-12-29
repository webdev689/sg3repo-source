// Two samples per camera unit. The origin is the aim ray, above the receiver.
// Paint the material colours in memory so the canvas is only ever a destination.
export const width = 160,
  height = 136,
  ink = 0x070b12;

export function ironPlate() {
  const pixels = new Uint32Array(width * height);
  let dir = 1;
  function halves(fn: (left: boolean) => void) {
    for (dir of [-1, 1]) fn(dir < 0);
    dir = 1;
  }
  function block(c: number, x: number, y: number, w: number, h: number) {
    const a = 80 + dir * 2 * x,
      b = a + dir * 2 * w;
    for (let j = 64 + 2 * y; j < 64 + 2 * (y + h); j++)
      pixels.fill(c, j * width + Math.min(a, b), j * width + Math.max(a, b));
  }
  // Intersections with the centre of each row keep the diagonal clusters hard edged.
  function poly(c: number, ...p: number[]) {
    const yy = p.filter((_, j) => j % 2).map((y) => 2 * y);
    for (let y = Math.floor(Math.min(...yy)); y < Math.max(...yy); y++) {
      const hits = [];
      for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) {
        const a = p[k + 1]! * 2,
          b = p[j + 1]! * 2;
        if (a > y + 0.5 === b > y + 0.5) continue;
        const val = p[k]! + ((p[j]! - p[k]!) * (y + 0.5 - a)) / (b - a);
        hits.push(Math.round(2 * val) * dir);
      }
      hits.sort((a, b) => a - b);
      const start = (64 + y) * width + 80;
      for (let k = 0; k < hits.length; k += 2) pixels.fill(c, start + hits[k]!, start + hits[k + 1]!);
    }
  }
  return { pixels, block, poly, halves };
}
export type IronPlate = ReturnType<typeof ironPlate>;
