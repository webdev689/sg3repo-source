import { savedGame } from '../../shared/rooms/roomNames.ts';
import { validPilot } from './commandRecords.ts';
import type { Db } from './database.ts';
import { HOUR } from './limits.ts';

// The room requests all pilots together at the same barrier that freezes human equipment.
// Check the owner's live file and their whole party again, including reservations taken by a second tab.
export async function muster(
  database: Db,
  receipt: string,
  account: string,
  slot: number,
  ids: readonly string[],
  now: number,
  company?: string | null,
) {
  if (!receipt || !ids.length || ids.length > 3 || !ids.every(validPilot) || new Set(ids).size !== ids.length)
    return false;
  const wanted = JSON.stringify([...ids].sort());
  const result = await database
    .prepare(
      `INSERT INTO command_flights (receipt, owner, pilots, until, company)
     SELECT ?1, ?2, ?3, ?4, (SELECT company_id FROM company_members WHERE account_id = ?2)
     WHERE (?7 = 1 OR (SELECT company_id FROM company_members WHERE account_id = ?2) IS ?8)
     AND NOT EXISTS (SELECT 1 FROM command_flights AS held WHERE held.receipt != ?1 AND held.until > ?6
       AND (held.owner = ?2 OR held.company = (SELECT company_id FROM company_members WHERE account_id = ?2)))
     AND EXISTS (SELECT 1 FROM saves WHERE account_id = ?2 AND game = ?5)
     AND NOT EXISTS (SELECT 1 FROM company_members JOIN companies ON company_id = companies.id
       WHERE account_id = ?2 AND leader_id != ?2)
     AND (SELECT count(*) FROM command_duty WHERE owner = ?2 AND until > ?6
       AND pilot IN (SELECT value FROM json_each(?3))) = json_array_length(?3)
     AND NOT EXISTS (SELECT 1 FROM command_contacts WHERE bond = 'blocked'
       AND pilot IN (SELECT value FROM json_each(?3))
       AND (account_id = ?2 OR account_id IN (SELECT account_id FROM company_members WHERE company_id =
         (SELECT company_id FROM company_members WHERE account_id = ?2))))
     AND NOT EXISTS (SELECT 1 FROM command_flights, json_each(command_flights.pilots)
       WHERE until > ?6 AND receipt != ?1 AND value IN (SELECT value FROM json_each(?3)))
     ON CONFLICT (receipt) DO UPDATE SET until = ?4
       WHERE owner = ?2 AND pilots = ?3 AND command_flights.company IS excluded.company`,
    )
    .bind(
      receipt,
      account,
      wanted,
      now + 3 * HOUR,
      savedGame(slot),
      now,
      Number(company === undefined),
      company ?? null,
    )
    .run();
  return !!result.meta.changes;
}

export async function standDown(database: Db, receipt: string) {
  await database.prepare('DELETE FROM command_flights WHERE receipt = ?1').bind(receipt).run();
}

// The account's current Company, including a leadership change or a late join. A former
// member must not be able to see a Company flight through their old pilot assignments.
export const currentFlight = `flight.until > ?2 AND (
    flight.company = (SELECT company_id FROM company_members WHERE account_id = ?1)
    OR (flight.company IS NULL AND flight.owner = ?1
      AND NOT EXISTS (SELECT 1 FROM company_members WHERE account_id = ?1)))`;

// Recheck membership in the write. A crew assignment can outlive a pad or change after launch.
export const activePilot = `NOT EXISTS (SELECT 1 FROM command_contacts WHERE pilot = ?7 AND bond = 'blocked'
  AND (account_id = ?1 OR account_id IN (SELECT account_id FROM company_members WHERE company_id =
    (SELECT company_id FROM company_members WHERE account_id = ?1)))) AND CASE WHEN EXISTS (SELECT 1 FROM command_flights AS flight WHERE ${currentFlight})
  THEN EXISTS (SELECT 1 FROM command_flights AS flight WHERE ${currentFlight}
    AND ?7 IN (SELECT value FROM json_each(flight.pilots))
    AND ?7 NOT IN (SELECT value FROM json_each(flight.inactive)))
  ELSE EXISTS (SELECT 1 FROM command_duty WHERE pilot = ?7 AND until > ?2 AND owner = coalesce(
    (SELECT leader_id FROM companies JOIN company_members ON company_id = companies.id WHERE account_id = ?1), ?1))
  END`;

// Number snapshots at the room, never on the clients. An old delivery cannot put a player
// back on the radio as their predecessor or revive the record of a completed sortie.
export async function seated(database: Db, receipt: string, inactive: string[], revision: number) {
  if (!Number.isSafeInteger(revision) || inactive.length > 3 || !inactive.every(validPilot)) return;
  await database
    .prepare(
      `UPDATE command_flights SET inactive = ?2, revision = ?3 WHERE receipt = ?1 AND revision < ?3
     AND NOT EXISTS (SELECT value FROM json_each(?2) EXCEPT SELECT value FROM json_each(command_flights.pilots))`,
    )
    .bind(receipt, JSON.stringify(inactive), revision)
    .run();
}
