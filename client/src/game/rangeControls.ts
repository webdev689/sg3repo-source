import { clamp } from '../mission/scene/shared.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { Prefs, View } from '../platform/messages.ts';
import { lookGain, stick } from './controls.ts';
import type { RangeSession, RangeTrigger } from './rangeSession.ts';

const keys = {
  start: ['E', 'A', 0],
  course: ['Q', 'LB', 4],
  weapon: ['G', 'Y', 3],
  sight: ['T', 'RB', 5],
  reload: ['R', 'X', 2],
  leave: ['X', 'B', 1],
  pause: ['Esc', 'Menu', 9],
  aim: ['RMB', 'LT', 6],
  fire: ['LMB', 'RT', 7],
} as const;
export type RangeAction = keyof typeof keys;
const actions = Object.keys(keys) as RangeAction[];
export type RangeMode = 'touch' | 'keys' | 'pad';

export function rangeButtons(screen: Screen, mode: RangeMode, session: RangeSession) {
  const {
    width,
    height,
    safe: [t, rightInset, b, leftInset],
  } = screen;
  const w = width - leftInset - rightInset;
  const touch = mode === 'touch';
  const { phase, active } = session.drills;
  const rows: [RangeAction, string][] = [
    ...(!active
      ? ([['course', 'Drill'], ['weapon', 'Gun'], ...(session.sights.length > 1 ? [['sight', 'Sight']] : [])] as [
          RangeAction,
          string,
        ][])
      : []),
    ['start', active ? 'Stop' : phase === 'result' ? 'Retry' : 'Start'],
    ['reload', phase === 'result' ? 'Practice' : session.foundry === 'Crimson' ? 'Vent' : 'Reload'],
  ];
  if (phase !== 'result') rows.push(['aim', 'Aim'], ['fire', 'Fire']);
  const h = touch ? 59 : 31;
  const gap = 4;
  const step = Math.min(touch ? 94 : 91, (w - 16) / rows.length);
  const left = leftInset + (w - step * rows.length) / 2;
  const button = (action: RangeAction, name: string, x: number, y: number, span: number) => {
    const key = touch ? '' : keys[action][mode === 'pad' ? 1 : 0];
    return { x, y, w: span - gap, h, action, name, key };
  };
  return [
    ...rows.map(([action, name], i) => button(action, name, left + step * i + gap / 2, height - b - h - 9, step)),
    button('pause', 'Pause', width - rightInset - 179, t + 11, 86),
    button('leave', 'Deck', width - rightInset - 93, t + 11, 87),
  ];
}

/** The range never sends its triggers or gestures to the station behind it. A short tap is kept until
 * a fixed step can consume it, including at a display rate faster than the rules. */
