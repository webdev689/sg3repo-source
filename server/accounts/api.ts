/** The web API: finds a request's route in the table and holds it to what its entry declares, in order. Cloudflare's
 *  count first, before the database is reached; then who asks; then the limits; then the answer. */

import { addressKey, addressOf } from './address.ts';
import { HEADERS, refused } from './http.ts';
import { MINUTE, byName, counted, tooMany } from './limits.ts';
import { type Asked, type Deps, ROUTES } from './routes.ts';
import { LAPSED, bearerOf, sessionOf } from './sessions.ts';

const NOT_SIGNED_IN = 'You are not signed in: sign in first.';
/** What a refusal by each of Cloudflare's counts says. */
const FROM_HERE = { signIns: 'Too many sign-ins from here', tokens: 'Too many tries from here' } as const;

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
  const first = route.atCloudflare;
  if (first !== null && !(await deps[first].limit({ key: addressKey(address) })).success)
    return tooMany(MINUTE, FROM_HERE[first]);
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
    case 'token': {
      const token = bearerOf(request);
      if (!token) return refused(401, NOT_SIGNED_IN);
      return (await limited(null)) ?? route.answer(asked(null), token);
    }
    case 'live':
    case 'guest': {
      const token = bearerOf(request);
      const session = token === null ? null : await sessionOf(deps.database, token, now);
      if (session === 'lapsed') return refused(401, LAPSED);
      if (session === null) return refused(401, NOT_SIGNED_IN);
      if (route.auth === 'guest' && session.username !== null)
        return refused(409, 'This account already has a username.');
      return (await limited(session.account)) ?? route.answer(asked(session.account), session);
    }
  }
}

/** Answers one request to the web API. Whatever throws is logged and answered as JSON with the usual headers: 409
 *  when a constraint refused a write, as another ask changed the same rows between a read and a write; 500
 *  otherwise. */
export async function handle(request: Request, deps: Deps): Promise<Response> {
  try {
    return await respond(request, deps);
  } catch (error) {
    console.error('accounts:', error);
    return /constraint failed/i.test(String(error))
      ? refused(409, 'Someone else changed that at the same moment: try again.')
      : refused(500, 'Something went wrong: try again.');
  }
}
