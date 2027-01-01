import { patch } from '../../platform/unionWear.ts';
import type { Sigil } from '../../../../shared/union/types.ts';
import type { patternOf } from '../../platform/liveries.ts';
import { newCanvas, paper } from './ink.ts';
import type { Materials } from './pixels.ts';

export type Pattern = ReturnType<typeof patternOf>['id'];

/** One half-wrap, roof centreline to keel. X is distance aft, Y travels
 * down the shoulder and flank. The shader folds the strip onto both sides.
 * Leave the original paint bands, service hatches and portholes intact. */
export function markings(colors: Materials['colors'], pattern: Pattern, emblem?: ImageBitmap | null, sigil?: Sigil) {
  const c = paper(newCanvas(1024, 176));
  const paint = colors['paint']!,
    dark = colors['paintDark']!,
    stripe = colors['stripe']!;
  c.save();
  c.scale(44, 30);
  c.translate(9, 0);
  c.beginPath();
  c.rect(-9, 0, 20, 6);
  c.clip();
  function panel(ink: string, ...points: number[]) {
    c.fillStyle = ink;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
    c.closePath();
    c.fill();
  }
  function band(start: number, width: number, slope: number, ink: string) {
    const end = start + slope;
    panel(ink, start, 0, start + width, 0, end + width, 5.9, end, 5.9);
  }
  if (pattern === 'bands') {
    for (const x of [-7.9, 4.4]) {
      band(x - 0.15, 0.09, 2.48, stripe);
      band(x, 1.56, 2.48, paint);
      band(x + 1.56, 0.16, 2.48, dark);
      band(x + 1.85, 0.39, 2.48, paint);
      band(x + 2.34, 0.14, 2.48, stripe);
    }
  } else if (pattern === 'chevron') {
    // Each point meets its opposite across the spine, then turns toward the bow at the window belt.
    for (const start of [-8.2, -5.57, 3.8]) {
      for (const [offset, width, ink] of [
        [0, 1.05, paint],
        [1.05, 0.13, dark],
        [1.3, 0.21, stripe],
      ] as const) {
        const a = start + offset,
          b = a + width;
        panel(ink, a, 0, b, 0, b + 1.57, 3, b, 6, a, 6, a + 1.57, 3);
      }
    }
  } else if (pattern === 'dazzle') {
    for (const x of [-8.55, -1.15, 5.55]) {
      panel(paint, x, 0, x + 3.9, 0, x + 1.6, 2.42, x + 3.5, 4.88, x, 3.52);
      panel(dark, x, 1.34, x + 2.74, 0, x + 0.88, 2.64);
      panel(stripe, x, 3.52, x + 1.6, 2.42, x + 0.82, 3.87);
      panel(paint, x + 4.92, 0, x + 6.54, 0, x + 5.34, 1.82, x + 6.36, 4.14, x + 2.93, 2.63);
      panel(dark, x + 4.83, 2, x + 6.65, 1.22, x + 5.66, 2.98);
      panel(stripe, x + 2.35, 1.89, x + 4.19, 0, x + 4.6, 0);
      panel(paint, x + 0.61, 5.9, x + 3.67, 4.29, x + 5.59, 5.9);
    }
  }
  c.restore();
  if (emblem) c.drawImage(emblem, 896, 0, 120, 120);
  if (sigil) patch(c, sigil, 896, 124, 50);
  return { x: 0, y: 336, image: c.getImageData(0, 0, 1024, 176) };
}
