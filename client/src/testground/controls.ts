// The testground's controls from what the player did: the keys and buttons held and pressed, by the testground's
// bindings, the look turned by the mouse while the pointer is locked and by the turning keys, and the wheel's notches.
// A click on the canvas while the pointer is free locks it, and does nothing else.
import type { InputEvent } from '../platform/input.ts';
import { type Action, BINDINGS } from '../platform/testground.ts';
import type { Held } from '../rules/walker.ts';

/** How far the mouse turns the view, radians a pixel, and the turning keys, radians a second (No Shores' numbers); and
 *  the highest and lowest the view looks. */
const MOUSE_TURN = 0.0025;
const KEY_TURN = 2;
const PITCH_LIMIT = 1.4;
/** A wheel notch, in the CSS pixels a wheel turns by. */
const NOTCH_PIXELS = 100;

/** Each key's or button's actions, by its name in the bindings. */
const ACTIONS_OF = new Map<string, Action[]>();
for (const [action, names] of Object.entries(BINDINGS) as [Action, readonly string[]][])
  for (const name of names) ACTIONS_OF.set(name, [...(ACTIONS_OF.get(name) ?? []), action]);

const nameOf = (event: InputEvent): string | null =>
  event.kind === 'key' ? event.code : event.kind === 'button' ? `button${event.button}` : null;

export class Controls {
  /** The look: its bearing (radians clockwise from north) and how far down it tilts (negative up). */
  yaw: number;
  pitch = 0;
  locked = false;
  private readonly down = new Set<string>();
  private pressed = new Set<Action>();
  private notches = 0;
  private wheel = 0;

  constructor(yaw: number) {
    this.yaw = yaw;
  }

  /** What the player did since the last frame, `seconds` ago. Answers whether the pointer should be locked: a click
   *  on the canvas while it is free. */
  heard(events: readonly InputEvent[], seconds: number): boolean {
    this.pressed = new Set();
    let lock = false;
    for (const event of events) {
      if (event.kind === 'blur') this.down.clear();
      else if (event.kind === 'lock') this.locked = event.held;
      else if (event.kind === 'move' && this.locked) this.turned(event.dx * MOUSE_TURN, event.dy * MOUSE_TURN);
      else if (event.kind === 'wheel') this.wheel += event.dy;
      const name = nameOf(event);
      if (!name || (event.kind !== 'key' && event.kind !== 'button')) continue;
      if (!event.down) {
        this.down.delete(name);
        continue;
      }
      if (event.kind === 'button' && !this.locked) {
        lock = true;
        continue;
      }
      if (event.kind === 'key' && event.repeat) continue;
      this.down.add(name);
      for (const action of ACTIONS_OF.get(name) ?? []) this.pressed.add(action);
    }
    const turn = (Number(this.isHeld('turnRight')) - Number(this.isHeld('turnLeft'))) * KEY_TURN * seconds;
    const tilt = (Number(this.isHeld('lookDown')) - Number(this.isHeld('lookUp'))) * KEY_TURN * seconds;
    this.turned(turn, tilt);
    this.notches = Math.trunc(this.wheel / NOTCH_PIXELS);
    this.wheel -= this.notches * NOTCH_PIXELS;
    return lock;
  }

  /** Whether one of `action`'s keys or buttons is held. */
  isHeld(action: Action): boolean {
    return BINDINGS[action].some((name) => this.down.has(name));
  }

  /** Whether `action` was pressed since the last frame. */
  wasPressed(action: Action): boolean {
    return this.pressed.has(action);
  }

  /** The wheel's whole notches since the last frame: positive turned toward the player. */
  get wheelNotches(): number {
    return this.notches;
  }

  /** What is held for the walker: the moving keys about the look, the run, the crouch and the jump. */
  held(): Held {
    const axis = (plus: Action, minus: Action) => Number(this.isHeld(plus)) - Number(this.isHeld(minus));
    return {
      forward: axis('forward', 'back'),
      sideways: axis('right', 'left'),
      yaw: this.yaw,
      run: this.isHeld('run'),
      crouch: this.isHeld('crouch'),
      jump: this.isHeld('jump'),
    };
  }

  private turned(turn: number, tilt: number): void {
    const round = 2 * Math.PI;
    this.yaw = (((this.yaw + turn) % round) + round) % round;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch + tilt));
  }
}
