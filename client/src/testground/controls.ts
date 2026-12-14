// The testground's controls from what the player did: the keys and buttons held and pressed, by the testground's
// bindings (`KeysHeld`), the look turned by the mouse while the pointer is locked and by the turning keys, and the
// wheel's notches. What it asks of the arms is played a tick at a time: a press, or a weapon asked for, is kept until
// the next tick takes it, so a frame that plays no tick loses none, and one that plays two sends it once.
import { KeysHeld } from '../game/keysHeld.ts';
import { type Action, BINDINGS } from '../platform/testground.ts';
import type { InputEvent } from '../platform/input.ts';
import { PITCH_LIMIT } from '../../../generated/messages/ts/combatLayout.ts';
import type { ArmsAsk, Held, Weapon } from '../rules/combat.ts';

/** How far the mouse turns the view, radians a pixel, and the turning keys, radians a second (No Shores' numbers). The
 *  highest and lowest the view looks is combat's, which holds the look the room keeps to it. */
const MOUSE_TURN = 0.0025;
const KEY_TURN = 2;
/** A wheel notch, in the CSS pixels a wheel turns by. */
const NOTCH_PIXELS = 100;

export class Controls {
  /** The look: its bearing (radians clockwise from north) and how far down it tilts (negative up). */
  yaw: number;
  pitch = 0;
  private readonly keys = new KeysHeld<Action>(BINDINGS);
  private notches = 0;
  private wheel = 0;
  /** The arms' asks and presses no tick has taken yet. */
  private asks: ArmsAsk[] = [];
  private presses = { swing: false, fire: false, reload: false };

  constructor(yaw: number) {
    this.yaw = yaw;
  }

  get locked(): boolean {
    return this.keys.locked;
  }

  /** What the player did since the last frame, `seconds` ago. Answers whether the pointer should be locked: a click
   *  on the canvas while it is free. */
  heard(events: readonly InputEvent[], seconds: number): boolean {
    const lock = this.keys.heard(events, (event) => {
      if (event.kind === 'move' && this.locked) this.turned(event.dx * MOUSE_TURN, event.dy * MOUSE_TURN);
      else if (event.kind === 'wheel') this.wheel += event.dy;
    });
    for (const ask of ['blade', 'rifle', 'ready'] as const) if (this.wasPressed(ask)) this.asks.push(ask);
    for (const press of ['swing', 'fire', 'reload'] as const) this.presses[press] ||= this.wasPressed(press);
    const turn = (Number(this.isHeld('turnRight')) - Number(this.isHeld('turnLeft'))) * KEY_TURN * seconds;
    const tilt = (Number(this.isHeld('lookDown')) - Number(this.isHeld('lookUp'))) * KEY_TURN * seconds;
    this.turned(turn, tilt);
    this.notches = Math.trunc(this.wheel / NOTCH_PIXELS);
    this.wheel -= this.notches * NOTCH_PIXELS;
    return lock;
  }

  /** Whether one of `action`'s keys or buttons is held. */
  isHeld(action: Action): boolean {
    return this.keys.isHeld(action);
  }

  /** Whether `action` was pressed since the last frame. */
  wasPressed(action: Action): boolean {
    return this.keys.wasPressed(action);
  }

  /** The wheel's whole notches since the last frame: positive turned toward the player. */
  get wheelNotches(): number {
    return this.notches;
  }

  /** The panel asks for `weapon` in hand, or none. */
  want(weapon: Weapon): void {
    this.asks.push(`want_${weapon}`);
  }

  /** What is held for a tick: the moving keys about the look, the run, the crouch and the jump; and of the arms, the
   *  oldest ask and every press no tick has taken, which this tick takes, the swing, the fire and the aim held. */
  held(): Held {
    const axis = (plus: Action, minus: Action) => Number(this.isHeld(plus)) - Number(this.isHeld(minus));
    const { swing, fire, reload } = this.presses;
    this.presses = { swing: false, fire: false, reload: false };
    return {
      forward: axis('forward', 'back'),
      sideways: axis('right', 'left'),
      yaw: this.yaw,
      run: this.isHeld('run'),
      crouch: this.isHeld('crouch'),
      jump: this.isHeld('jump'),
      arms: {
        ask: this.asks.shift() ?? 'nothing',
        swing: { pressed: swing, held: this.isHeld('swing') },
        fire: { pressed: fire, held: this.isHeld('fire') },
        aim: this.isHeld('aim'),
        reload,
        pitch: this.pitch,
      },
    };
  }

  private turned(turn: number, tilt: number): void {
    const round = 2 * Math.PI;
    this.yaw = (((this.yaw + turn) % round) + round) % round;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch + tilt));
  }
}
