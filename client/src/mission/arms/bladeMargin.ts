// The original drawings run through the four sides of a 192 by 108 picture. A wider lens
// exposes the ends of the cuts. Complete them once per exposure in the same indexed inks.
export const cutBox = { w: 384, h: 256, left: 48, top: 32 } as const;
const { w, h, left, top } = cutBox;
const at = (x: number, y: number) => (top + y) * w + left + x;
const mix = (a: number, b: number, f: number) => a + (b - a) * f;

// Which side the point left, its last section on the boundary, slope, and distance to the point.
// Distinct from the short continuation on the upright guard. The plunge points down.
type Point = readonly [side: 'top' | 'left' | 'bottom', start: number, end: number, slope: number, length: number];
const points: Partial<Record<number, Point>> = {
  6: ['left', 15, 20, -0.68, 15],
  11: ['top', 51, 56, -0.68, 9],
  15: ['top', 79, 86, -0.22, 19],
  19: ['top', 177, 188, 0.38, 22],
  24: ['top', 54, 62, -0.51, 16],
  25: ['left', 9, 15, -0.52, 35],
  26: ['left', 9, 15, -0.52, 35],
  27: ['left', 9, 15, -0.52, 35],
  28: ['top', 76, 83, -0.53, 12],
  55: ['left', 12, 21, -0.76, 17],
  59: ['top', 118, 124, -0.08, 9],
  60: ['top', 120, 124, 0, 18],
  65: ['top', 79, 82, -0.23, 16],
  71: ['top', 86, 91, -0.5, 8],
  72: ['top', 99, 106, -0.32, 10],
  81: ['top', 101, 107, -0.32, 10],
  82: ['top', 36, 47, -0.9, 17],
  87: ['bottom', 86, 92, -0.63, 13],
  88: ['bottom', 99, 110, -0.45, 29],
  89: ['bottom', 98, 108, -0.45, 28],
  90: ['bottom', 82, 91, -0.6, 13],
  92: ['top', 91, 98, -0.49, 12],
};

function point(dst: Uint32Array, src: Uint32Array, ramp: Uint32Array, [side, start, end, slope, length]: Point) {
  const horizontal = side === 'left';
  const bottom = side === 'bottom';
  const read = (i: number) => src[horizontal ? 192 * i : (bottom ? 107 * 192 : 0) + i]!;
  // The crossing edge disappears into the rim for the last pixel of its crop.
  // Follow the underside of that cut and the right side of the vertical return.
  const reverse = horizontal || read(end) === 23;
  const rim = reverse ? end : start;
  const direction = reverse ? -1 : 1;
  const lit = read(rim) === 23 || (horizontal && start === 15);
  for (let step = 1; step <= length; step++) {
    const span = Math.max(1, Math.round((end - start + 1) * Math.min(1, (length - step + 1) / (length * 0.9))));
    // Taper the spine into one uninterrupted edge. Keep the last highlight on the
    // same side through the point, even where the sheet ends on a dark bevel.
    const line = rim + Math.round(slope * step);
    for (let j = lit ? -1 : 0; j < span; j++) {
      const cross = line + j * direction;
      const x = horizontal ? -step : cross;
      const y = horizontal ? cross : bottom ? 107 + step : -step;
      const p = at(x, y);
      if (j < 0) {
        if (!dst[p]) dst[p] = ramp[22]!;
        continue;
      }
      const section = read(rim + direction * Math.round((j * (end - start)) / Math.max(1, span - 1)));
      let shade = section;
      if (j === 0) shade = lit ? 23 : 17;
      else if (j === span - 1) shade = 17;
      else if (section === 22 || section === 23) shade = 21;
      else if (j === span - 2 && span >= 5 && step > 1) shade = 54;
      dst[p] = ramp[shade]!;
    }
  }
}

