import { asksForWar, warRecap } from './commandSupport.ts';
import { asksBoard, unionBulletin } from './commandSociety.ts';
import { snapshot } from './unionStore.ts';
import { heritageQuestion, heritageReply } from './commandHeritage.ts';
import { tripQuestion } from './commandExercise.ts';
// Chat attendance, session, send limits and audience are checked by chat.ts before this is called.
// Only already-visible speech can prompt a reply. A late reply disappears with its source.
import { AI_TAG, CHAT_LINES, type ChatChannel, type ChatLine, cleanLine } from '../../shared/chat.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { takingCalls, type Drill, type Pilot, validDrill } from '../../shared/commanders.ts';
import { clears } from './commandForget.ts';
import { CARE, distress } from './commandCasualRead.ts';
import {
  privateChoice,
  privateLetter,
  revisions,
  storeLetter,
  unchangedNotes,
  type Letter,
} from './commandOpenRadio.ts';
import { missionView, type ReadMission } from './commandMissionView.ts';
import { missionAsk, squadAsk } from './commandMissionAsk.ts';
import { inquire } from './commandInquiry.ts';
import { asksIfReal } from './commandHonesty.ts';
import { recordLesson } from './commandLessons.ts';
import { checkIn, converse, exchange, recognizes, type Thread } from './commandDialogue.ts';
import { answerTo, aside, intent } from './commandVoice.ts';
import { openRisk } from './commandInitiative.ts';
import { HOUR } from './limits.ts';
import { pilotNames, population, roll } from './commandPopulation.ts';
import { activePilot } from './commandFlights.ts';
import { recruit } from './commandRecruit.ts';
import { reserve } from './commandDuty.ts';
import { keptLead, tellLead } from './commandLead.ts';
import { watch } from './commandWatch.ts';
import type { Db } from './database.ts';

export interface Audience {
  room: string;
  audience: string | null;
  prompt?: string | null;
  thread?: string | null;
  author?: string | null;
}

export interface Transmission extends Omit<ChatLine, 'source'> {
  pilot: string;
  source: string | null;
  context?: string | null;
  peer?: string | null;
  exchange_id?: string | null;
  phase?: number | null;
}

const quiet = 115000;
const wait = 4200;
const listening = `NOT EXISTS (SELECT 1 FROM command_preferences WHERE account_id = ?1 AND radio = 0)`;
// The exchange expires as a whole. Sweeping a reported turn must never unhide a later turn.
const openExchange = (pair: string) => `EXISTS (SELECT 1 FROM command_radio AS opening
      WHERE opening.id = ${pair} AND opening.sent_at > ?2 - 900000)
    AND NOT EXISTS (SELECT 1 FROM command_reports AS hidden JOIN command_radio AS turn ON turn.id = hidden.line_id
      WHERE hidden.reporter = ?1 AND turn.exchange_id = ${pair})`;
// Include everyone named in the reply at write and read time. One list keeps SQLite looking up (account_id, pilot)
// instead of scanning every contact. It is one term for all but the roster, as D1 refuses more than 5 joined.
const audiblePilots = (context: string, seats: string) => `NOT EXISTS (
    SELECT 1 FROM command_contacts WHERE account_id = ?1 AND pilot IN (
      SELECT value FROM json_each(json_array(${seats}, json_extract(${context},'$.invite'), json_extract(${context},'$.citation')))
      UNION ALL SELECT value FROM json_each(${context},'$.roster')
    ) AND (muted = 1 OR bond = 'blocked'))`;
const audible = `${audiblePilots('voice.context', 'voice.pilot, voice.peer')}
    AND (voice.exchange_id IS NULL OR (${openExchange('voice.exchange_id')}))`;

