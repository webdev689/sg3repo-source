// Where the app's windows may go, what they may open and what they may use. The windows carry the shell's bridge, so
// they stay on the game's own pages and the launcher's, and on the way a sign-in with Discord goes and comes back by.
// Every other address a link or a page names opens in the player's own browser, and only web addresses do.

/** The game's pages: its origin, and the path every page of the game is under. */
export interface GamePlace {
  readonly origin: string;
  readonly path: string;
}

/** The game at `address`, whose pages are those under its path. */
export function gamePlace(address: string): GamePlace {
  const url = new URL(address);
  return { origin: url.origin, path: url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/` };
}

const parsed = (address: string): URL | null => {
  try {
    return new URL(address);
  } catch {
    return null;
  }
};

/** Whether `address` is one of the game's own pages. */
export function isGamePage(address: string, game: GamePlace): boolean {
  const url = parsed(address);
  return url !== null && url.origin === game.origin && `${url.pathname}/`.startsWith(game.path);
}

/** The launcher stargrim.com serves beside the game, at its origin: its pages are those under `/launcher/`. */
export function launcherPlace(game: GamePlace): GamePlace {
  return { origin: game.origin, path: '/launcher/' };
}

/** The accounts' Worker by its name, as the deploy makes it: its owner's part of the address is in no file. */
const ACCOUNTS = /^stargrim-accounts\.[a-z0-9-]+\.workers\.dev$/;

/** `address` where it is the web's own, https on its usual port. */
const onTheWeb = (address: string): URL | null => {
  const url = parsed(address);
  return url?.protocol === 'https:' && url.port === '' ? url : null;
};

/** Whether `address` is the accounts' door a Discord sign-in comes back by. */
export function isSignInReturn(address: string): boolean {
  const url = onTheWeb(address);
  return url !== null && ACCOUNTS.test(url.hostname) && url.pathname === '/v1/discord/callback';
}

/** Whether `address` is on a Discord sign-in's way: Discord's own site, or the door it comes back by. */
const isSignIn = (address: string): boolean => onTheWeb(address)?.hostname === 'discord.com' || isSignInReturn(address);

/** Whether a window of the app may go to `address` itself: the game's pages, the launcher's, and a sign-in's way. */
export function staysInWindow(address: string, game: GamePlace): boolean {
  return isGamePage(address, game) || isGamePage(address, launcherPlace(game)) || isSignIn(address);
}

/** Whether `address` may be handed to the player's browser: a web address, never a file, a script or an app's. */
export function opensInBrowser(address: string): boolean {
  const url = parsed(address);
  const plain = url !== null && url.username === '' && url.password === '';
  return plain && (url.protocol === 'https:' || url.protocol === 'http:');
}

/** Where a navigation of a window goes: on, to the player's browser, or nowhere. Only its top page is fenced; a frame
 *  inside a page it may show goes where its page sends it. */
export function fenceOf(address: string, mainFrame: boolean, game: GamePlace): 'stay' | 'browser' | 'refuse' {
  if (!mainFrame || staysInWindow(address, game)) return 'stay';
  return opensInBrowser(address) ? 'browser' : 'refuse';
}

/** What the game's pages may use: the pointer held for looking about, the whole screen, the keys the system would
 *  take (Escape among them) while the screen is whole, and the clipboard to copy into. Nothing else is granted, and
 *  nothing to any other page. */
export const GAME_PERMISSIONS: ReadonlySet<string> = new Set([
  'pointerLock',
  'fullscreen',
  'keyboardLock',
  'clipboard-sanitized-write',
]);

/** Whether a page at `origin` (as Chromium names it, with or without a path) may use `permission`. */
export function permits(permission: string, origin: string, game: GamePlace): boolean {
  const url = parsed(origin);
  return url !== null && url.origin === game.origin && GAME_PERMISSIONS.has(permission);
}
