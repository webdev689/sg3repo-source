// The panel's attack feel and third person's aim place as this browser keeps them between visits, as No Shores' test
// ground keeps its own; each as made where none is kept, or where the browser keeps nothing.
import { AIM_PLACE, type AimPlace, aimPlaceOf } from '../../platform/testgroundAim.ts';
import { FEEL, type Feel, feelOf } from '../../platform/testgroundFeel.ts';

const KEPT_KEY = 'stargrim.testground.feel';
const AIM_KEY = 'stargrim.testground.aim';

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

/** The aim place kept, or No Shores' own. */
export function keptAim(): AimPlace {
  try {
    return aimPlaceOf(localStorage.getItem(AIM_KEY));
  } catch {
    return AIM_PLACE;
  }
}

/** Keeps `place` for the next visit. */
export function keepAim(place: AimPlace): void {
  try {
    localStorage.setItem(AIM_KEY, JSON.stringify(place));
  } catch {
    // A browser that keeps nothing still uses the place until the page closes.
  }
}
