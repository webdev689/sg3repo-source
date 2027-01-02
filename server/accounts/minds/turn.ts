// The minds' own turn, once an hour, after the commanders' watch has been flown and kept. Everybody who flew, came
// home or has somebody to forget is woken, learns what has happened to them, and tells whoever is closest to them and
// their Union what they found. Then the Unions live the hour, and the galaxy. All of it goes in as one, or none does.
// Cursors say how far each has lived, so a turn that fails or is late costs nothing: the next ones do its work too, for
// so many commanders each, whoever is furthest behind first.

import { challenges, validPilot } from '../../../shared/commanders.ts';
import type { Report } from '../../../shared/crew/debrief.ts';
import { attackerCue } from '../../../shared/minds/cues.ts';
import { type Mind, type Minds, minds } from '../../../shared/minds/door.ts';
import { LIVE } from '../../../shared/minds/live.ts';
import { about, commanderNumber, playerNumber } from '../../../shared/minds/people.ts';
import type { War } from '../../../shared/war/war.ts';
import { battlefield } from '../commandEncounter.ts';
import { fieldHard } from '../commandExperience.ts';
import { foundryOf } from '../commandNames.ts';
import { regard } from '../commandPeers.ts';
import { population, type RecordOfService } from '../commandPopulation.ts';
import type { Db, Statement } from '../database.ts';
import { HOUR } from '../limits.ts';
import { fateOf, type Flight, fly, lessonsOf, seeKept, tell } from './lives.ts';
import { claim, holders, keep, MINE, type Row, takenIn } from './store.ts';
import { unionsLive } from './unions.ts';
import { type Awake, type Forgotten, MENTORED, numberOf, wake } from './wake.ts';
import { galaxyLives, latticeLives } from './war.ts';

/** A front as the last turn left it. */
export interface Stood {
  /** The hour it began, which with its region says which front it is. */
  readonly opened: number;
  readonly ends: number | null;
  /** The cue for who came for the place. */
  readonly foe: number;
  readonly bar: number;
  /** What players did there, in influence, and until which hour they hold the Lattice where it is. */
  readonly pushed: number;
  readonly steady: number;
}
/** What the turn keeps beside the galaxy's mind: every front as it stood, by region, and who had come for those that
 *  ended since the turn before, whose ends are news that only the next one hears. */
export interface WarNote {
  readonly fronts?: Readonly<Record<string, Stood>>;
  readonly ended?: Readonly<Record<string, number>>;
}

/** All that one turn knows, and all that it changes. Whoever is in `awake` is kept at its end. */
export interface Turn {
  readonly database: Db;
  readonly door: Minds;
  readonly now: number;
  readonly hour: number;
  /** The hour of the turn before: whoever has no mind yet has lived up to there. */
  readonly last: number;
  readonly records: readonly RecordOfService[];
  /** The war as it is now, and its fronts as they were at the turn before. */
  readonly war: War | undefined;
  readonly before: WarNote;
  /** Everybody who has a mind, and how far each has lived. */
  readonly rows: ReadonlyMap<string, Pick<Row, 'who' | 'hour' | 'through'>>;
  /** Whoever is on a mission with a player. They went down with the mind they had, so it is left as it is. */
  readonly away: ReadonlySet<string>;
  readonly awake: Map<string, Awake>;
}

const DAY = 24 * HOUR;
/** A player nobody has flown with for so long is forgotten, and whom to forget is kept longer than any report. */
const UNSEEN = 180 * DAY;
const FORGETTING = 8 * DAY;
/** How long after a career ends the others may still hear of it, in hours. */
const NEWS = 24;
/** The most commanders one turn wakes, for the memory one request has: about twice as many as an hour has to do with,
 *  where all of them after a day without a turn would be too much for any turn. */
export const MOST_AWAKE = 300;
/** How much anybody takes from a friend's word, were they to trust them wholly. */
const TOLD = 0.3;

interface Contact {
  readonly account_id: string;
  readonly pilot: string;
}

