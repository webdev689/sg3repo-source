// The player's input as The Hollow Orbit reads it (`game.js` `setup` and `controls`, `touch.js`): the keys held and
// pressed, the mouse's buttons and its look, the pad's sticks, dead zones, curves and buttons, and the fingers on the
// touch controls. The page hears the events; here each does what the reference's listener did, in the order heard.
import { rescueOpener, selectControl, unitOrigin } from '../mission/wrist.ts';
import { holdToRevive } from '../mission/recovery.ts';
import { rescueStep } from '../mission/scene/rescueGuide.ts';
import { edge, padMode as drawnPad, touchMode as drawnTouch } from '../mission/scene/frame.ts';
import { buffTiles, fieldBuffs } from '../mission/arms/weaponBuffs.ts';
import { missionOf } from '../mission/activeMission.ts';
import { bladeAvailable, fieldStrip, stripTarget, gearVisible, equipmentTarget } from '../mission/scene/gear.ts';
import { orbitalHit } from '../mission/scene/quickOrbitals.ts';
import { squadHit, successors } from '../mission/scene/squadHud.ts';
import { drivenFor, coordinates, spot, steers, touchButtons } from '../mission/scene/touch.ts';
import { abs, clamp, hypot } from '../mission/scene/shared.ts';
import { mountOf } from '../mission/mount.ts';
import { toolOffered } from '../mission/repairs.ts';
import { stageOf } from '../platform/introStage.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import { inMission, pauseContext } from '../platform/missionAccess.ts';
import { fieldAction, physicalKey } from '../platform/keyBindings.ts';
import { nextWeapon } from '../mission/arms/weaponSlots.ts';
import type { View } from '../platform/messages.ts';
import type { FieldRun } from './menuState.ts';
import type { Shell } from './shell.ts';
import { walks } from './walkingKeys.ts';
import { holdSeconds, openOrders, pick, refill } from './squadCall.ts';
import { SEAT_OUT, seatIn, seatKeys, seatOf, seatPad, seatTouch } from './seatControls.ts';
import { commandDeck } from './vesselAccess.ts';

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
  brake?: boolean;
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

// Resolve B once, on tap or on crossing the hold threshold. Use the room clock
// so short and long frames, pauses and reconnects never generate a second cut.
export class BladeInput {
  private start: number | null = null;

  pad(shell: Shell, down: boolean, pressed: boolean) {
    const run = shell.run;
    if (!pressed && this.start === null) return;
    if (!run || !bladeAvailable(run)) return this.clear();
    if (pressed) this.start = run.t;
    if (this.start === null) return;
    const long = run.t - this.start >= holdSeconds;
    if (long || !down) {
      this.start = null;
      shell.action(long ? 'z' : 'b');
    }
  }

  clear() {
    this.start = null;
  }
}

/** Whether Use is held for its effect here, and not pressed: over somebody down, at whatever a mission has to work,
 *  and to get in or out of a vehicle. */
const held = (run: FieldRun) => holdToRevive(run.rescue?.phase) || !!missionOf(run) || !!run.hatch;

function interaction(shell: Shell, source: Source, aiming = false) {
  const { run } = shell;
  // Keep an interrupted revive distinct from a deliberate lift. A tap that starts a
  // carry must not also activate a crate, vehicle or action held under the patient.
  if (
    run?.squad?.aid &&
    !shell.wrist.active &&
    !shell.quick.active &&
    !shell.route &&
    shell.playable() &&
    !mountOf(run)
  ) {
    const aid = run.squad.aid;
    if (aid.does === 'lower') return shell.act('setDown');
    if (!aid.held && (aid.does === 'carry' || (aiming && aid.does === 'revive'))) return shell.act('carry');
    shell.interaction.press(source);
    return;
  }
  // A crate or a weapon in reach is the next press, even beside a vehicle to get into.
  const taking =
    run && !mountOf(run) && ((!missionOf(run) && run.support?.crate?.near) || run.landed?.some(({ near }) => near));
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
        key(shell, physicalKey(event.key, event.code), event.down, event.repeat, event.code);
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
        // A mouse-to-touch switch already cleared the mouse before starting the finger gesture.
        if (!event.held && !(shell.touchMode && shell.touches.size)) shell.resetInput();
        break;
      case 'blur':
        shell.resetInput();
        break;
    }
  }
}

