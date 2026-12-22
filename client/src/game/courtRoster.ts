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
