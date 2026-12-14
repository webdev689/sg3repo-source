// The testspace's controls from what the player did: the keys and buttons held, by the testspace's bindings
// (`KeysHeld`), and the mouse as a stick while the pointer is locked. The mouse's moves push the stick and it drifts
// back to the middle as the mouse rests, so the craft turns as fast as the mouse moves and stops as it stops; up is
// nose up. The gear's key lowers or raises the gear.
import { KeysHeld } from '../game/keysHeld.ts';
import type { InputEvent } from '../platform/input.ts';
import { type Action, BINDINGS } from '../platform/testspace.ts';
import type { Held } from '../rules/flight.ts';

/** The CSS pixels of mouse moved that push the stick full over, and how fast it drifts back, a share each second:
 *  a mouse moving steadily holds the stick at its speed over 540 pixels a second, and let rest, the stick is mostly
 *  back in a quarter of a second. */
const STICK_PIXELS = 45;
const RECENTRE = 12;

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

export class Controls {
  /** The gear wanted down: a craft starts parked, its gear down. */
  gear = true;
  private stick: [number, number] = [0, 0];
  private readonly keys = new KeysHeld<Action>(BINDINGS);

  get locked(): boolean {
    return this.keys.locked;
  }

  /** What the player did since the last frame, `seconds` ago. Answers whether the pointer should be locked: a click
   *  on the canvas while it is free. */
  heard(events: readonly InputEvent[], seconds: number): boolean {
    const keep = Math.exp(-RECENTRE * Math.max(0, seconds));
    this.stick = [this.stick[0] * keep, this.stick[1] * keep];
    const lock = this.keys.heard(events, (event) => {
      if (event.kind === 'move' && this.locked)
        this.stick = [clamp(this.stick[0] + event.dx / STICK_PIXELS), clamp(this.stick[1] - event.dy / STICK_PIXELS)];
    });
    if (this.keys.wasPressed('gear')) this.gear = !this.gear;
    return lock;
  }

  /** Whether one of `action`'s keys or buttons is held. */
  isHeld(action: Action): boolean {
    return this.keys.isHeld(action);
  }

  /** What is held for the flight this frame. */
  held(): Held {
    const axis = (plus: Action, minus: Action) => Number(this.isHeld(plus)) - Number(this.isHeld(minus));
    return {
      forward: axis('forward', 'back'),
      strafe: axis('right', 'left'),
      lift: axis('up', 'down'),
      yaw: clamp(this.stick[0] + axis('yawRight', 'yawLeft')),
      pitch: clamp(this.stick[1] + axis('noseUp', 'noseDown')),
      roll: axis('rollRight', 'rollLeft'),
      boost: this.isHeld('boost'),
      gear: this.gear,
      blaster: this.isHeld('blaster'),
      missile: this.isHeld('missile'),
      phaser: this.isHeld('phaser'),
    };
  }
}
