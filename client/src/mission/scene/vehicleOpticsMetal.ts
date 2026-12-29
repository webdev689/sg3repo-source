// The gun stations share their fasteners and painted steel with one another, and use the field's
// own pixel painter, iron colours, seeded noise and the Mastiff's material swatches.
import { painter, type Painter } from '../arms/painter.ts';
import { iron, rgba } from '../field/kit.ts';
import { rng } from '../ordnance/kit.ts';
import { amber, chrome, edge, iron as steel, paint, signal } from '../vehicles/mastiffMetal.ts';
import type { VehicleState } from '../../rules/vehicles.ts';

// Pixel marks use the same brush as the weapon panel. Numerals use its display layer at native resolution.
export function casePen(ctx: OffscreenCanvasRenderingContext2D) {
  return painter(
    {
      rect(x, y, w, h, colour) {
        ctx.fillStyle = colour;
        ctx.fillRect(x, y, w, h);
      },
      icon() {},
    },
    { glyphs: {} },
  );
}

export type Frame = VehicleState['frame'];
const hex = (colour: number) => '#' + colour.toString(16).padStart(6, '0');
export const rim = hex(chrome),
  orange = hex(signal),
  lead = '#10151a',
  black = '#06090d',
  gasket = '#202628';
export const finishes = {
  meerkat: { plate: '#52594a', high: '#9b9f84', low: '#272e28', trim: hex(amber) },
  mastiff: { plate: hex(paint), high: hex(edge), low: hex(steel), trim: orange },
  panther: { plate: iron[3]!, high: '#94a6a4', low: iron[0]!, trim: '#54b4ac' },
};
export type Finish = (typeof finishes)[Frame];
let scuffs: OffscreenCanvas | undefined;
function weathering() {
  if (scuffs) return scuffs;
  const tile = rgba(149, 107),
    ink = tile.getContext('2d')!,
    rand = rng(483);
  for (const colour of ['#05050949', '#ffefc512']) {
    ink.fillStyle = colour;
    for (let i = 0; i < 890; i++) {
      const wide = i % 13 ? 1 : 1 + Math.floor(rand() ** 2 * 10);
      ink.fillRect(Math.floor(rand() * tile.width), Math.floor(rand() * tile.height), wide, 1);
    }
  }
  return (scuffs = tile);
}

export function sprite(w: number, h: number, build: (pen: Painter) => void) {
  const canvas = rgba(w, h),
    ctx = canvas.getContext('2d')!;
  const p = casePen(ctx);
  build(p);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = ctx.createPattern(weathering(), 'repeat')!;
  ctx.fillRect(0, 0, w, h);
  return canvas;
}

/** A solid face between two edges. The width changes each row, but each row stays on the field's pixel grid. */
export function face(
  p: Painter,
  y: number,
  end: number,
  left: number,
  right: number,
  l: number,
  r: number,
  tone: string,
) {
  for (let i = y; i < end; i++) {
    const f = (i - y) / (end - y);
    const x = Math.round(left + f * (l - left));
    p.box(x, i, Math.round(right + f * (r - right)) - x, 1, tone);
  }
}

export function bolt(p: Painter, x: number, y: number, r = 4) {
  p.circle(x, y + 1, r + 1, '#060a0e');
  p.circle(x, y, r, '#666e6c');
  p.circle(x, y + 1, r - 1, '#333b3c');
  p.box(x - r + 1, y - r + 1, 2 * r - 2, 1, '#acb0a6');
  p.box(x - r + 2, y, 2 * r - 3, 1, black);
  p.dot(x - r + 1, y, rim);
}

/** A round alloy collar with a ribbed rubber skirt and a recessed lens. */
export function socket(p: Painter, x: number, y: number, r: number, tint: string) {
  p.circle(x, y + 2, r + 2, black);
  p.circle(x, y, r, lead);
  p.arc(x, y, r, -1.9, 1.15, '#7a8381');
  for (let i = 0; i < 32; i++) {
    const a = (Math.PI * i) / 16;
    p.line(
      x + Math.sin(a) * (r - 1),
      y - Math.cos(a) * (r - 1),
      x + Math.sin(a) * (r - 4),
      y - Math.cos(a) * (r - 4),
      i % 4 ? '#455050' : tint,
    );
  }
  p.circle(x, y, r - 5, black);
  p.arc(x, y, r - 6, 0.65, 3.9, '#697571');
  p.circle(x, y, r - 7, '#122127');
  p.arc(x, y, r - 9, -1.25, 0.21, '#526468');
  p.arc(x, y, r - 8, 2.5, 3.7, '#2e4848');
  p.line(x - r + 10, y - 2, x - 2, y - r + 10, '#b1e3f542');
  p.box(x - 5, y - r + 10, 4, 1, '#cbe3eb73');
}

/** The ribs on a sliding cover. */
export function grille(p: Painter, x: number, y: number, count: number, height: number) {
  p.bevel(x - 4, y - 3, count * 5 + 6, height + 7, 3, black, gasket);
  for (let i = 0; i < count; i++) {
    p.box(x + i * 5, y, 3, height, black);
    p.box(x + i * 5 + 3, y + 1, 1, height, '#51595a');
    p.box(x + i * 5, y + height, 3, 1, '#858881');
  }
}
