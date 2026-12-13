import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Db, Statement, Value } from './database.ts';

/** A statement on SQLite that a batch can run at once, inside its transaction. Each method answers as D1's do: a
 *  failure rejects its promise, never throws, and a row is a plain object. */
class Prepared implements Statement {
  readonly #sqlite: DatabaseSync;
  readonly #sql: string;
  readonly #values: Value[];

  constructor(sqlite: DatabaseSync, sql: string, values: Value[] = []) {
    this.#sqlite = sqlite;
    this.#sql = sql;
    this.#values = values;
  }

  bind(...values: Value[]): Statement {
    return new Prepared(this.#sqlite, this.#sql, values);
  }

  first<Row>(): Promise<Row | null> {
    return later(() => {
      const row = this.#sqlite.prepare(this.#sql).get(...this.#values);
      return row === undefined ? null : ({ ...row } as Row);
    });
  }

  all<Row>(): Promise<{ readonly results: Row[] }> {
    return later(() => ({
      results: this.#sqlite
        .prepare(this.#sql)
        .all(...this.#values)
        .map((row) => ({ ...row }) as Row),
    }));
  }

  run(): Promise<{ readonly meta: { readonly changes: number } }> {
    return later(() => ({ meta: { changes: this.runNow() } }));
  }

  runNow(): number {
    return Number(this.#sqlite.prepare(this.#sql).run(...this.#values).changes);
  }
}

/** What `work` returns, or its throw, as a promise. */
const later = <T>(work: () => T): Promise<T> => new Promise((resolve) => resolve(work()));

/** A fresh database in memory, its tables made by the accounts' own migrations in order. Foreign keys hold, as they
 *  do on D1. */
export function sqliteForTests(): Db {
  const sqlite = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  const migrations = new URL('migrations/', import.meta.url);
  for (const name of readdirSync(migrations)
    .filter((each) => each.endsWith('.sql'))
    .sort()) {
    sqlite.exec(readFileSync(new URL(name, migrations), 'utf8'));
  }
  const batch = (statements: Statement[]) =>
    later(() => {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((each) => {
          if (!(each instanceof Prepared)) throw new Error('a batch takes only statements of its own database');
          return { meta: { changes: each.runNow() } };
        });
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    });
  return { prepare: (sql) => new Prepared(sqlite, sql), batch };
}
