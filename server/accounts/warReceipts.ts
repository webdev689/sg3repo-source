/** The account service keeps debrief receipts separately from the short history in the shared war snapshot. */
import type { Db } from './database.ts';
import { HOUR } from './limits.ts';

/** A timed front lasts at most 72 hours. A long-running liberation can remain open after that. Recheck those
 *  receipts the next day. Bound both reads and writes by taking one indexed batch in the hourly transaction.
 *  A legacy id-only receipt could have come from any liberation open when first kept. Remember that hour
 *  on its first review, so a newer liberation never prolongs its life. */
export function expiredReceipts(database: Db, now: number) {
  return [
    database
      .prepare(
        `UPDATE war_receipts SET review = CASE
           WHEN (json_extract(body, '$.region'), json_extract(body, '$.opened')) IN (
             SELECT json_extract(value, '$.region'), json_extract(value, '$.opened')
             FROM json_each((SELECT body FROM war), '$.fronts')
           ) THEN ?1 + 24
           WHEN json_extract(body, '$.region') IS NULL AND COALESCE(json_extract(body, '$.knownBy'), review - 72) >= (
             SELECT min(json_extract(value, '$.opened')) FROM json_each((SELECT body FROM war), '$.fronts')
             WHERE json_extract(value, '$.ends') IS NULL
           ) THEN ?1 + 24 ELSE -1 END,
           body = CASE WHEN json_extract(body, '$.region') IS NULL THEN json_insert(body, '$.knownBy', review - 72)
             ELSE body END
         WHERE rowid IN (SELECT rowid FROM war_receipts WHERE review <= ?1 ORDER BY review LIMIT 4096)`,
      )
      .bind(Math.floor(now / HOUR)),
    database.prepare('DELETE FROM war_receipts WHERE review = -1'),
  ];
}
