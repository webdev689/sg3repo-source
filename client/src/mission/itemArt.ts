// The items' pictures on a canvas, from the sheet the pages show theirs from (`platform/loot.ts`).
import { itemCell, itemSide, type ItemArt } from '../platform/loot.ts';
import { artPicture, retryMs } from './fetch.ts';

type Pen = Pick<OffscreenCanvasRenderingContext2D, 'drawImage' | 'imageSmoothingEnabled' | 'imageSmoothingQuality'>;
let sheet: ImageBitmap | undefined;
let askAt = -Infinity;

/** Fetches the sheet once, and again a while after a failure. */
export function loadItems(): void {
  if (sheet || performance.now() < askAt) return;
  askAt = Infinity;
  artPicture('mission/items/icons').then(
    (found) => {
      sheet = found;
    },
    (cause: unknown) => {
      askAt = performance.now() + retryMs;
      console.warn("Could not load the items' pictures:", cause);
    },
  );
}

/** Draws an item `size` across with its corner at (x, y). False while its sheet is on the way. */
export function drawItem(ctx: Pen, kind: ItemArt, tier: number, x: number, y: number, size: number): boolean {
  loadItems();
  if (!sheet) return false;
  // The sheet holds its pixels larger than any place shows them, so they stay even as they are brought down.
  const times = sheet.height / itemSide;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sheet, itemCell(kind, tier) * times, 0, sheet.height, sheet.height, x, y, size, size);
  ctx.imageSmoothingEnabled = smooth;
  return true;
}
