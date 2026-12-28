// What a sign-in with Discord sent the page back with, in its address's fragment, which no server is sent.
import type { DiscordCame } from '../platform/accountMessages.ts';

/** Takes it from the address `place`, so a reload or a shared link does not carry it; null for any other visit. */
export function discordCame(
  place: Pick<Location, 'hash' | 'pathname' | 'search'>,
  history: Pick<History, 'replaceState'>,
): DiscordCame | null {
  const said = new URLSearchParams(place.hash.slice(1));
  const how = said.get('discord');
  if (how === null) return null;
  history.replaceState(null, '', place.pathname + place.search);
  const code = said.get('code');
  if (how === 'done' && code) return { code };
  return how === 'cancelled' ? 'cancelled' : 'failed';
}
