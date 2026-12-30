// The walking HUD reserves the same space for one voice at a time.
import { captionLayout, drawCaption } from '../mission/scene/dialogueHud.ts';
import { uiEnvelope, uiPaint } from '../platform/uiMotion.ts';
import type { HomeFrame } from './homeInput.ts';
import type { Overheard } from './homeSpeech.ts';
import { courtStrip } from './courtDirectory.ts';

export function courtCaption(
  ctx: OffscreenCanvasRenderingContext2D,
  w: number,
  h: number,
  line: Overheard,
  frame: Pick<HomeFrame, 'time' | 'touch' | 'steady' | 'largeCaptions' | 'safe' | 'city'>,
) {
  const opacity = uiEnvelope(frame.time - line.born, line.end - frame.time, frame.steady);
  if (!opacity) return;
  const [top = 0, right = 0, bottom = 0, left = 0] = frame.safe ?? [];
  const strip = frame.city && courtStrip(frame.city.view);
  const unit = strip ? (w / strip.width) * strip.scale : Math.max(1, Math.min(w / 768, h / 432));
  const margin = frame.touch ? 142 : 16;
  const mid = (w + left - right) / (2 * unit);
  const start = left / unit + margin;
  const end = (w - right) / unit - 16;
  const center = Math.max(mid, Math.min(start + 214, (start + end) / 2));
  const radius = Math.min(214, center - start, end - center);
  const available = (h - bottom - top) / unit - 14;
  if (radius <= 0 || available <= 0) return;
  function fit(scale: number) {
    return {
      compact: true,
      left: (center - radius) / scale,
      right: (center + radius) / scale,
      center: center / scale,
      size: frame.largeCaptions ? 15.5 : 13,
      above: true,
      anchor: ((h - bottom) / unit - 9) / scale,
    };
  }
  const caption = { name: 'Nearby', line: line.text };
  // Keep large captions readable on short displays.
  let scale = Math.min(1, radius / 106);
  if (scale < 0.75) return;
  ctx.save();
  let space = fit(scale);
  let bounds = captionLayout(ctx, space, caption);
  if (bounds.height * scale > available) {
    scale = Math.max(0.75, available / bounds.height);
    space = fit(scale);
    bounds = captionLayout(ctx, space, caption);
  }
  ctx.restore();
  if (bounds.height * scale > available + 0.5) return;
  const { x, y, width, height } = bounds;
  const pixel = unit * scale;
  return {
    x: x * pixel,
    y: y * pixel,
    w: width * pixel,
    h: height * pixel,
    paint() {
      ctx.save();
      ctx.scale(pixel, pixel);
      uiPaint(ctx, opacity, () => drawCaption(ctx, space, caption));
      ctx.restore();
    },
  };
}
