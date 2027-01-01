import { identity, population, type RecordOfService } from './commandPopulation.ts';
import { applyReceipt } from './commandReturns.ts';
import { embark, unload, type Manifest } from './commandStores.ts';
import { prepare } from './commandVessel.ts';
import type { Db } from './database.ts';

// Refresh the few people actually leaving. An earlier mission may have just returned
// on this watch. Do not advance everyone's hourly simulation again or mutate its cache.
export async function issue(database: Db, ids: string[], now: number) {
  const indices = ids.map((id) => Number(id.slice(1)));
  for (let attempt = 0; attempt < 5; attempt++) {
    const records = await population(database, now);
    const cursor = await database
      .prepare('SELECT stamp,last_seq FROM command_population WHERE id=1')
      .first<{ stamp: string; last_seq: number }>();
    if (!cursor) continue;
    const rows: RecordOfService[] = [];
    for (const index of indices) rows[index] = structuredClone(records[index]!);
    await embark(database, rows, indices);
    const before = indices.map((index) => JSON.stringify(rows[index]!.hold));
    const { results } = await database
      .prepare(
        `SELECT seq,pilot,receipt,won,result,at FROM command_sorties
      WHERE pilot IN (SELECT value FROM json_each(?1)) AND seq>?2 ORDER BY seq`,
      )
      .bind(JSON.stringify(ids), cursor.last_seq)
      .all<Manifest>();
    for (const report of results) applyReceipt(rows[Number(report.pilot.slice(1))]!, report);
    const issued = indices.flatMap((index, i) => {
      const row = rows[index]!;
      const fit = prepare(row, identity(index), now);
      if (JSON.stringify(row.hold) === before[i]) delete row.hold;
      return fit ? [{ index, record: row, issued: fit.issued, supplies: fit.supplies }] : [];
    });
    const stamp = crypto.randomUUID();
    const saves = unload(database, rows, stamp);
    if (!saves.length) return issued;
    const mark = database
      .prepare('UPDATE command_population SET stamp=?1 WHERE id=1 AND stamp=?2')
      .bind(stamp, cursor.stamp);
    const [write] = await database.batch([mark, ...saves]);
    if (write!.meta.changes) return issued;
  }
  throw Error('Commander equipment changed during issue.');
}
