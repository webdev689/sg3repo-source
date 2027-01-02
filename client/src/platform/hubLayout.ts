// Walking HUD and page notifications share the safe edges and the stacked compass on small phones.
import type { View } from './messages.ts';

export function courtStrip(view: View) {
  const [top, right, bottom, left] = view.safe ?? [0, 0, 0, 0];
  const width = view.width / view.ratio,
    height = view.height / view.ratio;
  const w = Math.max(1, width - left - right),
    h = Math.max(1, height - top - bottom);
  const scale = Math.max(1, Math.min(width / 768, height / 432));
  const margin = 13 * scale;
  const plate = {
    x: left + margin,
    y: top + 12 * scale,
    w: Math.max(44, Math.min(163 * scale, w - 172 * scale)),
    h: Math.max(44, 38 * scale),
  };
  const tape = Math.min(scale, (w - 368 * scale) / 276);
  const stack = tape < 0.84;
  // Leave the safe bottom row available when the compass and First Watch stack.
  const zoom = stack ? Math.min(w / 280, scale, Math.max(0.6, (h - 149) / 48)) : tape;
  const tapeY = stack ? plate.y + plate.h - 7 * zoom : top;
  return { w, h, top, left, scale, width, plate, zoom, tapeY };
}

export const trackerWidth = 248;

export function trackerBounds(view: View, width: number) {
  const { plate, w, h, top, scale, tapeY, zoom, width: css } = courtStrip(view);
  const start = Math.max(plate.y + plate.h, tapeY + 55 * zoom);
  const height = h < 345 && tapeY > plate.y ? 57 : 75;
  // Keep a clear touch row for View and the other hub controls on shallow displays.
  const available = (top + h - start - 51) / (height + 7);
  const unit = Math.min(scale, (w - 60) / trackerWidth, Math.max(0.7, available));
  const ratio = width / css;
  return {
    x: plate.x * ratio,
    y: (start + 7 * unit) * ratio,
    w: trackerWidth * unit * ratio,
    h: height * unit * ratio,
  };
}

/** News stays centred unless First Watch needs the left side of the row. Measurements are CSS pixels. */
export function newsArea(view: View, guided: boolean) {
  const { width, left, w, scale, tapeY, zoom, plate } = courtStrip(view);
  const tracker = trackerBounds(view, width);
  const margin = 10 * scale;
  let top = Math.max(plate.y + plate.h, tapeY + 54 * zoom) + 7 * scale;
  let start = left + margin;
  const end = left + w - margin;
  if (guided) {
    const beside = tracker.x + tracker.w + margin;
    if (end - beside >= 240) start = beside;
    else top = tracker.y + tracker.h + margin;
  }
  return { top, start, end };
}
