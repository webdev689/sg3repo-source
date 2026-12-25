/** The one war every player shares, kept in a single row and brought to the hour by whoever asks after it first. */

import { holderOf, begin, type Front, report, type Result, step, type War } from '../../shared/war/war.ts';
import { REGIONS } from '../../shared/war/galaxy.ts';
import type { Db } from './database.ts';
import { json } from './http.ts';
import { HOUR } from './limits.ts';
import type { Asked } from './routes.ts';

/** Writers that meet try again on what the other left: this many at once would each have lost to all the others. */
const TRIES = 20;

/** The war after `act`, brought to the hour first, and kept where either changed it. */
async function change<Said>(database: Db, now: number, act: (war: War) => { war: War; said: Said }): Promise<Said> {
  const hour = Math.floor(now / HOUR);
  for (let tries = 0; tries < TRIES; tries++) {
    const row = await database.prepare('SELECT version, body FROM war').first<{ version: number; body: string }>();
    const kept = row && (JSON.parse(row.body) as War);
    // One of another map is no use on this one.
    const was = kept?.held.length === REGIONS.length ? kept : null;
    const { war, said } = act(step(was ?? begin(hour), hour));
    if (war === was) return said;
    const { meta } = await database
      .prepare(
        `INSERT INTO war (id, version, body) VALUES (1, ?1 + 1, ?2)
         ON CONFLICT (id) DO UPDATE SET version = excluded.version, body = excluded.body WHERE version = ?1`,
      )
      .bind(row?.version ?? 0, JSON.stringify(war))
      .run();
    if (meta.changes) return said;
  }
  throw new Error('the war changed under every try to change it');
}

export const theWar = (database: Db, now: number): Promise<War> => change(database, now, (war) => ({ war, said: war }));

/** What came of a mission: how far its front moved, where that left it, and whose the region is if that settled it. */
export interface Counted {
  readonly moved: number;
  readonly bar: number;
  readonly settled?: War['news'][number]['by'];
}

/** Counts a mission a room ran, once, however often the room says so. */
export const count = (database: Db, result: Result, now: number): Promise<Counted> =>
  change<Counted>(database, now, (before) => {
    const ours = ({ region, opened }: Front) => region === result.region && opened === result.opened;
    const { war, moved } = report(before, result),
      [was, stands] = [before, war].map(({ fronts }) => fronts.find(ours));
    if (stands || !moved) return { war, said: { moved, bar: stands?.bar ?? 0 } };
    return { war, said: { moved, bar: (was?.bar ?? 0) + moved, settled: holderOf(war, result.region) } };
  });

/** The war as a page shows it: all of it but which missions were counted. */
export async function war({ deps, now }: Asked): Promise<Response> {
  return json({ ...(await theWar(deps.database, now)), counted: undefined });
}