const bare = (ink: number) => ink >= 1 && ink <= 16;
// The last column of a bare arm is a dark rim. One that runs on takes the column before it.
const edgeOf = (src: Uint32Array, row: number, metal: boolean) =>
  row * 192 + (!metal && bare(src[row * 192 + 190]!) && bare(src[row * 192 + 191]!) ? 190 : 191);

// Trace the two hand drawings independently. A bionic wrist is narrower than a bare one.
function spanAt(src: Uint32Array, right: boolean, seed: number, inset = 0) {
  const skin = (i: number) => bare(src[right ? i * 192 + 191 - inset : (107 - inset) * 192 + i]!);
  let lo = seed,
    hi = seed;
  while (lo > 0 && skin(lo - 1)) --lo;
  while (hi < (right ? 107 : 191) && skin(hi + 1)) ++hi;
  return [lo, hi] as const;
}

// Along a bionic forearm keep the rods, join and rim in the original metal ramp.
function plating(source: number, t: number, d: number) {
  const seam = Math.round(d + 3 * t);
  if (seam === 11 || seam === 13 || t < 0.05 || t > 0.95) return 2;
  if (seam === 12) return 8;
  const shine = t < 0.18 ? 6 : t < 0.27 ? 14 : t < 0.43 ? 10 : t < 0.59 ? 6 : t < 0.78 ? 3 : t < 0.84 ? 9 : 4;
  return Math.round(mix(source, shine, Math.min(1, d / 13)));
}

// Cross-sections meet the original skin ramp exactly at the wrist and widen towards the
// elbow. The long cuts turn down as they leave the picture, including on ultrawide displays.
function arm(
  dst: Uint32Array,
  src: Uint32Array,
  ramp: Uint32Array,
  metal: boolean,
  right: boolean,
  seed: number,
  slope: number,
  bend = 0,
) {
  const [lo, hi] = spanAt(src, right, seed);
  const span = hi - lo + 1;
  // Pick up the drawn direction over the last eight columns, then ease into the bend.
  // Measure each arm separately so the steel wrist never inherits the wider skin contour.
  const [a, b] = spanAt(src, right, Math.floor((hi + lo) / 2), 8);
  const tangent = right && a < b ? Math.max(-0.45, Math.min(0.6, (lo + hi - a - b) / 16)) : slope;
  const length = right ? w - left - 192 : h - top - 108;
  for (let d = 1; d <= length; d++) {
    const width =
      span +
      Math.round(
        metal ? 0.06 * Math.min(32, d) : 0.17 * Math.min(34, d) + 1.5 * Math.sin(Math.min(1, d / 54) * Math.PI),
      );
    const t0 = Math.min(d, 20);
    const offset = (tangent - slope) * t0 * (1 - t0 / 40) + d * (slope + bend * Math.min(1, d / 100));
    const from = Math.round(lo + (span - width) / 2 + offset);
    for (let j = 0; j < width; j++) {
      const x = right ? 191 + d : from + j,
        y = right ? from + j : 107 + d;
      if (x < -left || x >= w - left || y >= h - top) continue;
      const t = j / (width - 1);
      const q = lo + Math.round(t * (span - 1));
      const old = src[right ? edgeOf(src, q, metal) : 107 * 192 + q]!;
      const bands = 12 - Math.floor(Math.abs(t - 0.28) ** 1.4 * 15) - (t < 0.07 ? 2 : 0);
      const noise = ((x * 17 + y * 7 + x * y) & 15) === 2 ? 1 : 0;
      const fade = Math.min(1, d / 24);
      const level = Math.round(mix(old, bands, fade) - noise - (j === width - 1 ? 1 : 0));
      dst[at(x, y)] = ramp[metal ? plating(old, t, d) : Math.max(1, level)]!;
    }
  }
}

