// The walking HUD reserves the same space for one voice at a time. Only the radio identifies its speaker.
import { captionLayout, drawCaption } from '../mission/scene/dialogueHud.ts';
import { uiEnvelope, uiPaint } from '../platform/uiMotion.ts';
import type { HomeFrame } from './homeInput.ts';
import type { Overheard } from './homeSpeech.ts';
import { courtStrip } from './courtDirectory.ts';

/** Hold a headline through a feed rotation. A menu cuts the voice and the caption together.
 * Only a full read retires a headline, so interrupted news can air again after the normal gap. */
export class CourtDispatch {
  private delivered = '';
  private next = 0;
  private active: Overheard | undefined;

  follow(time: number, story: string | undefined, available: boolean) {
    if (this.active && time >= this.active.end) {
      this.delivered = this.active.text;
      this.active = undefined;
    }
    if (!story) this.delivered = '';
    if (!available || !story) this.active = undefined;
    else if (!this.active && time > 63 && time >= this.next && story !== this.delivered) {
      this.active = { text: story, born: time, end: time + Math.max(4.5, story.length * 0.077) };
      this.next = time + 39;
    }
    return this.active;
  }
}

export function courtCaption(
  ctx: OffscreenCanvasRenderingContext2D,
  w: number,
  h: number,
  line: Overheard,
  frame: Pick<HomeFrame, 'time' | 'touch' | 'steady' | 'largeCaptions' | 'safe' | 'city'>,
  dispatch?: string,
) {
  const opacity = uiEnvelope(frame.time - line.born, line.end - frame.time, frame.steady);
  if (!opacity) return;
  const [top = 0, right = 0, bottom = 0, left = 0] = frame.safe ?? [];
  const strip = frame.city && courtStrip(frame.city.view);
  const unit = strip ? (w / strip.width) * strip.scale : Math.max(1, Math.min(w / 768, h / 432));
  const margin = frame.touch ? (dispatch ? 142 : 121) : 16;
  const mid = (w + left - right) / (2 * unit);
  const start = left / unit + margin;
  const end = (w - right) / unit - (dispatch ? 16 : margin);
  // On a short phone let the report extend to the right of the stick, above the command strip.
  const center = Math.max(mid, Math.min(start + 214, (start + end) / 2));
  const radius = Math.min(214, center - start, end - center);
  const available = (h - bottom - top) / unit - 14;
  if (radius <= 0 || available <= 0) return;
  function fit(scale: number) {
    return {
      compact: !dispatch,
      left: (center - radius) / scale,
      right: (center + radius) / scale,
      center: center / scale,
      size: frame.largeCaptions ? 15.5 : 13,
      above: true,
      anchor: ((h - bottom) / unit - 9) / scale,
    };
  }
  const caption = dispatch
    ? { name: dispatch, detail: 'War report', channel: 'radio' as const, line: line.text }
    : { name: 'Nearby', line: line.text };
  // Keep the radio header and large-caption setting on short displays. Scale the
  // whole plate only if needed, then rewrap at its new usable width.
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
