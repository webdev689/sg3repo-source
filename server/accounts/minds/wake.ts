// The AI commanders' minds as they are now: home from every mission that is over, and rested up to this hour. A brief,
// a talk, a launch and the minds' own turn all wake them the same way and so meet the same person. Nothing is kept
// here: that is the turn's alone, or a launch would use up a report before anybody had been told of it.

import { validPilot } from '../../../shared/commanders.ts';
import { diagnose } from '../../../shared/crew/medical.ts';
import type { Sent } from '../../../shared/crew/sortie.ts';
import { crewRow } from '../../../shared/crew/starfarer.ts';
import { type Mind, type Minds, minds } from '../../../shared/minds/door.ts';
import { type Lived, livedIn } from '../../../shared/minds/life.ts';
import type { Nature } from '../../../shared/minds/natures.ts';
import { commanderNumber, playerNumber } from '../../../shared/minds/people.ts';
import { assignment, location } from '../commandEncounter.ts';
import { regard } from '../commandPeers.ts';
import { population } from '../commandPopulation.ts';
import { seedOf } from '../commandTemper.ts';
import type { Db } from '../database.ts';
import { HOUR } from '../limits.ts';
import { fateOf, type Flight, fly, lessonsOf, sleep, tell } from './lives.ts';
import { natureOf } from './natures.ts';
import { calls, type Row } from './store.ts';

export interface Awake {
  readonly text: string;
  readonly nature: Nature;
  /** The hour they are at, in hours since 1970. */
  readonly hour: number;
  /** The last of their reports they have taken in. */
  readonly through: number;
  /** The missions they have come home from since their mind was last kept, the oldest first. */
  readonly flights: readonly Flight[];
}

/** Somebody whom the commander `who` is to forget. */
export interface Forgotten {
  readonly who: string;
  readonly person: string;
  readonly at: number;
}
interface Report {
  readonly seq: number;
  readonly pilot: string;
  readonly receipt: string;
  readonly at: number;
  readonly won: number;
  /** Region, order, level, everybody's fate and what the mission made of their mind, or null for no report at all. */
  readonly told: string | null;
}
interface Mission extends Lived {
  readonly flight: Flight;
}

/** How many minds one statement reads, and how far a newcomer believes whoever brings them up. */
const PAGE = 40;
export const MENTORED = 0.6;

const pagesOf = (list: readonly unknown[]) =>
  Array.from({ length: Math.ceil(list.length / PAGE) }, (_page, index) =>
    JSON.stringify(list.slice(index * PAGE, (index + 1) * PAGE)),
  );

const PENDING = `json_each(?1) AS want CROSS JOIN command_sorties AS sortie ON sortie.pilot=want.value
  WHERE sortie.seq > coalesce((SELECT through FROM command_minds WHERE who=sortie.pilot),0)`;

/** The number a person to be forgotten goes by: a deleted account stands there by its id until the turn has been. */
export const numberOf = ({ person, at }: Pick<Forgotten, 'person' | 'at'>): number =>
  at ? Number(person) : playerNumber(person);

async function read(database: Db, pilots: readonly string[]) {
  const pages = pagesOf(pilots);
  const answers = await database.batch([
    database
      .prepare('SELECT who,person,at FROM command_forgotten WHERE who IN (SELECT value FROM json_each(?1))')
      .bind(JSON.stringify(pilots)),
    ...pages.flatMap((page) => [
      database
        .prepare('SELECT who,hour,through,note,body FROM command_minds WHERE who IN (SELECT value FROM json_each(?1))')
        .bind(page),
      database
        .prepare(
          `SELECT seq,pilot,receipt,at,won,CASE WHEN json_valid(result) THEN json_extract(result,
             '$.region','$.order','$.level','$.payment.sortie.team','$.payment.life') END AS told
           FROM ${PENDING} ORDER BY seq`,
        )
        .bind(page),
    ]),
  ]);
  const [forgotten, ...rest] = answers.map(({ results }) => results);
  const rows = new Map(
    rest.filter((_page, index) => !(index % 2)).flatMap((page) => (page as Row[]).map((row) => [row.who, row])),
  );
  const reports = new Map<string, Report[]>();
  for (const report of rest.filter((_page, index) => index % 2).flatMap((page) => page as Report[]))
    reports.set(report.pilot, [...(reports.get(report.pilot) ?? []), report]);
  return { forgotten: forgotten as Forgotten[], rows, reports };
}

/** A mission as its own report tells it, or nothing where no mind came home from it. */
function missionOf({ pilot, receipt, at, won, told }: Report): Mission | undefined {
  const [region, order, level, team, life] = JSON.parse(told ?? '[]') as unknown[];
  const lived = livedIn(life);
  if (!lived || !Array.isArray(team) || !team.every(crewRow)) return undefined;
  const fates = (team as unknown as Sent[]).map((one, pad) =>
    fateOf(one.status, diagnose(one, [], receipt, pad).outcome),
  );
  // Their own soldier is the one their own report calls by name.
  const own = (team as unknown as Sent[]).findIndex(({ id }) => !id.startsWith('other-'));
  if (own < 0) return undefined;
  const self = commanderNumber(pilot);
  const others = fates.flatMap((fate, pad) => {
    const who = lived.party.seats[pad] ?? null;
    return pad === own ? [] : [{ who: who === self ? null : who, fate }];
  });
  const flight: Flight = {
    ...{ id: receipt, at, real: true, won: !!won, own: fates[own]!, others, foe: lived.foe },
    region: typeof region === 'string' && location(region) ? region : undefined,
    order: assignment(order),
    level: typeof level === 'number' && Number.isInteger(level) && level >= 0 && level < 5 ? level : undefined,
  };
  return { ...lived, flight };
}

