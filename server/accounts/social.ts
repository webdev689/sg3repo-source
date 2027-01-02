/**
 * What a player's game knows of the players they are tied to, read whole every half minute and after every ask: their
 * friends, those who asked them, their Company, the invitations to one and whom they block. Each needs a username, as a
 * player is found by theirs; a guest is told none of it. Its read says the player is playing.
 */

import { games, playingGame } from './unionTags.ts';
import { forPage } from './commandRoster.ts';
import { watch, watchAction } from './commandWatch.ts';
import { COURT_PLACES } from '../../shared/rooms/roomNames.ts';
import { INVITE_MS, decline, invite, join, lead, leave, presentCompany, remove } from './companies.ts';
import { departures, interest, post, retract, service } from './departures.ts';
import type { Db } from './database.ts';
import { FRIENDS_MOST, NO_ONE, type Refusal, accountNamed, befriend, block, unblock, unfriend } from './friends.ts';
import { bodyOf, json, refused } from './http.ts';
import type { Asked } from './routes.ts';
import type { Session } from './sessions.ts';

/** How long a player counts as playing after their game last asked: three of its asks. */
export const PLAYING_MS = 100_000;
/** How old a player's last ask grows before it is written again: every other one of the game's, as each is a row. */
const SEEN_AGAIN_MS = 45_000;

/** A player's row as the read finds them: `city` is 1 in a city with a place left, 0 in a full one, null in none. One
 *  who asked, or was asked, says too whether it is `accepted` and whether the player reading made it. */
interface Row {
  readonly id: string;
  readonly name: string;
  readonly tag?: string | null;
  readonly online: number;
  readonly city: number | null;
  readonly accepted?: number;
  readonly mine?: number;
}

/** The columns and joins that show a player; `?2` is now and `?3` is when one last seen still plays. */
const PERSON = `SELECT accounts.id, accounts.username AS name, coalesce(seen_at > ?3, 0) OR here.copy IS NOT NULL AS online,
  (SELECT tag FROM union_handles WHERE account_id=accounts.id AND game=${playingGame('accounts.id', '?4')}) AS tag,
  CASE WHEN here.copy IS NOT NULL THEN
    (SELECT count(*) < ${COURT_PLACES} FROM places AS there WHERE there.copy = here.copy AND there.until > ?2) END AS city
  FROM accounts LEFT JOIN seen ON seen.account_id = accounts.id
  LEFT JOIN places AS here ON here.account_id = accounts.id AND here.until > ?2`;

const shown = ({ name, online, city, tag }: Row) => ({
  ...(online === 1 && tag && { tag }),
  name,
  online: online === 1,
  city: city === null || online !== 1 ? null : city === 1 ? 'open' : 'full',
});

/** All of it for account `own`, whose username is `username`. */
async function socialOf(database: Db, own: string, username: string, now: number) {
  const here = database
    .prepare(
      'INSERT INTO seen (account_id, seen_at) VALUES (?1, ?2) ON CONFLICT DO UPDATE SET seen_at = ?2 WHERE seen_at <= ?3',
    )
    .bind(own, now, now - SEEN_AGAIN_MS);
  const company = await presentCompany(database, own, now, here);
  const read = await database.batch<Row>([
    database
      .prepare(
        `SELECT people.*, friends.accepted, friends.asker_id = ?1 AS mine FROM (${PERSON}) AS people
         JOIN friends ON people.id = CASE WHEN friends.asker_id = ?1 THEN friends.asked_id ELSE friends.asker_id END
         WHERE friends.asker_id = ?1 OR (friends.asked_id = ?1 AND friends.accepted = 1) OR friends.rowid IN (
           SELECT rowid FROM friends WHERE asked_id = ?1 AND accepted = 0
           AND asker_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?1)
           ORDER BY created_at DESC LIMIT ${FRIENDS_MOST})
         ORDER BY people.name COLLATE NOCASE`,
      )
      .bind(own, now, now - PLAYING_MS, games),
    database
      .prepare(
        `SELECT username AS name, from_id = ?1 AS mine FROM company_invites
         JOIN accounts ON accounts.id = CASE WHEN from_id = ?1 THEN to_id ELSE from_id END
         WHERE (from_id = ?1 OR to_id = ?1) AND company_invites.created_at >= ?2
         AND (from_id = ?1 OR from_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?1))
         ORDER BY company_invites.created_at DESC`,
      )
      .bind(own, now - INVITE_MS),
    database
      .prepare(`${PERSON} WHERE accounts.id != ?1 AND accounts.id IN (SELECT value FROM json_each(?5))`)
      .bind(own, now, now - PLAYING_MS, games, JSON.stringify(company?.members ?? [])),
    database
      .prepare(
        `SELECT username AS name FROM blocks JOIN accounts ON accounts.id = blocked_id WHERE blocker_id = ?1
         ORDER BY blocks.created_at`,
      )
      .bind(own),
  ]);
  const [ties = [], invites = [], members = [], blocked = []] = read.map(({ results }) => results);
  const names = (rows: readonly Row[]) => rows.map((row) => row.name);
  return {
    username,
    friends: ties.filter((row) => row.accepted).map(shown),
    // Where one whose ask waits is, is not said to either.
    asking: names(ties.filter((row) => !row.accepted && !row.mine)),
    asked: names(ties.filter((row) => !row.accepted && row.mine)),
    company: company && {
      leader: company.leader === own ? username : (members.find((row) => row.id === company.leader)?.name ?? null),
      members: members.map(shown),
    },
    invites: names(invites.filter((row) => !row.mine)),
    invited: names(invites.filter((row) => row.mine)),
    blocked: names(blocked),
  };
}

