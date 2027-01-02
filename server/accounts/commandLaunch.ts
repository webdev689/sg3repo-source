import { currentLessons } from './commandLessons.ts';
import { validPilot } from '../../shared/commanders.ts';
import { identity, population, type RecordOfService } from './commandPopulation.ts';
import { applyReceipt, publicResult } from './commandReturns.ts';
import { embark, unload, type Manifest } from './commandStores.ts';
import { prepare } from './commandVessel.ts';
import type { Db } from './database.ts';

// Refresh the few people actually leaving. An earlier mission may have just returned
// on this watch. Do not advance everyone's hourly simulation again or mutate its cache.
export async function issue(database: Db, ids: string[], now: number) {
  if (!ids.length || ids.length > 3 || !ids.every(validPilot) || new Set(ids).size !== ids.length) return [];
  const requested = JSON.stringify(ids);
  const indices = ids.map((id) => Number(id.slice(1)));
  for (let attempt = 0; attempt < 5; attempt++) {
    const roster = await population(database, now);
    if (indices.some((id) => !roster[id] || roster[id].retired !== undefined)) return [];
    const records = await currentLessons(database, roster, ids, now);
    const cursor = await database
      .prepare(
        `SELECT stamp,last_seq,coalesce((SELECT max(seq) FROM command_sorties
        WHERE pilot IN (SELECT value FROM json_each(?1))),0) AS through,
        (SELECT min(seq) FROM command_sorties WHERE deferred=1 AND pilot IN (SELECT value FROM json_each(?1))) AS deferred,
        (SELECT json_group_array(value) FROM command_flights,json_each(command_flights.pilots)
          WHERE until>?2 AND value IN (SELECT value FROM json_each(?1))) AS flying
        FROM command_population WHERE id=1`,
      )
      .bind(requested, now)
      .first<{ stamp: string; last_seq: number; through: number; deferred: number | null; flying: string }>();
    if (!cursor) continue;
    const frozen = new Set(JSON.parse(cursor.flying) as string[]);
    const rows: RecordOfService[] = [];
    for (const index of indices) rows[index] = structuredClone(records[index]!);
    const damaged = await embark(database, rows, indices);
    const ready = indices.filter((index) => !damaged.has(index));
    if (!ready.length) return [];
    const before = ready.map((index) => JSON.stringify(rows[index]!.hold));
    const settled: number[] = [];
    let last = cursor.deferred ? Math.min(cursor.last_seq, cursor.deferred - 1) : cursor.last_seq;
    while (last < cursor.through) {
      const { results } = await database
        .prepare(
          `SELECT seq,pilot,receipt,won,${publicResult},at FROM command_sorties
          WHERE pilot IN (SELECT value FROM json_each(?1)) AND seq>?2 AND seq<=?3
          AND (deferred=1 OR seq>?4) ORDER BY seq LIMIT 128`,
        )
        .bind(requested, last, cursor.through, cursor.last_seq)
        .all<Manifest>();
      if (!results.length) break;
      for (const report of results) {
        const index = Number(report.pilot.slice(1));
        if (damaged.has(index) || frozen.has(report.pilot)) continue;
        const record = rows[index]!;
        const through = record.hold?.through ?? 0;
        if (applyReceipt(record, report) && through < report.seq) settled.push(report.seq);
      }
      last = results.at(-1)!.seq;
    }
    const issued = ready.flatMap((index, i) => {
      const row = rows[index]!;
      // Room reconnects also read relief. Never refit, hire or lend out a weapon
      // that is still on a live pad, even if the market day rolled over.
      const flying = frozen.has('p' + index);
      const fit = prepare(row, identity(index), now, undefined, flying);
      if (flying || JSON.stringify(row.hold) === before[i]) delete row.hold;
      return fit ? [{ index, record: row, issued: fit.issued, supplies: fit.supplies }] : [];
    });
    const stamp = crypto.randomUUID();
    const saves = unload(database, rows, stamp);
    // A late debrief can remove the very soldier being sent. Fence even a read-only
    // reissue against a concurrent vessel change or a new receipt for these pilots.
    const guard = `WHERE id=1 AND stamp=?1 AND NOT EXISTS (
      SELECT 1 FROM command_sorties WHERE pilot IN (SELECT value FROM json_each(?2)) AND seq>?3)`;
    const values = [cursor.stamp, requested, cursor.through];
    if (!saves.length) {
      if (
        await database
          .prepare('SELECT 1 FROM command_population ' + guard)
          .bind(...values)
          .first()
      )
        return issued;
      continue;
    }
    const mark = database
      .prepare(
        'UPDATE command_population SET stamp=?4 ' +
          guard +
          ` AND NOT EXISTS(SELECT 1 FROM command_flights,json_each(command_flights.pilots)
          WHERE until>?5 AND value IN (SELECT value FROM json_each(?6)))`,
      )
      .bind(...values, stamp, now, JSON.stringify(ids.filter((id) => !frozen.has(id))));
    // A busy pilot can roll the report window before the hourly checkpoint.
    // Keep proof of each early settlement, including gaps left by rejected receipts.
    if (settled.length)
      saves.push(
        database
          .prepare(
            `UPDATE command_sorties SET result=json_set(result,'$.settled',1)
         WHERE seq IN (SELECT value FROM json_each(?1))
         AND EXISTS(SELECT 1 FROM command_population WHERE id=1 AND stamp=?2)`,
          )
          .bind(JSON.stringify(settled), stamp),
      );
    const [write] = await database.batch([mark, ...saves]);
    if (write!.meta.changes) return issued;
  }
  throw Error('Commander equipment changed during issue.');
}
