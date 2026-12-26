/** The one war every player shares, kept in a single row and brought to the hour by whoever asks after it first. */

import type { Foundry } from '../../shared/armory.ts';
import { savedGame, slotOf } from '../../shared/rooms/roomNames.ts';
import { available } from '../../shared/war/council.ts';
import { holderOf, begin, FACTIONS, type Front, report, step, type War } from '../../shared/war/war.ts';
import type { FleetCredit } from '../../shared/war/fleet.ts';
import type { Delivery } from '../../shared/war/supply.ts';
import { REGIONS } from '../../shared/war/galaxy.ts';
import { back, type Fought, seal } from './ballots.ts';
import type { Db } from './database.ts';
import { bodyOf, json, refused } from './http.ts';
import { HOUR } from './limits.ts';
import type { Asked } from './routes.ts';
import type { Session } from './sessions.ts';

/** Writers that meet try again on what the other left. */
const TRIES = 20;

const answer = (
  war: War,
  now: number,
  ballot?: { opened: number; faction: Foundry; region: string; counted: boolean },
) => json({ ...war, now, ballot, counted: undefined }, 200, { 'Cache-Control': 'private, no-store' });

interface Row {
  readonly version: number;
  readonly body: string;
  readonly opened?: number | null;
  readonly faction?: Foundry | null;
  readonly region?: string | null;
  readonly seal?: string | null;
}

interface Change<Said> {
  readonly war: War;
  readonly said: Said;
  readonly votes?: Awaited<ReturnType<typeof back>>['votes'];
}

/** The war after `act`, brought to the hour first, and kept where either changed it. A player's page reads their
 *  own choice at the same instant as the war. Neither the rooms nor the war's own row ever see it. */
async function change<Said>(
  database: Db,
  now: number,
  act: (war: War, version: number, row: Row | null) => Change<Said> | Promise<Change<Said>>,
  account?: string,
): Promise<Said> {
  const hour = Math.floor(now / HOUR);
  const read =
    account === undefined
      ? database.prepare('SELECT version, body FROM war')
      : database
          .prepare(
            `SELECT w.version, w.body, b.opened, b.faction, b.region, b.seal
             FROM war AS w LEFT JOIN council_ballots AS b ON b.account_id = ?1`,
          )
          .bind(account);
  for (let tries = 0; tries < TRIES; tries++) {
    // Spread out rooms finishing together instead of racing them all over again.
    if (tries > 1) await new Promise<void>((resume) => setTimeout(resume, Math.random() * tries * 5));
    const row = await read.first<Row>();
    const kept = row && (JSON.parse(row.body) as War);
    // One of another map is no use on this one.
    const was = kept?.held.length === REGIONS.length ? kept : null;
    const current = step(was ?? begin(hour), hour),
      version = row?.version ?? 0;
    const { war, said, votes } = await act(current, version + Number(current !== was), row);
    if (war === was) return said;
    if (votes?.length) {
      if (await seal(database, version, war, votes)) return said;
      continue;
    }
    const { meta } = await database
      .prepare(
        `INSERT INTO war (id, version, body) VALUES (1, ?1 + 1, ?2)
         ON CONFLICT (id) DO UPDATE SET version = excluded.version, body = excluded.body WHERE version = ?1`,
      )
      .bind(version, JSON.stringify(war))
      .run();
    if (meta.changes) return said;
  }
  throw new Error('the war changed under every try to change it');
}

export const theWar = (database: Db, now: number): Promise<War> => change(database, now, (war) => ({ war, said: war }));

/** What came of a mission: how far its front moved, where that left it, and whose the region is if that settled it. */
export interface Counted {
  readonly moved: number;
  readonly delivery?: Delivery;
  readonly fleet?: FleetCredit;
  readonly bar: number;
  readonly settled?: War['news'][number]['by'];
}

/** Only a fresh report accepted on an active front can seal ballots. An old room, a retry or a closed front
 *  gives exactly the war's ordinary answer without casting any votes. */
