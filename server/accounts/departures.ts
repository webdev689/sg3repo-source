// Only the accounts can post or answer a notice. Attendance, leadership,
// membership, blocks and the four places are checked inside each write.
import { FACTION_NAMES, FOUNDRY_MODELS } from '../../shared/armory.ts';
import { careerOf, difficultyLevels, hardestAt } from '../../shared/crew/commanderCareer.ts';
import type { CommanderFile } from '../../shared/crew/crewOwner.ts';
import { paidUp } from './earnings.ts';
import { commandRecord } from '../../shared/crew/commandRecord.ts';
import { mustered } from '../../shared/crew/muster.ts';
import { recruitFile } from '../../shared/crew/recruitSave.ts';
import { issuedThrow, throwables, utilities, utilityOf } from '../../shared/crew/supplies.ts';
import { modes, type Board, type PublicService } from '../../shared/rooms/departures.ts';
import { savedGame, SLOTS } from '../../shared/rooms/roomNames.ts';
import { COMPANY_MOST, INVITE_MS } from './companies.ts';
import type { Db } from './database.ts';
import type { Refusal } from './friends.ts';

const keys = JSON.stringify(Array.from({ length: SLOTS }, (_unused, i) => savedGame(i)));
const unavailable = 'That notice is no longer available.';
const lifetime = 10 * 60_000;
const peers = `WITH nearby AS (
 SELECT visitor.account_id AS id, visitor.slot, accounts.username AS name, members.company_id AS team,
 companies.leader_id AS leader, coalesce((SELECT count(*) FROM company_members AS mates WHERE mates.company_id = members.company_id),0) AS size
 FROM places AS me JOIN places AS visitor ON visitor.copy = me.copy
 JOIN accounts ON accounts.id = visitor.account_id
 LEFT JOIN company_members AS members ON members.account_id = visitor.account_id
 LEFT JOIN companies ON companies.id = members.company_id
 WHERE me.account_id = ?1 AND me.until > ?2 AND visitor.until > ?2 AND accounts.username IS NOT NULL
 AND me.slot BETWEEN 0 AND ${SLOTS - 1} AND visitor.slot BETWEEN 0 AND ${SLOTS - 1}
 AND NOT EXISTS (SELECT 1 FROM blocks WHERE blocker_id = ?1 AND blocked_id = visitor.account_id)
 AND NOT EXISTS (SELECT 1 FROM blocks WHERE blocked_id = ?1 AND blocker_id = visitor.account_id)
)`;
const leads = `(leader IS NULL OR leader = id) AND size < ${COMPANY_MOST}`;
const open = `FROM nearby JOIN departures AS post ON post.host = nearby.id
 WHERE post.until > ?2 AND ${leads}
 AND (nearby.id = ?1 OR nearby.team IS NULL OR nearby.team IS NOT (SELECT team FROM nearby WHERE id = ?1))`;

interface Leader {
  allowed: number;
  slot: number;
  file: string | null;
  earnings: string | null;
}

function leader(database: Db, own: string, now: number) {
  return database
    .prepare(
      `${peers} SELECT ${leads} AS allowed, nearby.slot, saves.body AS file, earnings.body AS earnings
    FROM nearby LEFT JOIN saves ON saves.account_id=nearby.id AND saves.game=json_extract(?3,'$[' || nearby.slot || ']')
    LEFT JOIN earnings ON earnings.account_id=saves.account_id AND earnings.game=saves.game
    WHERE nearby.id=?1`,
    )
    .bind(own, now, keys);
}
function hardest(pilot: Leader) {
  try {
    const file = pilot.file ? (JSON.parse(paidUp(pilot.file, pilot.earnings)) as CommanderFile) : null;
    return hardestAt(careerOf(file?.haul?.bank?.credits ?? 0).level);
  } catch {
    return hardestAt(1);
  }
}

export async function departures(database: Db, own: string, now: number): Promise<Board | null> {
  interface Read extends Leader {
    name: string;
    mode: number;
    difficulty: number;
    seats: number;
    interested: number;
  }
  const [current, postings, applicants] = await database.batch<Read>([
    leader(database, own, now),
    database
      .prepare(
        `${peers} SELECT name,mode,difficulty,${COMPANY_MOST} - max(1,size) AS seats,
      EXISTS(SELECT 1 FROM volunteers WHERE visitor=?1 AND host=nearby.id) AS interested
      ${open} ORDER BY post.until DESC`,
      )
      .bind(own, now),
    database
      .prepare(
        `${peers} SELECT name FROM nearby JOIN volunteers ON visitor = nearby.id
      JOIN departures ON departures.host=volunteers.host WHERE departures.host=?1 AND departures.until>?2
       AND nearby.team IS NULL AND NOT EXISTS(SELECT 1 FROM company_invites WHERE from_id=?1 AND to_id=nearby.id AND created_at>=?3)
       ORDER BY volunteers.rowid`,
      )
      .bind(own, now, now - INVITE_MS),
  ]);
  if (!current?.results[0]) return null;
  return {
    canPost: !!current.results[0].allowed,
    hardest: hardest(current.results[0]),
    notices: (postings?.results ?? []).map(({ name, mode, difficulty, seats, interested }) => ({
      name,
      mode,
      difficulty,
      seats,
      interested: !!interested,
    })),
    volunteers: (applicants?.results ?? []).map(({ name }) => name),
  };
}

