import type { Sortie } from '../../shared/crew/sortie.ts';
import type { Db } from './database.ts';
import { validPilot } from '../../shared/commanders.ts';
import { impression } from './commandMemory.ts';
export { validPilot };

// A client cannot claim a shared tour. Only the room's paid manifest supplies IDs. Keep receipts and
// their memories in the same batch. A lost race that writes no earnings must write no history either.
export function comradeReport(
  database: Db,
  account: string,
  game: string,
  sortie: Sortie,
  said: unknown,
  body: string,
  pads?: unknown,
) {
  if (!Array.isArray(said)) return;
  const pilots = [...new Set(said.filter(validPilot))].slice(0, 3);
  if (!pilots.length) return;
  // Earlier rooms sent the roster alone. Never match a pilot to a soldier by array order or by name.
  const marked =
    Array.isArray(pads) &&
    pilots.length === said.length &&
    pads.length === pilots.length &&
    new Set(pads).size === pads.length &&
    pads.every((pad) => typeof pad === 'number' && Number.isInteger(pad) && sortie.team[pad]?.id === 'other-' + pad);
  const notes = pilots.map((pilot, index) => ({
    pilot,
    ...impression(sortie, marked ? sortie.team[Number(pads[index])] : undefined),
  }));
  return database
    .prepare(
      `INSERT OR IGNORE INTO command_actions (account_id, game, receipt, pilot, at, won, memory, episode)
     SELECT ?1, ?2, ?3, json_extract(value, '$.pilot'), ?4, ?5, json_extract(value, '$.text'), value FROM json_each(?6)
     WHERE EXISTS (SELECT 1 FROM earnings WHERE account_id = ?1 AND game = ?2 AND body = ?7)`,
    )
    .bind(account, game, sortie.id, sortie.at, Number(sortie.primary), JSON.stringify(notes), body);
}
