// The keys and buttons a page's player holds and presses, read by a page's bindings of its actions to their names:
// a key by where it sits on the keyboard (`code`), a mouse button as `button0`, `button1` and so on. One reader for
// every page, so each keeps the same rules: a page that lost the keyboard holds nothing; nor does one whose Meta came
// up, as macOS sends no keyup for a key let go while Meta (Cmd) is down; and a click on the canvas while the pointer
// is free locks it, and does nothing else.
import type { InputEvent } from '../platform/input.ts';

const nameOf = (event: InputEvent): string | null =>
  event.kind === 'key' ? event.code : event.kind === 'button' ? `button${event.button}` : null;

export class KeysHeld<Action extends string> {
  locked = false;
  private readonly bindings: Readonly<Record<Action, readonly string[]>>;
  private readonly actionsOf = new Map<string, Action[]>();
  private readonly down = new Set<string>();
  private pressed = new Set<Action>();

  constructor(bindings: Readonly<Record<Action, readonly string[]>>) {
    this.bindings = bindings;
    for (const [action, names] of Object.entries(bindings) as [Action, readonly string[]][])
      for (const name of names) this.actionsOf.set(name, [...(this.actionsOf.get(name) ?? []), action]);
  }

  /** What the player did since the last frame: `other` hears each event that is not a key or a button. Answers
   *  whether the pointer should be locked: a click on the canvas while it is free. */
  heard(events: readonly InputEvent[], other: (event: InputEvent) => void = () => undefined): boolean {
    this.pressed = new Set();
    let lock = false;
    for (const event of events) {
      if (event.kind === 'blur' || (event.kind === 'key' && event.key === 'Meta' && !event.down)) this.down.clear();
      else if (event.kind === 'lock') this.locked = event.held;
      const name = nameOf(event);
      if (!name || (event.kind !== 'key' && event.kind !== 'button')) {
        other(event);
        continue;
      }
      if (!event.down) this.down.delete(name);
      else if (event.kind === 'button' && !this.locked) lock = true;
      else if (event.kind === 'button' || !event.repeat) {
        this.down.add(name);
        for (const action of this.actionsOf.get(name) ?? []) this.pressed.add(action);
      }
    }
    return lock;
  }

  /** Whether one of `action`'s keys or buttons is held. */
  isHeld(action: Action): boolean {
    return this.bindings[action].some((name) => this.down.has(name));
  }

  /** Whether `action` was pressed since the last frame. */
  wasPressed(action: Action): boolean {
    return this.pressed.has(action);
  }
}