/** Everything there is to know before anybody is woken, in one trip. */
async function look(database: Db, hour: number, now: number) {
  const [galaxy, rows, flights, arrivals, forgotten, unseen, war] = await database.batch([
    database.prepare("SELECT who,hour,through,note,stamp,body FROM command_minds WHERE who='war'"),
    database.prepare('SELECT who,hour,through FROM command_minds'),
    database
      .prepare('SELECT value AS pilot FROM command_flights,json_each(command_flights.pilots) WHERE until>?1')
      .bind(now),
    database.prepare('SELECT pilot,max(seq) AS seq FROM command_sorties GROUP BY pilot'),
    database.prepare('SELECT who,person,at FROM command_forgotten'),
    database
      .prepare(
        `SELECT account_id,pilot FROM command_contacts WHERE seen<=?1*${HOUR}-?2
         AND seen>(SELECT iif(hour,hour,?1-1) FROM command_minds WHERE who='war')*${HOUR}-?2`,
      )
      .bind(hour, UNSEEN),
    database.prepare('SELECT body FROM war WHERE id=1'),
  ]);
  const body = (war!.results[0] as { body: string } | undefined)?.body;
  return {
    galaxy: galaxy!.results[0] as (Row & { readonly stamp: string }) | undefined,
    rows: new Map((rows!.results as Pick<Row, 'who' | 'hour' | 'through'>[]).map((row) => [row.who, row])),
    away: new Set((flights!.results as { pilot: string }[]).map(({ pilot }) => pilot)),
    arrivals: arrivals!.results as { pilot: string; seq: number }[],
    forgotten: forgotten!.results as Forgotten[],
    unseen: unseen!.results as Contact[],
    war: body === undefined ? undefined : (JSON.parse(body) as War),
  };
}

const noteOf = (war: War, before: WarNote): WarNote => ({
  ended: Object.fromEntries(
    Object.entries(before.fronts ?? {}).flatMap(([region, { opened, foe }]) =>
      war.fronts.some((front) => front.region === region && front.opened === opened) ? [] : [[region, foe]],
    ),
  ),
  fronts: Object.fromEntries(
    war.fronts.map(({ region, opened, ends, bar, pushed, steady }) => [
      region,
      {
        ...{ opened, ends, bar, steady, foe: attackerCue(war, region)! },
        pushed: Object.values(pushed).reduce((sum, one) => sum + one, 0),
      },
    ]),
  ),
});

const livedTo = ({ rows, last }: Pick<Turn, 'rows' | 'last'>, pilot: string) => rows.get(pilot)?.hour ?? last;

/** The peer they think most of who can be told something now: still serving, and not on a mission. */
function closest({ records, away }: Pick<Turn, 'records' | 'away'>, pilot: string): string | undefined {
  const peers = [...(records[commanderNumber(pilot)]?.temper?.peers ?? [])].sort((a, b) => regard(b) - regard(a));
  const friend = peers.find(({ id }) => records[id] && records[id].retired === undefined && !away.has('p' + id));
  return friend && 'p' + friend.id;
}

/** Who takes the place of somebody who leaves for good: whoever of their faction has flown least of all who came after
 *  the founders. The service gives no number twice, so it is somebody who has joined already. */
function heir({ records, away }: Turn, pilot: string): string | undefined {
  const self = commanderNumber(pilot);
  const [next] = records
    .flatMap(({ joined, retired, sorties }, index) =>
      joined !== undefined && retired === undefined && foundryOf(index) === foundryOf(self) && !away.has('p' + index)
        ? [{ index, sorties }]
        : [],
    )
    .sort((a, b) => a.sorties - b.sorties || b.index - a.index);
  return next && 'p' + next.index;
}

/** Changes a mind that is awake. */
export function change(turn: Turn, pilot: string, use: (mind: Mind) => void, flights: readonly Flight[] = []): void {
  const one = turn.awake.get(pilot)!;
  const { text } = turn.door.open(one.text, one.nature, use)!;
  turn.awake.set(pilot, { ...one, text, flights: [...one.flights, ...flights] });
}

type Watched = Pick<Report, 'id' | 'at' | 'place' | 'objective' | 'primary' | 'success'> &
  Pick<Report['results'][number], 'status' | 'outcome'> & { readonly pilot: string };

