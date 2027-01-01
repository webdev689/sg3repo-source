import { MINUTE } from './limits.ts';
import type { Db } from './database.ts';
export const lease = 15 * MINUTE;

export function reserve(
  database: Db,
  owner: string,
  id: string,
  now: number,
  automatic: boolean,
  free: number,
  replace = '',
  voice = '',
  leads = false,
) {
  // Count inside the write, including other requests arriving while we were reading the board.
  return database
    .prepare(
      `INSERT INTO command_duty (pilot, owner, automatic, since, until, plan)
     SELECT ?1, ?2, ?3, ?4, ?5, ?9
     WHERE (?8 = '' OR (EXISTS (SELECT 1 FROM command_radio AS voice JOIN chat_lines AS original ON original.id=voice.source
        WHERE voice.id=?8 AND original.author_id=?2 AND voice.audience IS NULL AND json_extract(voice.room,'$[0]')='attachment'
          AND json_extract(voice.room,'$[1]')=?2 AND voice.sent_at=?4)
        AND NOT EXISTS (SELECT 1 FROM command_contacts WHERE account_id=?2 AND pilot=?1 AND (muted=1 OR cooldown>?4))))
       AND NOT EXISTS (SELECT 1 FROM command_flights AS flight WHERE flight.until > ?4
        AND (flight.owner = ?2 OR flight.company = (SELECT company_id FROM company_members WHERE account_id = ?2)))
       AND (SELECT count(*) FROM command_duty WHERE owner = ?2 AND until > ?4 AND pilot != ?7) < ?6
       AND (SELECT count(*) FROM command_duty WHERE owner = ?2 AND until > ?4 AND pilot != ?7) <
          4 - max(1, (SELECT count(*) FROM company_members WHERE company_id =
            (SELECT company_id FROM company_members WHERE account_id = ?2)))
       AND NOT EXISTS (SELECT 1 FROM command_flights, json_each(command_flights.pilots) WHERE until > ?4 AND value = ?1)
       AND (?3 = 0 OR EXISTS (SELECT 1 FROM command_preferences WHERE account_id = ?2 AND fill = 1))
       AND NOT EXISTS (SELECT 1 FROM command_contacts WHERE pilot = ?1 AND bond = 'blocked'
         AND (account_id = ?2 OR account_id IN (SELECT account_id FROM company_members WHERE company_id =
            (SELECT company_id FROM company_members WHERE account_id = ?2))))
       AND NOT EXISTS (SELECT 1 FROM company_members JOIN companies ON companies.id = company_id
         WHERE account_id = ?2 AND leader_id != ?2)
     ON CONFLICT (pilot) DO UPDATE SET owner = ?2, automatic = ?3, since = ?4, until = ?5, plan = ?9
       WHERE command_duty.until <= ?4`,
    )
    .bind(id, owner, Number(automatic), now, now + lease, free, replace, voice, leads ? '' : null);
}
