// A world of accounts for the tests: the web API on a fresh database, its clock where a test sets it, and Cloudflare's
// counts standing aside unless a test stubs them.

import { handle } from './api.ts';
import type { DiscordApp } from './discord.ts';
import type { Deps } from './routes.ts';
import { sqliteForTests } from './sqliteForTests.ts';

export const API = 'https://accounts.test';
export const PASSWORD = 'long enough';

/** How a test asks: a body to send as JSON, a session token, the address it comes from, and any other headers. */
interface Asking {
  readonly body?: unknown;
  readonly token?: string;
  readonly from?: string;
  readonly headers?: Readonly<Record<string, string>>;
}

export function accounts(discord: DiscordApp | null = null) {
  const clock = { now: 1_000_000 };
  const database = sqliteForTests();
  const deps: Deps = {
    database,
    now: () => clock.now,
    signIns: { limit: () => Promise.resolve({ success: true }) },
    tokens: { limit: () => Promise.resolve({ success: true }) },
    networks: { limit: () => Promise.resolve({ success: true }) },
    chats: { limit: () => Promise.resolve({ success: true }) },
    pages: '',
    commit: '',
    discord,
  };
  const ask = async (method: string, path: string, asking: Asking = {}) => {
    const headers: Record<string, string> = { 'CF-Connecting-IP': asking.from ?? '203.0.113.9', ...asking.headers };
    if (asking.token !== undefined) headers['Authorization'] = `Bearer ${asking.token}`;
    const body = asking.body === undefined ? null : JSON.stringify(asking.body);
    const response = await handle(new Request(`${API}${path}`, { method, headers, body }), deps);
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : {}) as Record<string, unknown>, response };
  };
  /** A new guest's session token, made from the address `from`. */
  const guest = async (from?: string) =>
    (await ask('POST', '/v1/guest', from === undefined ? {} : { from })).body['token'] as string;
  /** A new account with this username, and its session token. */
  const named = async (username: string, from?: string) => {
    const token = await guest(from);
    const answer = await ask('POST', '/v1/register', { body: { username, password: PASSWORD }, token });
    if (answer.status !== 200) throw new Error(`${username} not named: ${JSON.stringify(answer.body)}`);
    return token;
  };
  const signIn = (username: string, password = PASSWORD, from?: string) =>
    ask('POST', '/v1/login', { body: { username, password }, ...(from === undefined ? {} : { from }) });
  /** How many rows a table holds. */
  const rows = async (table: string) =>
    (await deps.database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).first<{ count: number }>())?.count;
  /** The statements that went to the database while `work` ran, those that went together as one trip. */
  const tripsOf = async (work: () => Promise<unknown>) => {
    const { length } = database.trips;
    await work();
    return database.trips.slice(length);
  };
  /** How SQLite goes about the statement `sql`, a line for each step. */
  const planOf = async (sql: string) =>
    (await database.prepare(`EXPLAIN QUERY PLAN ${sql}`).all<{ detail: string }>()).results.map((step) => step.detail);
  return { deps, clock, ask, guest, named, signIn, rows, tripsOf, planOf };
}