export class RangeControls implements RangeTrigger {
  yaw = 0;
  pitch = 0;
  fire = false;
  tap = false;
  aim = false;
  reload = false;
  mode: RangeMode = 'keys';
  private mouse = false;
  private zoom = false;
  /** The keys held, by where each is on the keyboard: let go under Option, one says another letter. */
  private held = new Map<string, string>();
  private fingers = new Map<number, { x: number; y: number; action: RangeAction | undefined }>();
  private previous: readonly boolean[] = [];
  private wait = false;
  private connected = false;
  clear(pad: Pad | null) {
    this.fingers.clear();
    this.held.clear();
    this.tap = this.mouse = this.zoom = this.fire = this.reload = this.aim = false;
    this.connected = !!pad?.standard;
    this.previous = pad?.standard ? pad.pressed : [];
    this.wait = !!this.previous[7];
  }
  private look(x: number, y: number, prefs: Prefs, aim: number, touch = false) {
    const gain = lookGain({ prefs }, aim, touch ? 0.4 : 0.42) * (touch ? 0.0055 : 0.0023);
    this.yaw += x * gain;
    this.pitch += y * gain * (prefs.invertY ? 1 : -1);
  }
  read(
    session: RangeSession,
    screen: Screen,
    view: View,
    dt: number,
    events: readonly InputEvent[],
    pad: Pad | null,
    prefs: Prefs,
    locked: boolean,
    lock: () => void,
  ) {
    const { aim } = session.gun.state;
    const unit = (screen.width * view.ratio) / view.width;
    const asked = new Set<RangeAction>();
    const press = (action: RangeAction) => {
      if (action === 'reload' && session.drills.phase === 'result') asked.add('reload');
      else if (action === 'reload') this.reload = true;
      else if (action === 'fire') this.tap = true;
      else if (action !== 'aim') asked.add(action);
    };
    for (const event of events) {
      if (event.kind === 'blur' || (event.kind === 'lock' && !event.held)) {
        this.clear(pad);
        if (event.kind === 'blur' || locked) return 'pause';
        locked = false;
      }
      if (event.kind === 'lock') locked = event.held;
      if (event.kind === 'key') {
        this.mode = 'keys';
        const key = event.key.toLowerCase();
        const source = event.code || key;
        // macOS sends no keyup for a key let go while Cmd is down.
        if (!event.down && key === 'meta') this.held.clear();
        else if (!event.down) this.held.delete(source);
        else if (!event.repeat) {
          this.held.set(source, key);
          if (key === 'j') this.tap = true;
          const action =
            key === 'escape' || key === 'p' ? 'pause' : actions.find((a) => keys[a][0].toLowerCase() === key);
          if (action) press(action);
        }
      }
      if (event.kind === 'move' && (locked || this.mouse || this.zoom)) {
        this.mode = 'keys';
        if (Math.abs(event.dx) + Math.abs(event.dy) < 610) this.look(event.dx, event.dy, prefs, aim);
      }
      if (event.kind !== 'pointer') continue;
      const mouse = event.type === 'mouse';
      const { x, y, id } = event;
      if (event.phase === 'down') {
        this.mode = mouse ? 'keys' : 'touch';
        const action =
          mouse && locked
            ? undefined
            : rangeButtons(screen, this.mode, session).find(
                (b) => x * unit >= b.x && x * unit < b.x + b.w && y * unit >= b.y && y * unit < b.y + b.h,
              )?.action;
        if (action || !mouse) {
          this.fingers.set(id, { x, y, action });
          if (action) press(action);
        } else {
          if (!locked) lock();
          if (event.button === 0) this.mouse = this.tap = true;
          if (event.button === 2) this.zoom = true;
        }
      } else if (event.phase === 'move') {
        const finger = this.fingers.get(id);
        if (finger && (!finger.action || finger.action === 'fire')) {
          this.look(x - finger.x, y - finger.y, prefs, aim, true);
          finger.x = x;
          finger.y = y;
        }
      } else {
        if (event.phase !== 'up' && (this.fingers.get(id)?.action === 'fire' || (mouse && this.mouse)))
          this.tap = false;
        this.fingers.delete(id);
        if (mouse) {
          if (event.button === 0 || event.phase !== 'up') this.mouse = false;
          if (event.button === 2 || event.phase !== 'up') this.zoom = false;
        }
      }
    }
    const b = pad?.standard ? pad.pressed : [];
    if (this.connected && !pad?.standard && this.mode === 'pad' && session.drills.active) {
      this.clear(pad);
      return 'pause';
    }
    if (!this.connected && pad?.standard) {
      this.previous = b;
      this.wait = !!b[7];
    }
    this.connected = !!pad?.standard;
    if (!b[7]) this.wait = false;
    for (const action of actions) {
      const i = keys[action][2];
      if (b[i] && !this.previous[i]) {
        this.mode = 'pad';
        press(action);
      }
    }
    this.previous = b;
    const fingers = Array.from(this.fingers.values());
    const down = new Set(this.held.values());
    this.fire =
      this.mouse || down.has('j') || fingers.some((finger) => finger.action === 'fire') || (!this.wait && !!b[7]);
    this.aim = this.zoom || down.has('k') || fingers.some((finger) => finger.action === 'aim') || !!b[6];
    const axis = (i: number) => (pad?.standard ? stick(pad.axes[i] ?? 0) : 0);
    const turn = axis(2),
      tilt = axis(3);
    if (turn || tilt) this.mode = 'pad';
    const held = (name: string) => Number(down.has('arrow' + name));
    const gain = dt * (this.aim ? 0.52 * (prefs.adsSens ?? 1) : 1);
    this.yaw = clamp(this.yaw + 2.2 * gain * (turn * (prefs.padSens ?? 1) + held('right') - held('left')), -1.09, 0.78);
    this.pitch = clamp(
      this.pitch + 1.62 * gain * (prefs.invertY ? -1 : 1) * (held('up') - held('down') - tilt * (prefs.padSens ?? 1)),
      -0.48,
      0.54,
    );
    if (asked.has('leave')) return 'leave';
    if (asked.has('pause')) return 'pause';
    for (const action of asked) {
      if (
        action === 'reload' ||
        action === 'start' ||
        action === 'course' ||
        action === 'weapon' ||
        action === 'sight'
      ) {
        if (session.drills.active && action !== 'start') continue;
        session.change(action === 'reload' ? 'practice' : action);
        this.clear(pad);
        if (action === 'start') this.yaw = this.pitch = 0;
        break;
      }
    }
    session.frame(dt, this);
    return 'play';
  }
}
