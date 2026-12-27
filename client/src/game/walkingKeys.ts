// The keys a player walks, turns and sprints with, followed whoever has the keyboard. A screen over a walk lets go of
// every key as it opens, and the walk has these back as it closes, where they are down still. No other key comes back,
// so the press that closes a screen stays the screen's.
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
  readonly pressed: Set<string>;
  readonly keyOf: Map<string, string>;
}

export class WalkingKeys {
  /** Those down, by where each sits: AltGr or Option renames a key's later events. */
  private readonly down = new Map<string, string>();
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
      for (const [code, key] of this.down) {
        this.walk.pressed.add(key);
        this.walk.keyOf.set(code, key);
      }
    this.had = has;
  }

  private follow(event: InputEvent): void {
    if (event.kind === 'blur') this.down.clear();
    if (event.kind !== 'key') return;
    const key = event.key.toLowerCase(),
      code = event.code || key;
    if (event.down) {
      if (walks(key)) this.down.set(code, key);
      return;
    }
    // macOS sends no keyup for a key let go while Cmd is down.
    if (key === 'meta') this.down.clear();
    else this.down.delete(code);
  }
}
