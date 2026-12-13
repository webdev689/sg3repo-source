// The panel's attack feel as this browser keeps it between visits, as No Shores' test ground keeps its own; the feel
// as made where none is kept, or where the browser keeps nothing.
import { FEEL, type Feel, feelOf } from '../../platform/testgroundFeel.ts';

const KEPT_KEY = 'stargrim.testground.feel';

/** The feel kept, or the feel as made. */
export function kept(): Feel {
  try {
    return feelOf(localStorage.getItem(KEPT_KEY));
  } catch {
    return FEEL;
  }
}

/** Keeps `feel` for the next visit. */
export function keep(feel: Feel): void {
  try {
    localStorage.setItem(KEPT_KEY, JSON.stringify(feel));
  } catch {
    // A browser that keeps nothing still uses the feel until the page closes.
  }
}
