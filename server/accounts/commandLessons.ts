// A commander's own entry in the radio journal is a confirmed lesson. Paired entries
// still denote witnessed exchanges. Neither kind stores a player ID or a quotation.
import { type Drill, validPilot } from '../../shared/commanders.ts';
import type { RecordOfService } from './commandPopulation.ts';
import type { Db } from './database.ts';
import { decide, practice, readProcedure, teach } from './commandLearning.ts';
import { heardRadio } from './commandPeers.ts';
import { replay } from './commandReturns.ts';
import { roll } from './commandTemper.ts';
import { HOUR } from './limits.ts';

interface Note {
  pilot: string;
  topic: string;
  at: number;
}

export function recordLesson(database: Db, voice: string, drill: Drill) {
  // Called in the same batch as the winning confirmation. Neither a stale chat membership
  // nor a losing poll can record a lesson without the private reply actually being sent.
  return database
    .prepare(
      `INSERT INTO command_conversations(pilot,peer,topic,at)
       SELECT v.pilot,v.pilot,?2,v.sent_at FROM command_radio v JOIN chat_lines s ON s.id=v.source
       WHERE v.id=?1 AND v.audience IS NULL AND s.room=v.room AND s.audience IS NULL
         AND json_extract(v.room,'$[0]')='attachment' AND json_extract(v.room,'$[1]')=s.author_id
         AND json_extract(v.context,'$.topic')='learned' AND json_extract(v.context,'$.learn') IS NOT NULL`,
    )
    .bind(voice, JSON.stringify(drill));
}

function review(record: RecordOfService, { pilot, topic, at }: Note) {
  const rule = readProcedure(topic);
  if (rule) teach(Number(pilot.slice(1)), record, rule, Math.floor(at / HOUR));
}

export function readDiscussions(database: Db, records: RecordOfService[], start: number, end: number, now: number) {
  return replay<Note & { seq: number; peer: string }>(
    database.prepare(
      'SELECT seq,pilot,peer,topic,at FROM command_conversations WHERE seq>?1 AND seq<=?2 ORDER BY seq LIMIT ?3',
    ),
    start,
    end,
    (note) => {
      const { pilot, peer, at, topic } = note;
      if (!validPilot(pilot) || !validPilot(peer) || at > now || at < 0) return;
      const index = Number(pilot.slice(1));
      const contact = Number(peer.slice(1));
      if (!records[index] || !records[contact]) return;
      if (pilot === peer) review(records[index], note);
      else heardRadio(records, index, contact, topic, Math.floor(at / HOUR));
    },
  );
}

// A vote at the pads can precede the next hourly watch. Overlay only those unswept
// instructions, on copies. The hourly checkpoint is the sole writer of the school.
export async function currentLessons(database: Db, records: RecordOfService[], pilots: string[], now: number) {
  if (!pilots.length) return records;
  const { results } = await database
    .prepare(
      `SELECT pilot,topic,at FROM command_conversations
        WHERE seq>(SELECT last_talk FROM command_population WHERE id=1)
        AND peer=pilot AND pilot IN (SELECT value FROM json_each(?1)) AND at<=?2 ORDER BY seq`,
    )
    .bind(JSON.stringify(pilots), now)
    .all<Note>();
  if (!results.length) return records;
  const updated = records.slice();
  for (const note of results) {
    if (!validPilot(note.pilot)) continue;
    const index = Number(note.pilot.slice(1));
    if (!records[index]) continue;
    if (updated[index] === records[index]) updated[index] = structuredClone(records[index]);
    review(updated[index]!, note);
  }
  return updated;
}

export function brief(index: number, record: RecordOfService, hour: number) {
  if (!record.school) return;
  const forecast = decide(index, record, hour);
  return forecast?.active ? forecast.drill : undefined;
}

// Off-screen flights rehearse one situation for the whole flight. Only a compatible
// drill is tested. Actual danger is sampled independently of the imagined alternatives.
// Small signed effects keep experience relevant without guaranteeing a win or reward.
export function practiceRun(
  index: number,
  record: RecordOfService,
  hour: number,
  level: number,
  size: number,
  leader: number,
) {
  if (!record.school) return;
  const seed = roll(leader * 509 + hour * 47);
  const scene = (['down', 'pinned', 'separated', 'extract'] as const)[seed % 4]!;
  if (size < 2 && (scene === 'down' || scene === 'separated')) return;
  const plan = practice(index, record, hour, scene);
  if (!plan || plan.drill.when !== scene) return;
  const exposed = scene === 'pinned' || roll(seed + 43) % 100 < 30 + level * 10;
  const threat = exposed ? plan.pinned : plan.clear;
  const effect = Math.max(-4, Math.min(4, Math.round((threat - 55) / 8)));
  return { drill: plan.drill, effect };
}
