/** The part of Cloudflare D1 the accounts use, so their rules run on the Worker's database and on SQLite in tests. */

/** What a statement's `?1`, `?2` and so on may be bound to. */
export type Value = string | number | null;

export interface Statement {
  bind(...values: Value[]): Statement;
  /** The first row, or null when there is none. */
  first<Row>(): Promise<Row | null>;
  all<Row>(): Promise<{ readonly results: Row[] }>;
  run(): Promise<{ readonly meta: { readonly changes: number } }>;
}

export interface Db {
  prepare(sql: string): Statement;
  /** Runs the statements in order as one transaction, in one trip: every write lands, or none does. */
  batch<Row = unknown>(
    statements: Statement[],
  ): Promise<readonly { readonly results: Row[]; readonly meta: { readonly changes: number } }[]>;
}

/** During a handoff the Court takes priority, even when its roster has an invalidated or unknown slot.
 * The same rule guards opening a counter and committing after the crew has changed. */
export function counterSeat(relay: boolean, time: '?3' | '?7') {
  const city = `(SELECT coalesce(slot,-1) FROM places WHERE account_id = ?1 AND until > ${time})`;
  const orbit = `(SELECT slot FROM orbits WHERE account_id = ?1 AND until > ${time})`;
  return relay ? `coalesce(${city}, ${orbit})` : city;
}

/** Commit only against the save and side record read together. Deleting a commander cascades to these
 *  rows, so even a new row must check for a replacement save. Recheck city attendance at checkout. */
export async function keepBeside(
  database: Db,
  table: 'crews' | 'earnings',
  account: string,
  game: string,
  body: string,
  before: string | null,
  file: string,
  counter: { slot: number; now: number; relay?: boolean } | undefined,
  companion: string | null,
  together?: Statement,
  mission?: Statement,
): Promise<boolean> {
  // The other record was read together with this one. A sale must see a concurrent award, and an
  // award must recheck spendable balances if the market changed them before it could commit.
  const other = table === 'crews' ? 'earnings' : 'crews';
  const write = database
    .prepare(
      `INSERT INTO ${table} (account_id, game, body) SELECT account_id, game, ?3 FROM saves
       WHERE account_id = ?1 AND game = ?2 AND body = ?5
         AND (SELECT body FROM ${table} WHERE account_id = ?1 AND game = ?2) IS ?4
         AND (SELECT body FROM ${other} WHERE account_id = ?1 AND game = ?2) IS ?8
         AND (?6 IS NULL OR ?6 = ${counterSeat(!!counter?.relay, '?7')})
       ON CONFLICT (account_id, game) DO UPDATE SET body = excluded.body`,
    )
    .bind(account, game, body, before, file, counter?.slot ?? null, counter?.now ?? null, companion);
  const own = together ? [write, together] : [write];
  const alone = async () => (together ? (await database.batch(own))[0]! : await write.run());
  if (!mission) return (await alone()).meta.changes > 0;
  try {
    return (await database.batch([...own, mission]))[0]!.meta.changes > 0;
  } catch (error) {
    // The Union's record never holds up the pay, which is kept without it. The record is then tried once by itself, as
    // an outage may have passed. Had the first batch gone in after all, nothing is written twice: `before` is stale.
    console.error("A mission's Union record could not go in with its pay:", error);
    const kept = (await alone()).meta.changes > 0;
    if (kept) await mission.run().catch((again: unknown) => console.error('The Union record is let go:', again));
    return kept;
  }
}
