// Pixel lettering and painted enamel on the original High Market awnings.
// These are in-world decals in the scene atlas, sampled by the same nearest filter as the faction signs.
import { districts } from '../../../shared/crew/districts.ts';
import type { MovingSkin } from '../../../shared/armory.ts';
import { finishCanLayers } from '../platform/finishCan.ts';
import { panels, relayColors } from '../platform/relay.ts';
import { marketNames } from '../platform/market.ts';
import { atelierPlot } from './marketPlan.ts';
import { finish, marks } from '../platform/marketSigns.ts';
import type { City, Rect } from './raumData.ts';

export { finish, marks };
export const factionServices = 'TRADE / RECRUITS';

type Pen = OffscreenCanvasRenderingContext2D;

const capitals: Record<string, number[]> = {
  A: [126, 9, 9, 9, 126],
  B: [127, 73, 73, 73, 54],
  C: [62, 65, 65, 65, 34],
  D: [127, 65, 65, 65, 62],
  E: [127, 73, 73, 73, 65],
  F: [127, 9, 9, 9, 1],
  G: [62, 65, 73, 73, 122],
  H: [127, 8, 8, 8, 127],
  I: [65, 65, 127, 65, 65],
  J: [32, 64, 65, 63, 1],
  K: [127, 8, 20, 34, 65],
  L: [127, 64, 64, 64, 64],
  M: [127, 2, 12, 2, 127],
  N: [127, 6, 8, 48, 127],
  O: [62, 65, 65, 65, 62],
  P: [127, 9, 9, 9, 6],
  Q: [62, 65, 81, 33, 94],
  R: [127, 9, 25, 41, 70],
  S: [38, 73, 73, 73, 50],
  T: [1, 1, 127, 1, 1],
  U: [63, 64, 64, 64, 63],
  V: [31, 32, 64, 32, 31],
  W: [63, 64, 56, 64, 63],
  X: [99, 20, 8, 20, 99],
  Y: [3, 4, 120, 4, 3],
  Z: [97, 81, 73, 69, 67],
  ' ': [],
  '/': [64, 48, 8, 6, 1],
};

const cream = '#ffebc2';
function label(pen: Pen, text: string, x: number, y: number, scale: number, color: string, advance = 6) {
  pen.fillStyle = color;
  const start = Math.floor(x - (((text.length - 1) * advance + 5) * scale) / 2);
  let position = 0;
  for (const glyph of text) {
    const columns = capitals[glyph] ?? [];
    for (let i = 0; i < columns.length; i++) {
      const left = start + (position + i) * scale;
      for (let j = 0; j < 7; j++) if (columns[i]! & (1 << j)) pen.fillRect(left, y + j * scale, scale, scale);
    }
    position += advance;
  }
}

function crest(pen: Pen, x: number, y: number, color: string) {
  pen.fillStyle = color;
  for (const [row, bits] of marks.atelier.entries()) {
    for (let i = 0; i < 11; i++) if (bits & (1 << i)) pen.fillRect(x - 11 + i * 2, y - 11 + row * 2, 2, 2);
  }
}

function panel(ctx: Pen, region: Rect | undefined, paint: (w: number, h: number) => void) {
  if (!region) return;
  const [x, y, w, h] = region;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  paint(w, h);
  ctx.restore();
}

// The original decals are 216 × 40 on the lintel, 144 × 30 below the
// worktop and 224 × 128 behind the clerk. Draw at native texel centres.
function enamel(pen: Pen) {
  return (color: string, x: number, y: number, w = 1, h = 1) => {
    pen.fillStyle = color;
    pen.fillRect(x, y, w, h);
  };
}
type Paint = ReturnType<typeof enamel>;

function star(paint: Paint, x: number, y: number, radius: number, color: string) {
  for (let row = -radius; row <= radius; row++) {
    const size = Math.floor((radius - Math.abs(row)) ** 2 / radius);
    paint(color, x - size, y + row, 2 * size + 1);
  }
}

