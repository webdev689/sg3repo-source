// The player's input as The Hollow Orbit reads it (`game.js` `setup` and `controls`, `touch.js`): the keys held and
// pressed, the mouse's buttons and its look, the pad's sticks, dead zones, curves and buttons, and the fingers on the
// touch controls. The page hears the events; here each does what the reference's listener did, in the order heard.
import { rescueOpener, selectControl, unitOrigin } from '../mission/wrist.ts';
import { holdToRevive } from '../mission/recovery.ts';
import { toolOffered } from '../mission/repairs.ts';
import { rescueStep } from '../mission/scene/rescueGuide.ts';
import { edge, padMode as drawnPad, touchMode as drawnTouch } from '../mission/scene/frame.ts';
import { buffTiles, fieldBuffs } from '../mission/arms/weaponBuffs.ts';
import { missionOf } from '../mission/scene/missionHud.ts';
import { bladeAvailable, fieldStrip, stripTarget, gearVisible, equipmentTarget } from '../mission/scene/gear.ts';
import { orbitalHit } from '../mission/scene/quickOrbitals.ts';
import { squadHit, successors } from '../mission/scene/squadHud.ts';
import { drivenFor, coordinates, spot, steers, touchButtons } from '../mission/scene/touch.ts';
import { abs, clamp, hypot } from '../mission/scene/shared.ts';
import { mountOf } from '../mission/mount.ts';
import { stageOf } from '../platform/introStage.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import { inMission } from '../platform/missionAccess.ts';
import { carriedHeavy, isHeavy } from '../rules/ordnance.ts';
import type { View } from '../platform/messages.ts';
import type { FieldRun } from './menuState.ts';
import type { Shell } from './shell.ts';
import { openOrders, pick } from './squadCall.ts';
import { SEAT_OUT, seatIn, seatKeys, seatOf, seatPad, seatTouch } from './seatControls.ts';

/** What the player holds through the next ticks, as `controls()` gives it. */
export interface Held {
  x: number;
  z: number;
  turn: number;
  tilt: number;
  sprint: boolean;
  aim: boolean;
  fire: boolean;
  interact?: boolean;
  /** The brake of a vehicle, and the tools that mend it. */
  brake?: boolean;
  mend?: boolean;
}

type Source = 'keyboard' | 'pad' | number;

/** Only a fresh press during aid counts. Holding a previous Use through
 * the breach or dismissing a menu with A cannot begin the next interaction. */
export class Interaction {
  private readonly sources = new Set<Source>();
  private gap = false;
  get held() {
    return this.sources.size > 0;
  }

  press(source: Source) {
    this.sources.add(source);
  }

  release(source: Source) {
    if (this.sources.delete(source) && !this.held) this.gap = true;
  }

  clear() {
    if (this.held) this.gap = true;
    this.sources.clear();
  }

  // The last finger may lift and press again between simulation ticks.
  // Send a released tick before the new hold so that progress always resets.
  takeRelease() {
    const released = this.gap;
    this.gap = false;
    return released;
  }
}

// Resolve a pad's button once, on tap or on crossing the hold threshold. Use the room clock
// so short and long frames, pauses and reconnects never generate a second cut.
class TapOrHold {
  private start: number | null = null;
  private readonly keys: readonly [tap: string, hold: string];
  private readonly ready: (run: FieldRun) => boolean;

  /** `keys` are what a tap and a hold press; where `ready` has nothing to hold for, a press is the tap at once. */
  constructor(keys: readonly [tap: string, hold: string], ready: (run: FieldRun) => boolean) {
    this.keys = keys;
    this.ready = ready;
  }

  pad(shell: Shell, down: boolean, pressed: boolean) {
    const run = shell.run;
    if (!pressed && this.start === null) return;
    if (!run || !this.ready(run)) {
      this.clear();
      return pressed ? shell.action(this.keys[0]) : undefined;
    }
    if (pressed) this.start = run.t;
    if (this.start === null) return;
    const long = run.t - this.start >= 0.26;
    if (long || !down) {
      this.start = null;
      shell.action(this.keys[long ? 1 : 0]);
    }
  }

  clear() {
    this.start = null;
  }
}

