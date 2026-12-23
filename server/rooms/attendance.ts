// What a shared place tells the accounts of who is in it, as each player comes and goes, and once a minute: a copy of
// the city so friends are sent to it and shown there, as its word lasts little longer; a vessel so only its Company
// stays aboard.

import type { Clock } from '../../shared/rooms/clock.ts';
import type { Present } from '../accounts/places.ts';

/** How often a place says who is in it, milliseconds. */
const AGAIN_MS = 60_000;

export interface Attending {
  readonly clock: Clock;
  /** Who is in the place now. */
  readonly there: () => Present[];
  /** Tells the accounts who is there, and who of them landed since they were last told; answers whom to let go. */
  readonly tell: (people: Present[], landed: string[]) => Promise<string[]>;
  readonly letGo: (accounts: string[]) => void;
}

/** What to call as a player comes, by their account, or goes (null). One telling is under way at a time, the next
 *  saying all that changed meanwhile, so none overtakes a newer. */
export function attendance({ clock, there, tell, letGo }: Attending): (came: string | null) => void {
  let landed: string[] = [];
  let [telling, again] = [false, false];
  let stop: (() => void) | null = null;
  const say = async (): Promise<void> => {
    again = true;
    if (telling) return;
    telling = true;
    while (again) {
      again = false;
      const [people, came] = [there(), landed];
      landed = [];
      try {
        const gone = await tell(people, came);
        if (gone.length > 0) letGo(gone);
      } catch (error) {
        // Said again within the minute: until then friends are sent to where they were.
        landed = [...came, ...landed];
        console.error('A place could not say who is in it:', error);
      }
    }
    telling = false;
    if (there().length === 0) {
      stop?.();
      stop = null;
    } else stop ??= clock.every(AGAIN_MS, () => void say());
  };
  return (came) => {
    if (came !== null) landed.push(came);
    void say();
  };
}