export const count = (database: Db, result: Fought, now: number): Promise<Counted> =>
  change<Counted>(database, now, async (before) => {
    const ours = ({ region, opened }: Front) => region === result.region && opened === result.opened;
    const { war, moved } = report(before, result),
      [was, stands] = [before, war].map(({ fronts }) => fronts.find(ours));
    const receipt = moved ? war.counted.find(({ id }) => id === result.id) : undefined;
    const said: Counted =
      receipt?.bar !== undefined
        ? {
            moved,
            bar: receipt.bar,
            ...(receipt.settled !== undefined && { settled: receipt.settled }),
            ...(receipt.delivery && { delivery: receipt.delivery }),
            ...(receipt.fleet && { fleet: receipt.fleet }),
          }
        : stands || !moved
          ? { moved, bar: stands?.bar ?? 0 }
          : { moved, bar: was ? was.bar + moved : Number(moved > 0), settled: holderOf(war, result.region) };
    if (before === war) return { war, said };
    return { ...(await back(database, war, result)), said };
  });

/** Only this round's ballot goes to its owner, including one earned by another commander of theirs. */
const view = (database: Db, now: number, account: string) =>
  change(
    database,
    now,
    (war, version, row) => {
      const { opened, faction, region, seal } = row ?? {};
      const ballot =
        faction && region && typeof opened === 'number' && war.councils?.[faction].opened === opened
          ? { opened, faction, region, counted: !!seal }
          : undefined;
      return { war, said: { war, version, ballot } };
    },
    account,
  );

/** The war as a page shows it: all of it but which missions were counted. */
export async function war({ deps, now }: Asked, { account }: Session): Promise<Response> {
  const { war, ballot } = await view(deps.database, now, account);
  return answer(war, deps.now(), ballot);
}

/** A page can name only an owned slot and a proposal. Its endorsement changes no totals. A repeat of the
 *  same choice leaves the original time alone, so a lost reply need not cost someone a victory. */
export async function council({ deps, request }: Asked, { account, username, discord }: Session): Promise<Response> {
  if (username === null && !discord)
    return refused(403, 'Register a username or link Discord to vote in the War Council.');
  const body = await bodyOf(request),
    slot = slotOf(body?.['slot']),
    opened = body?.['opened'],
    region = body?.['region'];
  if (
    !body ||
    Object.keys(body).length !== 3 ||
    slot === null ||
    typeof opened !== 'number' ||
    !Number.isSafeInteger(opened) ||
    typeof region !== 'string' ||
    !region
  )
    return refused(400, 'Choose a commander and a current proposal.');
  const { database } = deps,
    game = savedGame(slot);
  for (let tries = 0; tries < TRIES; tries++) {
    const saved = await database
      .prepare("SELECT json_extract(body, '$.pledge') AS faction FROM saves WHERE account_id = ?1 AND game = ?2")
      .bind(account, game)
      .first<{ faction: Foundry | null }>();
    const faction = saved?.faction;
    if (!faction || !FACTIONS.includes(faction)) return refused(403, 'Pledge this commander to a faction first.');
    const { war, ballot, version } = await view(database, deps.now(), account);
    const round = war.councils?.[faction];
    if (!round || round.opened !== opened || war.hour < opened || war.hour >= round.ends)
      return refused(409, 'That council has closed. Check the new proposals.');
    if (ballot?.faction === faction && ballot.region === region) return answer(war, deps.now(), ballot);
    if (ballot?.counted) return refused(409, 'This account has already voted in this council.');
    const option = round.choices.find((each) => each.region === region);
    if (!option || !available(war, faction, option)) return refused(409, 'That target is unavailable. Choose another.');
    const now = deps.now();
    if (now >= round.ends * HOUR) continue;
    const { meta } = await database
      .prepare(
        `INSERT INTO council_ballots (account_id, opened, faction, region, chosen_at, ends_at)
         SELECT account_id, ?3, ?4, ?5, ?6, ?7 FROM saves WHERE account_id = ?1 AND game = ?2
           AND json_extract(body, '$.pledge') = ?4 AND (SELECT version FROM war) = ?8
         ON CONFLICT (account_id) DO UPDATE SET opened = excluded.opened, faction = excluded.faction,
           region = excluded.region, chosen_at = excluded.chosen_at, ends_at = excluded.ends_at, seal = NULL
         WHERE council_ballots.opened < excluded.opened OR
           (council_ballots.opened = excluded.opened AND council_ballots.seal IS NULL
             AND (council_ballots.faction != excluded.faction OR council_ballots.region != excluded.region))`,
      )
      .bind(account, game, opened, faction, region, now, round.ends * HOUR, version)
      .run();
    if (meta.changes) return answer(war, deps.now(), { opened, faction, region, counted: false });
  }
  return refused(409, 'The war changed. Check the council and try again.');
}
