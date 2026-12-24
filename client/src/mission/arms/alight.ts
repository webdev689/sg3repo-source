// The player on fire: it climbs into the view from below, higher at its sides, on the hands' own four-pixel grid.
import type { Edges } from '../scene/screen.ts';
import { Board, FIRE, noise } from './ordnanceArt.ts';
import { page } from './sheets.ts';

const HIGH = 48;
let board = new Board(192, HIGH);
let cel = page(192, HIGH);

export function drawAlight(ctx: OffscreenCanvasRenderingContext2D, e: Edges, burn: number, time: number): void {
  const wide = Math.ceil(e.w / 8) * 2;
  if (board.wide !== wide) {
    board = new Board(wide, HIGH);
    cel = page(wide, HIGH);
  }
  board.out.fill(0);
  for (let x = 0; x < wide; x++) {
    const side = Math.abs(x - wide / 2) / (wide / 2);
    const tall = (9 + 20 * side * side) * Math.min(1, burn * 1.6);
    for (let j = 0; j < tall * 1.3; j++) {
      const h = 1.15 - j / tall + (noise(x * 0.16, j * 0.16 + time * 8) - 0.5) * 1.5;
      if (h > 0.34) board.dot(x, HIGH - 1 - j, FIRE[Math.min(4, Math.floor(h * 3.6))]!);
    }
  }
  cel.putImageData(new ImageData(board.out, wide, HIGH), 0, 0);
  ctx.drawImage(cel.canvas, 384 + e.x - wide * 2, e.h - HIGH * 4, wide * 4, HIGH * 4);
}
