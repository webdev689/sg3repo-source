// The items' pictures on a canvas, from the sheet the pages show theirs from (`platform/loot.ts`).
import { droneArt } from '../platform/droneArt.ts';
import { isDrone } from '../../../shared/crew/supplies.ts';
import { gradeInk, itemCell, itemSide, type ItemArt } from '../platform/loot.ts';
import { supplyTier } from '../platform/supplyGrades.ts';
import { artPicture, retryMs } from './fetch.ts';

type Pen = Pick<
  OffscreenCanvasRenderingContext2D,
  'drawImage' | 'imageSmoothingEnabled' | 'imageSmoothingQuality' | 'fillRect' | 'fillStyle'
>;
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
  if (isDrone(kind)) {
    const previous = ctx.fillStyle;
    const k = size / itemSide;
    droneArt(kind, tier, (ink, u, v, w, h) => {
      ctx.fillStyle = ink;
      const left = Math.round(u * k),
        top = Math.round(v * k);
      ctx.fillRect(x + left, y + top, Math.round((u + w) * k) - left, Math.round((v + h) * k) - top);
    });
    ctx.fillStyle = previous;
    return true;
  }
  loadItems();
  if (!sheet) return false;
  // The sheet holds its pixels larger than any place shows them, so they stay even as they are brought down.
  const times = sheet.height / itemSide;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sheet, itemCell(kind, tier) * times, 0, sheet.height, sheet.height, x, y, size, size);
  ctx.imageSmoothingEnabled = smooth;
  if (kind === 'frag') {
    // The same grade marks as the inventory on top of the original shell cell.
    const old = ctx.fillStyle;
    const grade = supplyTier(tier);
    const pixel = size / itemSide;
    ctx.fillStyle = gradeInk[grade];
    for (let i = 0; i <= grade; i++)
      ctx.fillRect(
        x + Math.round((2 + 5 * i) * pixel),
        y + Math.round(pixel),
        Math.round(3.5 * pixel),
        Math.round(3 * pixel),
      );
    ctx.fillStyle = old;
  }
  return true;
}
