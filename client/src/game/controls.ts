// The controls from what the player does on the game page, by placeholder bindings: not game design, until
// the owner sets how the game is played. The page is seen from above, north up, so a push up walks north and one to
// the right east, the look held north. Keys are read by where they sit on the keyboard (`code`), not by what they
// type, so the same four keys move the body whatever the player's layout.

import type { InputEvent, Pad } from '../platform/input.ts';
import { type Held, IDLE } from '../rules/combat.ts';

/** Placeholder bindings, not game design: each key's push on the two axes, x to the right and y up; the standard
 *  pad's left stick (its axes 0 and 1, y down); and the dead zone a worn stick needs before its rest reads as none. */
export const PLACEHOLDER_BINDINGS = {
  keys: {
    KeyW: [0, 1],
    ArrowUp: [0, 1],
    KeyS: [0, -1],
    ArrowDown: [0, -1],
    KeyA: [-1, 0],
    ArrowLeft: [-1, 0],
    KeyD: [1, 0],
    ArrowRight: [1, 0],
  } as Readonly<Record<string, readonly [number, number]>>,
  stick: { x: 0, y: 1 },
  deadZone: 0.15,
} as const;

const held = (axis: number): number => Math.max(-1, Math.min(1, axis));

/** The keys held down, as the page's input says, and the controls they and the pad make. */
export class HeldControls {
  private readonly down = new Set<string>();

  /** What the player did since the last frame. A page that lost the keyboard holds nothing; nor does one whose Meta
   *  came up, as macOS sends no keyup for a key let go while Meta (Cmd) is down. */
  heard(events: readonly InputEvent[]): void {
    for (const event of events) {
      if (event.kind === 'blur' || (event.kind === 'key' && event.key === 'Meta' && !event.down)) this.down.clear();
      else if (event.kind === 'key' && event.down) this.down.add(event.code);
      else if (event.kind === 'key') this.down.delete(event.code);
    }
  }

  /** The controls held now, with `pad` as last read: the keys' pushes and the stick's added, each axis held to its
   *  range, up forward and right sideways, looking north; nothing run, crouched or jumped, nor done with the arms. */
  now(pad: Pad | null): Held {
    const { keys, stick, deadZone } = PLACEHOLDER_BINDINGS;
    let [x, y] = [0, 0];
    for (const code of this.down) {
      const [right, up] = keys[code] ?? [0, 0];
      [x, y] = [x + right, y + up];
    }
    const [across, down] = pad?.standard ? [pad.axes[stick.x] ?? 0, pad.axes[stick.y] ?? 0] : [0, 0];
    if (Math.hypot(across, down) > deadZone) [x, y] = [x + across, y - down];
    return { forward: held(y), sideways: held(x), yaw: 0, run: false, crouch: false, jump: false, arms: IDLE };
  }
}