function fascia(pen: Pen) {
  const paint = enamel(pen);
  const [base, mid, trim, accent] = finish.atelier;
  paint(base, 0, 0, 216, 40);
  paint(mid, 2, 2, 212, 36);
  paint(base, 4, 5, 208, 30);
  for (const x of [17, 199]) {
    crest(pen, x, 20, accent);
    for (const y of [3, 36]) star(paint, x, y, 3, cream);
  }
  for (const y of [3, 36]) paint(trim, 24, y, 168);
  label(pen, marketNames.atelier.toUpperCase(), 108, 7, 2, cream);
  label(pen, 'DAILY COSMETICS', 108, 25, 1, accent);
}

function plinth(pen: Pen) {
  const paint = enamel(pen);
  const [base, mid, trim, accent] = finish.atelier;
  paint(base, 0, 0, 144, 30);
  paint(mid, 0, 1, 144, 28);
  for (const y of [3, 26]) paint(accent, 0, y, 144);
  for (let x = 0; x < 144; x++) {
    const inset = Math.abs((x % 18) - 9);
    paint(trim, x, 6 + inset, 1, 2);
    paint(trim, x, 22 - inset, 1, 2);
  }
  for (let x = 9; x < 144; x += 18) star(paint, x, 15, 4, accent);
  paint(base, 56, 1, 32, 28);
  crest(pen, 72, 15, accent);
}

// Reclaim the west bay's retired inset for the public interface. All eight
// terminals read this one patch and the same separately refreshed samples.
function services(pen: Pen) {
  const paint = enamel(pen);
  const teal = '#8bebda';
  paint('#0b1f2b', 0, 0, 224, 128);
  for (let row = 0; row < 128; row += 4) paint('#102c37', 0, row, 224, 1);
  label(pen, 'SOL MEMORIAL', 112, 9, 2, cream, 7);
  for (const x of [13, 211]) star(paint, x, 16, 8, teal);
  const insets = ['#143538', '#302640', '#3b2e27', '#16314b'];
  for (const [i, title] of panels.entries()) {
    const x = 4 + (i % 2) * 110,
      y = i < 2 ? 32 : 80;
    const tone = relayColors[i]!,
      inset = insets[i]!;
    paint(inset, x, y, 106, 44);
    paint(tone, x, y + 4, 2, 36);
    paint(tone, x + 2, y + 2, 12, 2);
    paint(tone, x + 96, y + 40, 8, 2);
    const centerX = x + 53,
      centerY = y + 15;
    if (i === 0) {
      // One commander in front of two shoulders.
      for (const offset of [-10, 10]) {
        paint(tone, centerX + offset - 2, centerY - 5, 5, 5);
        paint(tone, centerX + offset - 3, centerY + 2, 7, 4);
      }
      paint(tone, centerX - 3, centerY - 8, 7, 7);
      paint(inset, centerX - 2, centerY - 6, 5, 2);
      paint(tone, centerX - 5, centerY + 1, 11, 6);
    } else if (i === 1) crest(pen, centerX, centerY, tone);
    else if (i === 2) {
      star(paint, centerX, centerY - 2, 9, tone);
      for (const side of [-1, 1]) {
        paint(tone, centerX + side * 10 - 1, centerY - 7, 2, 10);
        for (let j = 0; j < 4; j++) paint(tone, centerX + side * (10 - j) - 1, centerY + 3 + j, 2, 2);
      }
      paint(tone, centerX - 8, centerY + 8, 17, 2);
    } else {
      paint(tone, centerX - 12, centerY - 7, 25, 16);
      paint(inset, centerX - 10, centerY - 5, 21, 12);
      for (let column = -10; column <= 10; column++)
        paint(tone, centerX + column, centerY + 1 - Math.floor(Math.abs(column) * 0.7), 1, 2);
    }
    label(pen, title.toUpperCase(), centerX, y + 30, 1, tone, 7);
  }
}

