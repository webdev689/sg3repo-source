// The pictures Raum paints with the 2D context: the peat under the apron, the hull's plating, the district's facades
// and the dithered smoke.
import { routes, track } from './apron.ts';
import { plate } from '../wreck/insignia.ts';
import { abs, cl, cos, floor, max, min, mix, pick, pow, R, rand, rgba, round, sin, sm } from './kit.ts';

// Low-frequency iron silt and compression tracks give way to cracked,
// drier ground around the transmat. All markings share the same material.
/** The 1536×960 peat the apron shows, 16 pixels a metre. */
export function peat(): OffscreenCanvas {
  const w = 1536,
    h = 960,
    c = rgba(w, h),
    ctx = c.getContext('2d')!,
    im = ctx.createImageData(w, h),
    p = im.data;
  const n = new Float32Array(65536);
  for (let i = 0; i < n.length; i++) n[i] = rand() - 0.5;
  const noise = (x: number, z: number): number => {
    const a = floor(x),
      b = floor(z),
      s = x - a,
      t = z - b,
      j = a + (b << 8);
    return mix(mix(n[j & 65535]!, n[(j + 1) & 65535]!, s), mix(n[(j + 256) & 65535]!, n[(j + 257) & 65535]!, s), t);
  };
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = (j * w + i) * 4,
        x = (i - w * 0.5) / 16,
        z = j / 16 - 145;
      const field = noise(x * 0.43 + 12, z * 0.37) * 31 + noise(x * 1.2, z * 1.2) * 13;
      const chips = noise(i * 0.28, j * 0.28) * 12 + noise(i, j) * 8;
      const ridge = noise(x * 0.81, z * 4.3) * 9;
      const split = abs(noise(x * 0.64 + 0.015 * ridge, z * 0.62 + field * 0.002));
      const edge = cl(min(i, j, w - 1 - i, h - 1 - j) / 42);
      const crack = split < 0.008 && field < 4 ? -16 : split < 0.018 && field < 4 ? 6 : 0;
      const wet = field + chips + ridge < -8,
        verd = field > 8 && chips < 2;
      const g = round((field + chips + ridge + crack) * 0.28) * 4;
      const dark = (wet ? 11 : 0) + min(24, max(0, (z + 94) * 3)) + sm((abs(x) - 10) / 8) * 6;
      const grit = g - dark;
      p[k] = 98 + edge * (grit - (verd ? 8 : 0));
      p[k + 1] = 85 + edge * (grit * 0.88 + (wet ? 4 : 0));
      p[k + 2] = 72 + edge * (grit * 0.8 + (wet ? 11 : 0) - (verd ? 6 : 0));
      p[k + 3] = 255;
    }
  ctx.putImageData(im, 0, 0);
  for (let i = 0; i < 6200; i++) {
    const x = 18 + floor(rand() * (w - 36)),
      y = 24 + floor(rand() * (h - 48)),
      v = floor(1 + pow(rand(), 4) * 6);
    ctx.fillStyle = pick(['#33282a88', '#682e2622', '#392a2166', '#ac947b44', '#84806444']);
    ctx.fillRect(x, y, v * 2, v);
    if (i % 7 === 0) {
      ctx.fillStyle = '#c4b28855';
      ctx.fillRect(x, y - 1, v, 1);
    }
  }
  // A pair of wheel ruts bends around the immobile extraction pad.
  for (const lane of [-1, 1])
    for (const s of [-1, 1])
      for (let i = 0; i < 292; i++) {
        const y = round(2.7 * i) + 23,
          x = round(w / 2 + lane * (119 + 36 * sin(y * 0.004)) + s * 16 + R(-2, 2));
        ctx.fillStyle = '#1c19242b';
        ctx.fillRect(x - 8, y, 15, 4);
        ctx.fillStyle = i % 4 === 0 ? '#85796833' : '#211d2233';
        ctx.fillRect(x - 6, y, 6, 2);
        ctx.fillRect(x, y + 1, 6, 2);
      }
  // Low, broad pressure tracks lead off the road and fork at the transmat. They are stamped onto
  // the ground itself, so explosions also cut through the tread marks and the edge markings.
  for (const [tx, tz] of routes) {
    for (let i = 0; i < 162; i++) {
      const { x, z, a } = track(tx, tz, i / 162);
      ctx.save();
      ctx.translate((x + 48) * 16, (z + 145) * 16);
      ctx.rotate(a);
      for (const edge of [-1, 1]) {
        ctx.fillStyle = '#191a2460';
        ctx.fillRect(0, edge * 15 - 4, 4, 8);
        ctx.fillStyle = '#98836488';
        ctx.fillRect(0, edge * 15 - 4, 1, 8);
        if (i % 14 < 9) {
          ctx.fillStyle = '#deac5459';
          ctx.fillRect(0, edge * 31, 5, 2);
        }
      }
      ctx.restore();
    }
  }
  return c;
}
// Metal, scored along the direction of re-entry. A single paint layer is
// sampled across ribbed sections of skin, using the same foundry colors as
// the pressure vessel below it. Panels are lit independently.
/** Paints one of the four 320×224 panels of the hull's plating. */
export type Skin = (n: number) => OffscreenCanvas;
/** The hull's plating. The two waves of wear every panel shares are worked out once, and kept only as long as this. */
export function plating(): Skin {
  const long = new Float64Array(320 * 224),
    cross = new Float64Array(320 * 224);
  for (let y = 0, i = 0; y < 224; y++)
    for (let x = 0; x < 320; x++, i++) {
      long[i] = 3 * sin(x * 0.25 + y * 0.31);
      cross[i] = 3 * sin(x * 0.117 - y * 0.053);
    }
  return (n) => skin(n, long, cross);
}
function skin(n: number, long: Float64Array, cross: Float64Array): OffscreenCanvas {
  const c = rgba(320, 224),
    o = c.getContext('2d')!,
    p = o.createImageData(320, 224);
  const paint = [plate, '#23384b', '#263947', '#30404a'][n]!;
  const raw = parseInt(paint.slice(1), 16),
    base = [raw >> 16, (raw >> 8) & 255, raw & 255];
  for (let y = 0, i = 0; y < 224; y++)
    for (let x = 0; x < 320; x++, i++) {
      const wear = R(-4, 4) + long[i]! + cross[i]! - 0.14 * max(0, y - 144);
      for (let k = 0; k < 3; k++) p.data[4 * i + k] = base[k]! + wear;
      p.data[4 * i + 3] = 255;
    }
  o.putImageData(p, 0, 0);
  const box = (x: number, y: number, w: number, h: number, col: string): void => {
    o.fillStyle = col;
    o.fillRect(x, y, w, h);
  };
  for (let k = 0; k < 5; k++) {
    const x = k * 64;
    box(x, 0, 2, 224, '#0d1721');
    box(x + 2, 0, 1, 224, '#7d878944');
    box(x + 3, 0, 61, 224, pick(['#ccb6870a', '#01041122', '#a6c5c311']));
    for (const j of [4, 58])
      for (const y of [6, 13, 138, 150, 216]) {
        box(x + j, y, 3, 3, '#172335');
        box(x + j + 1, y, 2, 1, '#61777b');
      }
  }
  for (const k of [19, 143, 209]) {
    box(0, k, 320, 2, '#101823');
    box(0, k + 2, 320, 1, '#53616a');
  }
  for (let i = 0; i < 290; i++) {
    const x = floor(R(0, 320)),
      y = floor(R(0, 224));
    box(x, y, floor(R(2, 54)), rand() < 0.8 ? 1 : 3, pick(['#12131a44', '#13172144', '#66574f22', '#ae8f7422']));
  }
  for (let i = 0; i < 25; i++) {
    const x = floor(R(0, 320)),
      y = floor(R(0, 224));
    box(x, y, floor(R(4, 14)), R(1, 3), '#83796388');
  }
  if (n === 2)
    for (let k = 0; k < 5; k++) {
      const x = k * 64;
      box(x + 7, 37, 50, 96, '#6e746966');
      box(x + 6, 35, 50, 96, '#171e23');
      for (let y = 40; y < 128; y += 6) box(x + 9, y, 44, 3, '#314049');
    }
  if (n === 1) for (let x = 10; x < 292; x += 25) box(x, 159, 16, 5, '#c48b4944');
  return c;
}