/** The flights of the watch these commanders have not learned from yet, each as they had it. Only their own ships
 *  tell them apart: what a career keeps of a battle holds real missions too, and forgets most of an outage. */
async function watched(turn: Turn, flew: readonly string[]): Promise<Map<string, Flight[]>> {
  const { database, records, war, before, hour } = turn;
  const all = new Map<string, Flight[]>();
  if (!flew.length) return all;
  // Somebody back from a mission is behind the others, who still have to be found beside them.
  const since = Math.min(...flew.map((pilot) => records[commanderNumber(pilot)]!.acted));
  const crews = records.flatMap(({ acted }, index) => (acted >= since ? ['p' + index] : []));
  const from = Math.min(...flew.map((pilot) => livedTo(turn, pilot)));
  const { results } = await database
    .prepare(
      `SELECT pilot,json_extract(report,'$.id') AS id,json_extract(report,'$.at') AS at,
         json_extract(report,'$.place') AS place,json_extract(report,'$.objective') AS objective,
         json_extract(report,'$.primary') AS "primary",json_extract(report,'$.success') AS success,
         json_extract(report,'$.results[0].status') AS status,json_extract(report,'$.results[0].outcome') AS outcome
       FROM (SELECT vessel.pilot,entry.value AS report FROM json_each(?1) AS want
         CROSS JOIN command_vessels AS vessel ON vessel.pilot=want.value
         CROSS JOIN json_each(CASE WHEN json_valid(vessel.body) THEN vessel.body ELSE '{}' END,'$.crew.reports') AS entry
         WHERE json_extract(entry.value,'$.id') LIKE 'watch-%')
       WHERE at>?2 AND at<=?3 ORDER BY at`,
    )
    .bind(JSON.stringify(crews), from * HOUR, hour * HOUR)
    .all<Watched>();
  const wings = new Map<string, Watched[]>();
  for (const row of results) wings.set(row.id, [...(wings.get(row.id) ?? []), row]);
  for (const row of results) {
    const { pilot, id, at } = row;
    const then = at / HOUR;
    if (then <= livedTo(turn, pilot)) continue;
    const { campaign, temper } = records[commanderNumber(pilot)]!;
    const field = battlefield(row);
    const battle = temper?.field?.past.find(([when]) => when === then);
    const flight: Flight = {
      ...{ id, at, real: false, won: !!row.success, own: fateOf(row.status, row.outcome) },
      ...(field && { region: field.region, order: field.order }),
      // No report of the watch says how hard it was.
      ...(campaign?.last?.[0] === then ? { level: campaign.last[5] } : { hard: !!battle && fieldHard(battle[4]) }),
      foe: field && (before.fronts?.[field.region]?.foe ?? (war && attackerCue(war, field.region))),
      others: wings
        .get(id)!
        .filter((other) => other.pilot !== pilot)
        .map((other) => ({ who: commanderNumber(other.pilot), fate: fateOf(other.status, other.outcome) })),
    };
    all.set(pilot, [...(all.get(pilot) ?? []), flight]);
  }
  return all;
}

/** What the players they have just been on a mission with had agreed to beforehand, and whether that is what they
 *  flew. Each player's own report says so: by now the two of them may have agreed on something else. */
async function promises({ database, awake }: Turn) {
  const real = [...awake].flatMap(([pilot, { flights }]) =>
    flights.filter((one) => one.real).map((one) => ({ pilot, one })),
  );
  if (!real.length) return [];
  const { results } = await database
    .prepare(
      `SELECT account_id,pilot,receipt,at,json_extract(episode,'$.level') AS level,
         json_extract(episode,'$.agreed') AS agreed
       FROM command_actions WHERE at>=?1 AND json_extract(episode,'$.agreed') IS NOT NULL
       AND pilot IN (SELECT value FROM json_each(?2)) ORDER BY pilot,at,account_id`,
    )
    .bind(Math.min(...real.map(({ one }) => one.at)), JSON.stringify(real.map(({ pilot }) => pilot)))
    .all<Contact & { receipt: string; at: number; level: number | null; agreed: string }>();
  return results.flatMap(({ account_id: account, pilot, receipt, at: when, level, agreed }) => {
    const player = playerNumber(account);
    const seen = real.some(
      (trip) => trip.pilot === pilot && trip.one.id === receipt && trip.one.others.some(({ who }) => who === player),
    );
    return seen ? [{ pilot, when, player, kept: challenges[level ?? -1] === agreed }] : [];
  });
}

