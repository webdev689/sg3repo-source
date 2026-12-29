import type { UiMotion } from '../platform/uiMotion.ts';
import type { View } from '../platform/messages.ts';
import { amber, cutOn, glow, muted, paper } from '../mission/scene/watchInk.ts';
import { courtStrip, type CityHud } from './courtDirectory.ts';
import { label } from './courtControls.ts';
import type { FirstWatch, Objective } from './firstWatch.ts';

type Ink = OffscreenCanvasRenderingContext2D;

export function trackerBounds(view: View, width: number) {
  const { plate, w, h, top, scale, tapeY, zoom, width: css } = courtStrip(view);
  const start = Math.max(plate.y + plate.h, tapeY + 55 * zoom);
  // Keep a clear touch row for View and the other hub controls on shallow displays.
  const available = (top + h - start - 51) / 66;
  const unit = Math.min(scale, (w - 60) / 245, Math.max(0.7, available));
  const ratio = width / css;
  return {
    x: plate.x * ratio,
    y: (start + 7 * unit) * ratio,
    w: 245 * unit * ratio,
    h: 59 * unit * ratio,
  };
}

/** Where the page's own controls may start, clear of the objective, in the page's pixels. */
export function belowTracker(view: View) {
  const { y, h } = trackerBounds(view, view.width / view.ratio);
  return Math.ceil(y + h + 7);
}

export function drawObjective(ctx: Ink, objective: Objective, box: ReturnType<typeof trackerBounds>) {
  const { step, total, title, hint } = objective;
  const scale = box.w / 245;
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.scale(scale, scale);
  cutOn(ctx, 0, 0, 245, 59, 4, '#071320eb', '#486173');
  ctx.fillStyle = amber;
  ctx.fillRect(6, 0, 42, 2);
  label(ctx, 'FIRST WATCH', 10, 12, 10, amber, 110);
  label(ctx, step + ' / ' + total, 235, 12, 10, muted, 43, 'DM', 'right');
  for (let n = 0; n < total; n++) {
    ctx.fillStyle = n + 1 === step ? amber : n < step ? glow : '#405669';
    ctx.fillRect(115 + n * 15, 10, 12, 4);
  }
  label(ctx, title, 10, 29, 16, paper, 225, 'Barlow');
  label(ctx, hint, 10, 46, 11, '#bdd1dd', 225, 'Space');
  ctx.restore();
}

export function trackWatch(
  watch: FirstWatch | undefined,
  motion: UiMotion,
  ctx: Ink,
  view: View,
  width: number,
  touch: boolean,
  padMode: boolean,
  city?: CityHud,
) {
  if (!watch || (city && city.cursor >= 0)) return;
  const objective = watch.objective({ touch, padMode }, city);
  if (!objective) return;
  watch.announce(objective);
  const box = trackerBounds(view, width);
  motion.draw(ctx, 'first-watch', () => drawObjective(ctx, objective, box), 0, -6);
}
