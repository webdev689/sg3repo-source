/** The one war every player shares, kept in a single row and brought to the hour by whoever asks after it first. */

import type { Foundry } from '../../shared/armory.ts';
import { savedGame, slotOf } from '../../shared/rooms/roomNames.ts';
import { available } from '../../shared/war/council.ts';
import { begin, FACTIONS, type Front, report, step, validResult, type War } from '../../shared/war/war.ts';
import type { Change as SiteChange } from '../../shared/war/aftermath.ts';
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
  version: number,
  ballot?: { opened: number; faction: Foundry; region: string; counted: boolean },
) => json({ ...war, now, version, ballot, counted: undefined }, 200, { 'Cache-Control': 'private, no-store' });

interface Row {
  readonly version: number;
  readonly body: string;
  readonly opened?: number | null;
  readonly faction?: Foundry | null;
  readonly region?: string | null;
  readonly seal?: string | null;
  readonly receipt?: string | null;
  readonly requested_at?: number | null;
}

interface Change<Said> {
  readonly war: War;
  readonly said: Said;
  readonly votes?: Awaited<ReturnType<typeof back>>['votes'];
}

type Clock = number | (() => number);

function snapshot(row: Pick<Row, 'body'> | null, hour: number) {
  const kept = row && (JSON.parse(row.body) as War);
  // One of another map is no use on this one.
  const was = kept?.held.length === REGIONS.length ? kept : null;
  return { was, current: step(was ?? begin(hour), hour) };
}

/** Advice may read the same board as the war, but never commits a change to it. */
export async function currentFronts(database: Db, now: number) {
  const row = await database.prepare('SELECT body FROM war WHERE id=1').first<Pick<Row, 'body'>>();
  return snapshot(row, Math.floor(now / HOUR)).current.fronts;
}

/** The war after `act`, brought to the hour first, and kept where either changed it. A player's page reads their
 *  own choice at the same instant as the war. Neither the rooms nor the war's own row ever see it. */
async function change<Said>(
  database: Db,
  clock: Clock,
  act: (war: War, version: number, row: Row | null, now: number) => Change<Said> | Promise<Change<Said>>,
  read = database.prepare('SELECT version, body FROM war'),
): Promise<Said> {
  const time = typeof clock === 'number' ? () => clock : clock;
  for (let tries = 0; tries < TRIES; tries++) {
    // Spread out rooms finishing together instead of racing them all over again.
    if (tries > 1) await new Promise<void>((resume) => setTimeout(resume, Math.random() * tries * 5));
    const row = await read.first<Row>();
    const now = time(),
      hour = Math.floor(now / HOUR);
    const { was, current } = snapshot(row, hour);
    const version = row?.version ?? 0;
    const { war, said, votes } = await act(current, version + Number(current !== was), row, now);
    // A contended write or checking a whole crew can cross an hourly tick, including Council close.
    if (Math.floor(time() / HOUR) !== hour) continue;
    if (war === was) return said;
    const body = JSON.stringify(war);
    // The war write also records its new debrief, including for older workers (migration 0016).
    if (votes?.length) {
      const saved = await database.batch(seal(database, version, body, votes));
      if (saved[1]!.meta.changes) return said;
      continue;
    }
    const { meta } = await database
      .prepare(
        `INSERT INTO war (id, version, body) VALUES (1, ?1 + 1, ?2)
         ON CONFLICT (id) DO UPDATE SET version = excluded.version, body = excluded.body WHERE version = ?1`,
      )
      .bind(version, body)
      .run();
    if (meta.changes) return said;
  }
  throw new Error('the war changed under every try to change it');
}

export const theWar = (database: Db, now: Clock): Promise<War> => change(database, now, (war) => ({ war, said: war }));

/** Return the database version on the room binding too. Keep transport metadata out of the stored war. */
export const roomWar = (database: Db, now: Clock) =>
  change(database, now, (war, version) => ({ war, said: { ...war, version } }));

/** What came of a mission: how far its front moved, where that left it, and whose the region is if that settled it. */
export interface Counted {
  readonly moved: number;
  readonly delivery?: Delivery;
  readonly fleet?: FleetCredit;
  readonly change?: SiteChange;
  readonly bar: number;
  readonly settled?: War['news'][number]['by'];
}

/** Only a fresh report accepted on an active front can seal ballots. An old room, a retry or a closed front
 *  gives exactly the war's ordinary answer without casting any votes. */
export function count(database: Db, result: Fought, clock: Clock): Promise<Counted> {
  if (!validResult(result)) return Promise.resolve({ moved: 0, bar: 0 });
  return change<Counted>(
    database,
    clock,
    async (before, _version, row, now) => {
      const ours = ({ region, opened }: Front) => region === result.region && opened === result.opened;
      const prior = row?.receipt ? (JSON.parse(row.receipt) as War['counted'][number]) : undefined;
      const { war, moved } = prior ? { war: before, moved: prior.moved } : report(before, result);
      const receipt = prior ?? war.counted.find(({ id }) => id === result.id);
      const same =
        receipt?.region === undefined || (receipt.region === result.region && receipt.opened === result.opened);
      const said: Counted =
        same && receipt?.bar !== undefined
          ? {
              moved,
              bar: receipt.bar,
              ...(receipt.settled !== undefined && { settled: receipt.settled }),
              ...(receipt.delivery && { delivery: receipt.delivery }),
              ...(receipt.change && { change: receipt.change }),
              ...(receipt.fleet && { fleet: receipt.fleet }),
            }
          : { moved: same ? moved : 0, bar: war.fronts.find(ours)?.bar ?? 0 };
      if (before === war) return { war, said };
      return { ...(await back(database, war, result, now)), said };
    },
    database
      .prepare(
        `SELECT w.version, w.body, r.body AS receipt
         FROM war AS w LEFT JOIN war_receipts AS r ON r.id = ?1`,
      )
      .bind(result.id),
  );
}

