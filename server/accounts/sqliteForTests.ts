import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Db, Statement, Value } from './database.ts';

/** A statement on SQLite that a batch can run at once, inside its transaction. Each method answers as D1's do: a
 *  failure rejects its promise, never throws, and a row is a plain object. */
class Prepared implements Statement {
  readonly sql: string;
  readonly #sqlite: DatabaseSync;
  readonly #trips: string[][];
  readonly #values: Value[];

  constructor(sqlite: DatabaseSync, trips: string[][], sql: string, values: Value[] = []) {
    this.sql = sql;
    this.#sqlite = sqlite;
    this.#trips = trips;
    this.#values = values;
  }

  bind(...values: Value[]): Statement {
    return new Prepared(this.#sqlite, this.#trips, this.sql, values);
  }

  first<Row>(): Promise<Row | null> {
    return this.#trip(() => {
      const row = this.#sqlite.prepare(this.sql).get(...this.#values);
      return row === undefined ? null : ({ ...row } as Row);
    });
  }

  all<Row>(): Promise<{ readonly results: Row[] }> {
    return this.#trip(() => ({
      results: this.#sqlite
        .prepare(this.sql)
        .all(...this.#values)
        .map((row) => ({ ...row }) as Row),
    }));
  }

  run(): Promise<{ readonly meta: { readonly changes: number } }> {
    return this.#trip(() => ({ meta: { changes: this.runNow() } }));
  }

  #trip<T>(work: () => T): Promise<T> {
    this.#trips.push([this.sql]);
    return later(work);
  }

  runNow(): number {
    // D1 includes trigger and foreign-key writes in meta.changes. Statement.run().changes omits both.
    const total = this.#sqlite.prepare('SELECT total_changes() AS n');
    const before = Number(total.get()?.['n']);
    this.#sqlite.prepare(this.sql).run(...this.#values);
    return Number(total.get()?.['n']) - before;
  }

  /** The rows it returns, or for one that returns none, how many it changed. */
  inBatch<Row>(): { readonly results: Row[]; readonly meta: { readonly changes: number } } {
    const statement = this.#sqlite.prepare(this.sql);
    if (statement.columns().length === 0) return { results: [], meta: { changes: this.runNow() } };
    return { results: statement.all(...this.#values).map((row) => ({ ...row }) as Row), meta: { changes: 0 } };
  }
}

/** D1 refuses a compound SELECT of more than 5 terms, where SQLite takes 500. Each row of a VALUES joined to another
 *  SELECT is a term. */
const TERMS_MOST = 5;
function refuseAsD1(sql: string): string {
  const scopes = [{ joins: 0, rows: 0, values: false }];
  for (const [token] of sql.matchAll(/'(?:[^']|'')*'|--.*|\b(?:UNION|INTERSECT|EXCEPT|VALUES)\b|[(),]/gi)) {
    const scope = scopes.at(-1)!;
    if (token === '(') scopes.push({ joins: 0, rows: 0, values: false });
    else if (token === ')') scopes.pop();
    else if (token === ',') scope.rows += Number(scope.values);
    else if (/^VALUES$/i.test(token)) scope.values = true;
    else if (/^[a-z]/i.test(token)) [scope.joins, scope.values] = [scope.joins + 1, false];
    if (scope.joins && scope.joins + scope.rows >= TERMS_MOST) throw new Error('too many terms in compound SELECT');
  }
  return sql;
}

/** What `work` returns, or its throw, as a promise. */
const later = <T>(work: () => T): Promise<T> => new Promise((resolve) => resolve(work()));

/** A fresh database in memory, its tables made by the accounts' own migrations in order. Foreign keys hold, as they
 *  do on D1. `trips` are the times it was asked, each the statements that went together. */
export function sqliteForTests(through?: string): Db & { readonly trips: string[][] } {
  const trips: string[][] = [];
  const sqlite = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  const migrations = new URL('migrations/', import.meta.url);
  for (const name of readdirSync(migrations)
    .filter((each) => each.endsWith('.sql'))
    .sort()) {
    sqlite.exec(readFileSync(new URL(name, migrations), 'utf8'));
    if (name === through) break;
  }
  const batch = <Row>(statements: Statement[]) =>
    later(() => {
      const prepared = statements.map((each) => {
        if (!(each instanceof Prepared)) throw new Error('a batch takes only statements of its own database');
        return each;
      });
      trips.push(prepared.map(({ sql }) => sql));
      sqlite.exec('BEGIN');
      try {
        const results = prepared.map((each) => each.inBatch<Row>());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    });
  return { prepare: (sql) => new Prepared(sqlite, trips, refuseAsD1(sql)), batch, trips };
}
