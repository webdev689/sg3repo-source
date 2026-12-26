/**
 * What missions have paid each commander, all told. The room that ran a mission adds to it here (`server/rooms/`), so
 * no page and no file has a say in it. A commander's file and crew each hold how much of it they have had, and take
 * the rest as they are next read: neither can lose any of it, or have any of it twice, whichever is written last.
 */

import type { MissionEarnings } from '../../shared/crew/crewOwner.ts';
import { REPORTS_MOST } from '../../shared/crew/debrief.ts';
import { sortieOf } from '../../shared/crew/sortie.ts';
import { type Db, keepBeside } from './database.ts';

export interface Earnings extends MissionEarnings {
  readonly credits: number;
  readonly alloy: number;
  /** Retry receipts outlive the much larger inventories attached to recent reports. */
  readonly receipts?: readonly string[];
}

/** The last missions kept, the newest last. The crew settles each as the room asks for it once it has paid. */
const SORTIES_MOST = 3;
const TRIES = 3;
/** The most a file's bank holds of anything, as the rules count it. */
const MOST = 0xffffffff;

const whole = (value: unknown): number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? Math.min(value, MOST) : 0;

/** What `body` says, the row as it is kept, or nothing yet. */
export const earningsOf = (body: string | null | undefined): Earnings =>
  body ? (JSON.parse(body) as Earnings) : { credits: 0, alloy: 0, shards: 0, sorties: [] };

/** Adds what a mission left the commander `account` has in `game` with, its JSON (`server/rooms/missionPay.ts`), once;
 *  false for one who is deleted, whoever has their slot since, or for what is no mission's pay. */
export async function pay(database: Db, account: string, game: string, paid: string): Promise<boolean> {
  const said = JSON.parse(paid) as Record<string, unknown>,
    sortie = sortieOf(said['sortie']);
  if (!sortie) return false;
  for (let tries = 0; tries < TRIES; tries++) {
    const row = await database
      .prepare(
        `SELECT json_extract(saves.body, '$.alias') AS alias, earnings.body AS body FROM saves
         LEFT JOIN earnings ON earnings.account_id = saves.account_id AND earnings.game = saves.game
         WHERE saves.account_id = ?1 AND saves.game = ?2`,
      )
      .bind(account, game)
      .first<{ alias: string | null; body: string | null }>();
    if (!row || row.alias !== said['alias']) return false;
    const had = earningsOf(row.body);
    const receipts = had.receipts ?? had.sorties.map(({ id }) => id);
    if (receipts.includes(sortie.id)) return true;
    const sum = (kind: 'credits' | 'alloy' | 'shards') => Math.min(MOST, had[kind] + whole(said[kind]));
    const next: Earnings = {
      ...{ credits: sum('credits'), alloy: sum('alloy'), shards: sum('shards') },
      sorties: [...had.sorties, sortie].slice(-SORTIES_MOST),
      receipts: [...receipts, sortie.id].slice(-REPORTS_MOST),
    };
    if (await keepBeside(database, 'earnings', account, game, JSON.stringify(next), row.body)) return true;
  }
  // The room asks again: it is as an outage to it.
  throw new Error('what a mission paid could not be added');
}

/** A commander's `file`, its JSON, with what missions have paid since it was written in its bank. */
export function paidUp(file: string, body: string | null | undefined): string {
  const { credits, alloy } = earningsOf(body);
  if (!credits && !alloy) return file;
  const said = JSON.parse(file) as { haul?: { bank?: Record<'credits' | 'alloy', number>; paid?: number[] } },
    { haul } = said,
    [had = 0, held = 0] = haul?.paid ?? [];
  if (had === credits && held === alloy) return file;
  const bank = {
    ...haul?.bank,
    credits: Math.min(MOST, (haul?.bank?.credits ?? 0) + Math.max(0, credits - had)),
    alloy: Math.min(MOST, (haul?.bank?.alloy ?? 0) + Math.max(0, alloy - held)),
  };
  return JSON.stringify({ ...said, haul: { ...haul, bank, paid: [credits, alloy] } });
}
