// Keep overheard voices anonymous and leave the same room for the stick, buttons and safe edges as the walking HUD.
import { captionLayout, drawCaption } from '../mission/scene/dialogueHud.ts';
import { uiEnvelope, uiPaint } from '../platform/uiMotion.ts';
import type { HomeFrame } from './homeInput.ts';
import type { Overheard } from './homeSpeech.ts';
import { courtStrip } from './courtDirectory.ts';

export function overheardCaption(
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
  const margin = frame.touch ? 121 : 16;
  const radius = Math.min(214, (w - left - right) / (2 * unit) - margin);
  if (radius < 106) return;
  const center = (w + left - right) / (2 * unit);
  const space = {
    compact: true,
    left: center - radius,
    right: center + radius,
    center,
    size: frame.largeCaptions ? 15.5 : 13,
    above: true,
    anchor: (h - bottom) / unit - 9,
  };
  const caption = { name: 'Nearby', line: line.text };
  ctx.save();
  const { x, y, width, height } = captionLayout(ctx, space, caption);
  ctx.restore();
  if (y * unit < top + 5 * unit) return;
  return {
    x: x * unit,
    y: y * unit,
    w: width * unit,
    h: height * unit,
    paint() {
      ctx.save();
      ctx.scale(unit, unit);
      uiPaint(ctx, opacity, () => drawCaption(ctx, space, caption));
      ctx.restore();
    },
  };
}
