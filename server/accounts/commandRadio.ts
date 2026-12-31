// Chat attendance, session, send limits and audience are checked by chat.ts before this is called.
// Only already-visible speech can prompt a reply. A late reply disappears with its source.
import { CHAT_LINES, type ChatChannel, type ChatLine, cleanLine } from '../../shared/chat.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { answerTo, aside, intent, speak } from './commandVoice.ts';
import { roll } from './commandPopulation.ts';
import { watch } from './commandWatch.ts';
import type { Db } from './database.ts';

export interface Audience {
  room: string;
  audience: string | null;
}

interface Transmission extends ChatLine {
  pilot: string;
  source: string | null;
}

const quiet = 115000;
const wait = 11500;
const audienceOf = `voice.room = ?1 AND voice.audience IS ?2
  AND voice.sent_at > ?3 - 900000 AND voice.sent_at <= ?3
  AND NOT EXISTS (SELECT 1 FROM command_contacts WHERE account_id = ?4 AND pilot = voice.pilot
    AND (muted = 1 OR bond = 'blocked'))
  AND NOT EXISTS (SELECT 1 FROM command_reports WHERE reporter = ?4 AND line_id = voice.id)
  AND (voice.source IS NULL OR voice.source IN (SELECT value FROM json_each(?5)))`;

function mix(words: ChatLine[], heard: Transmission[]) {
  // A busy public channel belongs to the people in it. Never push a human line out of the feed.
  const count = Math.min(8, CHAT_LINES - words.length);
  if (count <= 0) return words;
  const voices = heard.slice(0, count).map(({ id, name, text, at, pilot }) => ({
    id,
    name: '[AI] ' + name,
    text,
    at,
    pilot,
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
       AND NOT EXISTS (SELECT 1 FROM command_contacts WHERE account_id = ?1 AND pilot = voice.pilot
         AND (muted = 1 OR bond = 'blocked'))`,
    )
    .bind(account, now, hash, place.room, place.audience, id)
    .run();
  return result.meta.changes > 0;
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
) {
  if (words.length >= CHAT_LINES) return words;
  const ids = JSON.stringify(words.map((word) => word.id));
  const enabled = await database
    .prepare('SELECT radio FROM command_preferences WHERE account_id = ?1')
    .bind(account)
    .first<{ radio: number }>();
  if (enabled?.radio === 0) return words;
  const heard = (
    await database
      .prepare(
        `SELECT voice.id, voice.callsign AS name, voice.pilot, voice.words AS text, voice.sent_at AS at, voice.source
     FROM command_radio AS voice WHERE ${audienceOf} ORDER BY voice.sent_at DESC LIMIT 12`,
      )
      .bind(place.room, place.audience, now, account, ids)
      .all<Transmission>()
  ).results;
  const latest = words.at(-1);
  const last = heard[0];
  const age = latest ? now - latest.at : Infinity;
  const seed = [...(latest?.id ?? place.room)].reduce((acc, char) => roll(acc + char.charCodeAt(0)), 17);
  const delay = 2100 + (seed % 4400);
  const answer = !!latest && age >= delay && age <= 28000 && !heard.some((voice) => voice.source === latest.id);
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
  const roster = await watch(database, account, now, false);
  const group = channel === 'company' ? roster.party : channel === 'court' ? roster.court : roster.orbit;
  const eligible = group.filter(
    (person) => !roster.contacts.some((entry) => entry.id === person.id && (entry.muted || entry.bond === 'blocked')),
  );
  if (!eligible.length) return previous;
  const tokens = new Set(line.split(/[^a-z0-9_]+/));
  const direct = eligible.find((person) => tokens.has(person.name.toLowerCase()));
  if (answer && !direct && (!kind || /@\w/.test(line))) return previous;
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
     WHERE room = ?4 AND audience IS ?5
       AND (?10 IS NULL OR EXISTS (SELECT 1 FROM chat_lines AS original
         WHERE original.id = ?10 AND original.room = ?4 AND original.audience IS ?5 AND original.allow_radio = 1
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
