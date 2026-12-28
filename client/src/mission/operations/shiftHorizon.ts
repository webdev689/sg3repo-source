// Four headings share one climate. Rooms and corridors facing the same direction
// share the same landscape. A station instead samples a continuous orbital sphere.
import type { ExpeditionPlan, Side } from './expeditionPlan.ts';
import { orbitPicture } from '../render/orbitGlass.ts';
import { brush, mast, type Brush } from './shiftBrush.ts';
import { landingIndex } from './shiftBearing.ts';
import { surface } from './shiftSurface.ts';
import { tone } from './ecology.ts';
import { sides } from './shiftKit.ts';

const width = 960,
  height = 320;
// The far haulage line sags between two anchor piers. One car has no cabin lights.
function tram(b: Brush, accent: string) {
  const { rect, line, glow } = b;
  const iron = '#101b26';
  const wire = (x: number) => 85 + 55 * Math.sin((Math.PI * x) / width) + x * 0.023;
  for (let x = 0; x < width; x++) {
    rect(x, wire(x), 1, 2, iron);
    rect(x, wire(x) - 8, 1, 1, '#18202a');
  }
  for (const x of [188, 328, 511, 666, 854]) {
    const y = wire(x);
    rect(x - 6, y - 3, 12, 4, iron);
    line(x, y, x + 5, y + 15, 2, iron);
    line(x, y, x - 5, y + 15, 2, iron);
    rect(x - 15, y + 13, 30, 4, iron);
    rect(x - 13, y + 17, 26, 13, iron);
    rect(x - 10, y + 30, 20, 3, iron);
    if (x === 511) continue;
    for (let k = -10; k < 10; k += 7) rect(x + k, y + 18, 6, 5, accent);
    glow(x, y + 21, 17, accent + '41');
  }
  for (const x of [112, 778]) {
    const y = wire(x);
    rect(x - 21, y - 8, 44, 9, iron);
    for (const s of [-1, 1]) {
      line(x + 4 * s, y, x + 27 * s, height, 6, iron);
      for (let j = 0; j < 5; j++) {
        const h = (height - y) / 5;
        line(x + 2 + s * (4 + 4.6 * j), y + j * h, x + 2 - s * (4 + 4.6 * (j + 1)), y + (j + 1) * h, 2, iron);
      }
    }
    mast(b, x, y - 7, 43, iron, accent);
  }
}

// Counterweighted cages in the ice shaft. One has passed the landing, the other is waiting below it.
function cages(b: Brush) {
  const { rect, line, glow } = b;
  const iron = '#0f2b44';
  for (const [x, y] of [
    [339, 162],
    [654, 225],
  ] as const) {
    for (const s of [-1, 1]) {
      rect(x + 24 * s, 0, 3, height, iron);
      rect(x + 24 * s, 0, 1, height, '#89ced6');
      rect(x + 3 * s, 0, 2, y - 32, iron);
      line(x + 3 * s, y - 34, x + 20 * s, y - 17, 3, iron);
      rect(x + 17 * s, y - 15, 4, 40, iron);
    }
    rect(x - 25, y - 17, 52, 6, iron);
    rect(x - 21, y - 11, 42, 22, '#194663b3');
    rect(x - 22, y + 11, 46, 14, iron);
    for (let i = -2; i <= 2; i++) rect(x + i * 7, y - 14, 2, 26, iron);
    rect(x - 22, y + 15, 4, 6, '#ffa968');
    rect(x - 25, y + 25, 52, 3, iron);
    rect(x - 9, y + 26, 18, 3, '#e5ffff');
    glow(x, y + 31, 29, '#a0f8ff6d');
  }
  rect(0, 226, 274, 3, iron);
  rect(0, 194, 314, 7, iron);
  rect(0, 177, 314, 2, iron);
  for (let x = 0; x < 314; x += 30) {
    rect(x, 177, 2, 17, iron);
    line(x, 198, x - 30, 226, 4, iron);
    line(x - 30, 226, x - 47, 198, 3, iron);
    rect(x + 3, 193, 12, 2, '#ffb95b');
  }
}

