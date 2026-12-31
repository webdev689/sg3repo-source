// Chat attendance, session, send limits and audience are checked by chat.ts before this is called.
// Only already-visible speech can prompt a reply. A late reply disappears with its source.
import { CHAT_LINES, type ChatChannel, type ChatLine, cleanLine } from '../../shared/chat.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { answerTo, aside, intent, speak } from './commandVoice.ts';
import { pilotNames, roll } from './commandPopulation.ts';
import { activePilot } from './commandFlights.ts';
import { watch } from './commandWatch.ts';
import type { Db } from './database.ts';

export interface Audience {
  room: string;
  audience: string | null;
  prompt?: string | null;
}

export interface Transmission extends Omit<ChatLine, 'source'> {
  pilot: string;
  source: string | null;
}

const quiet = 115000;
const wait = 11500;
const listening = `NOT EXISTS (SELECT 1 FROM command_preferences WHERE account_id = ?1 AND radio = 0)`;
const audible = `NOT EXISTS (SELECT 1 FROM command_contacts WHERE account_id = ?1 AND pilot = voice.pilot
    AND (muted = 1 OR bond = 'blocked'))`;

// Only the newest human message can invite a reply. Never wake a full roster for a sender
// who opted out, a private line from an older audience or a message that was already answered.
export function radioStatus(member: string) {
  return `SELECT here.*, ${listening} AS enabled,
    (SELECT CASE WHEN line.allow_radio = 1 AND line.audience IS here.audience
      AND NOT EXISTS (SELECT 1 FROM command_preferences WHERE account_id = line.author_id AND radio = 0)
      AND NOT EXISTS (SELECT 1 FROM command_radio WHERE source = line.id)
      THEN line.id END
     FROM chat_lines AS line WHERE line.room = here.room AND line.sent_at >= ?2 - 28000
     ORDER BY line.sent_at DESC, line.rowid DESC LIMIT 1) AS prompt FROM (${member}) AS here`;
}

export function radioHistory(member: string) {
  return `SELECT voice.id, voice.callsign AS name, voice.pilot, voice.words AS text, voice.sent_at AS at, voice.source
    FROM (${member}) AS here JOIN command_radio AS voice ON voice.room = here.room AND voice.audience IS here.audience
    WHERE voice.sent_at > ?2 - 900000 AND voice.sent_at <= ?2 AND ${listening} AND ${audible}
    AND NOT EXISTS (SELECT 1 FROM command_reports WHERE reporter = ?1 AND line_id = voice.id)
    ORDER BY voice.sent_at DESC LIMIT 12`;
}

function mix(words: ChatLine[], heard: Transmission[]) {
  // A busy public channel belongs to the people in it. Never push a human line out of the feed.
  const count = Math.min(8, CHAT_LINES - words.length);
  if (count <= 0) return words;
  const voices = heard.slice(0, count).map(({ id, name, text, at, pilot, source }) => ({
    id,
    name: '[AI] ' + name,
    text,
    at,
    pilot,
    ...(source && { source }),
  }));
  return [...words, ...voices].sort((a, b) => a.at - b.at);
}

export async function reportRadio(
  database: Db,
  account: string,
  place: Audience,
  now: number,
  id: string,
  member: string,
  visible: string,
  hash: string,
) {
  const result = await database
    .prepare(
      `INSERT OR IGNORE INTO command_reports (reporter, line_id, pilot, words, at)
     SELECT ?1, voice.id, voice.pilot, voice.words, ?2 FROM command_radio AS voice
     JOIN (${member}) AS viewer ON viewer.room = voice.room AND viewer.audience IS voice.audience
     WHERE voice.room = ?4 AND voice.audience IS ?5 AND voice.sent_at > ?2 - 900000 AND voice.id = ?6
       AND (voice.source IS NULL OR voice.source IN (${visible}))
       AND ${listening} AND ${audible}`,
    )
    .bind(account, now, hash, place.room, place.audience, id)
    .run();
  return result.meta.changes > 0;
}

/** Undefined means open conversation. Null reserves an explicit mention for people. */
export function radioTarget(line: string) {
  // A question to @Ben about a pilot belongs to Ben. Prefer a single explicit
  // mention to a bare callsign, and ignore ordinary messages between players.
  const mentions = new Set([...line.matchAll(/@(\w+)/g)].map((match) => match[1]!));
  if (mentions.size > 1) return null;
  const first = /^(?:(?:hey|hello|hi|yo|o7)[,\s]+)?(\w+)\b/.exec(line)?.[1];
  const lastName = /,\s*(\w+)[!.?]*$/.exec(line)?.[1];
  const target = mentions.size ? [...mentions][0] : [first, lastName].find((word) => word && pilotNames.has(word));
  return target && !pilotNames.has(target) ? null : target;
}