/** A mission without the people who were to be forgotten when it began: nobody knows who sat there. */
function without(mission: Mission, gone: ReadonlySet<number>): Mission {
  if (!gone.size) return mission;
  const known = (who: number | null) => (who !== null && gone.has(who) ? null : who);
  const { party, flight } = mission;
  return {
    ...mission,
    party: { seats: party.seats.map(known), gone: party.gone.map(known) },
    flight: { ...flight, others: flight.others.map(({ who, fate }) => ({ who: known(who), fate })) },
  };
}

/** Reads what the newborn among `pilots` are to be taught: by the peer they think most of who has a mind already, or
 *  by their Union. */
async function mentors(database: Db, door: Minds, pilots: readonly string[], now: number) {
  const records = await population(database, now);
  const wanted = pilots.flatMap((pilot) => {
    const record = records[commanderNumber(pilot)];
    if (!record) return [];
    const peers = [...(record.temper?.peers ?? [])].sort((a, b) => regard(b) - regard(a)).map(({ id }) => 'p' + id);
    // A Union's name goes on with the day it was founded, which its people do not say.
    const union = record.union ? [[`u${record.union}.`, `u${record.union}/`]] : [];
    return [[pilot, [...peers.map((peer) => [peer, peer]), ...union]]];
  });
  const pages = pagesOf(wanted);
  if (!pages.length) return new Map<string, string | undefined>();
  const answers = await database.batch<{ pilot: string; body: string }>(
    pages.map((page) =>
      database
        .prepare(
          `SELECT json_extract(pupil.value,'$[0]') AS pilot,mentor.body FROM json_each(?1) AS pupil
           JOIN command_minds AS mentor ON mentor.who=(
             SELECT mind.who FROM json_each(pupil.value,'$[1]') AS peer JOIN command_minds AS mind
               ON mind.who BETWEEN json_extract(peer.value,'$[0]') AND json_extract(peer.value,'$[1]')
               AND mind.body!='born'
             ORDER BY peer.key LIMIT 1)`,
        )
        .bind(page),
    ),
  );
  return new Map(answers.flatMap(({ results }) => results.map(({ pilot, body }) => [pilot, lessonsOf(door, body)])));
}

/** These commanders' minds as they are at `now`. Where there are no minds there is nobody, and nothing is read. */
export async function wake(database: Db, pilots: readonly string[], now: number): Promise<Map<string, Awake>> {
  const door = minds();
  const asked = [...new Set(pilots.filter(validPilot))];
  if (!door || !asked.length) return new Map();
  const hour = Math.floor(now / HOUR);
  const { forgotten, rows, reports } = await read(database, asked);
  const awake = new Map<string, Awake>();

  /** Lives all that has happened since `text` was kept, or nothing where nobody can read it. */
  function live(pilot: string, text: string, begin?: (mind: Mind) => void): boolean {
    const row = rows.get(pilot);
    const own = forgotten.filter(({ who }) => who === pilot);
    /** Whom they are to have forgotten by the time of something they did at `then`. */
    const gone = (then: number) =>
      new Set(own.flatMap((one) => (!one.at || then * HOUR <= one.at ? [numberOf(one)] : [])));
    const list = reports.get(pilot) ?? [];
    const missions = list.flatMap((report) => {
      const mission = missionOf(report);
      return mission ? [without(mission, gone(mission.hour))] : [];
    });
    const nature = natureOf(commanderNumber(pilot));
    const lived = door!.open(text, nature, (mind) => {
      begin?.(mind);
      let reached = row?.hour ?? missions[0]?.hour ?? hour;
      const held = new Set(text.split('.'));
      for (const person of gone(reached)) if (calls(person).some((cue) => held.has(cue))) mind.forget(person);
      for (const { mind: back, party, hour: began, flight } of missions) {
        sleep(mind, reached, began);
        reached = Math.max(reached, began);
        mind.bring(back, Math.floor(flight.at / HOUR), party);
        fly(mind, flight);
      }
      sleep(mind, reached, hour);
    });
    if (!lived) return false;
    awake.set(pilot, {
      ...{ text: lived.text, nature, hour, flights: missions.map(({ flight }) => flight) },
      through: list.at(-1)?.seq ?? row?.through ?? 0,
    });
    return true;
  }

  const born = asked.filter((pilot) => {
    const row = rows.get(pilot);
    // Whoever the turn had no room for has a row that says since when they have lived, and no mind in it yet.
    if (row?.body === 'born') return true;
    if (row && live(pilot, row.body)) return false;
    if (row) console.error('Nobody can read the mind of ' + pilot + ', who is born again.');
    return true;
  });
  const taught = born.length ? await mentors(database, door, born, now) : undefined;
  for (const pilot of born)
    live(pilot, 'born', (mind) => {
      mind.stir(seedOf(commanderNumber(pilot)));
      tell(door, taught?.get(pilot), mind, MENTORED);
    });
  return awake;
}
