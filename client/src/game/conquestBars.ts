// Chart navigation in CSS pixels. Shared geometry for the optional instruments.
import type { Paint, Bounds, ChartState } from './conquestTypes.ts';

import { emblem } from './conquestFronts.ts';
import { holderColor } from './frontWords.ts';
import { kit, metal } from './conquestSurface.ts';

export const GOLD = kit.gold;
export const TEXT = kit.text;
export const MUTED = kit.muted;
export const WHITE = kit.text;
export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const round = Math.round;

/** A report can use the entire instrument beside the chart. Portrait screens place the briefing below the chart. */
export function layout(width: number, height: number, council = false): { stage: Bounds; brief: Bounds } {
  const stacked = width <= 1200 && height >= width;
  const top = Math.min(
    height,
    width < 368 || height < 350 ? 48 : width <= 860 || height < 540 ? 53 : round(clamp(height * 0.086, 57, 80)),
  );
  const room = height - top;
  if (stacked) {
    // The world, its control and the fixed action fit in 358px in two columns.
    const chart = round(width >= 650 ? Math.max(room * 0.53, room - 358) : room * 0.47);
    return { stage: { x: 0, y: top, w: width, h: chart }, brief: { x: 0, y: top + chart, w: width, h: room - chart } };
  }
  const sidebar = round(
    council
      ? clamp(width * 0.38, Math.min(280, width * 0.485), 585)
      : width <= 585
        ? Math.min(250, width * 0.44)
        : width <= 860 || height < 540
          ? clamp(width * 0.38, 268, 338)
          : clamp(width * 0.305, 322, 478),
  );
  return {
    stage: { x: 0, y: top, w: width - sidebar, h: room },
    brief: { x: width - sidebar, y: top, w: sidebar, h: room },
  };
}

export function button(paint: Paint, state: ChartState, id: string, x: number, y: number, w: number, h: number) {
  paint.hit(id, x, y, w, h);
  const active = state.hover === id;
  if (active) paint.rect(x, y, w, h, '#8fcdea18');
  return active;
}

export function chartAction(
  paint: Paint,
  { x, y, w, h }: Bounds,
  title: string,
  icon: string,
  size: number,
  hot: boolean,
  refused: boolean,
) {
  metal(paint, x, y, w, h, refused ? 'socket' : 'action', hot && !refused);
  const mid = round(y + h / 2);
  const span = Math.min(w - 44, paint.width(title, size, 'signal'));
  const start = x + (w - span) / 2 + 12;
  const tint = refused ? MUTED : hot ? WHITE : kit.actionText;
  paint.image(icon, start - 18, mid, 16, 16, tint);
  paint.text(title, start, mid + 1, size, '#021016', 'signal', 'left', span);
  paint.text(title, start, mid, size, tint, 'signal', 'left', span);
}

// The controls occupy one strip of glass. The ship marker on the chart
// always means actual orbit. Amber follows the inspected destination.
export function mast(paint: Paint, state: ChartState, width: number, height: number) {
  const small = width < 570,
    full = width >= 950;
  const inset = small ? 5 : full ? 18 : 12;
  const mid = round(height / 2);
  const council = state.modal === 'council';
  paint.gradient(0, 0, width, height, '#04111ef7', '#071622d9');
  paint.rect(0, height - 1, width, 1, '#77e0ee49');
  const span = small ? 72 : full ? 105 : 85;
  const hot = button(paint, state, 'dir-close', inset, 0, span, height);
  const ink = hot ? WHITE : kit.resume;
  paint.image('icon-back', inset + 12, mid, 15, 15, ink);
  paint.text('MAP', inset + 26, mid, small ? 11 : full ? 15 : 13, ink, 'signal', 'left', span - 29);
  const left = inset + span + (small ? 4 : 18);
  if (!small) paint.rect(left - 14, mid - 11, 1, 22, '#83daf368');
  let right = width - inset;
  if (state.theater?.pledge) {
    const who = state.theater.pledge,
      font = small ? 12 : full ? 19 : 16;
    paint.text(who.toUpperCase(), right, mid, font, holderColor(who), 'display', 'right');
    right -= paint.width(who.toUpperCase(), font, 'display') + font;
    emblem(paint, who, right, mid, font * 1.5);
    right -= font;
  }
  const title = council ? 'WAR COUNCIL' : 'FACTION FLEETS';
  const size = small ? 18 : round(clamp(width * 0.021, 22, 32));
  if (right - left > 68) paint.text(title, left, mid, size, WHITE, 'display', 'left', right - left - 10);
}
