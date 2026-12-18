// The player's input as The Hollow Orbit reads it (`game.js` `setup` and `controls`, `touch.js`): the keys held and
// pressed, the mouse's buttons and its look, the pad's sticks, dead zones, curves and buttons, and the fingers on the
// touch controls. The page hears the events; here each does what the reference's listener did, in the order heard.
import { coordinates, spot, steers, touchButtons } from '../mission/scene/touch.ts';
import { abs, clamp, hypot, reels } from '../mission/scene/shared.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import type { Shell } from './shell.ts';

/** What the player holds through the next ticks, as `controls()` gives it. */
export interface Held {
  x: number;
  z: number;
  turn: number;
  tilt: number;
  sprint: boolean;
  aim: boolean;
  fire: boolean;
}

type Pointer = Extract<InputEvent, { kind: 'pointer' }>;
type Move = Extract<InputEvent, { kind: 'move' }>;

/** Hears `events` on a canvas laid out as `view`, as the reference's listeners heard them. */
export function hear(shell: Shell, events: readonly InputEvent[], view: View): void {
  for (const event of events) {
    switch (event.kind) {
      case 'key':
        key(shell, event.key.toLowerCase(), event.down, event.repeat);
        break;
      case 'pointer':
        pointer(shell, event, view);
        break;
      case 'move':
        look(shell, event);
        break;
      case 'wheel':
        if (shell.playable()) shell.act('switch');
        break;
      case 'lock':
        shell.locked = event.held;
        if (!event.held) shell.resetInput();
        break;
      case 'blur':
        shell.resetInput();
        break;
    }
  }
}

function key(shell: Shell, k: string, down: boolean, repeat: boolean): void {
  if (!down) {
    shell.pressed.delete(k);
    return;
  }
  if (!shell.initialized || (k === ' ' && repeat)) return;
  shell.padMode = shell.touchMode = false;
  shell.pressed.add(k);
  if (!repeat) shell.action(k);
}

function pointer(shell: Shell, event: Pointer, view: View): void {
  switch (event.phase) {
    case 'down':
    case 'move': {
      // A canvas with no size yet has no place for a press: a finger placed by it would turn the look by NaN.
      if (!(view.width > 0 && view.height > 0 && view.ratio > 0)) return;
      const box = { left: 0, top: 0, width: view.width / view.ratio, height: view.height / view.ratio };
      const [x, y] = coordinates({ clientX: event.x, clientY: event.y }, box);
      if (event.phase === 'down') return press(shell, event, x, y);
      if (event.type === 'touch') fingerMove(shell, event.id, x, y);
      return;
    }
    case 'up':
      shell.touches.delete(event.id);
      if (event.button === 0) shell.held = false;
      if (event.button === 2) shell.zoom = false;
      shell.cursor = null;
      return;
    case 'cancel':
      return shell.resetInput();
    case 'lost':
      shell.touches.delete(event.id);
      return;
  }
}

/** `overlay.onpointerdown`. */
function press(shell: Shell, event: Pointer, x: number, y: number): void {
  const run = shell.run;
  if (!shell.initialized || !run) return;
  shell.padMode = false;
  shell.touchMode = event.type === 'touch';
  if (run.step === 'title') return shell.action('start');
  if (run.step === 'awaken' && shell.locked && event.button === 0) return shell.act('skip');
  if (!shell.playable()) return;
  if (event.type === 'touch') return fingerDown(shell, event.id, x, y);
  if (event.button === 0) shell.held = true;
  if (event.button === 2) shell.zoom = true;
  if (event.type === 'mouse' && !shell.locked) shell.takeLock();
  shell.cursor = [event.x, event.y];
}

/** The window's `mousemove`: a locked pointer's motion, or a drag's, turns the look. */
function look(shell: Shell, event: Move): void {
  const run = shell.run;
  if (!run || !shell.playable()) return;
  const cursor = shell.cursor;
  if (!shell.locked && !cursor) return;
  const [x, y] = shell.locked || !cursor ? [event.dx, event.dy] : [event.x - cursor[0], event.y - cursor[1]];
  if (!shell.locked) shell.cursor = [event.x, event.y];
  if (abs(x) + abs(y) > 610) return;
  const gain = 0.0023 * shell.prefs.sens * (1 - run.aim * 0.42);
  shell.padMode = false;
  shell.turn(x * gain, y * gain);
}

