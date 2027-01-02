/** The hourly housekeeping a Cron Trigger runs, so no player's request pays for it. */

import { expiredChat } from './chat.ts';
import { INVITE_MS } from './companies.ts';
import type { Db } from './database.ts';
import { SESSION_IDLE_MS } from './sessions.ts';
import { expiredReceipts } from './warReceipts.ts';

/** The most unused guests one sweep deletes: more than the guests an hour may make everywhere, so the sweep keeps
 *  ahead, while one run stays a bounded write. */
export const GUESTS_SWEPT_MOST = 1000;

/** Deletes, as one transaction: limits' counts whose window has ended (so an address in a key lives about two hours
 *  at most), tickets past their minute, Discord sign-ins never finished, places in the city or round a
 *  planet no longer said to be held, invitations that ran out, private choices of closed councils, and guests
 *  unused for 30 days, each with every row that hangs off it. A guest has neither a username nor Discord, and
 *  is unused when no session of it was seen in that time. Any other account's lapsed session is kept, so the
 *  browser that comes back is told it lapsed. That ends it, and an account keeps 20 sessions at most. Whoever goes is
 *  forgotten by the AI commanders too: a trigger leaves word of them for the minds' next turn, which sweeps it. */
export async function sweep(database: Db, now: number): Promise<void> {
  const idle = now - SESSION_IDLE_MS;
  await database.batch([
    database.prepare('DELETE FROM limits WHERE ends_at <= ?1').bind(now),
    database.prepare('DELETE FROM tickets WHERE expires_at <= ?1').bind(now),
    database.prepare('DELETE FROM discord_asks WHERE expires_at <= ?1').bind(now),
    database.prepare('DELETE FROM places WHERE until <= ?1').bind(now),
    database.prepare('DELETE FROM orbits WHERE until <= ?1').bind(now),
    database.prepare('DELETE FROM company_invites WHERE created_at < ?1').bind(now - INVITE_MS),
    ...expiredChat(database, now),
    database.prepare('DELETE FROM command_flights WHERE until <= ?1').bind(now),
    database.prepare('DELETE FROM command_duty WHERE until <= ?1').bind(now),
    database.prepare('DELETE FROM command_actions WHERE at <= ?1').bind(now - 7 * 86400000),
    database
      .prepare(
        'DELETE FROM command_sorties WHERE at <= ?1 AND deferred = 0 AND seq <= (SELECT last_seq FROM command_population WHERE id = 1)',
      )
      .bind(now - 7 * 86400000),
    database.prepare(
      'DELETE FROM command_conversations WHERE seq <= (SELECT last_talk FROM command_population WHERE id = 1)',
    ),
    database.prepare('DELETE FROM command_notebooks WHERE updated <= ?1').bind(now - 180 * 86400000),
    database.prepare('DELETE FROM command_radio WHERE sent_at <= ?1').bind(now - 900000),
    database.prepare('DELETE FROM command_reports WHERE at <= ?1').bind(now - 30 * 86400000),
    ...expiredReceipts(database, now),
    // A council closes for everyone together. Clear old choices in bounded batches, oldest first.
    database
      .prepare(
        `DELETE FROM council_ballots WHERE account_id IN
         (SELECT account_id FROM council_ballots WHERE ends_at <= ?1 ORDER BY ends_at LIMIT 1000)`,
      )
      .bind(now),
    database
      .prepare(
        `DELETE FROM accounts WHERE id IN (SELECT id FROM accounts WHERE username IS NULL AND discord_id IS NULL
         AND created_at < ?1 AND NOT EXISTS (SELECT 1 FROM sessions WHERE account_id = accounts.id AND seen_at >= ?1) LIMIT ?2)`,
      )
      .bind(idle, GUESTS_SWEPT_MOST),
  ]);
}
