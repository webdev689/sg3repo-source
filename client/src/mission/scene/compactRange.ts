import type { Ctx } from './frame.ts';
import type { Edges } from './screen.ts';

/** Fold the left range into a single line below the portrait while touch receipts are visible. */
export function compactRange(ctx: Ctx, e: Edges, x: number, y: number, meters: number, off: boolean, tint: string) {
  ctx.save();
  ctx.translate(off ? 13 + e.l : Math.max(13 + e.l, x - 11), y - 9);
  ctx.fillStyle = '#09111be8';
  ctx.fillRect(0, 0, 52, 18);
  ctx.fillStyle = tint;
  if (off) {
    for (let i = 0; i <= 4; i++) {
      ctx.fillRect(6 + i, 8 - i, 2, 2);
      ctx.fillRect(6 + i, 8 + i, 2, 2);
    }
  } else {
    ctx.save();
    ctx.translate(9, 9);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-3, -3, 6, 6);
    ctx.restore();
  }
  ctx.fillStyle = '#f3eee0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '9px DM, monospace';
  ctx.fillText(meters + ' M', 32, 12, 35);
  ctx.restore();
}
