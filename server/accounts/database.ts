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
  /** Runs the statements in order as one transaction: every write lands, or none does. */
  batch(statements: Statement[]): Promise<readonly { readonly meta: { readonly changes: number } }[]>;
}