/** Resolve the key before *either* held or one-shot actions see it. The same
 * command stays down through a change of seat, a renamed key or a rebind. */
function commandFor(shell: Shell, raw: string) {
  const run = shell.run;
  if (!run || shell.route) return raw;
  if (raw === 'tab') return pauseContext(run, run.profile) === 'deployment' ? fieldAction(shell.prefs, raw) : raw;
  const field = shell.fieldKeyboard;
  if (!field) return raw;

  const action = fieldAction(field, raw);
  const digit = /^\d$/.test(raw);
  if (!digit && action !== '1' && action !== '2') return action;
  // A number used to aim a beacon is still that slot on release. It must
  // never start a remapped hold, even when the selected slot is empty.
  const selecting = !shell.wrist.active && (shell.quick.active || shell.orders.active || successors(run.squad).length);
  const modifier = shell.pressed.has('q') || shell.pressed.has('t');
  // A primary/secondary weapon moved to a letter must not select an order.
  if (selecting || modifier) return digit && selecting ? raw : undefined;
  return action;
}

function key(shell: Shell, raw: string, down: boolean, repeat: boolean, code: string): void {
  const source = code || raw;
  const went = shell.keyOf.get(source);
  const k = went !== undefined && (repeat || !down) ? went : commandFor(shell, raw);
  // Of the keys the game let go of while they stay down, a walk alone goes on by its repeats.
  if (k === undefined || (repeat && went === undefined && !walks(k))) return;
  if (!down) {
    shell.keyOf.delete(source);
    // macOS sends no keyup for a key let go while Cmd is down.
    if (k === 'e' || k === 'meta') shell.interaction.release('keyboard');
    if (k === 'meta') {
      shell.pressed.clear();
      shell.keyOf.clear();
      shell.quick.release('key', true);
      shell.orders.release('key');
    } else {
      shell.pressed.delete(k);
      // Only the physical numbered shortcut can release its beacon.
      if (/^\d$/.test(raw)) shell.quick.loose(raw);
      else if (/^Numpad\d$/.test(code)) shell.quick.loose(code.slice(-1));
      if (k === 'q') shell.quick.release('key');
      if (k === 't') shell.orders.release('key', shell);
    }
    return;
  }
  shell.keyOf.set(source, k);
  if (!shell.initialized || (repeat && (k === ' ' || (shell.run?.ride && !shell.pressed.has(k))))) return;
  shell.padMode = shell.touchMode = false;
  if (k === 'j' && (repeat || shell.quick.active)) return;
  if (k === 't' && repeat) shell.orders.cancelTap();
  if (!shell.wrist.active) shell.pressed.add(k);
  if (repeat) return;
  if (k === 'e') return interaction(shell, 'keyboard', shell.zoom || shell.pressed.has('k'));
  const seat = seatOf(shell, k);
  if (seat) return (void shell.pressed.delete(k), shell.act(seat));
  if (!shell.wrist.active && k === 'j' && shell.playable() && (shell.run?.gun || shell.run?.blade?.drawn))
    shell.triggerTap = true;
  shell.action(k);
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
  if (event.type === 'touch' && !shell.touchMode && shell.locked) shell.release();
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
  const mounted = mountOf(run);
  if (directly && stage.screen !== 'hub' && (!mounted || run.ride)) {
    const rescue = rescueStep(run);
    if (rescue) {
      const [openX, openY] = rescueOpener(edge);
      if (Math.abs(x - openX) < 52 && Math.abs(y - openY) < 21) return shell.wristKey('m');
    } else if (!mounted) {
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
    }
    // Only the shared strip remains in a seat. Never hit the gear, squad or orbital controls underneath.
    if (!rescue) {
      const mode = drawnTouch ? 'touch' : drawnPad ? 'pad' : 'keys';
      const strip = fieldStrip(
        run,
        run.profile,
        edge,
        mode,
        shell.orbitalsOpen || (mode === 'keys' && shell.orders.open),
        shell.prefs,
      );
      const target = stripTarget(strip, x, y);
      if (target) return shell.action(target);
    }
    if (!mounted && !rescue) {
      const field = inMission(run.step, run.profile.practice, run.profile.drill);
      const secondary = !!nextWeapon(run, run.profile.starter).secondary;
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
        field && stage.frags && (!run.utilityEmpty || !!run.utility),
      );
      if (hit) return shell.action(hit);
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
    if (run.gun || run.blade?.drawn) shell.triggerTap = true;
  }
  if (event.button === 2) shell.zoom = true;
  if (event.type === 'mouse' && !shell.locked) shell.takeLock();
  shell.cursor = [event.x, event.y];
}

