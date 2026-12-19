// A frame of input for the first arrival and every later visit. Presentation only.
// The room keeps ticking the authoritative mission while the player explores.
import type { InputEvent, Pad } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import type { MissionFile } from '../rules/mission.ts';
import type { CourtSpeech } from './homeSpeech.ts';

/** Film seconds. The embedded transfer starts at skip and the court loop takes over at score. */
export const HOME_TIMING = { skip: 51, control: 56.5, score: 57 } as const;

export interface HomeFrame {
  /** Seconds since warp. The view changes under cover at 52.5, then settles on the player. */
  readonly time: number;
  /** Elapsed seconds of a return to the deck, until the screen covers at 1.5. */
  readonly departure?: number;
  /** The recruit's saved uniform and appearance. Standalone reviews may omit this. */
  readonly look?: MissionFile['look'];
  /** The worker owns speech. Standalone film previews can run without a score. */
  readonly speech?: Pick<CourtSpeech, 'follow' | 'stop'>;
  readonly photoClick?: () => void;
  readonly padMode?: boolean;
  /** Real seconds since the last frame, bounded for local movement. */
  readonly dt: number;
  /** Local movement axes, right and forward. Magnitude at most one. */
  readonly x: number;
  readonly z: number;
  /** Look delta this frame in radians, right and up. */
  readonly turn: number;
  readonly tilt: number;
  readonly sprint: boolean;
  readonly use: boolean;
  readonly back: boolean;
  readonly steady: boolean;
  readonly touch: boolean;
  readonly alias: string;
  /** Sound of a subsequent transfer. The arrival score already includes the first one. */
  readonly transmit: () => void;
  /** Leave the court for the host. */
  readonly leave: () => void;
}

/** The shared worker and review input boundary. The caller owns the flight clock. */
export interface HomeVisit {
  readonly time: number;
  readonly dt: number;
  readonly steady: boolean;
  readonly alias: string;
  readonly sens: number;
  readonly leave: () => void;
  readonly transmit: () => void;
  readonly mute: () => void;
  readonly skip: () => void;
}

interface Press {
  readonly x: number;
  readonly y: number;
  readonly stick: boolean;
  lastX: number;
  lastY: number;
  tapped: boolean;
}

const clamp = (value: number) => Math.max(-1, Math.min(1, value));
const axis = (value: number) => Math.sign(value) * (Math.max(0, Math.abs(value) - 0.15) / 0.85) ** 1.42;

/** Positions relative to the shorter side, with the same margins on glass and in the hit test. */
function layout(view: View) {
  const [top, right, bottom, left] = view.safe ?? [0, 0, 0, 0];
  const w = view.width / view.ratio;
  const h = view.height / view.ratio;
  const scale = Math.max(0.8, Math.min(w / 768, h / 432));
  return { w, h, scale, left, right: w - right, top, bottom: h - bottom };
}

/** Separate from the mission's combat bindings so a turn or a tap cannot also fire, switch or pick up. */
export class HomeInput {
  private readonly keys = new Set<string>();
  private readonly presses = new Map<number, Press>();
  private buttons: readonly boolean[] = [];
  private locked = false;
  private touch = false;

  reset(touch = false, pad: Pad | null = null): void {
    this.keys.clear();
    this.presses.clear();
    this.buttons = pad?.pressed ?? [];
    this.locked = false;
    this.touch = touch;
  }

