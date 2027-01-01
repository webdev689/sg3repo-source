import { games, playingGame } from './unionTags.ts';
/**
 * The account behind a live session speaks under its own name. A channel selects a membership query,
 * never a client-supplied room. The reader, writer and report queue all use that same audience.
 */
import {
  CHAT_CHANNELS,
  CHAT_LENGTH,
  CHAT_LINES,
  type ChatChannel,
  type ChatFeed,
  type ChatLine,
  cleanLine,
} from '../../shared/chat.ts';
import { currentFlight } from './commandFlights.ts';
import { radio, radioStatus, radioHistory, radioTarget, reportRadio, type Transmission } from './commandRadio.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { AWAY_MS } from './companies.ts';
import type { Db } from './database.ts';
import { bodyOf, json, refused } from './http.ts';
import { HOUR, MINUTE } from './limits.ts';
import type { Asked } from './routes.ts';
import { hashOf } from './secrets.ts';
import type { Session } from './sessions.ts';

const RECENT = 15 * MINUTE;
const REVIEW = 30 * 24 * HOUR;

/** The city room takes precedence over an orbit heartbeat that may linger after landing. A passenger
 *  who left their Company cannot use that vessel's last heartbeat. A private line names the seats of
 *  its recipients, independent of clock skew and the order that delayed requests reach the database. */
const PRESENT: Record<ChatChannel, string> = {
  court: `SELECT json_array('court', copy) AS room, NULL AS seat, NULL AS audience, NULL AS planet FROM places
    WHERE account_id = ?1 AND slot >= 0 AND until > ?2`,
  orbit: `SELECT json_array('orbit', planet, copy) AS room, NULL AS seat, NULL AS audience, planet FROM orbits
    WHERE account_id = ?1 AND slot >= 0 AND until > ?2
      AND (ship = ?1 OR EXISTS (SELECT 1 FROM company_members JOIN companies ON companies.id = company_id
        WHERE company_members.account_id = ?1 AND companies.leader_id = orbits.ship))
      AND NOT EXISTS (SELECT 1 FROM places WHERE account_id = ?1 AND slot >= 0 AND until > ?2)`,
  company: `WITH deployed AS (
      SELECT receipt, pilots, inactive FROM command_flights AS flight WHERE ${currentFlight}
        ORDER BY flight.until DESC, flight.receipt DESC LIMIT 1
    ), attached AS (
      SELECT value AS pilot, receipt AS since FROM deployed, json_each(pilots)
        WHERE value NOT IN (SELECT value FROM json_each(inactive))
          AND value NOT IN (SELECT pilot FROM command_contacts WHERE account_id = ?1 AND bond = 'blocked')
      UNION ALL SELECT pilot, since FROM command_duty WHERE owner = ?1 AND until > ?2
        AND NOT EXISTS (SELECT 1 FROM deployed)
    ), present AS (
      SELECT company_id, account_id, seat FROM company_members JOIN chat_seats USING (account_id)
      JOIN seen USING (account_id) WHERE seen_at >= ?2 - ${AWAY_MS}
        AND company_id = (SELECT company_id FROM company_members WHERE account_id = ?1) ORDER BY seat)
    SELECT json_array('company', company_id) AS room, seat,
      (SELECT json_group_array(seat) FROM present) AS audience, NULL AS planet FROM present
    WHERE account_id = ?1 AND ((SELECT count(*) FROM present) >= 2 OR
       (EXISTS (SELECT 1 FROM command_hosts WHERE account_id = ?1 AND company_id = present.company_id)
         AND EXISTS (SELECT 1 FROM attached)))
    UNION ALL SELECT json_array('attachment', ?1, json_group_array(json_array(pilot, since) ORDER BY pilot)), NULL, NULL, NULL
      FROM attached WHERE NOT EXISTS (SELECT 1 FROM company_members WHERE account_id = ?1) HAVING count(*) > 0`,
};

interface Place {
  readonly room: string;
  readonly audience: string | null;
  readonly planet: string | null;
  readonly enabled?: number;
  readonly prompt?: string | null;
}

const scopeFor = (hash: string, { room, audience }: Place) => hashOf(JSON.stringify([hash, room, audience]));
const changed = () => refused(409, 'That channel is unavailable or has changed. Reopen it before sending.');

