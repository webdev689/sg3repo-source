import { validHonours } from './commandHonours.ts';
import { reportedRoster } from '../../shared/crew/recruitSave.ts';
import { crewLabel } from '../../shared/crew/starfarer.ts';
import { LEVEL_ALLOY } from '../../shared/modulePrices.ts';
import type { Db, Statement } from './database.ts';
import { identity, type RecordOfService } from './commandPopulation.ts';
import { reconnect, type Vessel } from './commandVessel.ts';

export interface Manifest {
  seq: number;
  pilot: string;
  receipt: string;
  won: number;
  result: string | null;
  at: number;
}

function readVessel(body: string, index: number) {
  let hold: Vessel;
  try {
    hold = JSON.parse(body) as Vessel;
  } catch {
    return;
  }
  if (!hold?.crew) return;
  // A title or a region the game no longer has costs the pilot their title progress, never their ship.
  if (hold.titles !== undefined && !validHonours(hold.titles)) delete hold.titles;
  const { name, pledge } = identity(index);
  const { alloy, day, through, modules, intake } = hold;
  if (
    hold.crew.commander !== name ||
    hold.crew.faction !== pledge ||
    !Number.isSafeInteger(day) ||
    day < -1 ||
    day >= 100000000 ||
    ![alloy, through, modules].every((value) => Number.isSafeInteger(value) && value >= 0) ||
    modules > LEVEL_ALLOY.length * 3
  )
    return;
  if (
    intake !== undefined &&
    (!Array.isArray(intake) ||
      intake.length > 4 ||
      !intake.every(
        (entry) =>
          Array.isArray(entry) &&
          entry.length === 3 &&
          Number.isSafeInteger(entry[0]) &&
          entry[0] >= 0 &&
          Number.isSafeInteger(entry[1]) &&
          entry[1] > 0 &&
          crewLabel(entry[2]),
      ) ||
      new Set(intake.map(([former]) => former)).size !== intake.length ||
      new Set(intake.map(([, serial]) => serial)).size !== intake.length)
  )
    return;
  const crew = reportedRoster(JSON.stringify(hold.crew));
  if (!crew) return;
  hold.crew = crew;
  return hold;
}

// Only fetch the pilots being deployed or paid. Never move 500 full inventories through
// the Social response or a single database value. An unreadable ship must sit out this
// deployment. It is not a missing ship eligible for a fresh inventory.
export async function embark(database: Db, records: RecordOfService[], pilots: number[]) {
  const invalid = new Set<number>();
  const missing = [...new Set(pilots.filter((id) => !records[id]!.hold))];
  for (let start = 0; start < missing.length; start += 12) {
    const keys = missing.slice(start, start + 12).map((id) => 'p' + id);
    const rows = await database
      .prepare('SELECT pilot,body FROM command_vessels WHERE pilot IN (SELECT value FROM json_each(?1))')
      .bind(JSON.stringify(keys))
      .all<{ pilot: string; body: string }>();
    for (const { pilot, body } of rows.results) {
      const index = Number(pilot.slice(1));
      const record = records[index]!;
      const hold = readVessel(body, index);
      if (!hold) {
        invalid.add(index);
        continue;
      }
      record.hold = hold;
      reconnect(record);
    }
  }
  return invalid;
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
