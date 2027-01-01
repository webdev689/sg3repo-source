import { destinations } from '../../shared/union/catalog.ts';
// Only the room knows who was still fighting at the end. Bind its witnesses to their
// original saves. The crew's first verified payment carries one shared receipt.
import type { Deeds } from '../../shared/crew/titleTasks.ts';
import type { Sortie } from '../../shared/crew/sortie.ts';
import { savedGame, slotOf } from '../../shared/rooms/roomNames.ts';
import type { Db } from './database.ts';
import { DAY } from './unionStore.ts';

export function unionFlight(
  database: Db,
  account: string,
  game: string,
  sortie: Sortie,
  said: Record<string, unknown>,
  deeds: Deeds,
  body: string,
) {
  const { front, witnesses, relief } = said;
  if (deeds.region !== front || !Array.isArray(witnesses) || witnesses.length > 4) return;
  const planet = deeds.region.split('/')[0]!;
  if (!destinations.includes(planet) || sortie.id.length > 251) return;
  const present = witnesses.flatMap((row: unknown) => {
    if (!row || typeof row !== 'object') return [];
    const { account, slot, alias, seed } = row as Record<string, unknown>;
    const place = slotOf(slot);
    if (
      typeof account !== 'string' ||
      place === null ||
      typeof alias !== 'string' ||
      !(seed === null || Number.isInteger(seed))
    )
      return [];
    return [{ account, game: savedGame(place), alias, seed }];
  });
  if (!present.some((row) => row.account === account && row.game === game)) return;
  const pilots = Array.isArray(relief)
    ? relief
        .filter(
          (value: unknown) => typeof value === 'string' && /^p\d{1,3}$/.test(value) && Number(value.slice(1)) < 500,
        )
        .slice(0, 4)
    : [];
  if (present.length + pilots.length > 4) return;
  const mission = {
    key: 'live-' + sortie.id,
    day: Math.floor(sortie.at / DAY),
    planet,
    // Completing the primary objective alone does not attest to extraction.
    won: deeds.won,
    hard: deeds.level >= 2,
    rescues: sortie.team.reduce((total, one) => total + one.rescued.length, 0),
  };
  return database
    .prepare(
      `INSERT OR IGNORE INTO union_events(receipt,body)
 SELECT ?4,json_set(?5,'$.members',json((SELECT json_group_array(actor) FROM (
 SELECT h.actor AS actor FROM json_each(?6) AS w
 JOIN union_handles h ON h.account_id=json_extract(w.value,'$.account') AND h.game=json_extract(w.value,'$.game')
 JOIN saves s ON s.account_id=h.account_id AND s.game=h.game
 WHERE CASE WHEN json_valid(s.body) THEN json_extract(s.body,'$.alias')=json_extract(w.value,'$.alias')
 AND json_extract(s.body,'$.intro.seed') IS json_extract(w.value,'$.seed') END
 UNION SELECT value FROM json_each(?7)))))
 WHERE EXISTS(SELECT 1 FROM earnings WHERE account_id=?1 AND game=?2 AND body=?3)
 AND NOT EXISTS(SELECT 1 FROM union_receipts WHERE receipt=?4) AND EXISTS(SELECT 1 FROM union_clock WHERE enabled=1)`,
    )
    .bind(account, game, body, mission.key, JSON.stringify(mission), JSON.stringify(present), JSON.stringify(pilots));
}
