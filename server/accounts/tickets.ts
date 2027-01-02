/**
 * One-time join tickets. A room never holds a player's session token, which works on the whole API: the page asks for
 * a ticket naming the room, shows it to the room, and the room redeems it through its service binding to learn whose
 * it is. A ticket is kept only as its hash, lasts a minute, is spent the first time a room shows it, and goes with
 * its session.
 */

import { COURT, VESSEL } from '../../shared/rooms/roomNames.ts';
import { glyphsOf } from './glyphs.ts';
import type { Db, Statement } from './database.ts';
import { MINUTE } from './limits.ts';
import { hashOf, randomToken } from './secrets.ts';

/** How long a ticket waits to be redeemed: long enough to open a socket to the room, too short to keep. */
export const TICKET_MS = MINUTE;
/** A room's name, as the rooms' addresses take it. */
export const ROOM = /^[a-z0-9-]{1,128}$/;
const TICKET = /^[0-9a-f]{64}$/;

/** Who a redeemed ticket belongs to: the account, its username (null for a guest), and which of its commander slots
 *  it joins with. */
export interface Redeemed {
  readonly account: string;
  readonly name: string | null;
  readonly slot: number;
  readonly glyphs?: readonly number[];
}

/** A new ticket for a session to join a room with the commander in `slot`. */
export async function newTicket(
  database: Db,
  sessionHash: string,
  room: string,
  slot: number,
  now: number,
  arrival: Statement[] = [],
): Promise<string> {
  const ticket = randomToken();
  const issue = database
    .prepare('INSERT INTO tickets (ticket_hash, session_hash, room, expires_at, slot) VALUES (?1, ?2, ?3, ?4, ?5)')
    .bind(await hashOf(ticket), sessionHash, room, now + TICKET_MS, slot);
  // If the session has ended, a rejected ticket must roll back the deck changes with it.
  if (arrival.length) await database.batch([...arrival, issue]);
  else await issue.run();
  return ticket;
}

/** Spends a ticket a room shows: whose it is if it names this room and has not expired, else null. It is spent
 *  either way, at once and once: a second showing, anywhere, finds nothing. */
export async function redeem(database: Db, ticket: string, room: string, now: number): Promise<Redeemed | null> {
  if (!TICKET.test(ticket)) return null;
  // Whose it is, its session says: read as the ticket is spent, since the player waits for each trip to the database.
  const spent = await database
    .prepare(
      `DELETE FROM tickets WHERE ticket_hash = ?1 RETURNING room, expires_at, slot,
         (SELECT account_id FROM sessions WHERE token_hash = session_hash) AS account,
         (SELECT username FROM sessions JOIN accounts ON accounts.id = account_id WHERE token_hash = session_hash) AS name`,
    )
    .bind(await hashOf(ticket))
    .first<{ room: string; expires_at: number; slot: number; account: string | null; name: string | null }>();
  if (!spent || spent.room !== room || spent.expires_at <= now || spent.account === null) return null;
  const { account, name, slot } = spent;
  const signed = { account, name, slot };
  if (room !== COURT && !room.startsWith(VESSEL + '-')) return signed;
  // The client picks from the grants. Never accept the list itself from the page or a save.
  return { ...signed, glyphs: await glyphsOf(database, account, slot) };
}
