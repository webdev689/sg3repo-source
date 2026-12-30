import type { UiMotion } from '../platform/uiMotion.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import { clamp } from '../mission/scene/shared.ts';
import { ice, ink, white } from '../mission/scene/draw.ts';
import { screenOf, type Screen } from '../mission/scene/screen.ts';

const radius = 7;
const rim = 4;
const inset = radius + rim / 2;

// A controller drives the chart's own pointer and keyboard actions, so hit testing, panels,
// and selection order stay the same for all inputs.
export class GalaxyPad {
  private across = 0.5;
  private downward = 0.5;
  private down = false;
  visible = false;

  reset(visible = false) {
    this.down = false;
    this.visible = visible;
    this.across = this.downward = 0.5;
  }
  read(events: readonly InputEvent[], pad: Pad | null, previous: readonly boolean[], dt: number, view: View) {
    const input = [...events];
    if (!pad?.standard) {
      if (this.visible || this.down) input.unshift({ kind: 'blur' });
      this.reset();
      return input;
    }
    if (events.some((event) => event.kind === 'move' || event.kind === 'pointer' || event.kind === 'key'))
      this.visible = false;
    const pressed = pad.pressed;
    const tapped = (i: number) => pressed[i] && !previous[i];
    const key = (key: string) => input.push({ kind: 'key', code: '', key, down: true, repeat: false });
    const axis = (index: number) => {
      const a = pad.axes[index] ?? 0;
      return Math.sign(a) * clamp((Math.abs(a) - 0.18) / 0.82) ** 1.5;
    };
    const stickX = axis(0),
      stickY = axis(1),
      wheel = axis(3) * dt * 430;
    const w = view.width / view.ratio,
      h = view.height / view.ratio;
    const x = this.across * w,
      y = this.downward * h;
    // Keep the entire ring visible. Use the same normalized point for hits and ink.
    const {
      width,
      height,
      safe: [top, right, bottom, left],
    } = screenOf(view);
    this.across = clamp(this.across + (stickX * dt * h) / w, (left + inset) / width, 1 - (right + inset) / width);
    this.downward = clamp(this.downward + stickY * dt, (top + inset) / height, 1 - (bottom + inset) / height);
    const move = { x: this.across * w, y: this.downward * h };
    // A right-stick scroll is targeted at the controller ring, even if the
    // previous pointer was a finger or a mouse outside the projected sheet.
    if (stickX || stickY || wheel || tapped(0) || this.down || (this.visible && (move.x !== x || move.y !== y))) {
      this.visible = true;
      input.push({ kind: 'move', ...move, dx: move.x - x, dy: move.y - y });
    }
    if (tapped(0) || (this.down && !pressed[0])) {
      this.down = !!pressed[0];
      input.push({ kind: 'pointer', id: -1, type: 'mouse', button: 0, phase: this.down ? 'down' : 'up', ...move });
    }
    if (wheel) input.push({ kind: 'wheel', dx: 0, dy: wheel });
    for (const [i, name] of [
      [1, 'Escape'],
      [2, 'm'],
      [3, 't'],
      [4, 'q'],
      [5, 'e'],
      [6, '-'],
      [7, '+'],
      [9, 'Escape'],
      [12, 'PageUp'],
      [13, 'PageDown'],
      [14, 'ArrowLeft'],
      [15, 'ArrowRight'],
    ] as const)
      if (tapped(i)) key(name);
    return input;
  }

  draw(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, motion?: UiMotion) {
    if (!this.visible) return;
    const { across, downward, down } = this;
    const paint = () => {
      ctx.save();
      ctx.translate(screen.width * across, screen.height * downward);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.strokeStyle = ink;
      ctx.lineWidth = rim;
      ctx.stroke();
      ctx.strokeStyle = down ? ice : white;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = ice;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    };
    if (motion) motion.draw(ctx, 'chartCursor', paint);
    else paint();
  }
}