/** Whoever comes home, and whoever leaves for good, tells the one closest to them what they have found, and `heirs` are
 *  brought up by those whose place they take. */
function debrief(turn: Turn, lessons: ReadonlyMap<string, string>, heirs: ReadonlyMap<string, string>): void {
  for (const [pilot, told] of lessons) {
    const self = commanderNumber(pilot);
    const friend = closest(turn, pilot);
    if (friend && turn.awake.has(friend)) {
      const peer = turn.records[commanderNumber(friend)]!.temper?.peers.find(({ id }) => id === self);
      change(turn, friend, (mind) => tell(turn.door, told, mind, (TOLD * (peer?.trust ?? 50)) / 100));
    }
    const heir = heirs.get(pilot);
    if (heir && turn.awake.has(heir)) change(turn, heir, (mind) => tell(turn.door, told, mind, MENTORED));
  }
}

/** Puts whom to forget where `wake` finds it, and lets go of what has been seen to. */
function forgetting(
  { database, now }: Turn,
  stamp: string,
  deleted: readonly Forgotten[],
  unseen: readonly Contact[],
): Statement[] {
  const rows = [
    // Whoever is on a mission forgets them at home.
    ...deleted.map((one) => [one.who, numberOf(one)] as const),
    ...unseen.map(({ pilot, account_id: account }) => [pilot, playerNumber(account)] as const),
  ];
  return [
    database
      .prepare(
        `INSERT INTO command_forgotten (who,person,at)
         SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),?3 FROM json_each(?2) WHERE ${MINE}
         ON CONFLICT(who,person) DO UPDATE SET at=max(at,excluded.at)`,
      )
      .bind(stamp, JSON.stringify(rows.map(([who, person]) => [who, String(person)])), now),
    database
      .prepare(
        `DELETE FROM command_forgotten WHERE ${MINE}
         AND iif(at,at<=?3,person IN (SELECT value FROM json_each(?2)))`,
      )
      .bind(stamp, JSON.stringify(deleted.map(({ person }) => person)), now - FORGETTING),
  ];
}

/** Lives the hour for everybody it touched, once: whether anything was kept. Where there are no minds, or another turn
 *  has lived it already, nothing is. */
