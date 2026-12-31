// Native Lattice cells. Only the contact between two plates receives a black
// seam. One extra pixel around the silhouette keeps the wing tips legible.
import { latticePigment, type LatticeLook } from './appearance.ts';

export type Joint = [number, number];
export type Ramp = readonly [number, number, number, number];
export const w = 160,
  h = 112;

export function mixPoint(a: Joint, b: Joint, t: number): Joint {
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}
export function offset(a: Joint, x: number, y: number): Joint {
  return [a[0] + x, a[1] + y];
}

export function shrikeInk(pixels: Uint32Array, look: LatticeLook) {
  const tint = (rgb: number) => latticePigment(0xff000000 | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >>> 16), look);
  const ramp = (a: number, b: number, c: number, d: number): Ramp => [tint(a), tint(b), tint(c), tint(d)];
  const ink = tint(0x100e18);
  const shell = ramp(0x221e2b, 0x403948, 0x6b6470, 0xa89b91);
  const flint = ramp(0x272531, 0x524e5b, 0x8a8281, 0xdbceae);
  const horn = ramp(0x473038, 0x936355, 0xd9a577, 0xffdfa8);
  const meat = ramp(0x351327, 0x6d2034, 0xb73a40, 0xfa7250);
  const ruby = ramp(0x511329, 0x9d1530, 0xe72939, 0xff8560);
  const inferno = ramp(0xab2730, 0xf25628, 0xffb032, 0xffef9e);
  const white = tint(0xfffadc);
  const { min, max, round, abs, hypot, sqrt } = Math;
  function dot(c: number, [x, y]: Joint) {
    const i = round(x),
      j = round(y);
    if (i >= 0 && i < w && j >= 0 && j < h) pixels[j * w + i] = c;
  }
  function line(c: number, a: Joint, b: Joint) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      n = max(1, round(max(abs(dx), abs(dy))));
    for (let j = 0; j <= n; j++) {
      const x = round(a[0] + (dx * j) / n),
        y = round(a[1] + (dy * j) / n);
      if (x >= 0 && x < w && y >= 0 && y < h) pixels[y * w + x] = c;
    }
  }
  function poly(c: number, ...points: Joint[]) {
    let lo = h,
      hi = 0;
    for (const [, y] of points) {
      lo = min(lo, y);
      hi = max(hi, y);
    }
    const spans: number[] = [];
    for (let y = max(0, round(lo)), end = min(h, round(hi)); y < end; y++) {
      spans.length = 0;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const a = points[j]!,
          b = points[i]!;
        if (a[1] > y + 0.5 === b[1] > y + 0.5) continue;
        const x = round(a[0] + ((b[0] - a[0]) * (y + 0.5 - a[1])) / (b[1] - a[1]));
        let n = spans.length;
        while (n > 0 && spans[n - 1]! > x) {
          spans[n] = spans[n - 1]!;
          n--;
        }
        spans[n] = x;
      }
      for (let i = 0; i + 1 < spans.length; i += 2) {
        const a = max(0, spans[i]!),
          b = min(w, spans[i + 1]!);
        if (a < b) pixels.fill(c, y * w + a, y * w + b);
      }
    }
  }
  function oval(c: number, [x, y]: Joint, rx: number, ry: number) {
    const width = max(0.5, rx),
      height = max(0.5, ry);
    for (let j = max(0, round(y - height)); j <= min(h - 1, round(y + height)); j++) {
      const r = width * sqrt(max(0, 1 - ((j - y) / height) ** 2));
      const a = max(0, round(x - r)),
        b = min(w, round(x + r) + 1);
      if (a < b) pixels.fill(c, j * w + a, j * w + b);
    }
  }
  // A faceted, bevelled plate pinched at the far end.
  function shard(a: Joint, b: Joint, width: number, colors: Ramp, bend = 0) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      n = max(0.5, hypot(dx, dy));
    const ux = dy / n,
      uy = -dx / n;
    const p = (t: number, k: number) => offset(mixPoint(a, b, t), ux * k, uy * k);
    const left = p(0.29, width + bend),
      right = p(0.32, -width + bend),
      ridge = p(0.42, bend + 0.19 * width);
    const upper = uy < 0 || (uy === 0 && ux < 0);
    const hi = upper ? left : right,
      lo = upper ? right : left;
    poly(colors[0], a, left, b, right);
    poly(colors[1], ridge, lo, b);
    poly(colors[2], a, hi, b, ridge);
    line(ink, lo, b);
    line(ink, a, lo);
    line(colors[3], mixPoint(hi, b, 0.1), mixPoint(hi, b, 0.64));
    if (width > 3) {
      line(colors[1], mixPoint(hi, ridge, 0.27), mixPoint(ridge, b, 0.4));
      dot(colors[3], mixPoint(hi, ridge, 0.38));
    }
  }
  function rim() {
    // Write the outline with a temporary sentinel so it cannot spread.
    for (let i = w; i < pixels.length - w; i++) {
      if (!pixels[i] || pixels[i] === 1) continue;
      if (!pixels[i - 1]) pixels[i - 1] = 1;
      if (!pixels[i + 1]) pixels[i + 1] = 1;
      if (!pixels[i - w]) pixels[i - w] = 1;
      if (!pixels[i + w]) pixels[i + w] = 1;
    }
    for (let i = 0; i < pixels.length; i++) if (pixels[i] === 1) pixels[i] = ink;
  }
  return { ink, shell, flint, horn, meat, ruby, inferno, white, dot, line, poly, oval, shard, rim };
}
