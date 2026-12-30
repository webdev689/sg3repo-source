// Sample in local weapon texels. Sway, recoil and a change of screen scale all move the whole painted part.
// Ten exposures a second, like the gun kit. The room owns time, never the phase of a cosmetic.
import type { MovingSkin } from '../../../shared/armory.ts';

export const finishStep = (seconds: number, steady: boolean) => (steady ? 0 : Math.floor(seconds * 10) & 63);

const wave = Float32Array.from({ length: 64 }, (_unused, n) => Math.sin((n * Math.PI) / 32));
const offset = (x: number, y: number) => ((y & 63) << 6) | (x & 63);
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// The workbench's cell noise (tools/guns/page/src/skin.js), wrapped on both axes for a seamless return.
function cell(a: number, b: number) {
  let h = Math.imul(a + 91, 374761393) ^ Math.imul(b + 37, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number, columns: number, rows: number) {
  x *= columns / 64;
  y *= rows / 64;
  const i = Math.floor(x),
    j = Math.floor(y),
    along = ease(x - i),
    across = ease(y - j);
  const key = (a: number, b: number) => cell((i + a) & (columns - 1), (j + b) & (rows - 1));
  return mix(mix(key(0, 0), key(1, 0), along), mix(key(0, 1), key(1, 1), along), across);
}

const field = (sample: (x: number, y: number) => number) =>
  Float32Array.from({ length: 4096 }, (_unused, n) => sample(n & 63, n >> 6));

// The original indigo, violet, rose and blue-white star hues. Two clouds drift at different speeds.
// Stars are fixed to the barrel. Their light waxes and wanes at different phases as the clouds pass.
function nebula() {
  const dust = field((x, y) => {
    const curl = 11 * noise(x, y, 4, 4);
    return noise(x + curl, y + curl, 4, 8) * 0.76 + noise(x, y, 16, 16) * 0.24;
  });
  const stars = field((x, y) => (cell(x + 400, y) < 0.026 ? Math.floor(64 * cell(y, x)) : -1));
  return (x: number, y: number, t: number) => {
    const n = dust[offset(x - t, y)]! * 0.68 + dust[offset(x, y + t)]! * 0.32;
    const star = stars[offset(x, y)]!;
    if (n < 0.63 && star >= 0 && wave[(star + t * 3) & 63]! > 0.15) return wave[(star + t * 3) & 63]! > 0.8 ? 6 : 5;
    return n < 0.28 ? 0 : n < 0.39 ? 1 : n < 0.49 ? 2 : n < 0.61 ? 3 : n < 0.72 ? 4 : 5;
  };
}

// Fractures stay put. The two closest pieces of basalt define each seam. A packet of heat travels
// along the seam, catching on the thinner branching cracks before it cools back to dull red.
function faultline() {
  const cracks = field((x, y) => {
    const along = x / 16 + noise(x, y, 16, 16) * 0.19;
    const across = y / 16 + noise(y, x, 16, 16) * 0.19;
    let near = 9,
      next = 9;
    for (let j = Math.floor(across) - 1; j <= Math.floor(across) + 1; j++)
      for (let i = Math.floor(along) - 1; i <= Math.floor(along) + 1; i++) {
        const east = i + 0.13 + 0.74 * cell(i & 3, j & 3) - along;
        const south = j + 0.13 + 0.74 * cell((j & 3) + 37, i & 3) - across;
        const square = east * east + south * south;
        next = Math.min(next, Math.max(near, square));
        near = Math.min(near, square);
      }
    return Math.sqrt(next) - Math.sqrt(near);
  });
  return (x: number, y: number, t: number) => {
    const edge = cracks[offset(x, y)]!;
    if (edge > 0.21) return edge > 0.32 ? 0 : 1;
    const heat = wave[(x + y - t * 2) & 63]! + 0.48 * wave[(y * 2 - x + t) & 63]! - edge * 6;
    if (edge < 0.062) return heat > 0.53 ? 6 : heat > -0.26 ? 5 : heat > -1 ? 4 : 3;
    return heat > 0.09 ? 4 : heat > -0.6 ? 3 : heat > -1.34 ? 2 : 1;
  };
}

// Opposing currents carry fine bathymetric contours over a deep blue ground.
function undertow() {
  const depth = field((x, y) => 40 * noise(x, y, 4, 4) + 12 * noise(x + 9, y, 8, 8));
  return (x: number, y: number, t: number) => {
    const line =
      Math.floor(y * 2 + depth[offset(x, y)]! + 6 * wave[(2 * x + t) & 63]! + 3 * wave[(3 * x - t) & 63]! - t) & 63;
    if ((line & 15) < 2) return line < 2 ? 6 : 4;
    return line < 5 ? 5 : line < 16 ? 3 : line < 32 ? 2 : line < 48 ? 1 : 0;
  };
}

const patterns = { nebula, faultline, undertow };
// Each row holds the paint at medium exposure and the minimum light of the luminous seam.
const inks = {
  nebula: ['171838', '2c2c76', '623ab0', '9b48b5', 'd963bb', 'fba8dc', 'a8d6ff'],
  faultline: ['383d49', '613841', '853430', 'c33920', 'ff5b21', 'ff9730', 'ffeb9a'],
  undertow: ['0e2947', '174d6b', '13667b', '138682', '4bc6bd', '5fddd0', 'd4fff1'],
};
function paint(skin: MovingSkin) {
  const tones = new Uint32Array(256 * 7);
  for (const [i, hex] of inks[skin].entries()) {
    const rgb = Number.parseInt(hex, 16);
    const lift = [0, 0, 0, 0.06, 0.24, 0.44, 0.73][i]!;
    for (let lum = 0; lum < 256; lum++) {
      const channel = (value: number) =>
        Math.round(lum < 100 ? value * mix(lift, 1, lum / 100) : mix(value, 255, (lum - 100) / 155));
      tones[(i << 8) | lum] =
        0xff000000 | channel(rgb >>> 16) | (channel((rgb >>> 8) & 255) << 8) | (channel(rgb & 255) << 16);
    }
  }
  const design = patterns[skin]();
  return (lum: number, x: number, y: number, step: number) => tones[(design(x, y, step) << 8) | lum]!;
}
const paints: Partial<Record<MovingSkin, ReturnType<typeof paint>>> = {};

/** A nonzero sample is the light falling on one paintable metal texel.
 * Resolve coverage once when a held weapon is equipped. The eight-bit light
 * is all three patterns need through every exposure of that pose. */
export function finishLight(pixel: number) {
  if (pixel >>> 24 !== 255) return 0;
  const lum = (77 * (pixel & 255) + 150 * ((pixel >>> 8) & 255) + 29 * ((pixel >>> 16) & 255)) >>> 8;
  return lum < 16 || lum > 222 ? 0 : lum;
}

export function finishPaint(finish: MovingSkin) {
  return (paints[finish] ??= paint(finish));
}

/** Unmasked edges, polished lips and deep cuts retain the authored colour. */
export function movingMetal(pixel: number, finish: MovingSkin, x: number, y: number, step: number) {
  const light = finishLight(pixel);
  return light ? finishPaint(finish)(light, x, y, step) : pixel;
}