/** No line passes a block in either direction. Reporting also takes that line out of the reporter's feed. */
const VISIBLE = `line.sent_at > ?2 - ${RECENT}
  AND (here.seat IS NULL OR here.seat IN (SELECT value FROM json_each(line.audience)))
  AND NOT EXISTS (SELECT 1 FROM blocks WHERE blocker_id = ?1 AND blocked_id = line.author_id)
  AND NOT EXISTS (SELECT 1 FROM blocks WHERE blocker_id = line.author_id AND blocked_id = ?1)
  AND NOT EXISTS (SELECT 1 FROM chat_reports WHERE reporter_id = ?1 AND line_id = line.id)`;

/** Each limit is part of the insert. Parallel tabs, retries and changing channels share them all. */
const ALLOWED = `NOT EXISTS (SELECT 1 FROM chat_restrictions WHERE account_id = ?1 AND until > ?2)
  AND NOT EXISTS (SELECT 1 FROM chat_lines WHERE author_id = ?1 AND sent_at > ?2 - 30000 AND folded = ?8)
  AND (SELECT count(*) FROM chat_lines WHERE author_id = ?1 AND sent_at > ?2 - 1000) < 2
  AND (SELECT count(*) FROM chat_lines WHERE author_id = ?1 AND sent_at > ?2 - ${MINUTE}) < 24`;