// A forearm that crosses the lower right corner has a single contour, from the
// bottom of the wrist around the corner to the upper edge of the forearm.
function corner(dst: Uint32Array, src: Uint32Array, ramp: Uint32Array, metal: boolean, slope: number, rise = 0) {
  const [x] = spanAt(src, false, 191);
  const [y] = spanAt(src, true, 107);
  const depth = 107 - y,
    foot = 191 - x;
  for (let row = -depth; row < h - top - 107; row++) {
    const first = row > 0 ? Math.round(x + row / slope) : 192;
    const last = Math.min(w - left - 1, Math.floor(191 + (depth + row) / slope));
    for (let col = first; col <= last; col++) {
      const dx = col - 191,
        cross = dx - row / slope;
      const offset =
        cross < 0
          ? 107 * 192 + Math.max(x, 191 + Math.round(cross))
          : edgeOf(src, Math.max(y, 107 - Math.round(cross * slope)), metal);
      const source = src[offset]!;
      const t = (cross + foot) / (foot + depth / slope);
      const band = 12 - Math.floor(15 * Math.abs(t - 0.68) ** 1.3) - (t > 0.94 ? 2 : 0);
      const travel = cross < 0 ? row / slope : dx;
      const level = source && source <= 16 ? source : band;
      const shade = metal ? plating(level, 1 - t, travel) : Math.round(mix(level, band, Math.min(1, travel / 34)));
      // At the end of the heavy cut the forearm is still rising past the crop.
      const lift = dx <= 0 ? 0 : Math.round(rise * (1 - Math.exp(-dx / 10)));
      dst[at(col, 107 + row - lift)] = ramp[Math.max(1, shade)]!;
    }
  }
}

function base(
  dst: Uint32Array,
  src: Uint32Array,
  ramp: Uint32Array,
  lo: number,
  hi: number,
  slope: number,
  length: number,
) {
  for (let d = 1; d <= length; d++) {
    const trim = Math.max(0, 3 - (length - d));
    const offset = Math.round(slope * d);
    for (let x = lo + trim; x <= hi - trim + (hi === 191 ? Math.max(0, 4 - d) : 0); x++) {
      const ink = src[107 * 192 + Math.min(191, x)]!;
      const side = x === lo + trim || x === hi - trim + (hi === 191 ? Math.max(0, 4 - d) : 0);
      const colour = side || d === length ? 33 : d === length - 3 ? 34 : d > length - 3 ? 39 : ink || 43;
      dst[at(x + offset, 107 + d)] = ramp[colour]!;
    }
  }
}

// Outward travel along the border per texel past the crop, from each drawn arc.
// Lunge rays spread from the point in both axes. They must not turn at the boundary.
function drift(key: number, side: number, i: number) {
  if (key === 77 || key === 78) return side < 2 ? (i - 96) / 54 : (i - 54) / 96;
  if (side === 0) {
    if (key === 6 || key === 55) return 2.85;
    if (key === 7 || key === 56) return 1.5;
    if (key === 24) return -1;
    if (key === 25 || key === 26) return -2.7;
    if (key === 87) return 0.65;
    return 0.33;
  }
  if (side === 1) return key === 91 ? 1.65 : -1.2;
  if (side === 2) return key === 15 ? 0.38 : key === 16 ? 0.2 : key === 25 ? -0.25 : 0.74;
  return key === 16 ? 0.1 : key === 17 ? 0.3 : 0.5;
}

function trail(dst: Uint32Array, src: Uint32Array, ramp: Uint32Array, key: number) {
  for (let side = 0; side < 4; side++) {
    const across = side < 2;
    const sign = side % 2 ? 1 : -1;
    for (let i = 0; i < (across ? 192 : 108); i++) {
      const row = across ? (side ? 107 : 0) : i,
        col = across ? i : side === 2 ? 0 : 191;
      const index = src[row * 192 + col]!;
      // Ink 22 is a one-texel rim. It must never become a streak.
      if (index < 58) continue;
      const colour = ramp[index]!,
        alpha = colour >>> 24;
      if (!alpha || alpha === 255) continue;
      const slope = drift(key, side, i);
      const distance = Math.ceil(23 / Math.hypot(1, slope));
      for (let d = 1; d < distance; d++) {
        const shift = Math.round(slope * d);
        const x = col + (across ? shift : sign * d);
        const y = row + (across ? sign * d : shift);
        const p = at(x, y);
        const fade = Math.round(alpha * (1 - d / distance) ** 2);
        if (fade > dst[p]! >>> 24) dst[p] = (colour & 0xffffff) | (fade << 24);
      }
    }
  }
}

