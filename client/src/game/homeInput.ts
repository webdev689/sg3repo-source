// A frame of input for the first arrival and every later visit. Presentation only.
// The room keeps ticking the authoritative mission while the player explores.
import type { InputEvent, Pad } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import type { MissionFile } from '../rules/mission.ts';
import { BoardHold } from './boardHold.ts';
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
  readonly safe?: readonly number[];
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
  /** A mouse press asks for the pointer's lock, as in play: the look then follows the mouse with no button held. */
  readonly lock: boolean;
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
  readonly padSens?: number;
  readonly invertY?: boolean;
  readonly leave: () => void;
  readonly transmit: () => void;
  /** Supplied only while the room and the view both allow boarding. */
  readonly board?: () => void;
  /** Native Court visits can open the pause menu. Standalone films keep the exit shortcut. */
  readonly social?: () => void;
  readonly mute: () => void;
  readonly skip: () => void;
}

interface Press {
  readonly x: number;
  readonly y: number;
  readonly stick: boolean;
  readonly type: string;
  readonly button: number;
  lastX: number;
  lastY: number;
  tapped: boolean;
  /** Seconds held. */
  age: number;
}

/** The longest a press may be held and still be a tap, seconds: a press held still, as a mouse to look or a resting
 *  thumb, is no interaction, which on a transit pad would send the player on. */
const TAP_MOST_S = 0.3;

type Holder = 'key' | 'pad' | { id: number; type: string; touchLayout: boolean; x: number; y: number };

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

// Keep all controls inside the safe area with separate hit boxes, even on a small phone.
function travelButtons(view: View, touch: boolean, social: boolean) {
  const { left, right, top, scale: base } = layout(view);
  const span = touch ? (social ? 310 : 232) : social ? 299 : 167;
  const scale = Math.min(Math.max(1, base), Math.max(0, right - left) / span);
  const y = top + 11 * scale;
  const h = Math.max(touch ? 44 : 30, 30 * scale);
  const pad = Math.max(4, (44 - h) / 2);
  const button = (margin: number, width: number) => {
    const w = width * scale;
    const x = right - margin * scale - w;
    return {
      x,
      w,
      contains: (across: number, down: number) =>
        across >= x - 4 && across <= x + w + 4 && down >= y - pad && down <= y + h + pad,
    };
  };
  return {
    scale,
    y,
    h,
    social: touch ? button(234, 64) : button(169, 118),
    vessel: touch ? button(98, 122) : button(12, 143),
    leave: button(12, 68),
  };
}

/** Separate from the mission's combat bindings so a turn or a tap cannot also fire, switch or pick up. */
export class HomeInput {
  private readonly keys = new Set<string>();
  /** Each key down, by where it sits on the keyboard: AltGr or Option pressed mid-hold renames its keyup. */
  private readonly keyOf = new Map<string, string>();
  private readonly presses = new Map<number, Press>();
  private buttons: readonly boolean[] = [];
  private locked = false;
  private touch = false;
  private padMode = false;
  private hasSocial = false;
  private readonly hold = new BoardHold();
  private holder: Holder | null = null;
  private waitForY = false;

  private get touchLayout(): boolean {
    const owner = this.holder;
    return owner && typeof owner === 'object' ? owner.touchLayout : this.touch;
  }

  private releaseHold() {
    this.holder = null;
    this.hold.cancel();
  }

  reset(touch = false, pad: Pad | null = null): void {
    this.releaseHold();
    this.keys.clear();
    this.keyOf.clear();
    this.presses.clear();
    this.buttons = pad?.pressed ?? [];
    this.waitForY = !!pad?.pressed[3];
    this.locked = false;
    this.touch = touch;
    this.padMode = !!pad?.pressed.some(Boolean);
  }