/** Blend the sight multiplier over the original aim transition, leaving hip fire unchanged. */
export function lookGain({ prefs }: Pick<Shell, 'prefs'>, aim: number, slowdown: number) {
  return prefs.sens * (1 - aim * slowdown) * (1 + aim * ((prefs.adsSens ?? 1) - 1));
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
  const button = touchButtons(shell.orbitalsOpen).find((one) => {
    const [across, down] = spot(one);
    return hypot(across - x, down - y) < one[3] + 4;
  });
  const k = button ? button[4] : steers(x) && !(shell.run && drivenFor(shell.run)) ? 'move' : 'turn';
  if (k === 'pause') return shell.togglePause();
  if (k === 'carry') return shell.act('carry');
  if (k === 't') return refill(shell);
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
function touchInput(shell: Shell, i: Held, onFoot: boolean): void {
  let moving = false;
  for (const a of shell.touches.values()) {
    if (a.k === 'move') {
      moving = true;
      i.x = (a.u - a.x) / 34;
      i.z = (a.y - a.v) / 34;
      i.sprint = a.y - a.v > 51;
    } else if (a.k === 'fire' || a.k === 'aim' || a.k === 'brake') i[a.k] = true;
  }
  if (!moving) return;
  // Read all fingers before choosing the curve. A long sprint drag still points where the finger went.
  if (onFoot && !i.aim) {
    const scale = Math.max(1, hypot(i.x, i.z));
    i.x /= scale;
    i.z /= scale;
  } else {
    i.x = clamp(i.x, -1, 1);
    i.z = clamp(i.z, -1, 1);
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
  const ride = run.conquest ? run.ride : seatIn(run);
  if (!pad?.pressed[ride ? SEAT_OUT : 0]) shell.interaction.release('pad');
  for (const button of shell.mapButtons) if (!ride || !pad?.pressed[button]) shell.mapButtons.delete(button);
  if (ride) seatKeys(shell, ride, input);
  // The ship's deck has its own input handoff and no field support, and neither has a turret.
  const stage = stageOf(run.step);
  const field = stage.screen !== 'hub' && !mountOf(run);
  const quick = field ? shell.quick : null;
  const onFoot = field && !ride && !shell.route && !shell.orbitalsOpen && shell.playable();
  if (pad) {
    const axis = (i: number) => stick(pad.axes[i] || 0);
    const b = (i: number) => !!pad.pressed[i],
      tap = (i: number) => b(i) && !shell.bindings[i];
    // Apply the movement curve once to stick travel, preserving both the heading and diagonal reach.
    const x = pad.axes[0] || 0;
    const z = -(pad.axes[1] || 0);
    const radial = onFoot && !input.aim && !b(6) && !b(12);
    const length = hypot(x, z);
    const gain = length > 0 ? stick(Math.min(1, length)) / length : 0;
    const across = radial ? x * gain : axis(0);
    const forward = radial ? z * gain : -axis(1);
    if (!b(13)) shell.orders.waitForRelease = false;
    if (shell.waitForTrigger && !stage.cutIn && !b(7)) shell.waitForTrigger = false;
    if (pad.pressed.some(Boolean) || across || forward || axis(2) || axis(3))
      [shell.padMode, shell.touchMode] = [true, false];
    // An open menu reads the pad on the page, the press that closes it too.
    const free = !shell.route && !shell.menuHeld;
    shell.menuHeld = !!shell.route;
    if (!free || !shell.playable() || shell.wrist.active || b(12)) shell.bladeInput.clear();
    if (free && (stage.screen === 'title' || stage.film)) {
      if (tap(0) || tap(9)) shell.action('start');
    } else if (free && shell.playable() && (shell.wrist.active || tap(8))) {
      // A zooms and B closes. Letting either pass straight through would brake a Panther or brace a Mastiff.
      if (ride) for (const i of [0, 1, 2, 4, 5, 6, 10]) if (b(i)) shell.mapButtons.add(i);
      if (b(7)) shell.waitForTrigger = true;
      if (tap(8)) shell.wristKey(shell.wrist.active ? 'escape' : 'm');
      else if (tap(0)) shell.wristKey('enter');
      else if (tap(9)) shell.togglePause();
      else if (tap(1)) shell.wristKey('escape');
      else if (tap(12)) shell.wristKey('up');
      else if (tap(13)) shell.wristKey('down');
      shell.bindings = [...pad.pressed];
      return neutral();
    } else if (free && ride && shell.playable()) {
      if (seatPad(shell, ride, pad, input)) interaction(shell, 'pad');
    } else if (free && shell.playable()) {
      if (quick && tap(12)) shell.beginOrbitals('pad');
      if (!b(12)) quick?.release('pad');
      const orderChord = b(13) && b(5);
      if (tap(13) && !shell.orders.waitForRelease) openOrders(shell, 'pad', orderChord);
      if (orderChord) shell.orders.cancelTap();
      if (!b(13)) shell.orders.release('pad', tap(9) ? undefined : shell);
      for (let i = 0; i < 4; i++) if (!b(i)) quick?.loose('pad' + i);
      const left = tap(14) && !toolOffered(run) ? seatOf(shell, 'j') : undefined;
      if (tap(14) && !quick?.active && !left) {
        shell.action('f');
        if (shell.route) {
          shell.bindings = [...pad.pressed];
          return neutral();
        }
      }
      const slow = (shell.prefs.padSens ?? 1) * (b(6) && !run.blade?.drawn ? 0.52 * (shell.prefs.adsSens ?? 1) : 1);
      input.x += across;
      input.z += forward;
      input.turn += axis(2) * slow;
      input.tilt -= axis(3) * slow;
      input.aim ||= b(6);
      input.sprint ||= b(10);
      if (quick && (quick.active || (b(12) && !shell.orders.active))) {
        if (run.blade?.drawn) input.aim = false;
        if (b(7)) shell.waitForTrigger = true;
        if (tap(6)) quick.reset();
        // The face button holds the beacon even if the bumper is released first.
        const offset = b(5) && (run.brought?.length ?? 0) > 4 ? 4 : 0;
        for (let i = 0; i < 4; i++) if (tap(i)) quick.shortcut(run, offset + i, 'pad' + i);
      } else {
        input.fire ||= b(7) && !shell.waitForTrigger;
        if (tap(7) && !shell.waitForTrigger && (run.gun || run.blade?.drawn)) shell.triggerTap = true;
        if (orderChord || shell.orders.active || successors(run.squad).length) {
          shell.bladeInput.clear();
          const offset = shell.orders.active && b(5) && !successors(run.squad).length ? 4 : 0;
          for (let i = 0; i < 4; i++) if (tap(i)) pick(shell, i + offset);
        } else {
          shell.bladeInput.pad(shell, b(1), tap(1));
          if (tap(0) && stage.screen !== 'hub') interaction(shell, 'pad', b(6));
          if (tap(2)) shell.action('r');
          if (tap(3) && stage.screen !== 'hub') shell.action('x');
        }
        const right = tap(15) && seatOf(shell, 'k');
        if (left) shell.act(left);
        if (right) shell.act(right);
        if (tap(5) && !orderChord && !shell.orders.active && !successors(run.squad).length) shell.action('g');
        if (tap(15) && !right) shell.action(shell.profile?.drill ? 'h' : 'v');
      }
      if (tap(4)) shell.action(' ');
      if (tap(11) && !commandDeck(run)) shell.action('c');
      if (tap(9)) shell.togglePause();
    }
    shell.bindings = [...pad.pressed];
  } else {
    if (shell.bindings.length) shell.bladeInput.clear();
    if (shell.bindings[13]) shell.orders.waitForRelease = true;
    // An aiming finger can stay on a face button after the modifier is released.
    if (quick?.pendingCast && shell.bindings.length) for (let i = 0; i < 4; i++) quick.lose('pad' + i);
    quick?.release('pad', true);
    shell.orders.release('pad');
    shell.bindings = [];
  }
  if (shell.wrist.active) return neutral();
  if (shell.touchMode) touchInput(shell, input, onFoot);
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
