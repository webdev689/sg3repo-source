/**
 * Companies: up to four players who go together, one of them its leader. A player alone leads their own, which needs
 * no row. Another joins by the leader's invite. The leader can take a member out or hand the lead on; a leader who
 * leaves hands it to the longest there. A member away from the game ten minutes leaves it.
 */

import { releaseDuty } from './commandDuty.ts';
import { closeHostEdits } from './hostRelief.ts';
import type { Db, Statement } from './database.ts';
import { type Refusal, blocks } from './friends.ts';

/** The most players a Company holds, as a mission and a vessel do. */
export const COMPANY_MOST = 4;
/** How long an invite stands. */
export const INVITE_MS = 10 * 60_000;
/** How long a player not playing stays in a Company. */
export const AWAY_MS = 10 * 60_000;

const COMPANY_FULL = `A Company holds ${COMPANY_MOST}.`;
const RUN_OUT = 'That invitation has run out.';
const NOT_IN = 'Not in your Company.';
const NOT_LEADER = 'Only your Company’s leader can do that.';

/** A player's Company: its id, leader and members, longest there first; null for a player alone. */
export interface Company {
  readonly id: string;
  readonly leader: string;
  readonly members: readonly string[];
}

/** One of a Company, and when their game last asked after their friends, null for never. */
interface Member {
  readonly id: string;
  readonly leader: string;
  readonly member: string;
  readonly seen: number | null;
}

/** What reads the Company of `account`: each of its members, longest there first. */
const members = (database: Db, account: string): Statement =>
  database
    .prepare(
      `SELECT companies.id, companies.leader_id AS leader, company_members.account_id AS member, seen_at AS seen
       FROM company_members JOIN companies ON companies.id = company_members.company_id LEFT JOIN seen USING (account_id)
       WHERE companies.id = (SELECT company_id FROM company_members WHERE account_id = ?1)
       ORDER BY company_members.joined_at, company_members.account_id`,
    )
    .bind(account);

function companyFrom(rows: readonly Member[]): Company | null {
  const [first] = rows;
  return first ? { id: first.id, leader: first.leader, members: rows.map(({ member }) => member) } : null;
}

export async function companyOf(database: Db, account: string): Promise<Company | null> {
  return companyFrom((await members(database, account).all<Member>()).results);
}

/** A Company after one left it: ended once fewer than two are in it, else led by its longest member if its leader
 *  left. Each step reads what is left as it runs, so two leaving at once still end a Company of one and pass its
 *  lead; its last member's row goes with it. */
const afterLeaving = (database: Db, company: string) => [
  database
    .prepare(
      `DELETE FROM companies WHERE id = ?1 AND (SELECT COUNT(*) FROM company_members WHERE company_id = ?1) < 2
       AND NOT EXISTS (SELECT 1 FROM command_hosts h JOIN company_members m
         ON m.company_id = h.company_id AND m.account_id = h.account_id
         WHERE h.company_id = ?1 AND h.account_id = companies.leader_id)`,
    )
    .bind(company),
  database
    .prepare(
      `UPDATE companies SET leader_id = (SELECT account_id FROM company_members WHERE company_id = ?1
       ORDER BY joined_at, account_id LIMIT 1)
       WHERE id = ?1 AND leader_id NOT IN (SELECT account_id FROM company_members WHERE company_id = ?1)`,
    )
    .bind(company),
];

/** A voluntary departure also releases the player's own reservations. An offline
 * timeout or account deletion must never change a player's auto-fill setting. */
