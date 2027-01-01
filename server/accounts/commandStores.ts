import type { Db, Statement } from './database.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { reconnect, type Vessel } from './commandVessel.ts';

export interface Manifest {
  seq: number;
  pilot: string;
  receipt: string;
  won: number;
  result: string | null;
  at: number;
}

// Only fetch the pilots being deployed or paid. Never move 500 full inventories through
// the Social response or a single database value. One row owns one complete vessel.
export async function embark(database: Db, records: RecordOfService[], pilots: number[]) {
  const missing = [...new Set(pilots.filter((id) => !records[id]!.hold))];
  for (let start = 0; start < missing.length; start += 12) {
    const keys = missing.slice(start, start + 12).map((id) => 'p' + id);
    const rows = await database
      .prepare('SELECT pilot,body FROM command_vessels WHERE pilot IN (SELECT value FROM json_each(?1))')
      .bind(JSON.stringify(keys))
      .all<{ pilot: string; body: string }>();
    for (const { pilot, body } of rows.results) {
      const record = records[Number(pilot.slice(1))]!;
      record.hold = JSON.parse(body) as Vessel;
      reconnect(record);
    }
  }
}

// Capture private rows for the same transaction as the checkpoint. A losing writer's
// unique stamp won't match, even when both workers advanced to exactly the same hour.
export function unload(database: Db, records: RecordOfService[], stamp: string, saveWatch = false) {
  const writes: Statement[] = [];
  let page: string[] = [];
  let size = 0;
  function flush() {
    if (!page.length) return;
    writes.push(
      database
        .prepare(
          `INSERT INTO command_vessels (pilot,body)
        SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?2)
        WHERE EXISTS(SELECT 1 FROM command_population WHERE id=1 AND stamp=?1)
        ON CONFLICT(pilot) DO UPDATE SET body=excluded.body`,
        )
        .bind(stamp, '[' + page.join(',') + ']'),
    );
    page = [];
    size = 0;
  }
  for (const [index, record] of records.entries()) {
    if (!record?.hold) continue;
    if (saveWatch) delete record.hold.intake;
    const body = JSON.stringify(['p' + index, record.hold]);
    if (size + body.length > 450000) flush();
    page.push(body);
    size += body.length;
    delete record.hold;
  }
  flush();
  return writes;
}