// A relay district seen over the aqueduct and out past the short side of
// the wreck. Three fabric patterns use matched sill heights. Each pattern
// is a single repeatable 12-storey facade with a non-repeating burn scar.
/** One of the district's four 128×240 facades. */
export function facade(which: number): OffscreenCanvas {
  const c = rgba(128, 240),
    o = c.getContext('2d')!;
  const box = (x: number, y: number, w: number, h: number, color: string): void => {
    o.fillStyle = color;
    o.fillRect(x, y, w, h);
  };
  const palette = ['#656158', '#37424b', '#615049', '#544c48'];
  box(0, 0, 128, 240, palette[which]!);
  for (let y = 0; y < 240; y += 20) {
    box(0, y, 128, 4, '#2a2a2e');
    box(0, y + 1, 128, 1, '#918373');
    for (let x = 2; x < 125; x += 14) {
      const color = rand() < 0.08 ? '#ad6634' : pick(['#151c21', '#1f282b', '#373738', '#28292a']);
      box(x, y + 5, 12, 11, '#15191b');
      box(x + 1, y + 8, 10, 7, color);
      box(x, y + 16, 12, 1, '#807363');
      if (rand() < 0.4) box(x + 2, y + 8, 2, 5, '#9a8b7166');
      if (rand() < 0.16) box(x, y + 4, 13, R(6, 16), '#242426');
      if (which === 3 && x < 49) box(x, y + 3, 12, 17, '#25282d');
    }
    if (y % 60 === 0) box(0, y + 16, 128, 4, '#2c2d30');
  }
  for (const x of [0, 57, 122]) {
    box(x, 0, 6, 240, '#232932');
    box(x, 0, 2, 240, '#a19580');
  }
  for (let i = 0; i < 4; i++) {
    const u = R(16, 110),
      v = R(14, 166),
      r = R(10, 26);
    for (let j = 0; j < 117; j++) {
      const x = u + R(-r, r),
        y = R(-r, 0.6 * r);
      box(floor(x), floor(v + y + (x - u) * 0.31), R(1, 8), R(2, 10), '#1a191882');
    }
  }
  return c;
}