  pull(events: readonly InputEvent[], pad: Pad | null, view: View, visit: HomeVisit): HomeFrame {
    const { w, h, scale, left, right, top } = layout(view);
    const { time, steady, alias, sens, leave, transmit, mute, skip } = visit;
    const dt = Math.max(0, Math.min(0.1, visit.dt));
    let moving = time >= HOME_TIMING.control;
    // Never carry a held direction or a finger from a film or seek into a new spawn.
    if (!moving) {
      this.keys.clear();
      this.presses.clear();
    }
    let use = false,
      back = false,
      turn = 0,
      tilt = 0;
    let cut = false,
      close = false;
    for (const event of events) {
      switch (event.kind) {
        case 'key': {
          const key = event.key.toLowerCase();
          if (!event.down) {
            // macOS sends no keyup for a key let go while Cmd is down.
            if (key === 'meta') this.keys.clear();
            else this.keys.delete(key);
            break;
          }
          if (event.repeat) break;
          this.touch = false;
          if (moving) this.keys.add(key);
          if (key === 'u' || key === 'm') mute();
          if (key === 'p' || key === 'escape') close = true;
          if (key === 'enter' || key === ' ') cut = true;
          if (key === 'enter' || key === 'e' || key === ' ') use = true;
          if (key === 'backspace' || key === 'q') back = true;
          break;
        }
        case 'pointer': {
          const { id, phase, x, y } = event;
          if (!(w > 0 && h > 0)) break;
          if (phase === 'down') {
            this.touch = event.type === 'touch';
            if (!moving) break;
            if (event.button === 2) {
              back = true;
              break;
            }
            if (event.button !== 0) break;
            if (this.touch && y <= top + 53 * scale && x > right - 90 * scale) {
              close = true;
              break;
            }
            const stick = this.touch && x - left < (right - left) * 0.43;
            this.presses.set(id, { x, y, stick, lastX: x, lastY: y, tapped: !stick });
            break;
          }
          const press = this.presses.get(id);
          if (!press) break;
          if (Math.hypot(x - press.x, y - press.y) > 7 * scale) press.tapped = false;
          if (phase === 'move' && !press.stick && !this.locked) {
            const gain = ((this.touch ? 0.005 : 0.003) * sens) / scale;
            turn += (x - press.lastX) * gain;
            tilt -= (y - press.lastY) * gain;
          }
          press.lastX = x;
          press.lastY = y;
          if (phase !== 'move') {
            if (phase === 'up' && press.tapped) use = true;
            this.presses.delete(id);
          }
          break;
        }
        case 'move':
          if (this.locked && Math.abs(event.dx) + Math.abs(event.dy) < 610) {
            turn += event.dx * 0.0023 * sens;
            tilt -= event.dy * 0.0023 * sens;
          } else if (!this.locked && !this.touch) {
            // Page input sends mousemove for a mouse and pointermove for a finger.
            for (const press of this.presses.values()) {
              turn += ((event.x - press.lastX) * 0.003 * sens) / scale;
              tilt -= ((event.y - press.lastY) * 0.003 * sens) / scale;
              press.lastX = event.x;
              press.lastY = event.y;
              if (Math.hypot(event.x - press.x, event.y - press.y) > 7 * scale) press.tapped = false;
            }
          }
          break;
        case 'wheel':
          break;
        case 'lock':
          this.locked = event.held;
          this.presses.clear();
          break;
        case 'blur':
          this.reset(this.touch, pad);
          break;
      }
    }
    const tap = (index: number) => !!pad?.pressed[index] && !this.buttons[index];
    const stick = (index: number) => axis(pad?.axes[index] || 0);
    const key = (name: string) => Number(this.keys.has(name));
    if (pad?.pressed.some(Boolean) || stick(0) || stick(2)) this.touch = false;
    cut ||= tap(0);
    close ||= tap(9);
    use ||= tap(0);
    back ||= tap(1);
    this.buttons = pad?.pressed ?? [];
    if (time < HOME_TIMING.skip && (cut || close || back)) skip();
    if (moving && close) {
      moving = false;
      leave();
    }
    let x = key('d') - key('a') + stick(0);
    let z = key('w') - key('s') - stick(1);
    let sprint = this.keys.has('shift') || !!pad?.pressed[10];
    for (const press of this.presses.values()) {
      if (!press.stick) continue;
      x += clamp((press.lastX - press.x) / (34 * scale));
      z += clamp((press.y - press.lastY) / (34 * scale));
      sprint ||= press.y - press.lastY > 51 * scale;
    }
    const length = Math.max(1, Math.hypot(x, z));
    turn += dt * (key('arrowright') - key('arrowleft') + stick(2)) * 2.25 * sens;
    tilt += dt * (key('arrowup') - key('arrowdown') - stick(3)) * 1.65 * sens;
    return {
      time,
      dt,
      steady,
      alias,
      leave,
      transmit,
      touch: this.touch,
      sprint: moving && sprint,
      use: moving && use,
      back: moving && back,
      x: moving ? x / length : 0,
      z: moving ? z / length : 0,
      turn: moving ? turn : 0,
      tilt: moving ? tilt : 0,
    };
  }

  /** Draw in the same logical coordinates as the flight's HUD. */
  paint(ctx: OffscreenCanvasRenderingContext2D, view: View, width: number): void {
    if (!this.touch) return;
    const { w, scale, left, right, bottom, top } = layout(view);
    if (!(w > 0)) return;
    ctx.save();
    ctx.scale(width / w, width / w);
    const press = [...this.presses.values()].find((finger) => finger.stick);
    const x = press?.x ?? left + 77 * scale,
      y = press?.y ?? bottom - 88 * scale;
    const disk = (x: number, y: number, radius: number, fill: string) => {
      ctx.beginPath();
      ctx.arc(x, y, radius * scale, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = '#b1d4cf8a';
      ctx.lineWidth = scale;
      ctx.stroke();
    };
    disk(x, y, 34, '#07131e75');
    const across = (press?.lastX ?? x) - x;
    const down = (press?.lastY ?? y) - y;
    const gain = Math.min(1, (29 * scale) / (Math.hypot(across, down) || 1));
    disk(x + across * gain, y + down * gain, 11, '#c0e4e250');
    ctx.fillStyle = '#07131ebf';
    ctx.fillRect(right - 80 * scale, top + 11 * scale, 68 * scale, 30 * scale);
    ctx.font = 'bold ' + 11 * scale + 'px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ceede7';
    ctx.fillText('LEAVE', right - 46 * scale, top + 30 * scale);
    ctx.restore();
  }
}