export async function leave(database: Db, account: string, requestedAt?: number): Promise<Refusal> {
  const company = await companyOf(database, account);
  if (requestedAt !== undefined && (!company || company.members.length === 1)) {
    // A private party has no human seat. A host may also hold a single-seat Company.
    // Check the flight inside the same transaction as the guarded edits.
    const [flight] = await database.batch([
      database
        .prepare('SELECT 1 FROM command_flights WHERE owner = ?1 AND until > ?2 LIMIT 1')
        .bind(account, requestedAt),
      ...closeHostEdits(database, account, requestedAt),
      ...releaseDuty(database, account, requestedAt, 'leaveSolo'),
    ]);
    return flight?.results.length ? 'Wait until your squad is back on deck.' : null;
  }
  if (!company) return null;
  await database.batch([
    ...(requestedAt === undefined ? [] : releaseDuty(database, account, requestedAt, 'leave')),
    database.prepare('DELETE FROM company_members WHERE account_id = ?1 AND company_id = ?2').bind(account, company.id),
    ...afterLeaving(database, company.id),
  ]);
  return null;
}

/** Takes `them` out of the Company `own` leads, as one statement, so a member who moved on to another meanwhile is
 *  never taken out of theirs. */
export async function remove(database: Db, own: string, them: string): Promise<Refusal> {
  const mine = await companyOf(database, own);
  if (mine?.leader !== own) return NOT_LEADER;
  const [taken] = await database.batch([
    database
      .prepare(
        `DELETE FROM company_members WHERE account_id = ?1 AND company_id = ?2
         AND EXISTS (SELECT 1 FROM companies WHERE id = ?2 AND leader_id = ?3)`,
      )
      .bind(them, mine.id, own),
    ...afterLeaving(database, mine.id),
  ]);
  // D1 also counts the departing player's chat seat.
  return taken?.meta.changes ? null : NOT_IN;
}

/** Hands the lead of the Company `own` leads to `them`, while both still are what they were as it was read. */
export async function lead(database: Db, own: string, them: string): Promise<Refusal> {
  const mine = await companyOf(database, own);
  if (mine?.leader !== own) return NOT_LEADER;
  const led = await database
    .prepare(
      `UPDATE companies SET leader_id = ?1 WHERE id = ?2 AND leader_id = ?3
       AND EXISTS (SELECT 1 FROM company_members WHERE account_id = ?1 AND company_id = ?2)`,
    )
    .bind(them, mine.id, own)
    .run();
  // The trigger may also close the outgoing leader's Court notice.
  return led.meta.changes > 0 ? null : NOT_IN;
}

/** A player's Company, having let go of those in it who have been away from the game too long; never the player asking,
 *  who is plainly here, as `here` writes in the same trip before it is read. */
export async function presentCompany(
  database: Db,
  account: string,
  now: number,
  here: Statement,
): Promise<Company | null> {
  const [, read] = await database.batch<Member>([here, members(database, account)]);
  const rows = read?.results ?? [];
  const away = rows.filter(({ member, seen }) => member !== account && (seen ?? 0) < now - AWAY_MS);
  if (away.length === 0) return companyFrom(rows);
  for (const { member } of away) await leave(database, member);
  return companyOf(database, account);
}

/** Invites `them` to the Company `own` leads, or to the one the two would start. */
export async function invite(database: Db, own: string, them: string, now: number): Promise<Refusal> {
  if (await blocks(database, own, them)) return 'Unblock them first.';
  const mine = await companyOf(database, own);
  if (mine && mine.leader !== own) return 'Only your Company’s leader can invite.';
  if (mine?.members.includes(them)) return 'Already in your Company.';
  if ((mine?.members.length ?? 1) >= COMPANY_MOST) return COMPANY_FULL;
  await database
    .prepare(
      `INSERT INTO company_invites (from_id, to_id, created_at) VALUES (?1, ?2, ?3)
       ON CONFLICT (from_id, to_id) DO UPDATE SET created_at = ?3`,
    )
    .bind(own, them, now)
    .run();
  return null;
}

/** Whether a block stands either way between `account` and any of `others`. */
async function blockedAmong(database: Db, account: string, others: readonly string[]): Promise<boolean> {
  const found = await database
    .prepare(
      `SELECT 1 AS yes FROM blocks WHERE (blocker_id = ?1 AND blocked_id IN (SELECT value FROM json_each(?2)))
       OR (blocked_id = ?1 AND blocker_id IN (SELECT value FROM json_each(?2))) LIMIT 1`,
    )
    .bind(account, JSON.stringify(others))
    .first<{ yes: number }>();
  return found !== null;
}