/** The pad's two buttons with a second use where they are held: B draws the blade, and Y takes out the Repair Tool. */
export class PadHolds {
  readonly blade = new TapOrHold(['b', 'z'], bladeAvailable);
  readonly tool = new TapOrHold(['x', '3'], toolOffered);

  clear() {
    this.blade.clear();
    this.tool.clear();
  }
}

/** Whether Use is held for its effect here, and not pressed: over somebody down, at whatever a mission has to work,
 *  and to get in or out of a vehicle. */
const held = (run: FieldRun) => holdToRevive(run.rescue?.phase) || !!missionOf(run) || !!run.hatch;

function interaction(shell: Shell, source: Source) {
  const { run } = shell;
  // A crate or a weapon in reach is the next press, even beside a vehicle to get into.
  const taking =
    run && !seatIn(run) && ((!missionOf(run) && run.support?.crate?.near) || run.landed?.some(({ near }) => near));
  const holds = run && held(run) && !taking && !shell.wrist.active && !shell.route && shell.playable();
  if (holds) shell.interaction.press(source);
  // A mission has things that take one press as well, such as a supply crate.
  if (!holds || missionOf(run)) shell.action('e');
}

type Pointer = Extract<InputEvent, { kind: 'pointer' }>;
type Move = Extract<InputEvent, { kind: 'move' }>;

/** The wheel's least turn, CSS pixels, a gesture adds up to before it switches the gun: a tenth of a mouse's click,
 *  so a trackpad's pixel of jitter switches nothing. A quiet of `GESTURE_QUIET_S` ends a gesture. Both No Shores'. */
const WHEEL_LEAST_PX = 4.8;
const GESTURE_QUIET_S = 0.18;

/** One wheel gesture switches the gun once, as No Shores' switches its view once a gesture: a trackpad's swipe, a turn
 *  each frame, had switched it every frame. A sideways turn carries the gesture on and adds nothing. */
export class WheelGesture {
  private lastS = -Infinity;
  private turned = 0;
  private switched = false;

  /** Whether the turn `down` at `timeS` seconds is its gesture's switch; `elsewhere`, a turn the wrist took. */
  turn(down: number, timeS: number, elsewhere = false): boolean {
    if (timeS - this.lastS >= GESTURE_QUIET_S) [this.turned, this.switched] = [0, false];
    this.lastS = timeS;
    this.turned += down;
    if (elsewhere) this.switched = true;
    if (this.switched || Math.abs(this.turned) < WHEEL_LEAST_PX) return false;
    return (this.switched = true);
  }
}

