import type { UiMotion } from '../platform/uiMotion.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import { clamp } from '../mission/scene/shared.ts';
import { ice, ink, white } from '../mission/scene/draw.ts';
import type { Screen } from '../mission/scene/screen.ts';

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
    if (events.some((event) => event.kind === 'move' || event.kind === 'pointer' || event.kind === 'key'))
      this.visible = false;
    const pressed = pad?.standard ? pad.pressed : [];
    const tapped = (i: number) => pressed[i] && !previous[i];
    const key = (key: string) => input.push({ kind: 'key', code: '', key, down: true, repeat: false });
    const active = !!pad?.standard;
    const axis = (index: number) => {
      const a = active ? (pad?.axes[index] ?? 0) : 0;
      return Math.sign(a) * clamp((Math.abs(a) - 0.18) / 0.82) ** 1.5;
    };
    const stickX = axis(0),
      stickY = axis(1);
    const w = view.width / view.ratio,
      h = view.height / view.ratio;
    const x = this.across * w,
      y = this.downward * h;
    this.across = clamp(this.across + (stickX * dt * h) / w, 0.001, 0.999);
    this.downward = clamp(this.downward + stickY * dt, 0.001, 0.999);
    const move = { x: this.across * w, y: this.downward * h };
    if (stickX || stickY || tapped(0) || this.down) {
      this.visible = true;
      input.push({ kind: 'move', ...move, dx: move.x - x, dy: move.y - y });
    }
    if (!active && this.down) {
      input.push({ kind: 'blur' });
      this.reset();
    } else if (tapped(0) || (this.down && !pressed[0])) {
      this.down = !!pressed[0];
      input.push({ kind: 'pointer', id: -1, type: 'mouse', button: 0, phase: this.down ? 'down' : 'up', ...move });
    }
    if (axis(3)) input.push({ kind: 'wheel', dx: 0, dy: axis(3) * dt * 430 });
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
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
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
