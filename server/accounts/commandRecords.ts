import type { Deeds } from '../../shared/crew/titleTasks.ts';
import type { Sortie } from '../../shared/crew/sortie.ts';
import type { Db } from './database.ts';
import { validPilot } from '../../shared/commanders.ts';
import { ACTS, CUES } from '../../shared/minds/cues.ts';
import { minds } from '../../shared/minds/door.ts';
import type { Lived } from '../../shared/minds/life.ts';
import { PLAIN } from '../../shared/minds/natures.ts';
import { playerNumber } from '../../shared/minds/people.ts';
import { encounter } from './commandEncounter.ts';
import { impression } from './commandMemory.ts';
import { returnedPay } from './commandReturns.ts';
export { validPilot };

/** How sure an AI commander has become that this player comes for whoever is down, 0 to 100, as the mission left them.
 *  Nothing where they know nothing of it, where nobody can read them, or where the player was not there to be seen. */
function expects(account: string, pilot: string, life: Lived | undefined): number | undefined {
  const seat = life?.party.seats.indexOf(playerNumber(account)) ?? -1;
  if (!life || seat < 0) return undefined;
  const [act, who] = [ACTS.COMES, CUES.WHO + seat];
  try {
    const mind = minds()?.open(life.mind, PLAIN, (mind) =>
      mind.links().some((link) => link.act === act && link.cue === who) ? mind.expect(act, [who]).came[1] : undefined,
    );
    if (mind?.said !== undefined) return Math.round(Math.max(0, Math.min(1, mind.said)) * 100);
  } catch (error) {
    // What a mission paid is kept whatever becomes of a mind.
    console.error('What ' + pilot + ' makes of a player could not be read:', error);
  }
  return undefined;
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
  pads?: unknown,
  began?: number,
  payments?: unknown,
  shared?: { alloy: unknown; shards: unknown; deeds?: Deeds | null },
) {
  if (!Array.isArray(said)) return;
  const pilots = [...new Set(said.filter(validPilot))].slice(0, 3);
  // A borrowed body carries no private career. Only a human with a soldier of their own
  // can be a witness, and the room cannot have sent more pilots than foreign pads.
  const foreign = sortie.team.filter((one, pad) => one.id === 'other-' + pad);
  if (!pilots.length || pilots.length > foreign.length || !sortie.team.some((one) => !one.id.startsWith('other-')))
    return;
  // Match the crew's debrief. Completing the primary objective still pays something after a wipe.
  const won = sortie.primary && sortie.team.some(({ status }) => status === 'standing');
  // Earlier rooms sent the roster alone. Never match a pilot to a soldier by array order or by name.
  const marked =
    Array.isArray(pads) &&
    pilots.length === said.length &&
    pads.length === pilots.length &&
    new Set(pads).size === pads.length &&
    pads.every((pad) => typeof pad === 'number' && Number.isInteger(pad) && sortie.team[pad]?.id === 'other-' + pad);
  // Once a room supplies private payments it must also identify the exact pads.
  // Do not let an invalid witness claim the permanent receipt before a valid one.
  if (payments !== undefined && !marked) return;
  const notes = pilots.flatMap((pilot, index) => {
    const visitor = marked ? sortie.team[Number(pads[index])] : undefined;
    const note = impression(sortie, visitor);
    const payment =
      marked && visitor && payments !== undefined
        ? returnedPay(pilot, Number(pads[index]), sortie, payments, shared?.deeds)
        : undefined;
    if (
      payments !== undefined &&
      (!payment || !shared || payment.alloy !== shared.alloy || payment.shards !== shared.shards)
    )
      return [];
    const trusts = expects(account, pilot, payment?.life);
    return [
      {
        pilot,
        ...(began !== undefined && Number.isSafeInteger(began) && began <= sortie.at && { began }),
        ...note,
        ...(trusts !== undefined && { expects: trusts }),
        ...(payment &&
          note.result && { result: { ...note.result, ...(payment.drill && { drill: payment.drill }), payment } }),
        encounter: encounter(game, sortie, visitor),
      },
    ];
  });
  if (!notes.length) return;
  return database
    .prepare(
      `INSERT OR IGNORE INTO command_actions (account_id, game, receipt, pilot, at, won, memory, episode)
     SELECT ?1, ?2, ?3, json_extract(value, '$.pilot'), ?4, ?5, json_extract(value, '$.text'), value FROM json_each(?6)
     WHERE changes() = 1 AND EXISTS (SELECT 1 FROM earnings WHERE account_id = ?1 AND game = ?2 AND body = ?7)`,
    )
    .bind(account, game, sortie.id, sortie.at, Number(won), JSON.stringify(notes), body);
}
