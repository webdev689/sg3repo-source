/** The counted limits that slow guessing and floods: each a fixed window, counted in the database by a key. */

import { addressKey, networkKey } from './address.ts';
import type { Db } from './database.ts';
import { refused } from './http.ts';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

/** A count Cloudflare keeps by key, as its rate limit binding does, before the database is reached: whether one more
 *  ask is allowed. */
export interface Counter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/** What a limit counts asks by: an address (IPv6 by its /64), a network (IPv6 by its /48), everyone at once, an
 *  account, a username tried from everywhere, or a username tried from one network. */
export type By = 'address' | 'network' | 'everywhere' | 'account' | 'name' | 'name at network';

/** At most `most` asks of a `kind` by each `by` within each `window` of milliseconds. Its refusal says `words`, or
 *  that there were too many tries. */
export interface Limit {
  readonly kind: string;
  readonly by: By;
  readonly most: number;
  readonly window: number;
  readonly words?: string;
}

/** Who is asking, as far as the limits counted so far need: a username only once the body is read. */
export interface Asker {
  readonly address: string;
  readonly account: string | null;
  readonly name: string | null;
}

/** Whether a limit counts by a username, so it can be counted only once the name is read. */
export const byName = (limit: Limit): boolean => limit.by === 'name' || limit.by === 'name at network';

function keyOf(limit: Limit, asker: Asker): string {
  const needed = (subject: string | null) => {
    if (subject === null) throw new Error(`a limit by ${limit.by} counted with no ${limit.by} to count by`);
    return subject;
  };
  const name = () => needed(asker.name).toLowerCase();
  switch (limit.by) {
    case 'address':
      return `${limit.kind}:${addressKey(asker.address)}`;
    case 'network':
      return `${limit.kind}:${networkKey(asker.address)}`;
    case 'everywhere':
      return limit.kind;
    case 'account':
      return `${limit.kind}:${needed(asker.account)}`;
    case 'name':
      return `${limit.kind}:${name()}`;
    case 'name at network':
      return `${limit.kind}:${name()}:${networkKey(asker.address)}`;
  }
}

/** A refusal for an ask past its limit, saying how long to wait in words and, for the page, in seconds. */
export function tooMany(wait: number, words = 'Too many tries'): Response {
  const minutes = Math.ceil(wait / MINUTE);
  const when = minutes <= 1 ? 'a minute' : `${minutes} minutes`;
  return refused(429, `${words}: wait ${when}.`, { 'Retry-After': String(Math.ceil(wait / 1000)) });
}

/** Counts one more ask against each limit in order, and stops at the first it takes past its most: that refusal, or
 *  null when every one allows it. A refused ask is counted too, so one write both counts and answers. */
export async function counted(
  database: Db,
  limits: readonly Limit[],
  asker: Asker,
  now: number,
): Promise<Response | null> {
  for (const limit of limits) {
    const start = now - (now % limit.window);
    const ends = start + limit.window;
    const row = await database
      .prepare(
        `INSERT INTO limits (key, ends_at, count) VALUES (?1, ?2, 1)
         ON CONFLICT (key) DO UPDATE SET count = count + 1 RETURNING count`,
      )
      .bind(`${keyOf(limit, asker)}@${start}`, ends)
      .first<{ count: number }>();
    if ((row?.count ?? 0) > limit.most) return tooMany(ends - now, limit.words);
  }
  return null;
}
