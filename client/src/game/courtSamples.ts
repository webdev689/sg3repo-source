// The public city shows the Market’s current uniform and bare banner patch.
// Armory stock belongs to the private conversation with the quartermaster.
import { artPicture } from '../mission/fetch.ts';
import { presets } from '../../../shared/crew/marketBanners.ts';
import { canvas } from '../platform/portrait/pen.ts';
import { marketStock } from './marketStock.ts';

function cut(sheet: ImageBitmap, x: number, y: number, w: number, h: number) {
  const piece = canvas(w, h);
  const ink = piece.getContext('2d')!;
  ink.imageSmoothingEnabled = false;
  ink.drawImage(sheet, x, y, w, h, 0, 0, w, h);
  return piece;
}

/** On arrival and again at the UTC restock. Never reuse a stale or incorrectly sized sheet. */
export async function courtSamples(timeMs: number) {
  const tailored = marketStock('convenience', timeMs);
  const patch = tailored.items.find((item) => item.kind === 'glyph');
  const uniform = tailored.items.find((item) => item.kind === 'outfit');
  const marks = await artPicture('pause/glyphs').catch(() => null);
  try {
    const glyph =
      patch?.kind === 'glyph' && marks?.width === 16 * 32 && marks.height === 10 * 32
        ? cut(marks, patch.id * 32, presets[patch.id]![1] * 32, 32, 32)
        : null;
    return {
      glyph,
      uniform: uniform?.name ?? '',
      outfitId: uniform?.kind === 'outfit' ? uniform.id : undefined,
      emblem: patch?.name ?? '',
      resetsAt: tailored.resetsAt!,
    };
  } finally {
    marks?.close();
  }
}
