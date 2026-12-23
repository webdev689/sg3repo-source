import { soloRoster, type SocialSnapshot } from '../platform/social.ts';
import type { CourtPresence } from './homecoming.ts';

/** Read the same instance as the rendered commanders, before distance and visibility culling. */
export function courtRoster(alias: string, presence?: CourtPresence): SocialSnapshot {
  const local = soloRoster(alias, 'space', 'Sol Court');
  if (!presence?.selfId) return local;
  const others = presence.roster().filter(({ id }) => id !== presence.selfId);
  const game = others.map(({ id, account, name, level, title, glyph }) => ({
    // The accounts know a player by their username; a guest has only their number here.
    id: account ? `@${account}` : `#${id}`,
    name,
    level,
    online: true,
    ...(!account && { guest: true }),
    ...(title && { title }),
    ...(glyph !== undefined && { glyph }),
  }));
  return { ...local, game: [...local.game, ...game] };
}