export async function post(database: Db, own: string, choice: unknown, now: number): Promise<Refusal> {
  if (choice === 'close') {
    await database.prepare('DELETE FROM departures WHERE host=?1').bind(own).run();
    return null;
  }
  if (typeof choice !== 'string' || !/^\d\/[0-4]$/.test(choice) || !modes[Number(choice[0])])
    return 'Select a mode and difficulty.';
  const pilot = await leader(database, own, now).first<Leader>();
  const difficulty = Number(choice[2]);
  if (!pilot) return 'Visit Sol Court to post a notice.';
  if (difficulty > hardest(pilot)) return `That difficulty opens at commander level ${difficultyLevels[difficulty]}.`;
  const made = await database
    .prepare(
      `${peers} INSERT OR REPLACE INTO departures(host,mode,difficulty,until)
    SELECT id,?3,?4,?5 FROM nearby WHERE id=?1 AND slot=?6 AND ${leads}`,
    )
    .bind(own, now, Number(choice[0]), difficulty, now + lifetime, pilot.slot)
    .run();
  return made.meta.changes ? null : 'Only leaders with open seats in Sol Court can post.';
}

export async function interest(database: Db, own: string, them: string, now: number): Promise<Refusal> {
  const made = await database
    .prepare(
      `${peers} INSERT OR REPLACE INTO volunteers(visitor,host)
    SELECT ?1,nearby.id ${open} AND nearby.id=?3 AND NOT EXISTS (SELECT 1 FROM company_members WHERE account_id=?1)
    AND NOT EXISTS(SELECT 1 FROM departures WHERE host=?1 AND until>?2)
    AND NOT EXISTS(SELECT 1 FROM company_invites WHERE from_id=?3 AND to_id=?1 AND created_at>=?4)`,
    )
    .bind(own, now, them, now - INVITE_MS)
    .run();
  return made.meta.changes ? null : unavailable;
}

export async function retract(database: Db, own: string, them: string): Promise<Refusal> {
  await database.prepare('DELETE FROM volunteers WHERE visitor=?1 AND host=?2').bind(own, them).run();
  return null;
}

// Fetch on inspection only. No crew data, serials, credits, names of soldiers,
// medical information, pack contents or raw save text cross this boundary.
export async function service(database: Db, own: string, name: string, now: number): Promise<PublicService | null> {
  const row = await database
    .prepare(
      `${peers} SELECT nearby.name, CASE WHEN json_valid(saves.body) THEN json_extract(saves.body,'$.alias') END AS alias, crews.body AS body
    FROM nearby JOIN saves ON saves.account_id=nearby.id AND saves.game=json_extract(?4,'$[' || nearby.slot || ']')
    JOIN crews ON crews.account_id=saves.account_id AND crews.game=saves.game
    WHERE nearby.name=?3 AND nearby.id!=?1`,
    )
    .bind(own, now, name, keys)
    .first<{ name: string; alias: string; body: string }>();
  if (!row || typeof row.alias !== 'string' || !row.alias) return null;
  try {
    const { crew } = recruitFile(
      () => ({
        getItem: () => row.body,
        setItem: () => {
          throw Error('Read only');
        },
      }),
      row.alias,
    );
    if (!crew?.faction) return null;
    const record = commandRecord(crew, row.alias);
    if (!record) return null;
    const { missions, wins, kills, rescues } = record;
    const roster = mustered(crew, now);
    const lead = roster?.crew.find((one) => one.person.id === roster.squad[0]);
    const gun = lead?.gun;
    const weapon = gun && FOUNDRY_MODELS[gun.foundry][gun.variant >> 1];
    const kit =
      weapon && lead && roster
        ? {
            weapon,
            rarity: lead.grade?.rarity ?? '',
            utility: utilities[utilityOf(lead.person)],
            throwable: throwables[issuedThrow(lead.person, roster.supplies).kind],
          }
        : null;
    return {
      name: row.name,
      faction: FACTION_NAMES[crew.faction],
      missions,
      wins,
      kills,
      rescues,
      ...(kit && { kit }),
    };
  } catch {
    return null;
  }
}
