/** The account service keeps debrief receipts separately from the short history in the shared war snapshot. */
import type { War } from '../../shared/war/war.ts';
import type { Db } from './database.ts';
import { HOUR } from './limits.ts';

/** In the same D1 transaction as the versioned write. Only a committed report in that exact slot can create
 *  an entry. If another attempt committed the same report first, its receipt is already authoritative. */
export function remember(database: Db, version: number, war: War) {
  const receipt = war.counted[0]!;
  return database
    .prepare(
      `INSERT INTO war_receipts (id, review, body)
       SELECT ?1, ?2, ?3 FROM war WHERE version = ?4 + 1 AND json_extract(body, '$.counted[0].id') = ?1
       ON CONFLICT (id) DO NOTHING`,
    )
    .bind(receipt.id, war.hour + 72, JSON.stringify(receipt), version);
}

/** A timed front lasts at most 72 hours. A long-running liberation can remain open after that. Recheck those
 *  receipts the next day. Bound both reads and writes by taking one indexed batch in the hourly transaction.
 *  A finished front can never accept a retry even after this private copy expires. */
export function expiredReceipts(database: Db, now: number) {
  return [
    database
      .prepare(
        `UPDATE war_receipts SET review = CASE
           WHEN (json_extract(body, '$.region'), json_extract(body, '$.opened')) IN (
             SELECT json_extract(value, '$.region'), json_extract(value, '$.opened')
             FROM json_each((SELECT body FROM war), '$.fronts')
           ) THEN ?1 + 24 ELSE -1 END
         WHERE rowid IN (SELECT rowid FROM war_receipts WHERE review <= ?1 ORDER BY review LIMIT 4096)`,
      )
      .bind(Math.floor(now / HOUR)),
    database.prepare('DELETE FROM war_receipts WHERE review = -1'),
  ];
}
