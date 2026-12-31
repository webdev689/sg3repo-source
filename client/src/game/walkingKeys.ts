// The keys a player walks, turns and sprints with, followed whoever has the keyboard. A screen over a walk lets go of
// every key as it opens, and the walk has these back as it closes, where they are down still. No other key comes back,
// so the press that closes a screen stays the screen's.
import { fieldAction, physicalKey, type FieldControls } from '../platform/keyBindings.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Shell } from './shell.ts';

const WALKING = 'w a s d arrowup arrowdown arrowleft arrowright shift'.split(' ');
/** Whether `key`, its name in small letters, is one of them. */
export const walks = (key: string): boolean => WALKING.includes(key);

/** Who has the keys: the walk; a screen over it; or neither, so that what is down is not carried on. That is a film, or
 *  a scan to somewhere new. */
type Holder = 'walk' | 'screen' | 'none';

/** Who has them aboard and in the field, but where the player is `away`, in the city or under a scan. The shell knows
 *  of every screen but the galaxy map and the page's desks, each a `desk`. */
export function holderOf({ run, stage, route, wrist }: Shell, away: boolean, desk: boolean): Holder {
  if (away || !stage?.play || run?.dead) return 'none';
  return desk || route || wrist.active ? 'screen' : 'walk';
}

/** What a walk goes by: the name of each key held, and each one's by where it sits on the keyboard. */
interface Walk {
  readonly fieldKeyboard?: FieldControls | undefined;
  readonly pressed: Set<string>;
  readonly keyOf: Map<string, string>;
}

export class WalkingKeys {
  /** Those down, by where each sits: AltGr or Option renames a key's later events. */
  private readonly down = new Map<string, { raw: string; action: string }>();
  private had: Holder = 'none';
  private readonly walk: Walk;

  constructor(walk: Walk) {
    this.walk = walk;
  }

  /** Each frame, with all of its events and who has them. */
  frame(events: readonly InputEvent[], has: Holder): void {
    for (const event of events) this.follow(event);
    if (has === 'none') this.down.clear();
    if (has === 'walk' && this.had === 'screen')
      for (const [code, { raw, action }] of this.down) {
        // A key changed in Settings must be pressed again before it can move the player.
        if (this.resolve(raw) !== action) continue;
        this.walk.pressed.add(action);
        this.walk.keyOf.set(code, action);
      }
    this.had = has;
  }

  private resolve(raw: string) {
    const field = this.walk.fieldKeyboard;
    return field ? fieldAction(field, raw) : raw;
  }

  private follow(event: InputEvent): void {
    if (event.kind === 'blur') this.down.clear();
    if (event.kind !== 'key') return;
    const raw = physicalKey(event.key, event.code),
      code = event.code || raw;
    if (event.down) {
      if (event.repeat) return;
      const action = this.resolve(raw);
      const resolved = this.walk.keyOf.get(code);
      if (action && walks(action) && (!resolved || resolved === action)) this.down.set(code, { raw, action });
      else this.down.delete(code);
      return;
    }
    // macOS sends no keyup for a key let go while Cmd is down.
    if (raw === 'meta') this.down.clear();
    else this.down.delete(code);
  }
}
