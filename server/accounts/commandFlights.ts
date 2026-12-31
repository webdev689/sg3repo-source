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
) {
  if (!receipt || !ids.length || ids.length > 3 || !ids.every(validPilot) || new Set(ids).size !== ids.length)
    return false;
  const wanted = JSON.stringify([...ids].sort());
  const result = await database
    .prepare(
      `INSERT INTO command_flights (receipt, owner, pilots, until)
     SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM saves WHERE account_id = ?2 AND game = ?5)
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
       WHERE owner = ?2 AND pilots = ?3`,
    )
    .bind(receipt, account, wanted, now + 3 * HOUR, savedGame(slot), now)
    .run();
  return !!result.meta.changes;
}

export async function standDown(database: Db, receipt: string) {
  await database.prepare('DELETE FROM command_flights WHERE receipt = ?1').bind(receipt).run();
}
