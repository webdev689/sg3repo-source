import type { Sortie } from '../../shared/crew/sortie.ts';
import type { Db } from './database.ts';
import { POPULATION } from './commandPopulation.ts';

export function validPilot(value: unknown): value is string {
  return typeof value === 'string' && /^p(?:0|[1-9]\d{0,2})$/.test(value) && Number(value.slice(1)) < POPULATION;
}

// A client cannot claim a shared tour. Only the room's paid manifest supplies IDs. Keep receipts and
// their memories in the same batch. A lost race that writes no earnings must write no history either.
export function comradeReport(
  database: Db,
  account: string,
  game: string,
  sortie: Sortie,
  said: unknown,
  body: string,
) {
  if (!Array.isArray(said)) return;
  const pilots = [...new Set(said.filter(validPilot))].slice(0, 3);
  if (!pilots.length) return;
  const where = sortie.place.slice(0, 58);
  const rescue = sortie.team.some((one) => !one.id.startsWith('other-') && one.rescued.length);
  const memory = rescue
    ? 'You got someone back on their feet at ' + where + '.'
    : sortie.primary
      ? 'We finished the ' + sortie.objective.toLowerCase() + ' at ' + where + '.'
      : 'We had to leave the job unfinished at ' + where + '.';
  return database
    .prepare(
      `INSERT OR IGNORE INTO command_actions (account_id, game, receipt, pilot, at, won, memory)
     SELECT ?1, ?2, ?3, value, ?4, ?5, ?6 FROM json_each(?7)
     WHERE EXISTS (SELECT 1 FROM earnings WHERE account_id = ?1 AND game = ?2 AND body = ?8)`,
    )
    .bind(account, game, sortie.id, sortie.at, Number(sortie.primary), memory, JSON.stringify(pilots), body);
}