// The catwalk has torn away at its centre. Vines follow the handrail down into the sump.
function catwalk(b: Brush) {
  const { r, rect, line, glow } = b;
  const iron = '#1b2926';
  for (const s of [-1, 1]) {
    const edge = s === 1 ? 588 : 412;
    const sag = s === 1 ? 1 : 2;
    const deck = (i: number) => 208 - 0.125 * i + sag * Math.max(0, 74 - i) * 0.54;
    for (let i = 0; i < 574; i++) {
      const x = edge + s * i,
        y = deck(i);
      rect(x, y, 1, 6, iron);
      rect(x, y - 18, 1, 2, iron);
      if (i % 20 === 0) rect(x, y - 17, 2, 19, iron);
      if (i % 87 === 36) {
        rect(x, 0, 2, y, iron);
        rect(x - 6, y - 5, 13, 3, '#ffc475');
        glow(x, y - 4, 21, '#ffae3957');
      }
      if (r() < 0.42) rect(x, y - 18 - r() * 4, 3, 6, '#273b25');
      if (r() < 0.09) line(x, y, x - 1, y + 13 + 37 * r(), 1, '#283a2a');
    }
  }
}

function workings(b: Brush, plan: ExpeditionPlan, side: Side) {
  const { variant, province } = plan;
  const rock = (value: number) => '#' + tone(value, province.land[3], 0.36).toString(16).padStart(6, '0');
  const { r, n, rect, sky, line, glow } = b;
  const basalt = variant === 0,
    ice = variant === 1;
  const edge = ['#ffb54e', '#bdffff', '#dfeb96'][variant]!;
  if (basalt) sky(rock(0x291524), rock(0xc95527), '#ffb740');
  else if (ice) sky(rock(0x113f65), '#9ee7ef', rock(0x4b99c6));
  else sky(rock(0x10282c), '#bbd694', rock(0x64836a));
  // A fault in the distant vault. Sheaves of light spill down through the ice and root canopy.
  if (!basalt) {
    for (let i = 0; i < 35; i++) {
      const x = r() * width;
      line(x - 85, 0, x, 247, 3 + Math.floor(14 * r()), ice ? '#d5ffff04' : '#ecffb803');
    }
  }
  for (let j = 0; j < 3; j++) {
    const shade = ['#172a4048', '#0c1a2d74', '#081527ad'][j]!;
    for (let x = -8; x < width;) {
      const w = basalt ? 8 + Math.floor(39 * r()) : 5 + Math.floor(14 * r());
      const arch = Math.cos(x / 92 + j * 0.64);
      const y = 166 + 34 * j + arch * 36 + 54 * (n(x, 17, 87, j) - 0.5) + r() * 24;
      const top = 101 - 27 * j + arch * 31 + 22 * r() + 38 * (n(x, 86, 61) - 0.5) - (ice ? 36 : 0);
      rect(x, y, w, height - y, shade);
      rect(x, 0, w, top, shade);
      if (basalt) {
        for (let i = 0; i < 4; i++) {
          const chip = (n(x + i * 3, top, 6) * 0.8 + 0.2) * w;
          rect(x + (i * w) / 4, top - 1, w / 4 + 1, 3 + chip * 0.29, shade);
        }
        rect(x, y, w, 3, edge + '90');
        rect(x, y + 3, w * 0.36, 104, '#fc753527');
        rect(x + w * 0.69, y + 4, w * 0.3, 104, '#24152350');
        if (r() < 0.21) {
          rect(x, y, 2, height - y, '#ff992fce');
          glow(x, y, 39, '#ff852e8b');
        }
      } else if (ice) {
        const size = 18 + Math.floor(52 * r());
        const drift = (n(x, 4, 143) - 0.5) * size * 0.3;
        for (let k = 0; k < size; k += 2) {
          const u = x + (drift * k) / size;
          const span = w * (1 - k / size);
          rect(u, top + k - 1, span, 2, '#264e72');
          rect(u, top + k - 1, span * 0.34, 2, '#518daf');
          if (n(x, j, 35) > 0.51) rect(u, top + k - 1, 2, 2, edge + 'b3');
        }
        line(x, y, x + w * 0.49, y - 32 * r(), 4, '#5da9ca');
        rect(x, y, w, 3, edge + '72');
      } else {
        for (let i = 0; i < 4; i++) rect(x + r() * w, y - 6 * r(), w * 0.61, 13, '#1e402c5a');
        const end = top + 19 + 92 * r();
        line(x, top, x + 3, end, 1, '#1a3835b3');
        if (r() < 0.4) rect(x + 2, end, 3, 4, edge);
      }
      x += w;
    }
  }
  if (basalt) {
    for (const x of [251, 463, 696]) {
      rect(x, 202, 5, 118, '#ffb654');
      rect(x - 2, 228, 2, 91, '#ff7936');
      glow(x, 241, 107, '#ff8a229a');
      for (let k = 0; k < 9; k++) glow(x + 18 * Math.sin(k * 0.8), 221 - 8 * k, 10 + k * 4, '#ffb99513');
    }
  } else if (ice) {
    glow(577, 120, 152, '#c9ffffb4');
    for (let j = 0; j < 7; j++) {
      const x = 220 + 73 * j + r() * 60;
      line(x - 95, 0, x, 194, 7, '#d0f3ff06');
    }
  } else {
    for (const x of [172, 306, 704, 833]) {
      const bend = x + Math.round(84 * r() - 42),
        fork = 72 + 77 * r();
      line(x, 0, bend, fork, 18, '#1a2e29');
      for (const s of [-1, 1]) {
        const foot = x + Math.floor(43 * r() + 20) * s;
        const joint = foot + 26 * s;
        line(bend + 4, fork + 2, foot, 194, 9, '#18292a');
        line(foot, 194, joint, height, 9, '#172426');
        line(bend + 8, fork, foot - 19 * s, 186, 3, '#274436');
        line(foot - 19 * s, 186, joint + 27, height, 3, '#233f32');
        for (let i = 0; i < 28; i++) rect(bend + r() * 22, fork - 19 + r() * 39, 6, 3, r() < 0.08 ? edge : '#304730');
      }
    }
    glow(447, 146, 155, '#ebff9564');
  }
  for (let i = 0; i < 136; i++) {
    const x = width * r(),
      y = 50 + r() * 246;
    rect(x, y, 1 + r(), 1 + r() * 3, edge);
    if (i % 6 === 0) glow(x, y, 6, edge + '66');
  }
  // A cross section of the cut is visible on the service side. The working
  // face opposite has the tram, cage or catwalk, never another copy of it.
  if (side === 'S' || side === 'W') {
    for (let i = 0; i < 37; i++) {
      const u = i * 27,
        height = 54 + r() * 42;
      const start = 216 + n(u, 38, 98) * 44;
      rect(u, start, 27, height + 100, rock(0x18232b));
      rect(u, start, 27, 3, rock(0x576069));
      if (i % 5 === 1) {
        line(u, start, u - 7, start - 65, 4, '#25323b');
        line(u - 7, start - 65, u + 5, start - 65, 3, edge);
        glow(u + 4, start - 65, 17, edge + '74');
      }
    }
    return;
  }
  if (basalt) tram(b, edge);
  else if (ice) cages(b);
  else catwalk(b);
}

// Keep a bounded working set when switching worlds in the same process. Batches
// retain their own pictures until the renderer retires them.
const pictures = new Map<string, OffscreenCanvas>();
export function horizon(plan: ExpeditionPlan, side: Side) {
  const { province, site, variant } = plan;
  if (site === 'derelict') return orbitPicture(province.id);
  const key = [
    province.id,
    site === 'wreck' ? plan.at : '',
    site,
    variant,
    side,
    site === 'wreck' && plan.seed >= 109,
  ].join('/');
  const held = pictures.get(key);
  if (held) return held;
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  let seed = 420 + variant;
  for (const letter of province.id) seed = Math.imul(seed, 31) + letter.charCodeAt(0);
  // Different landings used to change the sky above an identical ridge.
  // Keep the terrain fixed across difficulties, rooms and visits to the same district.
  if (site === 'wreck') seed ^= Math.imul(Math.max(0, landingIndex(province, plan.at)), 0x65f4a7c1);
  const b = brush(ctx, seed + Math.imul(12289, sides.indexOf(side)));
  if (site === 'cave') workings(b, plan, side);
  else surface(b, plan, side);
  pictures.set(key, canvas);
  if (pictures.size > 8) pictures.delete(pictures.keys().next().value!);
  return canvas;
}
