import type { Platform } from '../platform/platform.ts';
import { soloRoster, type SocialSnapshot } from '../platform/social.ts';
import type { CourtPresence } from './homecoming.ts';

/** Read the same instance as the rendered commanders, before distance and visibility culling. */
export function courtRoster(alias: string, presence?: CourtPresence): SocialSnapshot {
  const local = soloRoster(alias, 'space', 'Sol Court');
  if (!presence?.selfId) return local;
  const { selfId } = presence;
  const game = presence.roster().map(({ id, name, level, title, glyph }) => ({
    id,
    name,
    level,
    online: true,
    ...(title && { title }),
    ...(glyph !== undefined && { glyph }),
  }));
  const self = game.some((person) => person.id === selfId) ? [] : [{ id: selfId, name: alias, online: true }];
  return { ...local, selfId, game: [...self, ...game] };
}

/** Who is in the city, for the pause menu open over it: as it opens, then again each time they change. */
export class RosterFeed {
  private last = '';
  /** Who is there as the menu opens. */
  opens(alias: string, presence?: CourtPresence): SocialSnapshot {
    const social = courtRoster(alias, presence);
    this.last = JSON.stringify(social);
    return social;
  }
  /** Each frame the menu is open: says who is there now, if that is not who was. */
  frame(platform: Pick<Platform, 'menus'>, alias: string, presence?: CourtPresence): void {
    const before = this.last;
    const social = this.opens(alias, presence);
    if (this.last !== before) platform.menus({ kind: 'roster', social });
  }
}
