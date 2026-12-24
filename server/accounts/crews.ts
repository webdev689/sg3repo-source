/**
 * Each commander's crew, gear and purchases, for their player's own page. The desks of Sol Court run here, on this
 * clock and at these prices: a page says only what it wants, and is answered with the crew as it is then. The room
 * writes the commander's save and this writes the crew, so neither overwrites the other.
 */

import { settleMission, syncCrew } from '../../shared/crew/commanderCrew.ts';
import { orderOf, runOrder } from '../../shared/crew/crewOrder.ts';
import { type CommanderFile, type CrewOwner, crewOwner } from '../../shared/crew/crewOwner.ts';
import { type Fit, fitOf, muster } from '../../shared/crew/muster.ts';
import type { Roster } from '../../shared/crew/recruitRoster.ts';
import { type RecruitStore, stale } from '../../shared/crew/recruitSave.ts';
import type { Sortie } from '../../shared/crew/sortie.ts';
import { crewKeys } from '../../shared/crew/starfarer.ts';
import { savedGame, slotOf } from '../../shared/rooms/roomNames.ts';
import type { Db } from './database.ts';
import { bodyOf, json, refused } from './http.ts';
import { inCity } from './places.ts';
import type { Asked } from './routes.ts';
import type { Session } from './sessions.ts';

/** The most a crew holds, characters of its JSON: one with every berth filled and every weapon bought is 15,000. */
export const CREW_MOST = 262_144;
/** How often an ask is done again as another of the same account's was kept meanwhile. */
const TRIES = 3;

/** A crew as it is now, its JSON, or null for a commander who has none; and why what was asked was not done. */
interface CrewSaid {
  readonly crew: string | null;
  readonly refused: string | null;
}

/** Keeps `body` as the crew of the commander `account` has in `game`, unless it is no longer `before`. */
async function keepCrew(database: Db, account: string, game: string, body: string, before: string | null) {
  const kept = await database
    .prepare(
      `INSERT INTO crews (account_id, game, body) SELECT account_id, game, ?3 FROM saves WHERE account_id = ?1 AND game = ?2
       ON CONFLICT (account_id, game) DO UPDATE SET body = excluded.body WHERE crews.body IS ?4`,
    )
    .bind(account, game, body, before)
    .run();
  return kept.meta.changes > 0;
}

/** What is done with a crew as it is then, which throws in words why it is not. */
type CrewAct = (open: () => RecruitStore, owner: CrewOwner) => void;

/** The crew of the commander `account` has in `slot`, enlisted as their file first names a foundry and paid what their
 *  missions earned since, after doing `act` where one is given. */
async function crewOf(
  database: Db,
  account: string,
  slot: number,
  now: number,
  act: CrewAct | null = null,
): Promise<CrewSaid> {
  const game = savedGame(slot);
  for (let tries = 0; tries < TRIES; tries++) {
    const row = await database
      .prepare(
        `SELECT saves.body AS file, crews.body AS crew FROM saves
         LEFT JOIN crews ON crews.account_id = saves.account_id AND crews.game = saves.game
         WHERE saves.account_id = ?1 AND saves.game = ?2`,
      )
      .bind(account, game)
      .first<{ file: string; crew: string | null }>();
    const owner = row && crewOwner(JSON.parse(row.file) as CommanderFile);
    if (!owner) return { crew: null, refused: act && 'This commander has no crew yet: sign with a foundry first.' };
    const { primary } = crewKeys(owner.alias);
    const kept = new Map(row.crew === null ? [] : [[primary, row.crew]]);
    const open = () => ({
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    });
    let why = syncCrew(open, owner, now).error ?? null;
    if (why === null && act) {
      try {
        act(open, owner);
      } catch (error) {
        why = error instanceof Error ? error.message : 'Could not update your crew.';
      }
    }
    const crew = kept.get(primary) ?? null;
    if (crew === null || crew === row.crew) return { crew, refused: why };
    if (crew.length > CREW_MOST) return { crew: row.crew, refused: 'Crew file too large.' };
    if (await keepCrew(database, account, game, crew, row.crew)) return { crew, refused: why };
  }
  return { crew: null, refused: stale };
}

/** Who of the crew of the commander `account` has in `slot` can go down on a mission now, those of its squad first;
 *  null for a commander with none. */
export async function fitFor(database: Db, account: string, slot: number, now: number): Promise<Fit[] | null> {
  let fit: Fit[] | null = null;
  await crewOf(database, account, slot, now, (open, { alias }) => (fit = fitOf(muster(open, alias, now))));
  return fit;
}

/** Settles what `sortie` did to the crew of the commander `account` has in `slot`, once however often it is told:
 *  whether that is done, or there is no crew to do it to. */
export async function flown(database: Db, account: string, slot: number, sortie: Sortie, now: number) {
  const settle: CrewAct = (open, { alias }) => settleMission(open, alias, sortie, now);
  const { crew, refused: why } = await crewOf(database, account, slot, now, settle);
  return why === null || (crew === null && why !== stale);
}

/** `save`, as `loadSave` gives it for `account` and `game`, with the outfits its commander's crew bought open. */
export async function dressed(database: Db, account: string, game: string, save: string): Promise<string> {
  const row = await database
    .prepare('SELECT body FROM crews WHERE account_id = ?1 AND game = ?2')
    .bind(account, game)
    .first<{ body: string }>();
  const bought = row ? ((JSON.parse(row.body) as Roster).market?.outfits ?? []) : [];
  if (!bought.length) return save;
  const file = JSON.parse(save) as { wardrobe?: { headset: number; outfit: number } };
  // A bit for each piece, as the rules read them (`Profile::has_outfit`, crates/mission/src/profile.rs).
  const outfit = bought.reduce((bits, id) => bits | (1 << id), file.wardrobe?.outfit ?? 0);
  return JSON.stringify({ ...file, wardrobe: { headset: 0, ...file.wardrobe, outfit } });
}

export async function crew({ request, deps, now }: Asked, session: Session): Promise<Response> {
  const asked = await bodyOf(request);
  const slot = slotOf(asked?.['slot']);
  if (slot === null) return refused(400, 'Name the commander whose crew it is.');
  const wanted = asked?.['order'];
  const order = wanted === undefined ? null : orderOf(wanted);
  if (wanted !== undefined && !order) return refused(400, 'Say what to ask of the crew.');
  // A counter serves those in the city alone, as the city's room says who they are. The console's desks are aboard.
  const counter = order?.desk === 'market' || order?.desk === 'recruit';
  if (counter && !(await inCity(deps.database, session.account, now)))
    return refused(409, 'Sol Court does not have you on its list yet: try again in a moment.');
  const act: CrewAct | null = order && ((open, owner) => runOrder(open, owner, order, now));
  return json(await crewOf(deps.database, session.account, slot, now, act));
}
