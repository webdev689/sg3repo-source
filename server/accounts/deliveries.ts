import { DELIVERY_LIMIT, isParcel, type Parcel, type Receipt } from '../../shared/crew/deliveries.ts';
import { projectedWallet } from '../../shared/crew/commanderCrew.ts';
import { crewOwner } from '../../shared/crew/crewOwner.ts';
import type { Roster } from '../../shared/crew/recruitRoster.ts';
import { addCurrency } from '../../shared/loot.ts';
import { savedGame, slotOf } from '../../shared/rooms/roomNames.ts';
import { type Db, keepBeside } from './database.ts';
import { type Earnings, earningsOf, paidUp, type Profile } from './earnings.ts';

export interface Recipient {
  readonly account: string;
  readonly slot: number;
  readonly alias: string;
  readonly seed: number;
}

/** Trusted service binding only. A receipt and its deposit are one compare-and-swap with the same
 * preconditions as a mission payment. A retried operation either sees its exact receipt or fails. */
export async function deliver(database: Db, recipient: Recipient, parcel: Parcel, now: number): Promise<Receipt> {
  const { account, slot, alias, seed } = recipient;
  if (
    slotOf(slot) === null ||
    !account ||
    !alias ||
    !Number.isSafeInteger(seed) ||
    !isParcel(parcel) ||
    !Number.isSafeInteger(now) ||
    now <= 0 ||
    now > 8.64e15
  )
    throw Error('Invalid delivery.');
  const game = savedGame(slot);
  const { id, subject, body, credits, shards, alloy } = parcel;
  const receipt: Receipt = { id, subject, body, credits, shards, alloy, at: now };
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await database
      .prepare(
        `SELECT s.body AS file, e.body AS body, c.body AS crew FROM saves AS s
         LEFT JOIN crews AS c USING (account_id, game)
         LEFT JOIN earnings AS e USING (account_id, game)
         WHERE s.account_id = ?1 AND s.game = ?2`,
      )
      .bind(account, game)
      .first<{ file: string; body: string | null; crew: string | null }>();
    const profile = row && (JSON.parse(row.file) as Profile);
    if (!row || !profile || profile.alias !== alias || profile.intro?.seed !== seed || !crewOwner(profile))
      throw Error('Commander unavailable.');
    const had = earningsOf(row.body);
    const receipts = had.deliveries ?? [];
    const previous = receipts.find((entry) => entry.id === id);
    if (previous) {
      if (
        previous.subject !== subject ||
        previous.body !== body ||
        previous.credits !== credits ||
        previous.alloy !== alloy ||
        previous.shards !== shards
      )
        throw Error('Delivery ID already used.');
      return previous;
    }
    if (receipts.length >= DELIVERY_LIMIT) throw Error('Delivery log is full.');
    // The Credits stay on the receipt, out of what missions paid: a commander's level is read from that.
    const next: Earnings = {
      ...had,
      shards: addCurrency(had.shards, shards),
      alloy: addCurrency(had.alloy, alloy),
      deliveries: [receipt, ...receipts],
    };
    const earned = JSON.stringify(next);
    const owner = crewOwner(JSON.parse(paidUp(row.file, earned)) as Profile, next);
    if (!owner) throw Error('Commander unavailable.');
    projectedWallet(row.crew ? (JSON.parse(row.crew) as Roster) : null, owner);
    if (await keepBeside(database, 'earnings', account, game, earned, row.body, row.file, undefined, row.crew))
      return receipt;
  }
  throw Error('Retry the unconfirmed delivery with the same ID.');
}
