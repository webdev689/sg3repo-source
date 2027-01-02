import type { UiMotion } from '../platform/uiMotion.ts';
import type { View } from '../platform/messages.ts';
import { amber, cutOn, glow, muted, paper } from '../mission/scene/watchInk.ts';
import { screenOf } from '../mission/scene/screen.ts';
import { stationButton } from './deckStation.ts';
import type { CityHud } from './courtDirectory.ts';
import { trackerBounds, trackerWidth as span } from '../platform/hubLayout.ts';
import { promptBounds } from './courtHud.ts';
import { label } from './courtControls.ts';
import type { FirstWatch, Objective } from './firstWatch.ts';

export { trackerBounds };

type Ink = OffscreenCanvasRenderingContext2D;
/** Where the page's own controls may start, clear of the objective, in the page's pixels. */
export function belowTracker(view: View) {
  const { y, h } = trackerBounds(view, view.width / view.ratio);
  return Math.ceil(y + h + 7);
}

export function drawObjective(ctx: Ink, objective: Objective, box: ReturnType<typeof trackerBounds>) {
  const { step, total, title, hint, detail } = objective;
  const scale = box.w / span;
  const h = box.h / scale;
  const end = span - 11;
  // Compact cards still need the line that tells the player how to skip an optional stop.
  const compact = h < 60;
  const header = compact ? 8 : 13;
  const heading = compact ? 22 : 31;
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.scale(scale, scale);
  cutOn(ctx, 0, 0, span, h, 4, '#071320ed', '#486173');
  label(ctx, 'FIRST WATCH', 11, header, 10, amber, 85);
  label(ctx, step + ' / ' + total, end, header, 10, paper, 39, 'DM', 'right');
  const gap = 3;
  const segment = (91 + gap) / total;
  for (let n = 0; n < total; n++) {
    ctx.fillStyle = n + 1 === step ? amber : n < step ? glow : '#405669';
    ctx.fillRect(99 + n * segment, header - 2, segment - gap, 4);
  }
  ctx.fillStyle = amber;
  ctx.fillRect(0, heading - 8, 2, 17);
  label(ctx, title, 11, heading, compact ? 16 : 18, paper, span - 22, 'Barlow');
  label(ctx, hint, 11, compact ? 36 : 48, 11.5, glow, span - 22);
  label(ctx, detail, 11, compact ? 49 : 64, 10.5, muted, span - 22);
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
  // On a phone held upright the two share one place. The prompt to speak is what the guide asks for, so it goes first.
  if (city?.speaker !== undefined && promptBounds(city, width).y < box.y + box.h) return;
  if (!city) {
    const screen = screenOf(view);
    if (stationButton(screen, view).y * (width / screen.width) < box.y + box.h && watch.atStation) return;
  }
  motion.draw(ctx, 'first-watch', () => drawObjective(ctx, objective, box), 0, -6);
}
