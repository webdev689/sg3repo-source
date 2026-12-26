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

/** Keeps `body` in `table` beside the save of the commander `account` has in `game`, unless it no longer has `before`
 *  there, or the commander is gone. */
export async function keepBeside(
  database: Db,
  table: 'crews' | 'earnings',
  account: string,
  game: string,
  body: string,
  before: string | null,
): Promise<boolean> {
  const kept = await database
    .prepare(
      `INSERT INTO ${table} (account_id, game, body) SELECT account_id, game, ?3 FROM saves
       WHERE account_id = ?1 AND game = ?2
       ON CONFLICT (account_id, game) DO UPDATE SET body = excluded.body WHERE ${table}.body IS ?4`,
    )
    .bind(account, game, body, before)
    .run();
  return kept.meta.changes > 0;
}
