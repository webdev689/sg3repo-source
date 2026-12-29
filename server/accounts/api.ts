/** The web API: finds a request's route in the table and holds it to what its entry declares, in order. A page not
 *  the game's is refused first; then a token where one is needed, and Cloudflare's count, before the database is
 *  reached; then who asks; then the limits; then the answer. */

import { addressKey, addressOf, networkKey } from './address.ts';
import { HEADERS, refused } from './http.ts';
import { type Counter, MINUTE, byName, counted, tooMany } from './limits.ts';
import { pageAllowed } from './pages.ts';
import { type Asked, type Deps, ROUTES } from './routes.ts';
import { LAPSED, bearerOf, sessionOf } from './sessions.ts';
import { NAMED } from './signIn.ts';

const NOT_SIGNED_IN = 'You are not signed in: sign in first.';
const ELSEWHERE = 'Not a page of the game: play on the game’s own page.';
/** What a refusal by each of Cloudflare's counts says. */
const FROM_HERE = {
  signIns: 'Too many sign-ins from here',
  tokens: 'Too many tries from here',
  chats: 'Too many are in chat from here',
} as const;

async function respond(request: Request, deps: Deps): Promise<Response> {
  const path = new URL(request.url).pathname;
  const atPath = ROUTES.filter((each) => each.path === path);
  if (atPath.length === 0) return refused(404, 'Nothing is here: check the address.');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });
  const route = atPath.find((each) => each.method === request.method);
  if (!route) {
    const methods = atPath.map((each) => each.method).join(', ');
    return refused(405, `Use ${methods} for this address.`, { Allow: `${methods}, OPTIONS` });
  }
  const now = deps.now();
  const address = addressOf(request);
  // Before any count: a page elsewhere can have its visitors' browsers ask with no origin and no token (an image's
  // request), and that must spend no address's count. A route anyone may ask reads none.
  const token = route.auth === 'none' ? '' : bearerOf(request);
  if (token === null) return refused(401, NOT_SIGNED_IN);
  const first = route.atCloudflare;
  // By network after the address allows it, so one address past its count spends none of its neighbours'.
  const allowed = async (counter: Counter, key: string) => (await counter.limit({ key })).success;
  const network = networkKey(address);
  const within =
    first === null ||
    (first === 'chats'
      ? await allowed(deps.chats, network)
      : (await allowed(deps[first], addressKey(address))) && (await allowed(deps.networks, network)));
  if (!within) return tooMany(MINUTE, FROM_HERE[first]);
  const limited = (account: string | null) =>
    counted(
      deps.database,
      route.limits.filter((limit) => !byName(limit)),
      { address, account, name: null },
      now,
    );
  const asked = (account: string | null): Asked => ({
    request,
    deps,
    now,
    countName: (name) => counted(deps.database, route.limits.filter(byName), { address, account, name }, now),
  });
  switch (route.auth) {
    case 'none':
      return (await limited(null)) ?? route.answer(asked(null));
    case 'token':
      return (await limited(null)) ?? route.answer(asked(null), token);
    case 'live':
    case 'guest': {
      const session = await sessionOf(deps.database, token, now);
      if (session === 'lapsed') return refused(401, LAPSED);
      if (session === null) return refused(401, NOT_SIGNED_IN);
      if (route.auth === 'guest' && session.username !== null) return refused(409, NAMED);
      return (await limited(session.account)) ?? route.answer(asked(session.account), session);
    }
  }
}

/** Answers one request to the web API. Whatever throws is logged and answered as JSON with the usual headers: 409
 *  when a constraint refused a write, as another ask changed the same rows between a read and a write; 500
 *  otherwise. */
async function answered(request: Request, deps: Deps): Promise<Response> {
  try {
    return await respond(request, deps);
  } catch (error) {
    console.error('accounts:', error);
    return /constraint failed/i.test(String(error))
      ? refused(409, 'Someone else changed that at the same moment: try again.')
      : refused(500, 'Sign-in failed on our side: try again soon.');
  }
}

/** An answer as the page at `origin` may read it, if any. It names that page alone, so none is kept for another. */
function readBy(answer: Response, origin: string | null): Response {
  answer.headers.set('Vary', 'Origin');
  if (origin !== null) answer.headers.set('Access-Control-Allow-Origin', origin);
  return answer;
}

/** Answers one request to the web API, for the game's pages alone. A page elsewhere could have its visitors' browsers
 *  spend their addresses on every count, so it is refused before anything is counted, and may not read why. A
 *  request with no origin is no page's: a script, which brings addresses of its own. */
export async function handle(request: Request, deps: Deps): Promise<Response> {
  const origin = request.headers.get('Origin');
  if (origin !== null && !pageAllowed(origin, deps.pages)) return readBy(refused(403, ELSEWHERE), null);
  return readBy(await answered(request, deps), origin);
}