function fingerDown(shell: Shell, id: number, x: number, y: number): void {
  const button = touchButtons().find((held) => {
    const [across, down] = spot(held);
    return hypot(across - x, down - y) < held[3] + 4;
  });
  const k = button ? button[4] : steers(x) ? 'move' : 'turn';
  if (k === 'pause') return shell.togglePause();
  shell.touches.set(id, { k, x, y, u: x, v: y });
  if (button) shell.action(k);
}

function fingerMove(shell: Shell, id: number, x: number, y: number): void {
  const a = shell.touches.get(id);
  const run = shell.run;
  if (!a || !run || !shell.playable()) return;
  if (a.k === 'turn' || a.k === 'fire') {
    const gain = 0.0055 * shell.prefs.sens * (1 - run.aim * 0.4);
    shell.turn((x - a.u) * gain, (y - a.v) * gain);
  }
  a.u = x;
  a.v = y;
}

/** `touchInput(i)`: the move stick and the held buttons. */
function touchInput(shell: Shell, i: Held): void {
  for (const a of shell.touches.values()) {
    if (a.k === 'move') {
      i.x = clamp((a.u - a.x) / 34, -1, 1);
      i.z = clamp((a.y - a.v) / 34, -1, 1);
      i.sprint = a.y - a.v > 51;
    } else if (a.k === 'fire' || a.k === 'aim') i[a.k] = true;
  }
}

/** A stick's axis past its dead zone, on its curve. */
export const stick = (n: number) => (abs(n) < 0.15 ? 0 : Math.sign(n) * ((abs(n) - 0.15) / 0.85) ** 1.42);

/** `controls()`: what the player holds now, with `pad`'s presses done as the reference does them, once each. */
export function controls(shell: Shell, pad: Pad | null): Held {
  const down = (k: string) => (shell.pressed.has(k) ? 1 : 0);
  const input: Held = {
    x: down('d') - down('a'),
    z: down('w') - down('s'),
    turn: down('arrowright') - down('arrowleft'),
    tilt: down('arrowup') - down('arrowdown'),
    sprint: shell.pressed.has('shift'),
    aim: shell.zoom || shell.pressed.has('c'),
    fire: shell.held || shell.pressed.has(' '),
  };
  const run = shell.run;
  if (!run) return input;
  if (pad) {
    const axis = (i: number) => stick(pad.axes[i] || 0);
    const b = (i: number) => !!pad.pressed[i],
      tap = (i: number) => b(i) && !shell.bindings[i];
    if (shell.waitForTrigger && run.step !== 'awaken' && !b(7)) shell.waitForTrigger = false;
    if (pad.pressed.some(Boolean) || axis(0) || axis(2)) [shell.padMode, shell.touchMode] = [true, false];
    // An open menu reads the pad on the page.
    const free = !shell.route;
    if (free && (run.step === 'title' || reels[run.step])) {
      if (run.step === 'title' && tap(3)) shell.action('v');
      else if (run.step === 'title' && tap(2)) shell.action('b');
      else if (tap(0) || tap(9)) shell.action('start');
    } else if (free && shell.playable()) {
      const slow = b(6) ? 0.52 : 1;
      input.x += axis(0);
      input.z -= axis(1);
      input.turn += axis(2) * slow;
      input.tilt -= axis(3) * slow;
      input.aim ||= b(6);
      input.fire ||= b(7) && !shell.waitForTrigger;
      input.sprint ||= b(10);
      if (tap(0)) shell.action('e');
      if (tap(1)) shell.action('f');
      if (tap(2)) shell.action('r');
      if (tap(3)) shell.action(b(4) ? 'q' : 'x');
      if (tap(5)) shell.action('g');
      if (shell.profile?.drill && tap(15)) shell.action('h');
      if (tap(9)) shell.togglePause();
    }
    shell.bindings = [...pad.pressed];
  } else shell.bindings = [];
  if (run.step === 'title') shell.practiceKeys(true);
  if (shell.touchMode) touchInput(shell, input);
  return input;
}