export function paintCut(
  dst: Uint32Array,
  src: Uint32Array,
  key: number,
  ramp: Uint32Array,
  metal: boolean,
  originalPoint = true,
) {
  dst.fill(0);
  for (let y = 0; y < 108; y++) {
    const start = at(0, y);
    for (let x = 0; x < 192; x++) dst[start + x] = ramp[src[y * 192 + x]!]!;
    dst[start + 191] = ramp[src[edgeOf(src, y, metal)]!]!;
  }
  trail(dst, src, ramp, key);
  const section = points[key];
  if (section && originalPoint) point(dst, src, ramp, section);
  if (key === 6 || key === 55 || key === 24 || key === 65) {
    // The fingertips curl back under the handle.
    const [lo, hi] = spanAt(src, false, key === 65 ? 101 : key === 24 ? 108 : 125);
    for (let d = 1; d <= 4; d++)
      for (let x = lo + d; x <= hi - d; x++) dst[at(x + d, 107 + d)] = ramp[Math.max(1, src[107 * 192 + x]! - d)]!;
    if (key === 65) {
      arm(dst, src, ramp, metal, true, 94, 0.22, 0.51);
      arm(dst, src, ramp, metal, false, 118, 1.05);
      base(dst, src, ramp, 105, 111, 0.32, 13);
    } else {
      corner(dst, src, ramp, metal, key === 24 ? 0.57 : key === 55 ? 0.62 : 0.4);
      if (key === 6) base(dst, src, ramp, 135, 144, 1.25, 10);
      if (key === 24) base(dst, src, ramp, 116, metal ? 123 : 124, 0.49, 14);
      if (key === 55) base(dst, src, ramp, 133, 161, 1, 6);
    }
  }
  if (key === 15) arm(dst, src, ramp, metal, false, 95, 0.2);
  if (key >= 25 && key <= 27) corner(dst, src, ramp, metal, 0.52);
  if (key === 56) arm(dst, src, ramp, metal, true, 70, 0.21, 0.54);
  // The heavy grip reaches the upper border on 61. Only the arms continue.
  if (key === 60) arm(dst, src, ramp, metal, false, 123, 0.14);
  if (key === 61) {
    arm(dst, src, ramp, metal, false, 94, -0.36);
    arm(dst, src, ramp, metal, false, 143, 0.46);
  }
  if (key >= 62 && key <= 64) {
    arm(dst, src, ramp, metal, false, 85, -0.39);
    arm(dst, src, ramp, metal, false, 155, 0.52);
  }
  if (key >= 66 && key <= 70) corner(dst, src, ramp, metal, 0.44, 6);
  if (key >= 77 && key <= 79) {
    if (key === 79) corner(dst, src, ramp, metal, 0.64);
    else arm(dst, src, ramp, metal, true, 92, 0.44, 0.28);
    if (key === 77) {
      // The pommel of the thrust wraps around the lower right of the crop.
      for (let y = 101; y <= 107; y++)
        for (let x = 192; x <= 192 + Math.floor((y - 101) / 2); x++)
          dst[at(x, y)] = ramp[x === 192 + Math.floor((y - 101) / 2) ? 33 : 42]!;
      base(dst, src, ramp, 157, 191, 0.65, 7);
    }
    if (key === 78) base(dst, src, ramp, 149, 172, 0.65, 6);
    if (key === 79) base(dst, src, ramp, 148, 178, 0.65, 8);
  }
  if (key >= 84 && key <= 86) arm(dst, src, ramp, metal, false, 188, 0.56);
  if (key >= 87 && key <= 90) arm(dst, src, ramp, metal, false, key === 88 || key === 89 ? 142 : 163, 0.67);
}
