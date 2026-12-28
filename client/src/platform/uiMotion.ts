// The short lift and settle of the Starfarer controls, in seconds on the presentation clock.
export const UI_ENTER = 0.18;
export const UI_EXIT = 0.12;
/** Logical pixels inside the clip boundary. */
export const MARKER_FADE = 12;

const initial = 0.25;
const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** A timed announcement keeps its original lifetime. Live controls are visible on the first frame. */
export function uiEnvelope(age: number, remaining: number, steady: boolean) {
  if (age < 0 || remaining <= 0) return 0;
  if (steady) return 1;
  return (initial + (1 - initial) * ease(age / UI_ENTER)) * (1 - ease(1 - remaining / UI_EXIT));
}

type Pen = Pick<OffscreenCanvasRenderingContext2D, 'globalAlpha' | 'save' | 'restore' | 'translate'>;
type Paint = () => void;

/** Motion affects ink only. Do not offset touch targets or the projected position of a bearing. */
export function uiPaint(ctx: Pen, opacity: number, paint: Paint, offsetY = 0, offsetX = 0) {
  if (opacity <= 0) return;
  if (opacity >= 1) return paint();
  ctx.save();
  try {
    ctx.globalAlpha *= opacity;
    if (offsetX || offsetY) ctx.translate(Math.round(offsetX * (1 - opacity)), Math.round(offsetY * (1 - opacity)));
    paint();
  } finally {
    ctx.restore();
  }
}

type Fade = {
  frame: number;
  since: number;
  from: number;
  alpha: number;
  showing: boolean;
};

type Track = Fade & {
  ctx: Pen;
  paint: Paint;
  offsetX: number;
  offsetY: number;
  parentAlpha: number;
};

/** One per view. Draw the current data every frame. A slot that disappears keeps only its last paint
 * function for a short exit, never pixels, input handlers or a second clock. Use fixed slot names,
 * even as their contents change. Pass null to retire a slot in place, or let end retire omitted slots. */
export class UiMotion {
  private readonly tracks = new Map<string, Track>();
  private readonly markers = new Map<string, Fade>();
  private frame = 0;
  private now = 0;
  private active = false;
  private steady = true;
  private previous = 0;

  begin(seconds: number, steady: boolean) {
    if (this.active || seconds < this.now) this.clear();
    this.active = true;
    this.frame++;
    this.previous = this.now;
    this.now = seconds;
    this.steady = steady;
  }

  private start(): Fade {
    const alpha = this.steady ? 1 : initial;
    return { frame: this.frame, since: this.now, from: alpha, alpha, showing: true };
  }

  private advance(fade: Fade, showing: boolean) {
    if (this.steady || fade.showing !== showing) {
      // A dropped frame may span the rest of an exit, leaving no end() to retire the slot.
      const expired = showing && !fade.showing && this.now - fade.since >= UI_EXIT;
      fade.from = this.steady ? Number(showing) : expired ? initial : fade.alpha;
      fade.since = showing ? this.now : this.previous;
      fade.showing = showing;
    }
    fade.frame = this.frame;
    const elapsed = this.now - fade.since;
    fade.alpha = showing
      ? fade.from + (1 - fade.from) * ease(elapsed / UI_ENTER)
      : fade.from * (1 - ease(elapsed / UI_EXIT));
    return fade.alpha;
  }

  /** A hidden marker still needs a live projection for the last few frames of its exit.
   * Only advance marker() after that projection actually passes the visibility checks. */
  needsProjection(key: string, showing: boolean) {
    return showing || (this.active && !this.steady && this.markers.has(key));
  }

  /** Projected markers keep no coordinates or painter. Keep supplying their current position during
   * a soft exit, or omit the call on obstruction or despawn. The last few pixels at a clip edge fade. */
  marker(key: string, showing = true, room = Infinity) {
    if (!this.active) return Number(showing);
    let fade = this.markers.get(key);
    if (!fade) {
      if (!showing) return 0;
      fade = this.start();
      this.markers.set(key, fade);
    }
    // A moving marker may come back inside the clip as it retires. Start its exit from
    // the actual on-screen opacity and never brighten it on a later exit frame.
    const ceiling = showing ? 1 : fade.alpha;
    const alpha = this.advance(fade, showing);
    if (!this.steady) fade.alpha = Math.min(alpha, ceiling, Math.max(0, room / MARKER_FADE));
    if (!showing && !fade.alpha) this.markers.delete(key);
    return fade.alpha;
  }

  draw(ctx: Pen, key: string, paint: Paint | null, offsetY = 0, offsetX = 0) {
    if (!this.active) return paint?.();
    let track = this.tracks.get(key);
    if (!paint) {
      if (track) this.retire(key, track);
      return;
    }
    if (!track) {
      track = { ...this.start(), ctx, paint, offsetY, offsetX, parentAlpha: ctx.globalAlpha };
      this.tracks.set(key, track);
    } else {
      track.ctx = ctx;
      track.paint = paint;
      track.offsetY = offsetY;
      track.offsetX = offsetX;
      track.parentAlpha = ctx.globalAlpha;
    }
    uiPaint(ctx, this.advance(track, true), paint, offsetY, offsetX);
  }

  private retire(key: string, track: Track) {
    this.advance(track, false);
    if (this.steady || !track.alpha || !track.parentAlpha) {
      this.tracks.delete(key);
      return;
    }
    // The last frame may have been inside another fade (e.g. a rescue notice).
    // Retiring after its parent restores the canvas must never brighten that label.
    const parent = track.ctx.globalAlpha;
    const opacity = parent > track.parentAlpha ? track.alpha * (track.parentAlpha / parent) : track.alpha;
    uiPaint(track.ctx, opacity, track.paint, track.offsetY, track.offsetX);
  }

  end() {
    // A standalone painter (e.g. the compass borrowed by the deck) belongs to its own view.
    this.active = false;
    for (const [key, fade] of this.markers) if (fade.frame !== this.frame) this.markers.delete(key);
    for (const [key, track] of this.tracks) if (track.frame !== this.frame) this.retire(key, track);
  }

  /** A warning taking over a shared row may never be hidden behind the outgoing message. */
  forget(key: string) {
    this.tracks.delete(key);
  }

  clear() {
    this.active = false;
    this.tracks.clear();
    this.markers.clear();
  }
}
