// Where the game plays, as its page's address chooses: alone, in a room on a thread of its own, or online, in the
// rooms with the accounts that sign the player in. The player's session token goes to the accounts chosen here and
// nowhere else, so a crafted link cannot send it to another's rooms or accounts.

/** Where the deployed game's rooms and accounts are, the one place they are named: empty here, and written in by the
 *  deploy for the page it builds (`.github/workflows/deploy.yml`), so any other build whose address names none plays
 *  alone. */
export const DEPLOYED: Online = { rooms: '', accounts: '' };

/** The rooms' origin (`ws:` or `wss:`) and the accounts' (`http:` or `https:`). */
export interface Online {
  readonly rooms: string;
  readonly accounts: string;
}

/** Where the game plays: alone, or online at these origins. */
export type Place = { readonly kind: 'alone' } | ({ readonly kind: 'online' } & Online);

const ALONE: Place = { kind: 'alone' };
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** The origin `given` names, if it is on this machine's loopback address in one of `schemes`. */
function loopback(given: string | null, schemes: readonly string[]): string | null {
  if (given === null || !URL.canParse(given)) return null;
  const url = new URL(given);
  return schemes.includes(url.protocol) && LOOPBACK.has(url.hostname) ? url.origin : null;
}

/**
 * Where the page's address, by its query `search`, has the game play. `?rooms=<ws origin>&accounts=<http origin>`,
 * both on the loopback address, plays online on this machine (`npm run rooms` and `npm run accounts`); an address
 * that names neither plays on `deployed`, or alone while that is empty; any other plays alone.
 */
export function placeOf(search: string, deployed: Online = DEPLOYED): Place {
  const asked = new URLSearchParams(search);
  const [rooms, accounts] = [asked.get('rooms'), asked.get('accounts')];
  if (rooms === null && accounts === null)
    return deployed.rooms && deployed.accounts ? { kind: 'online', ...deployed } : ALONE;
  const [roomsAt, accountsAt] = [loopback(rooms, ['ws:', 'wss:']), loopback(accounts, ['http:', 'https:'])];
  if (roomsAt && accountsAt) return { kind: 'online', rooms: roomsAt, accounts: accountsAt };
  console.warn('The address names rooms and accounts that are not both on this machine, so the game plays alone.');
  return ALONE;
}

/** The development director can inspect a solo run or loopback room only, even with a deployed address configured. */
export function directorAsked(search: string, hostname: string, place: Place): boolean {
  return (
    LOOPBACK.has(hostname) &&
    new URLSearchParams(search).get('director') === '1' &&
    (place.kind === 'alone' ||
      !!(loopback(place.rooms, ['ws:', 'wss:']) && loopback(place.accounts, ['http:', 'https:'])))
  );
}
