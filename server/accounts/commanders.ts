/**
 * An account's commanders, for its player's own page: the file each of its slots keeps, as the rooms keep them
 * (`saves.ts`), and one of them deleted. A file is handed over as it is: what it says is the game's to read.
 */

import { savedGame, slotOf, SLOTS } from '../../shared/rooms/roomNames.ts';
import type { Db } from './database.ts';
import { paidUp } from './earnings.ts';
import { bodyOf, json, refused, shown } from './http.ts';
import type { Asked } from './routes.ts';
import { deleteSave } from './saves.ts';
import type { Session } from './sessions.ts';

/** The file each slot of `account` keeps, its JSON, or null for a slot with no commander. */
async function filesOf(database: Db, account: string): Promise<(string | null)[]> {
  const { results } = await database
    .prepare(
      `SELECT game, saves.body AS body, earnings.body AS earned FROM saves
       LEFT JOIN earnings USING (account_id, game) WHERE account_id = ?1`,
    )
    .bind(account)
    .all<{ game: string; body: string; earned: string | null }>();
  const kept = new Map(results.map(({ game, body, earned }) => [game, paidUp(body, earned)]));
  return Array.from({ length: SLOTS }, (_none, slot) => kept.get(savedGame(slot)) ?? null);
}

const answer = async (database: Db, session: Session): Promise<Response> =>
  json({ account: shown(session), files: await filesOf(database, session.account) });

export const commanders = ({ deps }: Asked, session: Session): Promise<Response> => answer(deps.database, session);

/** Deletes the commander in one slot, and answers what the slots keep now. */
export async function deleteCommander({ request, deps }: Asked, session: Session): Promise<Response> {
  const slot = slotOf((await bodyOf(request))?.['slot']);
  if (slot === null) return refused(400, 'Name the commander to delete.');
  await deleteSave(deps.database, session.account, savedGame(slot));
  return answer(deps.database, session);
}