export async function mindsTurn(database: Db, now: number): Promise<boolean> {
  const door = minds();
  if (!door) return false;
  const hour = Math.floor(now / HOUR);
  const { galaxy, arrivals, forgotten, unseen, ...seen } = await look(database, hour, now);
  if (!galaxy) throw Error('The galaxy has no mind, so the turn has nothing to go by.');
  if (galaxy.hour >= hour) return false;
  const records = await population(database, now);
  const before = JSON.parse(galaxy.note) as WarNote;
  // Before the first turn nobody has lived through anything, and the hour that is ending is theirs to begin with.
  const last = galaxy.hour || hour - 1;
  const turn: Turn = { ...seen, ...{ database, door, now, hour, last, records, before }, awake: new Map() };
  const { rows, away } = turn;
  const home = (pilot: string) => validPilot(pilot) && !!records[commanderNumber(pilot)] && !away.has(pilot);

  const flew = records
    .flatMap(({ acted }, index) => {
      const pilot = 'p' + index;
      return acted > livedTo(turn, pilot) && home(pilot) ? [pilot] : [];
    })
    .sort((a, b) => livedTo(turn, a) - livedTo(turn, b));
  const back = arrivals
    .filter(({ pilot, seq }) => home(pilot) && seq > (rows.get(pilot)?.through ?? 0))
    .map(({ pilot }) => pilot);
  const retired = records.flatMap(({ retired: then }, index) =>
    then !== undefined && then > Math.min(last, hour - NEWS) ? [{ index, pilot: 'p' + index, then }] : [],
  );
  const leaving = retired.filter(({ pilot, then }) => then > last && rows.has(pilot) && home(pilot));
  const heirs = new Map(
    LIVE.ageing
      ? leaving.flatMap(({ pilot }) => {
          const next = heir(turn, pilot);
          return next ? [[pilot, next] as const] : [];
        })
      : [],
  );
  const deleted = forgotten.filter(({ at }) => !at);
  const dear = new Map(retired.map(({ index }) => [about(index).toString(36), index]));
  const mourns = (await holders(database, [...dear.keys()])).filter(([who]) => home(who));
  const asked = forgotten.filter(
    ({ who, at }) => rows.has(who) && (!at || rows.get(who)!.hour * HOUR <= at) && home(who),
  );
  const tellers = [...leaving.map(({ pilot }) => pilot), ...back];

  // Whoever there is no room for is found by the next turn as they are by this one, by their own hour and reports. Only
  // those who leave are not, so they and whom they tell go first.
  const touched = [
    ...new Set([
      ...[...tellers.flatMap((pilot) => [pilot, closest(turn, pilot) ?? []].flat()), ...heirs.values()],
      ...[...asked, ...mourns.map(([who]) => ({ who }))].map(({ who }) => who),
      ...flew,
    ]),
  ].slice(0, MOST_AWAKE);
  for (const [pilot, one] of await wake(database, touched, now)) turn.awake.set(pilot, one);

  const flying = flew.filter((pilot) => turn.awake.has(pilot));
  for (const [pilot, flights] of await watched(turn, flying))
    if (turn.awake.has(pilot)) change(turn, pilot, (mind) => flights.forEach((one) => fly(mind, one)), flights);
  for (const { pilot, when, player, kept } of await promises(turn))
    change(turn, pilot, (mind) => seeKept(mind, when, player, kept));
  for (const [who, cue] of mourns) if (turn.awake.has(who)) change(turn, who, (mind) => mind.lose(dear.get(cue)!));
  // All of them say what they knew before anybody else spoke, so nothing goes from mouth to mouth in one evening.
  const lessons = new Map(
    [...turn.awake].flatMap(([pilot, { text, flights }]) => {
      const tells = flights.some(({ real }) => real) || leaving.some((one) => one.pilot === pilot);
      const told = tells ? lessonsOf(door, text) : undefined;
      return told === undefined ? [] : [[pilot, told] as const];
    }),
  );
  debrief(turn, lessons, heirs);
  const stamp = crypto.randomUUID();
  const unions = await unionsLive(turn, lessons, stamp);
  const lattice = await latticeLives(turn, stamp);

  const note = JSON.stringify(turn.war ? noteOf(turn.war, before) : before);
  const kept: Row[] = [...turn.awake].map(([who, { text, through }]) => ({
    who,
    hour,
    through,
    note: '{}',
    body: text,
  }));
  // Whoever flew and has no mind yet, and could not be woken now, still has it all to learn: the galaxy's hour, which
  // theirs is until they have one, is about to move on.
  const unborn = records.flatMap(({ acted }, index): Row[] => {
    const who = 'p' + index;
    const waits = acted > last && !rows.has(who) && !turn.awake.has(who) && validPilot(who);
    return waits ? [{ who, hour: last, through: 0, note: '{}', body: 'born' }] : [];
  });
  const [mine] = await database.batch([
    claim(database, stamp, galaxy.stamp),
    ...keep(database, stamp, [
      ...[...kept, ...unborn, ...unions.rows, ...lattice.rows],
      { ...galaxy, hour, note, body: galaxyLives(turn, galaxy.body) },
    ]),
    ...[...unions.writes, ...lattice.writes],
    takenIn(
      database,
      stamp,
      kept.map(({ who, through }) => [who, rows.get(who)?.through ?? 0, through]),
    ),
    ...forgetting(
      turn,
      stamp,
      deleted,
      unseen.filter(({ pilot }) => rows.has(pilot)),
    ),
  ]);
  return !!mine!.meta.changes;
}
