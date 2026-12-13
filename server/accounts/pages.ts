/** Which pages the servers let in: the accounts' web API and the rooms' joins hold every page to the same list. */

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Whether a page at `origin` is the game's: one of `pages`, origins apart by spaces, or with none listed, one on the
 *  loopback address, so a deploy that lists none still lets in a page served from the player's own machine. */
export function pageAllowed(origin: string, pages: string): boolean {
  const listed = pages.split(/\s+/).filter(Boolean);
  if (listed.length > 0) return listed.includes(origin);
  return URL.canParse(origin) && LOOPBACK.has(new URL(origin).hostname);
}