// Only the newest human message can invite a reply. Never wake a full roster for a sender
// who opted out, a private line from an older audience or a message that was already answered.
export function radioStatus(member: string) {
  // Anchor an unqualified follow-up to the author's most recent reply, before the reader's
  // filters. Speaking to a person ends the thread. Only a direct answer can authorize a new
  // seat, even if a request to cancel or change the subject received no radio response.
  return `SELECT here.*, ${listening} AS enabled, line.id AS prompt, line.author_id AS author,
    CASE WHEN line.id IS NOT NULL THEN (
      SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM command_reports
          WHERE reporter = line.author_id AND line_id = prior.id)
        AND NOT EXISTS (SELECT 1 FROM chat_lines AS interruption WHERE interruption.room = here.room
          AND interruption.author_id = line.author_id AND interruption.sent_at >= prior.sent_at
          AND (interruption.allow_radio = 0 OR interruption.audience IS NOT here.audience
            OR (interruption.id != line.id AND (json_extract(prior.context, '$.invite') IS NOT NULL OR json_extract(prior.context, '$.draft') IS NOT NULL))))
        THEN prior.id END
      FROM command_radio AS prior LEFT JOIN chat_lines AS original ON original.id = prior.source
      WHERE prior.room = here.room AND prior.audience IS here.audience AND (original.author_id = line.author_id OR
         (prior.source IS NULL AND (json_extract(prior.context,'$.reunion')=1 OR json_extract(prior.context,'$.initiative')=1) AND json_extract(here.room,'$[1]')=line.author_id))
        AND prior.sent_at BETWEEN line.sent_at - 120000 AND line.sent_at
      ORDER BY prior.sent_at DESC LIMIT 1
    ) END AS thread
    FROM (${member}) AS here LEFT JOIN chat_lines AS line ON line.id = (
      SELECT id FROM chat_lines WHERE room = here.room AND sent_at >= ?2 - 28000
        ORDER BY sent_at DESC, rowid DESC LIMIT 1)
      AND line.allow_radio = 1 AND line.audience IS here.audience
      AND NOT EXISTS (SELECT 1 FROM command_preferences WHERE account_id = line.author_id AND radio = 0)
      AND NOT EXISTS (SELECT 1 FROM command_radio WHERE source = line.id)`;
}

