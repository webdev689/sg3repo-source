/**
 * What missions have paid each commander, all told. The room that ran a mission adds to it here (`server/rooms/`), so
 * no page and no file has a say in it. A commander's file and crew each hold how much of it they have had, and take
 * the rest as they are next read: neither can lose any of it, or have any of it twice, whichever is written last.
 */

import type { MissionEarnings } from '../../shared/crew/crewOwner.ts';
import { sortieOf } from '../../shared/crew/sortie.ts';
import { type Db, keepBeside } from './database.ts';

export interface Earnings extends MissionEarnings {
  readonly credits: number;
  readonly alloy: number;
}

/** The last missions kept, the newest last. A crew settles them at its next ask, and every mission begins with one. */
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
 *  false for one who is deleted, or for what is no mission's pay. */
export async function pay(database: Db, account: string, game: string, paid: string): Promise<boolean> {
  const said = JSON.parse(paid) as Record<string, unknown>,
    sortie = sortieOf(said['sortie']);
  if (!sortie) return false;
  for (let tries = 0; tries < TRIES; tries++) {
    const row = await database
      .prepare('SELECT body FROM earnings WHERE account_id = ?1 AND game = ?2')
      .bind(account, game)
      .first<{ body: string }>();
    const had = earningsOf(row?.body);
    if (had.sorties.some(({ id }) => id === sortie.id)) return true;
    const sum = (kind: 'credits' | 'alloy' | 'shards') => Math.min(MOST, had[kind] + whole(said[kind]));
    const next: Earnings = {
      ...{ credits: sum('credits'), alloy: sum('alloy'), shards: sum('shards') },
      sorties: [...had.sorties, sortie].slice(-SORTIES_MOST),
    };
    if (await keepBeside(database, 'earnings', account, game, JSON.stringify(next), row?.body ?? null)) return true;
  }
  return false;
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