/** What a player may ask of another, by its name in the body's `ask`. */
const ASKS: Readonly<Record<string, (database: Db, own: string, them: string, now: number) => Promise<Refusal>>> = {
  interest,
  retract,
  request: befriend,
  unfriend,
  block,
  unblock,
  invite,
  accept: join,
  decline,
  remove,
  lead,
};

const NAME_FIRST = 'Name your account in Settings to add friends.';

async function reply(
  { deps, now, request }: Asked,
  { account, username }: Session,
  refresh: boolean,
): Promise<Response> {
  const body = !request.bodyUsed && request.body && (await bodyOf(request));
  const human = username === null ? null : await socialOf(deps.database, account, username, now);
  // A failed watch must not turn an accepted human action into a failed request.
  // Guests have no other data to show. Let their first failed read retry normally.
  const extra: { watch?: Awaited<ReturnType<typeof watch>> } = {};
  if (refresh || (body && body['watch'] === true)) {
    try {
      extra.watch = forPage(await watch(deps.database, account, now, username !== null));
    } catch (error) {
      if (!human) throw error;
      console.error('Could not load AI contacts', error);
    }
  }
  if (!human) return json({ username: null, ...extra });
  const ties = { ...human, ...extra };
  if (!body || body['ask'] !== 'court') return json(ties);
  const name = body['name'];
  const board = await departures(deps.database, account, now);
  const inspected =
    board && typeof name === 'string' && name.length > 0 && name.length <= 20
      ? await service(deps.database, account, name, now)
      : null;
  return json({ ...ties, board, inspected });
}

export const social = (asked: Asked, session: Session) => reply(asked, session, false);

/** Does what the player asks of the one named, or leaves their Company, and answers all of it as it is then. */
export async function socialAsk(asked: Asked, session: Session): Promise<Response> {
  const { database } = asked.deps;
  const own = session.account;
  if (session.username === null) return refused(409, NAME_FIRST);
  const body = await bodyOf(asked.request);
  const ask = body?.['ask'];
  if (ask === 'watch') {
    const why = await watchAction(database, own, body?.['name'], asked.now);
    if (why) return refused(409, why);
  } else if (ask === 'post') {
    const why = await post(database, own, body?.['name'], asked.now);
    if (why) return refused(409, why);
  } else if (ask === 'leave') {
    const why = await leave(database, own, asked.now);
    if (why) return refused(409, why);
  } else {
    const act = typeof ask === 'string' && Object.hasOwn(ASKS, ask) ? ASKS[ask] : undefined;
    if (!act) return refused(400, 'Say what to ask.');
    const them = await accountNamed(database, body?.['name']);
    if (!them) return refused(404, NO_ONE);
    if (them.id === own) return refused(400, 'That is you.');
    const why = await act(database, own, them.id, asked.now);
    if (why !== null) return refused(409, why);
  }
  return reply(asked, session, ask === 'watch' || body?.['watch'] === true);
}
