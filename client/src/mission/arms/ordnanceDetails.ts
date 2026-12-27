// Readable at the native 192 × 108. The glass, fuel cap and rotary flash move with their actual mounts.
import type { Board, Rgb } from './ordnanceArt.ts';

const DARK: Rgb = [6, 11, 19];
const STEEL: Rgb = [94, 112, 128];
const GOLD: Rgb = [255, 190, 82];
const EMPTY: Rgb = [60, 66, 70];
const RED: Rgb = [240, 83, 53];

/** The six chamber lamps sit inside the glass bezel. A dark bank means the drum is out. */
export function chambers(board: Board, x: number, y: number, rounds: number | undefined) {
  for (let i = 0; i < 6; i++) {
    const pin = x - 5 + i * 2;
    board.dot(pin, y + 4, rounds === undefined ? DARK : i < rounds ? GOLD : EMPTY);
  }
  for (const side of [-1, 1]) {
    board.dot(x + side * 6, y - 4, STEEL);
    board.dot(x + side * 5, y - 4, DARK);
    board.dot(x + side * 6, y + 4, DARK);
  }
}

/** A five-notch pressure rim. In reserve the first notch is red. An unlatched tank has no lit notches. */
export function pressure(board: Board, x: number, y: number, level: number, seated: boolean) {
  const lit = seated ? Math.ceil(5 * level) : 0;
  for (let i = 0; i < 5; i++) {
    const angle = 2.36 + (i * 4.71) / 4;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const ink = i >= lit ? EMPTY : level <= 0.2 ? RED : GOLD;
    board.dot(x + 6 * dx, y + 6 * dy, DARK);
    board.dot(x + 5 * dx, y + 5 * dy, ink);
  }
}

/** The first two exposures of a report. Aim the fan along the actual bore, leaving room for the reticle. */
export function rotaryFlash(
  pen: OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  seed: number,
  grade: number,
) {
  if (!grade) return;
  const angle = Math.atan2(54 - y, 96 - x) + 0.14 * Math.sin(seed * 4);
  const room = Math.hypot(96 - x, 54 - y) - 4.5;
  for (const arm of [-1, 1, 0]) {
    const a = angle + arm * 1.01;
    const reach = (arm ? 8 : 7) + ((seed + arm + 1) % 4);
    const length = Math.min(arm ? room + 6 : room, reach) * (grade === 2 ? 1 : 0.66);
    for (let i = Math.ceil(length) - 1; i >= 0; i--) {
      const t = i / length;
      const w = Math.max(1, Math.round((grade === 2 ? (arm ? 5 : 6) : 4) * (1 - t)));
      const left = Math.round(Math.cos(a) * i - w / 2);
      const top = Math.round(Math.sin(a) * i - w / 2);
      pen.fillStyle = t < 0.77 ? '#ffb459' : '#ce5e2e';
      pen.fillRect(left, top, w, w);
      if (w > 2) {
        pen.fillStyle = '#fff5ce';
        pen.fillRect(left + 1, top + 1, w - 2, w - 2);
      }
    }
  }
}
