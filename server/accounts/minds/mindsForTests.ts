// AI commanders in a database of their own for the tests of their minds: whoever a test says flew, is friends with
// whom or came home from a mission, hour by hour, without flying five hundred of them to get there.

import type { Assignment } from '../commandEncounter.ts';
import { now, sent } from '../../../shared/crew/crewForTests.ts';
import type { Sent } from '../../../shared/crew/sortie.ts';
import { useMinds, type Mind } from '../../../shared/minds/door.ts';
import type { Lived } from '../../../shared/minds/life.ts';
import { MIND_WASM, MINDS } from '../../../shared/minds/mindForTests.ts';
import { PLAIN } from '../../../shared/minds/natures.ts';
import { location } from '../commandEncounter.ts';
import { type RecordOfService, startWatch } from '../commandPopulation.ts';
import { HOUR } from '../limits.ts';
import { sqliteForTests } from '../sqliteForTests.ts';
import type { Row } from './store.ts';
import type { Forgotten } from './wake.ts';

/** An hour that begins a day, so that a test can say how far into it something is. */
export const DAWN = Math.floor(now / HOUR / 24) * 24;
export const PLACE = 'tern/cold-harbor';

/** What `use` finds in a mind's text. */
export const inside = <T>(text: string, use: (mind: Mind) => T): T => MINDS.open(text, PLAIN, use)!.said;
/** A mind's text after `use`. */
export const after = (text: string, use: (mind: Mind) => void): string => MINDS.open(text, PLAIN, use)!.text;

/** Somebody's soldier as another's report tells of them, by pad. */
export const away = (pad: number, how: Partial<Sent> = {}, id = 'other-' + pad) =>
  sent({ id, call: 'Private', name: 'Private Name' }, how);

export function fleet(database = sqliteForTests()) {
  useMinds(MIND_WASM);
  const records = startWatch();
  for (const record of records) record.order = 'Off duty';
  const ships = new Map<number, object[]>();

  /** The commanders' watch as it is saved at `hour`, which the minds' turn of that hour reads. */
  async function watch(hour: number) {
    await database
      .prepare(
        `INSERT INTO command_population(id,hour,body) VALUES (1,?1,?2)
         ON CONFLICT(id) DO UPDATE SET hour=excluded.hour,body=excluded.body`,
      )
      .bind(hour, JSON.stringify(records))
      .run();
  }

  /** A flight of the watch these had together, as their own ships keep it. */
  async function flew(hour: number, pilots: number[], won = true, status: Sent['status'] = 'standing') {
    for (const pilot of pilots) {
      records[pilot]!.acted = hour;
      const report = {
        ...{ id: `watch-${hour.toString(36)}-${pilots[0]}`, at: hour * HOUR, place: location(PLACE) },
        ...{ objective: 'Defense', primary: won, success: won, results: [{ status, outcome: 'fit' }] },
      };
      ships.set(pilot, [report, ...(ships.get(pilot) ?? [])]);
      await database
        .prepare('INSERT OR REPLACE INTO command_vessels(pilot,body) VALUES (?1,?2)')
        .bind('p' + pilot, JSON.stringify({ crew: { reports: ships.get(pilot) } }))
        .run();
    }
  }

  const resultOf = (level: number, life?: Lived, team = [away(0)]) => ({
    ...{ region: PLACE, order: 'Defense' satisfies Assignment, level },
    payment: { sortie: { team: [team[0], away(1, {}, 's1-1'), ...team.slice(1)] }, ...(life && { life }) },
  });
  /** A report of a mission with a player in it, as the payment leaves it. Their own soldier has pad 1. */
  const cameHome = (pilot: string, receipt: string, ended: number, life?: Lived, team?: Sent[]) =>
    database
      .prepare('INSERT INTO command_sorties(pilot,receipt,at,won,result) VALUES (?1,?2,?3,1,?4)')
      .bind(pilot, receipt, ended, JSON.stringify(resultOf(3, life, team)))
      .run();
  /** The same as one player's own payment leaves it, with all that the database makes of it. */
  const paid = (account: string, pilot: string, receipt: string, ended: number, life: Lived, level = 3) =>
    database
      .prepare(
        `INSERT INTO command_actions(account_id,game,receipt,pilot,at,won,memory,episode)
         VALUES (?1,'g',?2,?3,?4,1,'Home.',?5)`,
      )
      .bind(account, receipt, pilot, ended, JSON.stringify({ level, began: ended - 1, result: resultOf(level, life) }))
      .run();

  /** A player who has flown with these, and was last with them then. */
  async function met(account: string, pilots: readonly string[], seen = DAWN * HOUR) {
    await database.prepare('INSERT OR IGNORE INTO accounts(id,created_at) VALUES (?1,0)').bind(account).run();
    for (const pilot of pilots)
      await database
        .prepare('INSERT INTO command_contacts(account_id,pilot,history,seen) VALUES (?1,?2,1,?3)')
        .bind(account, pilot, seen)
        .run();
  }

  const keep = (who: string, body: string, hour: number) =>
    database
      .prepare('INSERT OR REPLACE INTO command_minds(who,body,hour) VALUES (?1,?2,?3)')
      .bind(who, body, hour)
      .run();
  const rows = async () =>
    (await database.prepare('SELECT * FROM command_minds ORDER BY who').all<Row & { stamp: string }>()).results;
  const row = async (who: string) => (await rows()).find((one) => one.who === who);
  const forgotten = async () =>
    (await database.prepare('SELECT who,person,at FROM command_forgotten ORDER BY who,person').all<Forgotten>())
      .results;
  const friends = (one: number, other: number, trust = 80) => {
    const temper = (record: RecordOfService) => record.temper!;
    for (const [from, to] of [
      [one, other],
      [other, one],
    ] as const)
      temper(records[from]!).peers = [
        { id: to, at: DAWN, trust, respect: trust, affinity: trust, resentment: 0 },
        ...temper(records[from]!).peers,
      ];
  };
  return { database, records, watch, flew, cameHome, paid, met, keep, rows, row, forgotten, friends };
}
