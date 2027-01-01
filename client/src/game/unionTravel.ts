import { planetName } from '../../../shared/union/catalog.ts';
import type { UnionView } from '../../../shared/union/types.ts';
import { unionLink } from '../net/unionLink.ts';
import type { Paused } from '../platform/messages.ts';
import type { CourtPresence } from './homecoming.ts';
import type { Shell } from './shell.ts';
import { courtRoster } from './courtRoster.ts';
import { commandDeck } from './vesselAccess.ts';
import { landingAnnouncement } from './courtDirectory.ts';
import type { HomeFrame } from './homeInput.ts';

export function aboard(view?: UnionView) {
  if (!view?.me.aboard) return;
  const house = view.visiting ?? view.union;
  return house?.tag === view.me.aboard && house.ship ? house : undefined;
}
export const onFrigate = () => aboard(unionLink.current());
export function shouldBoard(shell: Shell) {
  return !unionLink.active && !!onFrigate() && !!commandDeck(shell.run);
}

/** The pause menu opened in the city's route, naming the frigate when that is the deck underfoot. */
export function berthed(menu: Paused): Paused {
  const house = menu.context === 'city' ? onFrigate() : undefined;
  return house ? { ...menu, frigate: { name: house.name, planet: planetName(house.ship!.planet) } } : menu;
}

export function embarkText(shell: Shell, deck: boolean) {
  if (deck) return onFrigate() ? 'Transmitting to the Union frigate.' : 'Transmitting to Sol Court.';
  return shell.touchMode
    ? 'Tap Skip to land on Raum.'
    : shell.padMode
      ? 'Press A to land on Raum.'
      : 'Press Enter to skip the flight to Raum.';
}

export function arrivalText(frame: HomeFrame) {
  const ship = onFrigate();
  if (!ship) return landingAnnouncement(frame);
  const key = frame.touch ? 'Tap Union' : frame.padMode ? 'Press View' : 'Press Tab';
  return ship.name + '. The Unionmaster is to port. The galaxy map is to starboard. ' + key + ' for the Union hall.';
}

export function visitRoster(alias: string, presence?: CourtPresence) {
  const ship = onFrigate();
  // Aboard the public roster is the Union's. Never turn its opaque handles
  // into account identities or admit deck guests to the city's social space.
  return ship
    ? courtRoster(alias, undefined, 'space', ship.name + ' [' + ship.tag + ']')
    : courtRoster(alias, presence);
}