export function marketSigns(pen: Pen, tex: City['tex']) {
  // The four original workshop desks have a baked pledge instruction. Preserve
  // each colored rim while replacing its lettering with the gate’s services.
  for (const index of districts.keys())
    panel(pen, tex['st' + index + '-service'], (width, height) => {
      pen.fillStyle = '#161923';
      pen.fillRect(0, 2, width, height - 4);
      label(pen, factionServices, width / 2, (height - 7) / 2, 1, cream, 8);
    });
  panel(pen, tex['market.back0'], () => services(pen));
  panel(pen, tex['market.awning' + atelierPlot], () => fascia(pen));
  panel(pen, tex['market.counter' + atelierPlot], () => plinth(pen));
  panel(pen, tex['market.back' + atelierPlot], () => fittings(pen));
}

export interface CounterArt {
  outfit: OffscreenCanvas | null;
  uniform: string;
  glyph: OffscreenCanvas | null;
  emblem: string;
  swatch: OffscreenCanvas | null;
  finishName: string;
  animated?: { id: MovingSkin; name: string };
}

function fittings(pen: Pen, art?: CounterArt) {
  const paint = enamel(pen);
  const [base, mid, trim, accent] = finish.atelier;
  paint(base, 0, 0, 224, 128);
  // Keep the middle clear behind the seller. The left sample uses the commander's
  // fitted rig, the right samples use the live banner and finish sheets.
  for (const [i, name] of [art?.uniform, art?.emblem, art?.finishName].entries()) {
    const centre = i === 0 ? 53 : 171;
    const left = centre - 50;
    const top = i < 2 ? 4 : 65;
    const height = i === 0 ? 113 : 55;
    paint(mid, left, top, 100, height);
    for (let x = left + 4; x < left + 98; x += 6) paint('#325465', x, top, 2, height);
    for (const x of [left, left + 98]) paint(trim, x, top, 2, height);
    paint(base, left + 2, top + 1, 96, 13);
    paint(accent, left + 2, top, 96);
    paint(trim, left + 2, top + 14, 96);
    // The field and Atelier names need seven and nine letters respectively.
    if (i === 2 && art?.animated) {
      label(pen, art.finishName.toUpperCase(), 144, top + 4, 1, cream);
      label(pen, art.animated.name.toUpperCase(), 193, top + 4, 1, cream);
      paint(trim, 165, top + 1, 1, height - 1);
    } else {
      label(pen, (name || '').toUpperCase(), centre, top + 4, 1, cream);
      for (const x of [left + 10, left + 89]) star(paint, x, top + 28, 3, accent);
    }
    paint(accent, left, top + height, 100);
  }
  if (art?.outfit) pen.drawImage(art.outfit, 17, 20, 72, 96);
  if (art?.glyph) pen.drawImage(art.glyph, 155, 23, 32, 32);
  if (art?.swatch) pen.drawImage(art.swatch, art.animated ? 128 : 153, 84, 32, 32);
  if (art?.animated) {
    // Stamp the inventory tin only when this shelf changes. The moving weapon preview belongs at the counter.
    pen.save();
    pen.translate(177, 84);
    pen.scale(32 / 48, 32 / 48);
    for (const [color, path] of finishCanLayers(art.animated.id)) {
      pen.fillStyle = '#' + color;
      pen.fill(new Path2D(path));
    }
    pen.restore();
  }
  for (let i = 0; i < 10; i++) {
    const x = 9 + i * 21;
    paint(['#a5535b', '#e6af69', '#71a3a9', '#558473', '#b78ca9'][i % 5]!, x, 122, 18, 5);
    paint(cream, x + 12, 122, 2, 5);
  }
}

// The public display never receives storage records, purchases or personal balances.
export function refreshDisplays(queue: GPUQueue, atlas: GPUTexture, tex: City['tex'], art: CounterArt) {
  const rect = tex['market.back' + atelierPlot];
  if (!rect) return;
  const [x, y, w, h] = rect;
  const board = new OffscreenCanvas(w, h);
  const pen = board.getContext('2d')!;
  pen.imageSmoothingEnabled = false;
  fittings(pen, art);
  queue.copyExternalImageToTexture({ source: board }, { texture: atlas, origin: [x, y] }, [w, h]);
}