export async function radio(
  database: Db,
  account: string,
  channel: ChatChannel,
  place: Audience,
  now: number,
  words: ChatLine[],
  member: string,
  hash: string,
  history: Transmission[],
) {
  if (words.length >= CHAT_LINES) return words;
  const ids = new Set(words.map((word) => word.id));
  const heard = history.filter((voice) => !voice.source || ids.has(voice.source));
  const latest = words.at(-1);
  const last = heard[0];
  const age = latest ? now - latest.at : Infinity;
  const seed = [...(latest?.id ?? place.room)].reduce((acc, char) => roll(acc + char.charCodeAt(0)), 17);
  const delay = 2100 + (seed % 4400);
  const answer = !!latest && age >= delay && latest.id === place.prompt;
  const gap = last ? now - last.at : Infinity;
  const previous = mix(words, heard);
  const follow =
    !answer &&
    age >= quiet &&
    last &&
    !last.source &&
    last.text.endsWith('?') &&
    gap >= 15000 &&
    gap < 30000 &&
    roll(last.at) % 2 === 0 &&
    channel !== 'company';
  if (gap < wait || (!answer && !follow && (age < quiet || gap < quiet))) return previous;
  const window = Math.floor(now / quiet);
  // Idle rooms can be quiet for several watches. No backlog is generated on return.
  if (!answer && !follow && (now % quiet > 12000 || roll(window + place.room.length) % 3 !== 0)) return previous;
  const line = answer ? latest.text.toLowerCase() : '';
  const kind = intent(line);
  const target = radioTarget(line);
  if (answer && (target === null || (!target && !kind))) return previous;
  const roster = await watch(database, account, now, false);
  const group =
    channel === 'company' ? (roster.deployed ?? roster.party) : channel === 'court' ? roster.court : roster.orbit;
  const eligible = group.filter(
    (person) => !roster.contacts.some((entry) => entry.id === person.id && (entry.muted || entry.bond === 'blocked')),
  );
  if (!eligible.length) return previous;
  const direct = eligible.find((person) => person.name.toLowerCase() === target);
  if (target && !direct) return previous;
  const fresh = eligible.filter((person) => !heard.slice(0, 2).some((voice) => voice.pilot === person.id));
  const pool = fresh.length ? fresh : eligible;
  const prior = last && eligible.find((person) => person.id === last.pilot);
  const continuing = prior && gap < 75000 && (kind === 'thanks' || kind === 'remember' || kind === 'bye');
  const speaker = direct ?? (continuing && prior ? prior : pool[roll(seed + window) % pool.length]!);
  if (follow && speaker.id === last.pilot) return previous;
  const personal = channel === 'company' && !place.audience && kind === 'remember';
  const memory = personal && roster.contacts.find((person) => person.id === speaker.id)?.memory;
  const reply = follow
    ? answerTo(speaker, now, intent(last.text) ?? 'hail', channel)
    : memory
      ? speak(speaker, 'recall', now, memory)
      : answer
        ? answerTo(speaker, now, kind, channel)
        : aside(speaker, channel, now);
  const text = cleanLine(reply);
  if (!text || heard.some((voice) => voice.text === text) || refusalForLine(foldedLine(text))) return previous;
  const id = crypto.randomUUID();
  const source = answer ? latest.id : null;
  // The source unique key and room cadence cover concurrent browsers. Recheck audience at write time.
  const saved = await database
    .prepare(
      `INSERT OR IGNORE INTO command_radio (id, room, audience, pilot, callsign, words, sent_at, source, cadence)
     SELECT ?6, room, audience, ?7, ?8, ?9, ?2, ?10, ?11 FROM (${member})
     WHERE room = ?4 AND audience IS ?5 AND ${listening}
       AND NOT EXISTS (SELECT 1 FROM command_contacts WHERE account_id = ?1 AND pilot = ?7
         AND (muted = 1 OR bond = 'blocked'))
       AND ${
         channel === 'company'
           ? `(${activePilot})`
           : `NOT EXISTS (SELECT 1 FROM command_duty WHERE pilot = ?7 AND until > ?2)
          AND NOT EXISTS (SELECT 1 FROM command_flights WHERE until > ?2 AND ?7 IN (SELECT value FROM json_each(pilots)))`
       }
       AND (?10 IS NULL OR EXISTS (SELECT 1 FROM chat_lines AS original
         WHERE original.id = ?10 AND original.room = ?4 AND original.audience IS ?5 AND original.allow_radio = 1
           AND original.id = (SELECT id FROM chat_lines WHERE room = ?4 ORDER BY sent_at DESC, rowid DESC LIMIT 1)
           AND NOT EXISTS (SELECT 1 FROM command_preferences WHERE account_id = original.author_id AND radio = 0)
           AND NOT EXISTS (SELECT 1 FROM command_contacts WHERE account_id = original.author_id
             AND pilot = ?7 AND (muted = 1 OR bond = 'blocked'))))
       AND NOT EXISTS (SELECT 1 FROM command_radio WHERE room = ?4 AND sent_at > ?2 - ?12)
       AND NOT EXISTS (SELECT 1 FROM command_radio WHERE room = ?4 AND words = ?9 AND sent_at > ?2 - 900000)`,
    )
    .bind(
      account,
      now,
      hash,
      place.room,
      place.audience,
      id,
      speaker.id,
      speaker.name,
      text,
      source,
      Math.floor(now / wait),
      answer || follow ? wait : quiet,
    )
    .run();
  if (!saved.meta.changes) return previous;
  return mix(words, [{ id, name: speaker.name, pilot: speaker.id, text, at: now, source }, ...heard]);
}
