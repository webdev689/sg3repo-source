/**
 * Each commander's crew, gear and purchases, for their player's own page. The desks of Sol Court run here, on this
 * clock and at these prices: a page says only what it wants, and is answered with the crew as it is then. The room
 * writes the commander's save and this writes the crew, so neither overwrites the other.
 */

import type { Deliveries } from '../../shared/crew/deliveries.ts';
import { syncCrew } from '../../shared/crew/commanderCrew.ts';
import { type CrewOrder, orderOf, runOrder } from '../../shared/crew/crewOrder.ts';
import { crewOwner } from '../../shared/crew/crewOwner.ts';
import { withOutfits } from '../../shared/crew/look.ts';
import { stale } from '../../shared/crew/recruitSave.ts';
import { crewKeys } from '../../shared/crew/starfarer.ts';
import { recordAt, type TitleRecord } from '../../shared/crew/titleTasks.ts';
import { savedGame, slotOf } from '../../shared/rooms/roomNames.ts';
import { type Db, keepBeside } from './database.ts';
import { earningsOf, paidUp, type Profile, titlesOf } from './earnings.ts';
import { bodyOf, json, refused } from './http.ts';
import { inCity } from './places.ts';
import type { Asked } from './routes.ts';
import type { Session } from './sessions.ts';

/** The most a crew holds, characters of its JSON, a few of them of more than one byte: a row holds 2,000,000 bytes. One
 *  with every berth filled and every weapon bought is 15,000, and each of its fallen some 350 more.
 *  shortcut: about 4,000 fallen fill it, and no mission settles after; give the memorial a table before then. */
export const CREW_MOST = 1_500_000;
/** How often an ask is done again as another of the same account's was kept meanwhile. */
const TRIES = 3;
const atRelay = (order: CrewOrder | null) => order?.desk === 'market' && order.id === 'atelier';
const atCounter = (order: CrewOrder | null) => order?.desk === 'market' || order?.desk === 'recruit';

/** A crew as it is now, its JSON, or null for a commander who has none; why what was asked was not done; and how far
 *  their commander's titles are. */
interface CrewSaid {
  readonly deliveries?: Deliveries;
  readonly crew: string | null;
  readonly refused: string | null;
  readonly titles: TitleRecord;
}

/** The crew of the commander `account` has in `slot`, enlisted as their file first names a foundry and paid what their
 *  missions earned since, after doing `order` where one is given. */
export async function crewOf(
  database: Db,
  account: string,
  slot: number,
  now: number,
  order: CrewOrder | null = null,
  // A caller committing another order beside this crew must recheck the
  // same save and mission settlement that produced it, even if no crew changed.
  observe?: (file: string, earned: string | null) => void,
): Promise<CrewSaid> {
  const game = savedGame(slot);
  let titles = recordAt(0);
  for (let tries = 0; tries < TRIES; tries++) {
    const row = await database
      .prepare(
        `SELECT saves.body AS file, crews.body AS crew, earnings.body AS earned FROM saves
         LEFT JOIN crews ON crews.account_id = saves.account_id AND crews.game = saves.game
         LEFT JOIN earnings ON earnings.account_id = saves.account_id AND earnings.game = saves.game
         WHERE saves.account_id = ?1 AND saves.game = ?2`,
      )
      .bind(account, game)
      .first<{ file: string; crew: string | null; earned: string | null }>();
    if (order && tries > 0 && !row?.crew) return { crew: null, refused: stale, titles };
    const file = row && (JSON.parse(paidUp(row.file, row.earned)) as Profile);
    const earned = earningsOf(row?.earned);
    if (file) titles = titlesOf(file, earned);
    const owner = file && crewOwner(file, earned);
    if (!owner)
      return { crew: null, refused: order && 'This commander has no crew yet: pledge to a Foundry first.', titles };
    observe?.(row.file, row.earned);
    const mail = earned.deliveries?.length ? { deliveries: { alias: owner.alias, receipts: earned.deliveries } } : {};
    const { primary } = crewKeys(owner.alias);
    const kept = new Map(row.crew === null ? [] : [[primary, row.crew]]);
    const open = () => ({
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    });
    let why = syncCrew(open, owner, now).error ?? null;
    if (why === null && order) {
      try {
        runOrder(open, owner, order, now);
      } catch (error) {
        why = error instanceof Error ? error.message : 'Could not update your crew.';
      }
    }
    const crew = kept.get(primary) ?? null;
    if (crew === null || crew === row.crew) return { crew, refused: why, titles, ...mail };
    if (crew.length > CREW_MOST) return { crew: row.crew, refused: 'Crew file too large.', titles };
    const counter = atCounter(order) ? { slot, now, relay: atRelay(order) } : undefined;
    if (await keepBeside(database, 'crews', account, game, crew, row.crew, row.file, counter, row.earned))
      return { crew, refused: why, titles, ...mail };
  }
  return { crew: null, refused: stale, titles };
}

/** A commander's file, its JSON, with the `outfits` their crew bought open: a list of numbers as JSON, or null. */
export function dressed(save: string, outfits: string | null): string {
  return withOutfits(save, JSON.parse(outfits ?? '[]') as number[]);
}

export async function crew({ request, deps, now }: Asked, session: Session): Promise<Response> {
  const asked = await bodyOf(request);
  const slot = slotOf(asked?.['slot']);
  if (slot === null) return refused(400, 'Name the commander whose crew it is.');
  const wanted = asked?.['order'];
  // A late receipt check never opens a desk, executes an order or changes a balance.
  const receipt = asked?.['receipt'];
  if (receipt !== undefined) {
    if (wanted !== undefined || typeof receipt !== 'string' || !receipt || receipt.length > 64)
      return refused(400, 'Name one mission receipt.');
    const row = await deps.database
      .prepare('SELECT body FROM earnings WHERE account_id = ?1 AND game = ?2')
      .bind(session.account, savedGame(slot))
      .first<{ body: string }>();
    const earned = earningsOf(row?.body);
    return json({ paid: (earned.receipts ?? earned.sorties).some(({ id }) => id === receipt) });
  }
  const order = wanted === undefined ? null : orderOf(wanted);
  if (wanted !== undefined && !order) return refused(400, 'Say what to ask of the crew.');
  // Only the Atelier also accepts an orbit lease for this exact slot.
  if (atCounter(order) && !(await inCity(deps.database, session.account, slot, now, atRelay(order))))
    return refused(
      409,
      atRelay(order)
        ? 'Waiting for the terminal to connect. Try again shortly.'
        : 'Sol Court does not have you on its list yet: try again in a moment.',
    );
  // With the time it was read at, by which the page works out the desks' day and an injury's end.
  return json({ ...(await crewOf(deps.database, session.account, slot, now, order)), now });
}