  pull(events: readonly InputEvent[], pad: Pad | null, view: View, visit: HomeVisit): HomeFrame {
    const { w, h, scale, left, right } = layout(view);
    // Hit the controls as drawn. A change of input device must not swap Vessel and Leave under a press.
    const touchLayout = this.touchLayout;
    this.hasSocial = !!visit.social;
    const buttons = travelButtons(view, touchLayout, this.hasSocial);
    const { time, steady, alias, sens, leave, transmit, mute, skip } = visit;
    const dt = Math.max(0, Math.min(0.1, visit.dt));
    let moving = time >= HOME_TIMING.control;
    let allowed = moving && !!visit.board && w > 0 && h > 0;
    let heldFor = visit.dt;
    const begin = (source: Holder) => {
      if (!allowed || this.hold.active) return;
      this.holder = source;
      this.hold.begin();
      heldFor = 0; // The interval before the down event does not belong to the hold.
    };
    const track = (x: number, y: number) => {
      if (!this.holder || typeof this.holder !== 'object') return;
      if (!buttons.vessel.contains(x, y)) this.releaseHold();
      else {
        this.holder.x = x;
        this.holder.y = y;
      }
    };
    // Rotation and safe-area changes can move the button out from under a stationary finger.
    if (this.holder && typeof this.holder === 'object') track(this.holder.x, this.holder.y);
    // Never carry a held direction or a finger from a film or seek into a new spawn.
    if (!moving) {
      this.keys.clear();
      this.presses.clear();
    }
    for (const press of this.presses.values()) press.age += dt;
    let use = false,
      back = false,
      turn = 0,
      tilt = 0;
    let cut = false,
      menu = false,
      close = false,
      lock = false;
    for (const event of events) {
      switch (event.kind) {
        case 'key': {
          let key = event.key.toLowerCase();
          const held = this.keyOf.get(event.code);
          if (held !== undefined && (event.repeat || !event.down)) key = held;
          if (!event.down) this.keyOf.delete(event.code);
          else if (event.code && !event.repeat) this.keyOf.set(event.code, key);
          const boardingKey = key === 'n' || event.code === 'KeyN';
          // macOS sends no keyup for a key let go while Cmd is down.
          if (key === 'meta') {
            if (this.holder === 'key') this.releaseHold();
            if (!event.down) {
              this.keys.clear();
              this.keyOf.clear();
            }
            break;
          }
          if (!event.down) {
            if (boardingKey && this.holder === 'key') this.releaseHold();
            this.keys.delete(boardingKey ? 'n' : key);
            break;
          }
          if (event.repeat) break;
          this.touch = this.padMode = false;
          if (boardingKey) {
            if (!this.keys.has('n')) begin('key');
            this.keys.add('n');
            break;
          }
          if (moving) this.keys.add(key);
          if (key === 'u' || key === 'm') mute();
          if (key === 'p') menu = true;
          if (key === 'escape') close = true;
          if (key === 'enter' || key === ' ') cut = true;
          if (key === 'enter' || key === 'e' || key === ' ') use = true;
          if (key === 'backspace' || key === 'q') back = true;
          break;
        }
        case 'pointer': {
          const { id, type, phase, x, y } = event;
          if (this.holder && typeof this.holder === 'object' && this.holder.id === id) {
            if (phase === 'move') track(x, y);
            else this.releaseHold();
            break;
          }
          if (!(w > 0 && h > 0)) break;
          if (phase === 'down') {
            this.padMode = false;
            this.touch = type === 'touch';
            if (!moving) break;
            if (event.button === 2) {
              back = true;
              break;
            }
            if (event.button !== 0) break;
            // The lock hides the mouse alone: a finger still meets the drawn buttons and turns the view.
            const free = !this.locked || type !== 'mouse';
            if (this.hasSocial && free && buttons.social.contains(x, y)) {
              menu = true;
              break;
            }
            if (allowed && free && buttons.vessel.contains(x, y)) {
              begin({ id, type, touchLayout, x, y });
              break;
            }
            if (touchLayout && free && buttons.leave.contains(x, y)) {
              close = true;
              break;
            }
            const stick = this.touch && x - left < (right - left) * 0.43;
            // The press that takes the pointer is no interaction: on a transit pad it would send the player on.
            const taking = type === 'mouse' && !this.locked;
            lock ||= taking;
            this.presses.set(id, {
              x,
              y,
              stick,
              type,
              button: event.button,
              lastX: x,
              lastY: y,
              tapped: !stick && !taking,
              age: 0,
            });
            break;
          }
          const press = this.presses.get(id);
          if (!press) break;
          // A chord's other button let go is not this press's end.
          if (phase === 'up' && press.type === 'mouse' && event.button !== press.button) break;
          if (Math.hypot(x - press.x, y - press.y) > 7 * scale) press.tapped = false;
          if (phase === 'move' && !press.stick && !(this.locked && press.type === 'mouse')) {
            const gain = ((press.type === 'touch' ? 0.005 : 0.003) * sens) / scale;
            turn += (x - press.lastX) * gain;
            tilt -= (y - press.lastY) * gain;
          }
          press.lastX = x;
          press.lastY = y;
          if (phase !== 'move') {
            if (phase === 'up' && press.tapped && press.age < TAP_MOST_S) use = true;
            this.presses.delete(id);
          }
          break;
        }
        case 'move':
          if (this.locked && Math.abs(event.dx) + Math.abs(event.dy) < 610) {
            turn += event.dx * 0.0023 * sens;
            tilt -= event.dy * 0.0023 * sens;
            // A held pointer stands still: a press held while turning is a look, never an interaction.
            for (const press of this.presses.values()) {
              if (press.type === 'touch') continue;
              press.lastX += event.dx;
              press.lastY += event.dy;
              if (Math.hypot(press.lastX - press.x, press.lastY - press.y) > 7 * scale) press.tapped = false;
            }
          } else if (!this.locked) {
            // Page input sends mousemove for a mouse and pointermove for a finger.
            if (this.holder && typeof this.holder === 'object' && this.holder.type !== 'touch') track(event.x, event.y);
            for (const press of this.presses.values()) {
              if (press.type === 'touch') continue;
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
          allowed = false;
          this.releaseHold();
          this.locked = event.held;
          this.presses.clear();
          break;
        case 'blur':
          allowed = false;
          use = back = cut = menu = close = false;
          turn = tilt = 0;
          this.reset(this.touch, pad);
          break;
      }
    }
    const tap = (index: number) => !!pad?.pressed[index] && !this.buttons[index];
    const stick = (index: number) => axis(pad?.axes[index] || 0);
    const key = (name: string) => Number(this.keys.has(name));
    if (!pad) this.padMode = false;
    if (pad?.standard && (pad.pressed.some(Boolean) || stick(0) || stick(1) || stick(2) || stick(3))) {
      this.touch = false;
      this.padMode = true;
    }
    // A missing pad is a cancellation, not evidence that Y was released.
    if (this.holder === 'pad' && !(pad?.standard && pad.pressed[3])) this.releaseHold();
    if (pad?.standard && !this.waitForY && tap(3)) begin('pad');
    if (pad) this.waitForY = !pad.standard || !!pad.pressed[3];
    else if (this.buttons.length) this.waitForY = true;
    cut ||= tap(0);
    menu ||= tap(9);
    use ||= tap(0);
    back ||= tap(1);
    this.buttons = pad?.pressed ?? [];
    if (!allowed || use || back || close || menu) this.releaseHold();
    if (this.hold.advance(heldFor, allowed)) {
      this.holder = null;
      moving = false;
      visit.board?.();
    }
    if (time < HOME_TIMING.skip && (cut || close || menu || back)) skip();
    if (moving && (close || menu)) {
      moving = false;
      if (menu && visit.social) visit.social();
      else leave();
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
    const stickGain = visit.padSens ?? 1;
    turn += dt * ((key('arrowright') - key('arrowleft')) * sens + stick(2) * stickGain) * 2.25;
    tilt += dt * ((key('arrowup') - key('arrowdown')) * sens - stick(3) * stickGain) * 1.65;
    if (visit.invertY && tilt) tilt *= -1;
    return {
      time,
      dt,
      steady,
      alias,
      leave,
      transmit,
      touch: this.touch,
      padMode: this.padMode,
      sprint: moving && sprint,
      use: moving && use,
      lock,
      back: moving && back,
      x: moving ? x / length : 0,
      z: moving ? z / length : 0,
      turn: moving ? turn : 0,
      tilt: moving ? tilt : 0,
    };
  }

  /** The tag layout uses logical pixels, while touch hit testing uses CSS pixels. */
  insets(view: View, width: number): readonly number[] {
    const { w, h, right, bottom, left } = layout(view);
    if (!(w > 0 && h > 0)) return [];
    const ratio = width / w;
    const buttons = travelButtons(view, this.touchLayout, this.hasSocial);
    return [(buttons.y + buttons.h + 4) * ratio, (w - right) * ratio, (h - bottom) * ratio, left * ratio];
  }

  /** Draw in the same logical coordinates as the flight's HUD. */
  paint(ctx: OffscreenCanvasRenderingContext2D, view: View, width: number, canBoard: boolean, first: boolean): void {
    if (!this.touch && !canBoard && !this.hasSocial) return;
    const { w, scale, left, bottom } = layout(view);
    if (!(w > 0)) return;
    ctx.save();
    ctx.scale(width / w, width / w);
    const touchLayout = this.touchLayout;
    const { vessel, social, leave, y: top, h, scale: size } = travelButtons(view, touchLayout, this.hasSocial);
    ctx.font = 'bold ' + 12 * size + 'px DM, monospace';
    ctx.textAlign = 'center';
    const baseline = top + h / 2 + 4 * size;
    if (this.hasSocial) {
      ctx.fillStyle = '#07131ee8';
      ctx.fillRect(social.x, top, social.w, h);
      ctx.fillStyle = '#ceede7';
      const key = touchLayout ? '' : this.padMode ? 'START / ' : 'P / ';
      ctx.fillText(key + 'SOCIAL', social.x + social.w / 2, baseline);
    }
    if (canBoard) {
      const { x, w } = vessel;
      const source = this.holder ?? (this.touch ? null : this.padMode ? 'pad' : 'key');
      const key = source === 'key' ? ' N' : source === 'pad' ? ' Y' : '';
      ctx.fillStyle = '#07131ee8';
      ctx.fillRect(x, top, w, h);
      ctx.fillStyle = '#80ded0';
      ctx.fillRect(x, top, 2 * size, h);
      ctx.fillStyle = '#e6f6f0';
      ctx.fillText('HOLD' + key + '  /  VESSEL', x + w / 2, baseline);
      ctx.fillStyle = '#31505a';
      ctx.fillRect(x, top + h - 3 * size, w, 3 * size);
      ctx.fillStyle = '#8bf6e1';
      ctx.fillRect(x, top + h - 3 * size, w * this.hold.progress, 3 * size);
    }
    if (!touchLayout) {
      ctx.restore();
      return;
    }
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
    ctx.fillRect(leave.x, top, leave.w, h);
    ctx.fillStyle = '#ceede7';
    ctx.fillText(first ? 'DEBRIEF' : 'LEAVE', leave.x + leave.w / 2, baseline);
    ctx.restore();
  }
}