/** Takes `them`'s invite: `own` joins their Company. */
export async function join(database: Db, own: string, them: string, now: number): Promise<Refusal> {
  const taken = await database
    .prepare('DELETE FROM company_invites WHERE from_id = ?1 AND to_id = ?2 RETURNING created_at')
    .bind(them, own)
    .first<{ created_at: number }>();
  if (!taken || taken.created_at < now - INVITE_MS) return RUN_OUT;
  const theirs = await companyOf(database, them);
  // Only its leader lets anyone in: one sent before the lead was handed on has run out.
  if (theirs && theirs.leader !== them) return RUN_OUT;
  // Said as one closed to them, so it tells no one they are blocked.
  if (await blockedAmong(database, own, theirs?.members ?? [them])) return 'That Company is closed to you.';
  return (await enter(database, own, them, now)) ? null : COMPANY_FULL;
}

/** Turns down `them`'s invite. */
export async function decline(database: Db, own: string, them: string): Promise<Refusal> {
  await database.prepare('DELETE FROM company_invites WHERE from_id = ?1 AND to_id = ?2').bind(them, own).run();
  return null;
}

/** Puts `joining` in the Company `host` is in, made for the host if they lead none; false if it is full. Joining ends
 *  the invites the player had sent, which were for a Company they no longer lead. */
async function enter(database: Db, joining: string, host: string, now: number): Promise<boolean> {
  const own = await companyOf(database, joining);
  if (own?.members.includes(host)) return true;
  if (!(await companyOf(database, host))) {
    const id = crypto.randomUUID();
    await database
      .prepare('INSERT INTO companies (id, leader_id, created_at) VALUES (?1, ?2, ?3)')
      .bind(id, host, now)
      .run();
    const made = await database
      .prepare('INSERT OR IGNORE INTO company_members (account_id, company_id, joined_at) VALUES (?1, ?2, ?3)')
      .bind(host, id, now)
      .run();
    // Another joining at once made the host's first: theirs stands.
    if (made.meta.changes === 0) await database.prepare('DELETE FROM companies WHERE id = ?1').bind(id).run();
  }
  const company = await companyOf(database, host);
  if (!company) return false;
  // Counted as it is joined, so two joining at once cannot make it more than full; the player's row moves in the same
  // statement, so one refused there is still in their own Company.
  const joined = await database
    .prepare(
      `INSERT INTO company_members (account_id, company_id, joined_at) SELECT ?1, ?2, ?3
       WHERE (SELECT COUNT(*) FROM company_members WHERE company_id = ?2) < ${COMPANY_MOST}
       AND EXISTS (SELECT 1 FROM companies JOIN company_members ON company_id = companies.id
         WHERE companies.id = ?2 AND leader_id = ?4 AND account_id = ?4)
       AND NOT EXISTS (SELECT 1 FROM company_members JOIN blocks
         ON (blocker_id = account_id AND blocked_id = ?1) OR (blocked_id = account_id AND blocker_id = ?1)
         WHERE company_id = ?2)
       ON CONFLICT (account_id) DO UPDATE SET company_id = excluded.company_id, joined_at = excluded.joined_at`,
    )
    .bind(joining, company.id, now + 1, host)
    .run();
  // A successful admission also creates or replaces a chat seat in the same statement.
  if (joined.meta.changes === 0) return false;
  await database.batch([
    ...(own ? afterLeaving(database, own.id) : []),
    database
      .prepare(
        `DELETE FROM departures WHERE host=?1 AND
       (SELECT count(*) FROM company_members WHERE company_id=?2)>=${COMPANY_MOST}`,
      )
      .bind(host, company.id),
    database.prepare('DELETE FROM company_invites WHERE from_id = ?1').bind(joining),
  ]);
  return true;
}