/** Only this round's ballot goes to its owner, including one earned by another commander of theirs. */
const view = (database: Db, clock: Clock, account: string) =>
  change(
    database,
    clock,
    (war, version, row, now) => {
      const { opened, faction, region, seal } = row ?? {};
      const ballot =
        faction && region && typeof opened === 'number' && war.councils?.[faction].opened === opened
          ? { opened, faction, region, counted: !!seal }
          : undefined;
      // Another worker may already have advanced the map just across an hour boundary.
      return { war, said: { war, now: Math.max(now, war.hour * HOUR), version, ballot, requested: row?.requested_at } };
    },
    database
      .prepare(
        `SELECT w.version, w.body, b.opened, b.faction, b.region, b.seal, COALESCE(b.requested_at, b.chosen_at) AS requested_at
         FROM war AS w LEFT JOIN council_ballots AS b ON b.account_id = ?1`,
      )
      .bind(account),
  );

/** The war as a page shows it: all of it but which missions were counted. */
export async function war({ deps }: Asked, { account }: Session): Promise<Response> {
  const { war, ballot, now, version } = await view(deps.database, deps.now, account);
  return answer(war, now, version, ballot);
}

/** A page can name only an owned slot and a proposal. Its endorsement changes no totals. A repeat of the
 *  same choice leaves the original time alone, so a lost reply need not cost someone a victory. */
export async function council(
  { deps, request, now: asked }: Asked,
  { account, username, discord }: Session,
): Promise<Response> {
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
    return refused(400, 'Choose a commander and a target.');
  const { database } = deps,
    game = savedGame(slot);
  for (let tries = 0; tries < TRIES; tries++) {
    const saved = await database
      .prepare("SELECT json_extract(body, '$.pledge') AS faction FROM saves WHERE account_id = ?1 AND game = ?2")
      .bind(account, game)
      .first<{ faction: Foundry | null }>();
    const faction = saved?.faction;
    if (!faction || !FACTIONS.includes(faction)) return refused(403, 'Pledge this commander to a faction first.');
    const { war, ballot, version, requested } = await view(database, deps.now, account);
    const round = war.councils?.[faction];
    if (!round || round.opened !== opened || war.hour < opened || war.hour >= round.ends)
      return refused(409, 'That council has closed. Check the new targets.');
    const now = Math.max(deps.now(), war.hour * HOUR);
    if (Math.floor(now / HOUR) !== war.hour) continue;
    const same = ballot?.faction === faction && ballot.region === region;
    if (same && (ballot.counted || (typeof requested === 'number' && requested >= asked)))
      return answer(war, now, version, ballot);
    if (ballot?.counted) return refused(409, 'This account has already voted in this council.');
    // Use the request's arrival for ordering, even if a slow check or a write retry finishes much later.
    if (ballot && typeof requested === 'number' && requested > asked)
      return refused(409, 'A newer choice is already on record. Check the council.');
    const option = round.choices.find((each) => each.region === region);
    if (!option || !available(war, faction, option))
      return same ? answer(war, now, version, ballot) : refused(409, 'That target is unavailable. Choose another.');
    const { meta } = await database
      .prepare(
        `INSERT INTO council_ballots (account_id, opened, faction, region, chosen_at, ends_at, requested_at)
         SELECT account_id, ?3, ?4, ?5, ?6, ?7, ?9 FROM saves WHERE account_id = ?1 AND game = ?2
           AND json_extract(body, '$.pledge') = ?4 AND (SELECT version FROM war) = ?8
         ON CONFLICT (account_id) DO UPDATE SET opened = excluded.opened, faction = excluded.faction,
           region = excluded.region, ends_at = excluded.ends_at, seal = NULL, requested_at = excluded.requested_at,
           chosen_at = CASE WHEN council_ballots.opened = excluded.opened AND council_ballots.faction = excluded.faction
             AND council_ballots.region = excluded.region THEN council_ballots.chosen_at ELSE excluded.chosen_at END
         WHERE council_ballots.opened < excluded.opened OR
           (council_ballots.opened = excluded.opened AND council_ballots.seal IS NULL
             AND COALESCE(council_ballots.requested_at, council_ballots.chosen_at) <= excluded.requested_at)`,
      )
      .bind(account, game, opened, faction, region, now, round.ends * HOUR, version, asked)
      .run();
    if (meta.changes) return answer(war, now, version, { opened, faction, region, counted: false });
  }
  return refused(409, 'The war changed. Check the council and try again.');
}
