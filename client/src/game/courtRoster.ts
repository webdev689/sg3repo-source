import { COURT_PLACES } from '../../../shared/rooms/roomNames.ts';
import { soloRoster, type SocialPlace, type SocialSnapshot } from '../platform/social.ts';
import type { CourtPresence } from './homecoming.ts';
import type { Shell } from './shell.ts';

/** Inventory and loot open Pause. Ship storage has its own console. On the first visit to Sol Court the
 *  underlying run stays paused even when the player has no menu open, so use the route, not the run flag. */
export const badgeBusy = (shell: Pick<Shell, 'route'>, storage = false): boolean => shell.route === 'paused' || storage;

/** Who is in the city, or aboard: read from the same instance as the rendered commanders, before distance and
 *  visibility culling. */
export function courtRoster(
  alias: string,
  presence?: Pick<CourtPresence, 'selfId' | 'roster' | 'localPilots'>,
  place: SocialPlace = 'space',
  location = 'Sol Court',
): SocialSnapshot {
  const local = soloRoster(alias, place, location);
  if (!presence?.selfId) return presence?.localPilots ? { ...local, localPilots: [] } : local;
  const others = presence.roster().filter(({ id }) => id !== presence.selfId);
  const game = others.map(({ id, account, name, tag, level, title, glyph, busy }) => ({
    // The accounts know a player by their username; a guest has only their number here.
    id: account ? `@${account}` : `#${id}`,
    name,
    ...(tag && { tag }),
    level,
    online: true,
    ...(busy && { busy }),
    ...(!account && { guest: true }),
    ...(title && { title }),
    ...(glyph !== undefined && { glyph }),
  }));
  return {
    ...local,
    ...(presence.localPilots && {
      localPilots: presence.localPilots.slice(0, Math.max(0, COURT_PLACES - 1 - others.length)),
    }),
    game: [...local.game, ...game],
  };
}