async function answer({ deps, request }: Asked, { account, username, hash }: Session, report: boolean) {
  if (!username) return refused(403, 'Add a username in Settings to use chat.');
  const body = await bodyOf(request);
  const channel = CHAT_CHANNELS.find((each) => each === body?.['channel']);
  if (!body || !channel) return refused(400, 'Choose Orbit, Sol Court or Company.');
  const keys = report ? ['channel', 'scope', 'id'] : ['channel', 'scope', 'text', 'radio'];
  if (Object.keys(body).some((key) => !keys.includes(key))) return refused(400, 'Unrecognized chat request.');

  // The room, session or rate window may have changed since the request started. Use a fresh clock
  // after the body arrives, and check membership again in the statement that can write the line.
  const { database } = deps;
  const member = `SELECT * FROM (${PRESENT[channel]}) WHERE EXISTS
    (SELECT 1 FROM sessions WHERE token_hash = ?3 AND account_id = ?1)`;
  const writing = report || Object.hasOwn(body, 'text');
  const before = writing ? await database.prepare(member).bind(account, deps.now(), hash).first<Place>() : null;
  if (writing && (!before || (await scopeFor(hash, before)) !== body['scope'])) return changed();
  const now = deps.now();
  if (before && report) {
    const id = body['id'];
    if (typeof id !== 'string') return refused(400, 'Choose a message to report.');
    const result = await database
      .prepare(
        `INSERT INTO chat_reports (reporter_id, line_id, author_id, channel, words, sent_at, reported_at)
       SELECT ?1, line.id, line.author_id, ?7, line.words, line.sent_at, ?2
       FROM (${member}) AS here JOIN chat_lines AS line ON line.room = here.room
       WHERE here.room = ?4 AND here.audience IS ?5 AND line.id = ?6 AND line.author_id != ?1 AND ${VISIBLE}`,
      )
      .bind(account, now, hash, before.room, before.audience, id, channel)
      .run();
    if (!result.meta.changes) {
      const visible = `SELECT line.id FROM (${member}) AS here JOIN chat_lines AS line ON line.room = here.room
        WHERE here.room = ?4 AND here.audience IS ?5 AND ${VISIBLE}`;
      if (await reportRadio(database, account, before, now, id, member, visible, hash)) return json({ reported: true });
    }
    return result.meta.changes === 1 ? json({ reported: true }) : refused(404, 'That message cannot be reported.');
  }

  const statements = [];
  if (before) {
    const text = typeof body['text'] === 'string' ? cleanLine(body['text']) : null;
    if (!text) return refused(400, `Use one visible message of up to ${CHAT_LENGTH} characters.`);
    const folded = foldedLine(text);
    const why = refusalForLine(folded);
    if (why) return refused(400, why);
    // A username can coincide with a callsign. If a player with that name is here, the
    // question belongs to them even if they leave before another page polls for a reply.
    const target = body['radio'] === true ? radioTarget(text.toLowerCase()) : null;
    const reserved = target
      ? `AND NOT EXISTS (SELECT 1 FROM accounts AS recipient WHERE recipient.username_key = ?11
          AND EXISTS (SELECT 1 FROM (${PRESENT[channel].replace(/\?1\b/g, 'recipient.id')}) AS addressed
            WHERE addressed.room = ?4 AND addressed.audience IS ?5))`
      : '';
    const radioOn = Number(target !== null);
    const game =
      channel === 'company'
        ? playingGame('?1', '?10')
        : `(SELECT json_extract(?10,'$['||slot||']')
      FROM ${channel === 'court' ? 'places' : 'orbits'} WHERE account_id=?1 AND slot>=0 AND until>?2)`;
    statements.push(
      database
        .prepare(
          `INSERT INTO chat_lines (id, author_id, room, audience, sent_at, words, folded, allow_radio, union_tag)
       SELECT ?6, ?1, room, audience, ?2, ?7, ?8,
         ?9 AND NOT EXISTS (SELECT 1 FROM command_preferences WHERE account_id = ?1 AND radio = 0) ${reserved},
         (SELECT nullif(tag,'') FROM union_handles WHERE account_id=?1 AND game=${game})
       FROM (${member})
       WHERE room = ?4 AND audience IS ?5 AND ${ALLOWED}`,
        )
        .bind(
          account,
          now,
          hash,
          before.room,
          before.audience,
          crypto.randomUUID(),
          text,
          folded,
          radioOn,
          games,
          ...(target ? [target] : []),
        ),
    );
  }
  // Get all three views in the same transaction. Neither an old scope nor a hidden prompt can
  // reappear between the human feed and its replies.
  const listening = body['radio'] === true;
  if (listening) statements.push(database.prepare(radioHistory(member)).bind(account, now, hash));
  const where = database.prepare(listening ? radioStatus(member) : member).bind(account, now, hash);
  const feed = database
    .prepare(
      `SELECT line.id, accounts.username AS name, line.words AS text, line.sent_at AS at,line.union_tag AS tag
       FROM (${member}) AS here JOIN chat_lines AS line ON line.room = here.room
       JOIN accounts ON accounts.id = line.author_id
       WHERE ${VISIBLE} ORDER BY line.sent_at DESC, line.rowid DESC LIMIT ${CHAT_LINES}`,
    )
    .bind(account, now, hash);
  const batch = await database.batch<Place | ChatLine | Transmission>([...statements, where, feed]);
  const place = batch.at(-2)?.results[0] as Place | undefined;
  if (!place || (before && (place.room !== before.room || place.audience !== before.audience))) return changed();
  if (before && !batch[0]?.meta.changes) {
    const held = await database
      .prepare('SELECT 1 FROM chat_restrictions WHERE account_id = ?1 AND until > ?2')
      .bind(account, now)
      .first();
    if (held) return refused(403, 'Sending messages is temporarily restricted on this account.');
    return refused(429, 'Repeated or frequent messages. Wait before sending again.');
  }
  const lines = (batch.at(-1)?.results as ChatLine[])
    .reverse()
    .map(({ tag, ...line }) => (tag ? { ...line, tag } : line));
  const { planet } = place;
  return json({
    self: username,
    scope: await scopeFor(hash, place),
    ...(planet && { planet }),
    lines:
      listening && place.enabled
        ? await radio(
            database,
            account,
            channel,
            place,
            now,
            lines,
            member,
            hash,
            batch.at(-3)!.results as Transmission[],
            deps.readMission,
          ).catch((error: unknown) => {
            console.error('AI radio unavailable', error);
            return lines;
          })
        : lines,
  } satisfies ChatFeed);
}

export const chat = (asked: Asked, session: Session) => answer(asked, session, false);
export const reportChat = (asked: Asked, session: Session) => answer(asked, session, true);

/** Reads enforce expiry immediately. The existing hourly sweep removes expired rows and review evidence. */
export function expiredChat(database: Db, now: number) {
  return [
    database.prepare('DELETE FROM chat_lines WHERE sent_at <= ?1').bind(now - RECENT),
    database.prepare('DELETE FROM chat_reports WHERE reported_at <= ?1').bind(now - REVIEW),
    database.prepare('DELETE FROM chat_restrictions WHERE until <= ?1').bind(now),
  ];
}
