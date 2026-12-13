/** The hourly housekeeping a Cron Trigger runs, so no player's request pays for it. */

import type { Db } from './database.ts';
import { SESSION_IDLE_MS } from './sessions.ts';

/** The most unused guests one sweep deletes: more than the guests an hour may make everywhere, so the sweep keeps
 *  ahead, while one run stays a bounded write. */
export const GUESTS_SWEPT_MOST = 1000;

/** Deletes, as one transaction: limits' counts whose window has ended (so an address in a key lives about two hours
 *  at most), tickets past their minute, named accounts' sessions lapsed, and guests unused for 30 days, each with
 *  every row that hangs off it. A guest is unused when no session of it was seen in that time. */
export async function sweep(database: Db, now: number): Promise<void> {
  const idle = now - SESSION_IDLE_MS;
  await database.batch([
    database.prepare('DELETE FROM limits WHERE ends_at <= ?1').bind(now),
    database.prepare('DELETE FROM tickets WHERE expires_at <= ?1').bind(now),
    database
      .prepare(
        `DELETE FROM sessions WHERE seen_at < ?1
         AND account_id IN (SELECT id FROM accounts WHERE username IS NOT NULL)`,
      )
      .bind(idle),
    database
      .prepare(
        `DELETE FROM accounts WHERE id IN (SELECT id FROM accounts WHERE username IS NULL AND created_at < ?1
         AND NOT EXISTS (SELECT 1 FROM sessions WHERE account_id = accounts.id AND seen_at >= ?1) LIMIT ?2)`,
      )
      .bind(idle, GUESTS_SWEPT_MOST),
  ]);
}