// Indexed dither replaces transparency, preserving hard pixel edges for
// smoke behind actors. The sheets are generated once, no network textures.
const smoke = new Map<number, OffscreenCanvas>();
/** One of the six 80×48 smoke sheets, painted on first use. */
export function wisp(index: number): OffscreenCanvas {
  if (smoke.has(index)) return smoke.get(index)!;
  const canvas = rgba(80, 48),
    ctx = canvas.getContext('2d')!,
    pixels = ctx.createImageData(80, 48);
  const [r, g, b, d] = [
    [124, 100, 78, 0.15],
    [73, 61, 58, 0.86],
    [116, 94, 77, 0.59],
    [178, 125, 86, 0.52],
    [32, 30, 33, 0.81],
    // Dry dirt off a road.
    [101, 90, 71, 0.62],
  ][index]! as [number, number, number, number];
  let v = 3412;
  const roll = (): number => (v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 80 * 48; i++) {
    const x = ((i % 80) - 39.5) / 40,
      y = (floor(i / 80) - 23.5) / 24;
    const fumes =
      1.34 -
      1.95 * (x * x + y * y) +
      0.16 * sin(13 * x + sin(6 * y)) +
      0.19 * cos(13 * y - 4 * x) +
      0.13 * cos(18 * x + 23 * y);
    const n = roll() * 12 - 8 + fumes * 9 + floor((0.2 - y * 0.52 + sin(x * 11 + y * 6) * 0.06) * 5) * 8;
    pixels.data.set(
      [
        r + n,
        g + n,
        b + n,
        (0.45 + 0.09 * cos(x * 41 + y * 39) + 0.1 * sin(x * 14 - y * 28)) * (0.47 + d * 0.64) + 0.62 * (roll() - 0.51) <
        sm((fumes - 0.06) / 0.78) * d
          ? 255
          : 0,
      ],
      i * 4,
    );
  }
  ctx.putImageData(pixels, 0, 0);
  smoke.set(index, canvas);
  return canvas;
}