/** Hears `events` on a canvas laid out as `view`, as the reference's listeners heard them, at `timeS` seconds. */
export function hear(shell: Shell, events: readonly InputEvent[], view: View, timeS = performance.now() / 1000): void {
  for (const event of events) {
    switch (event.kind) {
      case 'key':
        key(shell, event.key.toLowerCase(), event.down, event.repeat, event.code);
        break;
      case 'pointer':
        pointer(shell, event, view);
        break;
      case 'move':
        look(shell, event);
        break;
      case 'wheel':
        if (shell.wrist.active) {
          shell.wheel.turn(event.dy, timeS, true);
          if (Math.abs(event.dy) > Math.abs(event.dx)) shell.wristKey(event.dy > 0 ? 'down' : 'up');
        } else if (
          shell.wheel.turn(event.dy, timeS) &&
          shell.playable() &&
          !shell.quick.active &&
          !shell.run?.blade?.drawn
        )
          shell.act('switch');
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

function key(shell: Shell, k: string, down: boolean, repeat: boolean, code: string): void {
  // AltGr or Option pressed mid-hold renames a key's later events ('€', '∑', 'Dead'): each stays the key it went
  // down as.
  const went = shell.keyOf.get(code);
  if (went !== undefined && (repeat || !down)) k = went;
  if (!down) {
    shell.keyOf.delete(code);
    // macOS sends no keyup for a key let go while Cmd is down.
    if (k === 'e' || k === 'meta') shell.interaction.release('keyboard');
    if (k === 'meta') {
      shell.pressed.clear();
      shell.keyOf.clear();
      shell.quick.release('key', true);
      shell.orders.release('key');
    } else {
      shell.pressed.delete(k);
      shell.quick.loose(/^Digit\d$/.test(code) ? code.slice(-1) : k);
      if (k === 'q') shell.quick.release('key');
      if (k === 't') shell.orders.release('key');
    }
    return;
  }
  if (code && !repeat) shell.keyOf.set(code, k);
  if (!shell.initialized || (k === ' ' && repeat)) return;
  shell.padMode = shell.touchMode = false;
  if (k === 'j' && (repeat || shell.quick.active)) return;
  if (!shell.wrist.active) shell.pressed.add(k);
  if (!shell.wrist.active && k === 'j' && !repeat && shell.playable() && shell.run?.gun) shell.triggerTap = true;
  if (repeat) return;
  if (k === 'e') return interaction(shell, 'keyboard');
  const seat = seatOf(shell, k);
  if (seat) return (void shell.pressed.delete(k), shell.act(seat));
  // Sprinting with Shift changes the typed symbol, but not the physical row shortcut.
  shell.action((shell.orbitalsOpen || shell.orders.open) && /^Digit\d$/.test(code) ? code.slice(-1) : k);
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
      if (event.type === 'touch') {
        shell.interaction.release(event.id);
        shell.touches.delete(event.id);
        shell.quick.loose(event.id);
        return;
      }
      if (event.button === 0) {
        shell.held = false;
        shell.quick.loose('mouse');
      }
      if (event.button === 2) shell.zoom = false;
      if (!shell.zoom && !shell.held) shell.cursor = null;
      return;
    case 'cancel':
      return shell.resetInput();
    case 'lost':
      shell.quick.lose(event.id);
      shell.interaction.release(event.id);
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
  const stage = stageOf(run.step);
  if (stage.screen === 'title') return shell.action('start');
  if (stage.cutIn && shell.locked && event.button === 0) return shell.act('skip');
  if (!shell.playable()) return;
  const [left, top] = unitOrigin(edge);
  if (shell.wrist.active) {
    const selection = selectControl(x - left, y - top, shell.wrist.pins);
    if (event.button === 2) shell.wristKey('escape');
    else if (selection !== null) shell.wristKey(selection);
    return;
  }
  const directly = shell.touchMode || (!shell.locked && event.button === 0);
  if (directly && stage.screen !== 'hub' && !mountOf(run)) {
    if (rescueStep(run)) {
      const [openX, openY] = rescueOpener(edge);
      if (Math.abs(x - openX) < 52 && Math.abs(y - openY) < 21) return shell.wristKey('m');
    } else {
      const place = squadHit(run, edge, x, y, drawnTouch, shell.orders.open);
      if (place === 'tab') return openOrders(shell, 'tab');
      if (place !== null) return pick(shell, place);
      const orbital = orbitalHit(run, edge, x, y, shell.touchMode, shell.orbitalsOpen);
      if (orbital === 'tab') return shell.beginOrbitals('tab');
      if (orbital !== null) {
        const hold = shell.touchMode ? event.id : 'mouse';
        // The finger or the mouse that chose goes on to aim.
        if (run.brought && shell.touchMode) shell.touches.set(event.id, { k: 'turn', x, y, u: x, v: y });
        else if (run.brought) shell.cursor = [event.x, event.y];
        return shell.quick.choose(run, orbital, hold);
      }
      // Resolve the strip as painted, even on the press that changes input modes.
      const mode = drawnTouch ? 'touch' : drawnPad ? 'pad' : 'keys';
      const strip = fieldStrip(run, run.profile, edge, mode, shell.orbitalsOpen);
      const target = stripTarget(strip, x, y);
      if (target) return shell.action(target);
      const field = inMission(run.step, run.profile.practice, run.profile.drill);
      const secondary = isHeavy(run.gun) ? !!run.profile.starter : !!carriedHeavy(run.ammo);
      // Hit the layout actually on screen, before the first touch changes input modes.
      if (field && run.weaponEffects) {
        const buffs = fieldBuffs(run, drawnTouch);
        if (buffs) {
          const tiles = buffTiles(edge, drawnTouch, secondary, buffs.effects.length);
          if (tiles.some((t) => x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h))
            return shell.togglePause('buffs');
        }
      }
      const hit = equipmentTarget(
        edge,
        x,
        y,
        gearVisible(run, run.profile.drill),
        !!run.gun,
        secondary,
        field && stage.frags,
      );
      // The utility slot hands over the piece it shows.
      if (hit) return shell.action(hit === 'f' && run.utility?.item.kind === 'repairTool' ? '3' : hit);
    }
  }
  if (event.type === 'touch') return fingerDown(shell, event.id, x, y);
  if (shell.quick.active) {
    if (event.button === 2) return shell.quick.reset();
    shell.cursor = [event.x, event.y];
    return;
  }
  if (event.button === 0) {
    shell.held = true;
    if (run.gun) shell.triggerTap = true;
  }
  if (event.button === 2) shell.zoom = true;
  if (event.type === 'mouse' && !shell.locked) shell.takeLock();
  shell.cursor = [event.x, event.y];
}

/** Blend the sight multiplier over the original aim transition, leaving hip fire unchanged. */
function lookGain(shell: Shell, aim: number, slowdown: number) {
  return shell.prefs.sens * (1 - aim * slowdown) * (1 + aim * ((shell.prefs.adsSens ?? 1) - 1));
}

/** The window's `mousemove`: a locked pointer's motion, or a drag's, turns the look. */
function look(shell: Shell, event: Move): void {
  const run = shell.run;
  if (!run || !shell.playable() || shell.wrist.active) return;
  const cursor = shell.cursor;
  if (!shell.locked && !cursor) return;
  const [x, y] = shell.locked || !cursor ? [event.dx, event.dy] : [event.x - cursor[0], event.y - cursor[1]];
  if (!shell.locked) shell.cursor = [event.x, event.y];
  if (abs(x) + abs(y) > 610) return;
  const gain = 0.0023 * lookGain(shell, run.aim, 0.42);
  shell.padMode = false;
  shell.turn(x * gain, (shell.prefs.invertY ? -y : y) * gain);
}

function fingerDown(shell: Shell, id: number, x: number, y: number): void {
  const button = touchButtons().find((one) => {
    const [across, down] = spot(one);
    return hypot(across - x, down - y) < one[3] + 4;
  });
  const k = button ? button[4] : steers(x) && !(shell.run && drivenFor(shell.run)) ? 'move' : 'turn';
  if (k === 'pause') return shell.togglePause();
  if (k === 'q') {
    if (!shell.quick.active && shell.run?.support?.selected) {
      shell.beginOrbitals('tab');
      shell.quick.release('tab');
    }
    return;
  }
  if (k === 'fire' && shell.quick.active) return;
  shell.touches.set(id, { k, x, y, u: x, v: y });
  if (k === 'fire') shell.triggerTap = true;
  if (k === 'e') interaction(shell, id);
  else if (button) shell.action(k);
}

function fingerMove(shell: Shell, id: number, x: number, y: number): void {
  const a = shell.touches.get(id);
  const run = shell.run;
  if (!a || !run || !shell.playable()) return;
  if (a.k === 'turn' || a.k === 'fire') {
    const gain = 0.0055 * lookGain(shell, run.aim, 0.4);
    shell.turn((x - a.u) * gain, (shell.prefs.invertY ? a.v - y : y - a.v) * gain);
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
    } else if (a.k === 'fire' || a.k === 'aim' || a.k === 'brake' || a.k === 'mend') i[a.k] = true;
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
    aim: shell.zoom || shell.pressed.has('k'),
    fire: shell.held || shell.pressed.has('j'),
  };
  const run = shell.run;
  if (!run) return input;
  const ride = seatIn(run);
  if (!pad?.pressed[ride ? SEAT_OUT : 0]) shell.interaction.release('pad');
  if (ride) seatKeys(shell, ride, input);
  // The ship's deck has its own input handoff and no field support, and neither has a turret.
  const stage = stageOf(run.step);
  const quick = stage.screen === 'hub' || mountOf(run) ? null : shell.quick;
  if (pad) {
    const axis = (i: number) => stick(pad.axes[i] || 0);
    const b = (i: number) => !!pad.pressed[i],
      tap = (i: number) => b(i) && !shell.bindings[i];
    if (shell.waitForTrigger && !stage.cutIn && !b(7)) shell.waitForTrigger = false;
    if (pad.pressed.some(Boolean) || axis(0) || axis(1) || axis(2) || axis(3))
      [shell.padMode, shell.touchMode] = [true, false];
    // An open menu reads the pad on the page, the press that closes it too.
    const free = !shell.route && !shell.menuHeld;
    shell.menuHeld = !!shell.route;
    if (!free || !shell.playable() || shell.wrist.active || b(12)) shell.holds.clear();
    if (free && (stage.screen === 'title' || stage.film)) {
      if (stage.screen === 'title' && tap(3)) shell.action('v');
      else if (stage.screen === 'title' && tap(2)) shell.action('b');
      else if (tap(0) || tap(9)) shell.action('start');
    } else if (free && ride && shell.playable()) {
      if (seatPad(shell, ride, pad, input)) interaction(shell, 'pad');
    } else if (free && shell.playable()) {
      if (shell.wrist.active || tap(8)) {
        if (tap(8)) shell.wristKey(shell.wrist.active ? 'escape' : 'm');
        else if (tap(0)) shell.wristKey('enter');
        else if (tap(9)) shell.togglePause();
        else if (tap(1)) shell.wristKey('escape');
        else if (tap(12)) shell.wristKey('up');
        else if (tap(13)) shell.wristKey('down');
        shell.bindings = [...pad.pressed];
        return neutral();
      }
      if (quick && tap(12)) shell.beginOrbitals('pad');
      if (!b(12)) quick?.release('pad');
      if (tap(13)) openOrders(shell, 'pad');
      if (!b(13)) shell.orders.release('pad');
      for (let i = 0; i < 4; i++) if (!b(i)) quick?.loose('pad' + i);
      if (tap(14) && !quick?.active && !seatOf(shell, 'j')) {
        shell.action('f');
        if (shell.route) {
          shell.bindings = [...pad.pressed];
          return neutral();
        }
      }
      const slow = (shell.prefs.padSens ?? 1) * (b(6) && !run.blade?.drawn ? 0.52 * (shell.prefs.adsSens ?? 1) : 1);
      input.x += axis(0);
      input.z -= axis(1);
      input.turn += axis(2) * slow;
      input.tilt -= axis(3) * slow;
      input.aim ||= b(6);
      input.sprint ||= b(10);
      if (quick && (quick.active || b(12))) {
        if (run.blade?.drawn) input.aim = false;
        if (b(7)) shell.waitForTrigger = true;
        if (tap(6)) quick.reset();
        for (let i = 0; i < 4; i++) if (tap(i)) quick.shortcut(run, i, 'pad' + i);
      } else {
        input.fire ||= b(7) && !shell.waitForTrigger;
        if (tap(7) && !shell.waitForTrigger && run.gun) shell.triggerTap = true;
        if (shell.orders.active || successors(run.squad).length) {
          shell.holds.clear();
          for (let i = 0; i < 4; i++) if (tap(i)) pick(shell, i);
        } else {
          shell.holds.blade.pad(shell, b(1), tap(1));
          if (tap(0) && stage.screen !== 'hub') interaction(shell, 'pad');
          if (tap(2)) shell.action('r');
          if (stage.screen !== 'hub') shell.holds.tool.pad(shell, b(3), tap(3));
        }
        const [left, right] = [tap(14) && seatOf(shell, 'j'), tap(15) && seatOf(shell, 'k')];
        if (left) shell.act(left);
        if (right) shell.act(right);
        if (tap(5)) shell.action('g');
        if (tap(15) && !right) shell.action(shell.profile?.drill ? 'h' : 'v');
        if (tap(13)) shell.action('t');
      }
      if (tap(4)) shell.action(' ');
      if (tap(11)) shell.action('c');
      if (tap(9)) shell.togglePause();
    }
    shell.bindings = [...pad.pressed];
  } else {
    if (shell.bindings.length) shell.holds.clear();
    quick?.release('pad', true);
    shell.orders.release('pad');
    shell.bindings = [];
  }
  if (stage.screen === 'title') shell.practiceKeys(!shell.route);
  if (shell.wrist.active) return neutral();
  if (shell.touchMode) touchInput(shell, input);
  if (ride && shell.touchMode) seatTouch(shell, input);
  if (shell.interaction.held && shell.playable() && !shell.route) {
    if (held(run)) input.interact = true;
    else shell.interaction.clear();
  }
  if (shell.prefs.invertY && input.tilt) input.tilt *= -1;
  if (quick?.active) input.fire = false;
  return input;
}

function neutral(): Held {
  return { x: 0, z: 0, turn: 0, tilt: 0, sprint: false, aim: false, fire: false };
}