export function radioHistory(member: string) {
  return `SELECT voice.id, voice.callsign AS name, voice.pilot, voice.words AS text, voice.sent_at AS at, voice.source,
      voice.context, voice.peer, voice.phase, voice.exchange_id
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
    name: AI_TAG + name,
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
  const first = /^(?:(?:hey|hello|hi|yo|o7|(?:good )?(?:morning|afternoon|evening))[,\s]+)?(\w+)\b/.exec(line)?.[1];
  const lastName = /,\s*(\w+)[!.?]*$/.exec(line)?.[1];
  const target = mentions.size ? [...mentions][0] : [first, lastName].find((word) => word && pilotNames.has(word));
  return target && !pilotNames.has(target) ? null : target;
}

// The register may have moved a pilot since the watch. They then have no news of the Union they left.
async function boardNews(database: Db, now: number, index: number, prompt: string) {
  const record = (await population(database, now))[index]!;
  const hour = Math.floor(now / HOUR);
  const { revision, state } = await snapshot(database, now);
  if (!revision) return unionBulletin(record, hour, prompt);
  return state.members['p' + index]?.tag === record.union ? unionBulletin(record, hour, prompt, state) : undefined;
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
  readMission?: ReadMission,
) {
  if (words.length >= CHAT_LINES) return words;
  const ids = new Set(words.map((word) => word.id));
  const heard = history.filter((voice) => !voice.source || ids.has(voice.source));
  const previous = mix(words, heard);
  const latest = words.at(-1);
  const last = heard[0];
  const age = latest ? now - latest.at : Infinity;
  const gap = last ? now - last.at : Infinity;
  const seed = [...(latest?.id ?? place.room)].reduce((acc, char) => roll(acc + char.charCodeAt(0)), 17);
  const answer = latest && age >= 2100 + (seed % 4400) && latest.id === place.prompt ? latest : undefined;
  const follow = last?.peer && (last.phase === 0 || last.phase === 1) && gap >= 8100 && gap < 36000;
  const window = Math.floor(now / quiet);
  // Public and private replies take precedence. Idle speakers fall silent as soon as a player types.
  if (
    gap < wait ||
    (!answer &&
      (age < quiet || (!follow && (gap < quiet || now % quiet > 12000 || roll(window + place.room.length) % 3 !== 0))))
  )
    return previous;
  const line = answer?.text.toLowerCase() ?? '';
  const target = radioTarget(line);
  if (target === null) return previous;
  // A thread is personal to its author, regardless of which member happened to poll first.
  // Drop it on audience change, a hidden source, a different addressee or a long pause.
  const personal = channel === 'company' && !place.audience;
  // In private, "Day after day" or "Page 3" is a sentence. A name alone calls a pilot only when they are there.
  const spoken =
    personal &&
    !!target &&
    !new RegExp(
      '@|^(?:(?:hey|hello|hi|yo|o7|(?:good )?(?:morning|afternoon|evening))\\W+)?' +
        target +
        '\\W*(?:[,:!?]|$)|, *' +
        target +
        '\\W*$',
    ).test(line);
  const prior =
    answer &&
    heard.find(
      (row) => row.id === place.thread && row.context && (!target || spoken || row.name.toLowerCase() === target),
    );
  if (answer && !target && !prior && !recognizes(line) && !asksForWar(line) && !personal) return previous;
  const roster = await watch(database, account, now, false);
  const group =
    channel === 'company' ? (roster.deployed ?? roster.party) : channel === 'court' ? roster.court : roster.orbit;
  const eligible = group.filter(
    (person) =>
      takingCalls(person, channel === 'company') &&
      !roster.contacts.some((entry) => entry.id === person.id && (entry.muted || entry.bond === 'blocked')),
  );
  if (!eligible.length) return previous;
  const fresh = eligible.filter((person) => !heard.slice(0, 2).some((voice) => voice.pilot === person.id));
  const pool = fresh.length ? fresh : eligible;
  const direct = target ? eligible.find((person) => person.name.toLowerCase() === target) : undefined;
  if (target && !direct && !spoken) return previous;
  const priorPilot = prior && eligible.find((person) => person.id === prior.pilot);
  // Asked what the squad flies or where, whoever plans it answers.
  const lead =
    roster.lead ??
    (answer && channel === 'company' && !roster.leader && !roster.deployed
      ? await keptLead(database, group, now)
      : undefined);
  const about = lead && answer ? squadAsk(line) : undefined;
  const planner = about && eligible.find((person) => person.id === lead!.by);
  let speaker = direct ?? planner ?? priorPilot ?? pool[roll(seed + window) % pool.length]!;
  let peer: Pilot | undefined;
  let phase: 0 | 1 | 2 | null = null;
  let pair: string | null = null;
  let context: string | null = null;
  let reply: string;
  const id = crypto.randomUUID();
  let join: string | undefined;
  let learned: Drill | undefined;
  let letter: Letter | undefined;
  // A greeting belongs to a particular shared mission. Skip past pilots who have already
  // checked in, without paying for this lookup when a player is waiting for an answer.
  const reunion =
    !answer &&
    personal &&
    roster.invites &&
    !roster.deployed &&
    !last &&
    (await database
      .prepare(
        `SELECT pilot FROM command_contacts WHERE account_id=?1 AND pilot IN (SELECT value FROM json_each(?2))
         AND history>0 AND muted=0 AND bond!='blocked' AND greeted_at<seen AND seen<=?3-259200000
         AND NOT EXISTS (SELECT 1 FROM command_contacts WHERE account_id=?1 AND greeted_at>?3-86400000)
         ORDER BY seen DESC,pilot LIMIT 1`,
      )
      .bind(account, JSON.stringify(eligible.map((person) => person.id)), now)
      .first<{ pilot: string }>());
  const returning = reunion && eligible.find((person) => person.id === reunion.pilot);
  // Only use an existing idle slot. A simultaneous player, deployment or preference change wins.
  const index = Number(speaker.id.slice(1));
  const idle = !answer && !returning && personal && roster.invites && !roster.deployed && !last;
  if (idle) letter = await privateLetter(database, account, now, speaker, eligible);
  const opening =
    idle && !letter ? openRisk(index, (await population(database, now))[index]!, Math.floor(now / HOUR)) : undefined;
  if (answer && distress.test(line.replace(/’/g, "'"))) {
    if (!personal && !target) return previous;
    reply = CARE;
  } else if (answer) {
    const named = new RegExp('(?:^|\\s|,)@?' + target + '\\b[,: ]*', 'i');
    const spoken = direct ? answer.text.replace(named, ' ').trim() : answer.text;
    const prompt = spoken.toLowerCase();
    const thread = prior?.context && prior.pilot === speaker.id ? (JSON.parse(prior.context) as Thread) : undefined;

    const card = roster.contacts.find((contact) => contact.id === speaker.id);
    const bond = personal
      ? {
          trust: 50,
          respect: 50,
          resentment: 0,
          episodes: [],
          ...card?.connection,
          ...(card?.reference && { reference: card.reference }),
        }
      : undefined;
    const discussing = thread?.topic === 'mission';
    // Whether they are a bot comes before all else they could take the line for.
    const honest = asksIfReal(prompt);
    const query = honest ? undefined : (missionAsk(prompt, discussing, speaker.name) ?? about);
    // A crew check during a briefing is a follow-up, not an invitation.
    const invitation =
      personal && !honest && !(discussing && query?.topic === 'team') && !clears(prompt)
        ? await recruit(database, account, now, speaker, roster, prompt, thread)
        : undefined;
    join = invitation?.join;
    const question = invitation ? undefined : query;
    const view = question
      ? await missionView(
          database,
          now,
          channel,
          place.room,
          place.author ?? account,
          roster.deployed !== undefined,
          personal ? eligible : undefined,
          readMission,
          lead,
        )
      : undefined;
    // A public Union question can contain words like “leads” that otherwise
    // sound like a discussion of personal tactics. Keep the cited pilot in
    // the cursor so the normal write and read guards both recheck mutes.
    const bulletin =
      !question &&
      !honest &&
      !invitation &&
      !thread?.draft &&
      !clears(prompt) &&
      intent(prompt) === 'union' &&
      asksBoard(prompt)
        ? ((await boardNews(database, now, index, prompt)) ?? {
            text: answerTo(speaker, now, 'union', channel),
            citation: undefined,
          })
        : undefined;
    const subject =
      personal && !question && !honest && !invitation ? heritageQuestion(prompt, thread, speaker.union) : undefined;
    const history = subject
      ? heritageReply(subject, speaker, (await population(database, now))[index]!, Math.floor(now / HOUR))
      : undefined;
    const news =
      !question && !honest && !invitation && !thread?.draft && !clears(prompt) && asksForWar(prompt)
        ? await warRecap(database, Math.floor(now / HOUR), prompt)
        : undefined;
    const standard =
      invitation ??
      news ??
      (bulletin && {
        text: bulletin.text,
        thread: { topic: 'union', depth: 1, ...(bulletin.citation && { citation: bulletin.citation }) },
      }) ??
      history ??
      (personal && !question && !honest ? await inquire(database, now, speaker, roster, prompt, thread) : undefined) ??
      converse(speaker, now, prompt, channel, thread, bond, view, question);
    const recallTrip =
      question &&
      question.topic === 'site' &&
      !view?.assignment &&
      !view?.deployed &&
      thread?.topic !== 'mission' &&
      tripQuestion(prompt, speaker.name);
    const known = standard?.thread.topic === 'identity';
    if (
      personal &&
      !invitation &&
      !news &&
      !bulletin &&
      !history &&
      !known &&
      (recallTrip || privateChoice(prompt, thread, standard?.thread.topic))
    ) {
      letter = await privateLetter(database, account, now, speaker, eligible, spoken, !!recallTrip);
    }
    const turn = letter ?? standard;
    if (personal && turn?.thread.topic === 'learned' && 'learn' in turn.thread && validDrill(turn.thread.learn))
      learned = turn.thread.learn;
    if (!turn && !target) return previous;
    if (personal && turn?.thread.topic === 'cancel' && !direct && !priorPilot && eligible.length > 1) {
      reply = 'Which pilot? Use @ and their callsign to cancel a plan.';
    } else {
      // Whoever plans the mission says it in their own words, for as long as the room has no others.
      const told = turn?.thread.topic === 'mission' && question && view?.assignment;
      const own =
        speaker === planner &&
        told &&
        told.stage === 'selected' &&
        (['at', 'kind', 'level'] as const).every((part) => told[part] === lead![part]) &&
        ['brief', 'site', 'status', 'next', 'accept'].includes(question.topic);
      reply = own ? tellLead(lead!) : (turn?.text ?? answerTo(speaker, now, intent(prompt), channel));
      if (turn) {
        const rosterReply = personal && question && question.topic === 'team' && turn.thread.topic === 'mission';
        context = JSON.stringify(
          rosterReply ? { ...turn.thread, roster: eligible.map((person) => person.id) } : turn.thread,
        );
      }
    }
  } else if (returning) {
    speaker = returning;
    const greeting = checkIn(speaker, now, roster.contacts.find((contact) => contact.id === speaker.id)?.connection);
    reply = greeting.text;
    context = JSON.stringify({ ...greeting.thread, reunion: 1 });
  } else if (letter || opening) {
    const active = letter ?? opening!;
    reply = active.text;
    context = JSON.stringify({ ...active.thread, initiative: 1 });
  } else if (follow && last?.exchange_id && last.context) {
    const next = eligible.find((row) => row.id === last.peer);
    peer = eligible.find((row) => row.id === last.pilot);
    if (!next || !peer) return previous;
    speaker = next;
    pair = last.exchange_id;
    phase = last.phase === 0 ? 1 : 2;
    const { topic } = JSON.parse(last.context) as { topic: string };
    reply = exchange(speaker, peer, now, phase, channel, topic).text;
    context = last.context;
  } else {
    const others = eligible.filter((row) => row.id !== speaker.id);
    const familiar = others.find(
      (peerPilot) => peerPilot.name === speaker.mind?.friend || peerPilot.name === speaker.mind?.rival,
    );
    // Give people time to play. An occasional exchange is two pilots' own conversation.
    peer = familiar ?? others[roll(seed + 31 * window) % Math.max(1, others.length)];
    if (peer && (familiar || roll(window + seed) % 4 !== 0)) {
      phase = 0;
      pair = id;
      const open = exchange(speaker, peer, now, phase, channel);
      reply = open.text;
      context = JSON.stringify({ topic: open.topic });
    } else {
      peer = undefined;
      reply = aside(speaker, channel, now);
    }
  }
  const text = cleanLine(reply);
  if (!text || refusalForLine(foldedLine(text))) return previous;
  const source = answer?.id ?? null;
  const present =
    channel === 'company'
      ? activePilot
      : `NOT EXISTS (SELECT 1 FROM command_duty WHERE pilot = ?7 AND until > ?2)
       AND NOT EXISTS (SELECT 1 FROM command_flights WHERE until > ?2 AND ?7 IN (SELECT value FROM json_each(pilots)))`;
  // The unique source, exchange turn and room cadence cover concurrent browsers.
  // Recheck both seats and the absence of a new human interruption in the same write.
  const transmission = database
    .prepare(
      `INSERT OR IGNORE INTO command_radio
       (id, room, audience, pilot, callsign, words, sent_at, source, cadence, context, peer, exchange_id, phase)
     SELECT ?6, room, audience, ?7, ?8, ?9, ?2, ?10, ?11, ?13, ?14, ?15, ?16 FROM (${member})
     WHERE room = ?4 AND audience IS ?5 AND ${listening}
       ${letter ? unchangedNotes : ''}
       AND ${audiblePilots('?13', '?7, ?14, ?18')}
       AND (coalesce(json_extract(?13,'$.initiative'),0)=0 OR
         (json_extract(?4,'$[0]')='attachment' AND json_extract(?4,'$[1]')=?1 AND ?5 IS NULL
          AND NOT EXISTS (SELECT 1 FROM command_preferences WHERE account_id=?1 AND invites=0)
          AND NOT EXISTS (SELECT 1 FROM command_flights WHERE until>?2 AND ?7 IN (SELECT value FROM json_each(pilots)))
          AND NOT EXISTS (SELECT 1 FROM command_radio WHERE room=?4 AND sent_at>?2-900000)))
       AND (${present}) AND (?14 IS NULL OR (${present.replaceAll('?7', '?14')}))
       AND (?10 IS NOT NULL OR NOT EXISTS (SELECT 1 FROM chat_lines WHERE room=?4 AND sent_at > ?2 - ${quiet}))
       AND (?16 IS NULL OR ?16 = 0 OR (${openExchange('?15')} AND EXISTS (SELECT 1 FROM command_radio AS preceding
         WHERE preceding.exchange_id = ?15 AND preceding.phase = ?16 - 1 AND preceding.peer = ?7
           AND preceding.pilot = ?14 AND preceding.id = (SELECT id FROM command_radio WHERE room = ?4
             ORDER BY sent_at DESC LIMIT 1))))
       AND (?10 IS NULL OR EXISTS (SELECT 1 FROM chat_lines AS original
         WHERE original.id = ?10 AND original.room = ?4 AND original.audience IS ?5 AND original.allow_radio = 1
           AND original.id = (SELECT id FROM chat_lines WHERE room = ?4 ORDER BY sent_at DESC, rowid DESC LIMIT 1)
           AND NOT EXISTS (SELECT 1 FROM command_preferences WHERE account_id = original.author_id AND radio = 0)
           AND (?17 IS NULL OR NOT EXISTS (SELECT 1 FROM command_reports
             WHERE reporter IN (?1, original.author_id) AND line_id = ?17))
           AND NOT EXISTS (SELECT 1 FROM command_contacts WHERE account_id = original.author_id
             AND pilot = ?7 AND (muted = 1 OR bond = 'blocked'))))
       AND NOT EXISTS (SELECT 1 FROM command_radio WHERE room = ?4 AND sent_at > ?2 - ?12)
       AND (?10 IS NOT NULL OR NOT EXISTS (SELECT 1 FROM command_radio WHERE room = ?4 AND words = ?9
          AND sent_at > ?2 - 900000 AND (phase IS NULL OR phase = 0) AND coalesce(?16,0) = 0))`,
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
      context,
      peer?.id ?? null,
      pair,
      phase,
      prior?.pilot === speaker.id ? prior.id : null,
      join ?? null,
      ...(letter ? [revisions(letter), letter.peer] : []),
    );
  if (join) {
    // A second leader may win the seat after our read. Store the same answer
    // the player sees, even when the client's next poll uses a different worker.
    const unavailable = 'I couldn’t add that pilot. Check Social for available crew.';
    const [saved, assigned] = await database.batch([
      transmission,
      reserve(database, account, join, now, false, 3, '', id),
      database.prepare('UPDATE command_radio SET words=?2 WHERE id=?1 AND changes()=0').bind(id, unavailable),
    ]);
    // A mute or block between selecting the candidate and writing the confirmation can
    // invalidate the proposal in the same poll. Do not echo the old, unfiltered invitation.
    if (!saved?.meta.changes)
      return mix(
        words,
        heard.filter((row) => !row.context || (JSON.parse(row.context) as Thread).invite !== join),
      );
    if (!assigned?.meta.changes)
      return mix(words, [{ id, name: speaker.name, pilot: speaker.id, text: unavailable, at: now, source }, ...heard]);
  } else if (letter) {
    const [saved] = await database.batch([transmission, ...storeLetter(database, account, now, id, letter)]);
    if (!saved?.meta.changes) return previous;
  } else if (learned) {
    const [saved] = await database.batch([transmission, recordLesson(database, id, learned)]);
    if (!saved?.meta.changes) return previous;
  } else if (!(await transmission.run()).meta.changes) return previous;
  return mix(words, [{ id, name: speaker.name, pilot: speaker.id, text, at: now, source }, ...heard]);
}
