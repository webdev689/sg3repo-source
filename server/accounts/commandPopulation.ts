import * as unions from './unionWatch.ts';
import type { Snapshot } from './unionStore.ts';
import { gearLimit } from '../../shared/cargo.ts';
import { reservedGear } from '../../shared/crew/recruitRoster.ts';
import type { Honours } from './commandHonours.ts';
import { kindsOf } from '../../shared/war/cause.ts';
import { objectives } from '../../shared/crew/commandPayment.ts';
import { learnedMission } from './commandTelemetry.ts';
import { preferredMission } from './commandLife.ts';
import { type Wishlist, regalia, jointTask } from './commandGoals.ts';
import type { CauseBook } from './commandCause.ts';
import type { MindRecord } from './commandCognition.ts';
import { packArchive, readArchive } from './commandArchive.ts';
import { attendance, respite, type Session } from './commandSessions.ts';
import { noticeFlight, watchTrends, type Scene } from './commandTrends.ts';
import { prepareDiscovery, rehearseFlight, rememberKit } from './commandRehearsal.ts';
import type { PatternBook } from './commandHabits.ts';
import type { Notebook } from './commandDiscovery.ts';
// A watch is an hour of campaign time. Crews that nobody is watching use this clock, never a room or a login.
import { introduce, startWatch } from './commandIntake.ts';
import { challenges, type Pilot, POPULATION } from '../../shared/commanders.ts';
import { careerOf } from '../../shared/crew/commanderCareer.ts';
import { slotOf, groupOf, foundryOf, callsigns, identity, vesselName, nameOf } from './commandNames.ts';
export { pilotNames, nameOf, identity, vesselName } from './commandNames.ts';
import { motivation, type Ambition, reviewAmbition, routinePace, rememberDeployment } from './commandAmbition.ts';
import {
  type Leanings,
  type UnionBook,
  linkUnions,
  rememberUnions,
  type UnionSeat,
  unionName,
  musterUnions,
} from './commandSociety.ts';
import { posted, scheduleFarewell } from './commandVisits.ts';
export { locations } from './commandVisits.ts';
import { PLANETS } from '../../shared/war/galaxy.ts';
import { begin, type Front, type War } from '../../shared/war/war.ts';
import { campaign, type CampaignBook, policy } from './commandCampaign.ts';
import { coach, organize, prepareFlight, rendezvous, reportFlight } from './commandCircles.ts';
import { doctrine, fieldRun } from './commandExperience.ts';
import { agePeers, confer, debrief, outlook, rivals } from './commandPeers.ts';
import { disposition, nextWatch, pace, roll, seedOf, type Temper, trait } from './commandTemper.ts';
import type { Db } from './database.ts';
import { HOUR } from './limits.ts';

import { grantService } from '../../shared/crew/debrief.ts';
import { embark, unload } from './commandStores.ts';
import { type Vessel, prepare, project, settle } from './commandVessel.ts';
import { grade, posting } from './commandPosting.ts';
export { grade, posting };
import { type MissionWatch, type Incidents, campaignAt, missionWatch } from './commandFronts.ts';
import { simulateFlight } from './commandSpoils.ts';
import { reflect, study, type School } from './commandLearning.ts';
import { type Leans, leansOf } from './minds/leans.ts';
import { brief, practiceRun, readDiscussions } from './commandLessons.ts';
import { develop, land, pendingReceipts } from './commandReturns.ts';
export { introduce, startWatch, POPULATION, roll };

const stops = ['raum', ...PLANETS.keys()];

export interface RecordOfService extends MindRecord {
  session?: Session;
  scene?: Scene;
  joined?: number;
  retired?: number;
  causes?: CauseBook;
  society?: UnionBook;
  /** Their Union's tag as the register last had it, empty for none. */
  union?: string;
  membership?: UnionSeat;
  honours?: Honours;
  wishes?: Wishlist;
  pursuit?: Ambition;
  farewell?: [loss: number, visit: number];
  patterns?: PatternBook;
  research?: Notebook;
  school?: School;
  // Hydrated only while acting. unload() moves this into its own row before committing.
  hold?: Vessel;
  temper?: Temper;
  campaign?: CampaignBook;
  xp: number;
  bank: number;
  kit: number;
  modules: number;
  sorties: number;
  wins: number;
  // Each slot holds the recovery hour, experience and enlistment number of one of the commander's crew.
  crew: [number, number, number][];
  partner: number;
  trust: number;
  front: string;
  order: string;
  acted: number;
  losses: number;
  patrol: string;
}

const station = (index: number) => stops[index % stops.length]!;

// Assign stations and refits before counting a partner as present. Someone who is online but
// serving elsewhere gives no combat bonus, shared memory or new trust to their regular wingmate.
function available(index: number, record: RecordOfService, hour: number, leave: Set<string>, active: Set<number>) {
  record.front = '';
  if (record.retired !== undefined) {
    record.order = 'Retired';
    return false;
  }
  nextWatch(index, record, hour);
  agePeers(record, hour, (id) => foundryOf(index) === foundryOf(id));
  if (active.has(index)) reviewAmbition(index, record, hour);
  if (record.patrol) record.order = 'On station';
  else if (leave.has('p' + index)) record.order = 'On attachment';
  else if (!active.has(index)) record.order = 'Off duty';
  else if (
    (record.crew.length > 0 && record.crew.every(([due]) => due > hour)) ||
    (record.losses > 1 && roll(seedOf(index) + hour * 43) % 3 !== 0)
  ) {
    record.order = 'Refitting';
    record.losses = 0;
  } else if (respite(index, record, hour, 0)) {
    record.order = 'Standing by';
  } else {
    record.order = 'On patrol';
    return true;
  }
  return false;
}

export function dispatch(
  records: RecordOfService[],
  hour: number,
  map: MissionWatch,
  group: number[],
  world?: Snapshot,
  leans?: Leans,
) {
  const index = group[0]!;
  const { war } = map;
  const last = records[slotOf(index) * 4]!.front;
  const rally = unions.assignment(world, index);
  const target = posting(index, hour, war.fronts, last, records[index]!, group, war, rally, leans?.pilot(index, war));
  if (!target) return;
  const choices = kindsOf(target);
  const choice = roll(slotOf(index) + hour);
  const preferred = preferredMission(records[index]!, choices, choice);
  const kind = preferred ?? learnedMission(choices, choice, records[index]!.losses > 0);
  const order = objectives[kind];
  const level = Math.min(...group.map((id) => grade(id, records[id]!, hour)));
  const plan = map.order(target.region, kind, level, records[index]!.wins, group.map(foundryOf));
  if (!plan) return;
  const flights = group.flatMap((id) => {
    const record = records[id]!;
    const fit = prepare(record, identity(id), hour * HOUR, level);
    if (!fit) {
      record.order = 'Refitting';
      return [];
    }
    const trial = practiceRun(id, record, hour, level, group.length, index);
    return [{ id, record, trial, ...fit }];
  });
  // Do not award a joint mission, training or supplies to an absent soldier.
  if (flights.length !== group.length) return;
  if (group.length > 1) prepareFlight(records, group, hour);
  let chances = 0;
  for (const { record, id, issued, supplies, trial } of flights) {
    record.front = target.region;
    record.order = order;
    record.acted = hour;
    const mate = id === index ? group[1] : index;
    const advantage = mate === undefined ? 0 : 5 + (mate === record.partner ? Math.min(record.trust, 6) : 0);
    const skill = Math.min(15, issued.person.points) + (issued.grade?.tier ?? 0) * 3;
    const prepared = supplies.patch + Number(supplies.pouch);
    chances += 63 + advantage + skill + prepared - level * 9 + (trial?.effect ?? 0);
  }
  // Separate flights in one wing roll independently. Only a shared deployment shares the outcome.
  const won = roll(hour * 7919 + index) % 100 < chances / flights.length;
  unions.flight(world, hour, group, target.region, won, level);
  const { payments, report } = simulateFlight(
    flights.map((row) => row.issued),
    {
      hour,
      region: target.region,
      order,
      level,
      won,
      plan,
      room: flights.map(({ record }) => gearLimit - reservedGear(record.hold!.crew)),
    },
  );
  for (const [pad, { record, id, member, trial }] of flights.entries()) {
    const payment = payments[pad]!;
    const junior = member.points < 10;
    const result = settle(record, payment);
    if (!result) throw Error('The background mission has no matching crew.');
    rehearseFlight(id, record, hour, flights[pad]!.issued, level, group, won, result);
    rememberKit(record, hour, flights[pad]!.issued, won, result.injury);
    if (trial) reflect(id, record, hour, { drill: trial.drill, won, injury: result.injury, simulated: true });
    fieldRun(id, record, hour, level, won, member.serial, result.injury, result.dead, member.call);
    develop(record, won, level, payment.sortie.credits, result.injury);
    rememberDeployment(
      record,
      hour,
      target.region,
      won,
      !result.injury && !result.dead && payment.sortie.team[pad]?.status !== 'left',
      junior,
      flights.length > 1,
    );
    const slot = record.crew.find((entry) => entry[2] === member.serial);
    if (slot) {
      const before = slot[1];
      coach(records, id, group, hour, slot);
      if (slot[1] > before) grantService(result.member, slot[1] - before, payment.sortie.place);
    }
    project(record);
  }
  map.resolve(plan, report);
  map.flew(plan, group.map(foundryOf), won);
  noticeFlight(
    records,
    group,
    hour,
    flights.map((row) => row.issued),
  );
  if (group.length > 1) {
    for (const id of group) debrief(records, id, id === index ? group[1]! : index, hour);
    reportFlight(records, group, hour, won, level);
    for (const [i, a] of group.entries()) for (const b of group.slice(i + 1)) study(records, a, b, hour);
  }
}

function planFlights(records: RecordOfService[], hour: number, ready: Set<number>, world?: Snapshot) {
  const groups: number[][] = [];
  function launch(group: number[]) {
    groups.push(group);
    for (const id of group) ready.delete(id);
  }
  for (const flight of rendezvous(records, ready, hour)) launch(flight);
  for (const index of ready) {
    const record = records[index]!;
    const person = record.temper!;
    const union =
      world && !person.flight
        ? unions.unionMate(
            world,
            index,
            hour,
            ready,
            (id) =>
              !records[id]!.temper!.flight &&
              foundryOf(index) === foundryOf(id) &&
              !rivals(records, index, id) &&
              records[id]!.temper!.goal !== 'Regroup',
          )
        : undefined;
    const candidate = person.flight?.id ?? union ?? record.partner;
    const mate = records[candidate]!;
    const other = mate.temper!;
    const pairing =
      ready.has(candidate) &&
      foundryOf(index) === foundryOf(candidate) &&
      !rivals(records, index, candidate) &&
      person.goal !== 'Regroup' &&
      other.goal !== 'Regroup';
    const planned = pairing && person.flight?.id === candidate && other.flight?.id === index;
    if (
      !planned &&
      roll(seedOf(index) + hour * 43) % 100 >=
        Math.max(2, pace(index, person) + policy(record, hour).tempo + routinePace(record, hour))
    )
      continue;
    const willing =
      !person.flight &&
      !other.flight &&
      mate.partner === index &&
      roll(hour * 313 + index) % 100 <
        10 + record.trust * 3 + other.loyalty / 4 + (motivation(record).partner ?? 0) + (jointTask(record) ? 12 : 0);
    const together = planned || (pairing && (union !== undefined || willing));
    launch(together ? [index, candidate] : [index]);
  }
  return groups;
}

function schedule(
  records: RecordOfService[],
  hour: number,
  leave: Set<string>,
  fronts: readonly Front[],
  world?: Snapshot,
  leanings?: Leanings,
) {
  // Rotate a pair of duty watches through each system. They have a single posting, including
  // while the room is empty. A pilot on patrol cannot also earn an off-screen combat victory.
  musterUnions(records, hour, fronts, leave, world?.state, leanings);
  const roster = attendance(records, hour, leave, fronts);
  const active = new Set(roster);
  // IDs arrive in contiguous wings. Do not send an entire intake to guard duty
  // in lieu of its first actual deployment. Experienced pilots rotate first.
  const regulars = roster.filter((id) => records[id]!.joined === undefined || records[id]!.sorties > 0);
  const stations = regulars.length >= stops.length * 2 + 12 ? regulars : roster;
  const base = roll(hour + 107) % Math.max(1, stations.length);
  for (const record of records) record.patrol = '';
  for (let offset = 0; offset < Math.min(stations.length, stops.length * 2 + 12); offset++) {
    const index = stations[(base + offset) % stations.length]!;
    records[index]!.patrol = offset < stops.length * 2 ? station(offset) : 'raum';
  }
  const ready = new Set<number>();
  for (const [index, record] of records.entries()) {
    if (available(index, record, hour, leave, active)) ready.add(index);
  }
  const present = roster.filter((id) => records[id]!.order !== 'Standing by');
  organize(records, present, hour, foundryOf);
  return { roster: present, groups: planFlights(records, hour, ready, world) };
}
function choices(
  records: RecordOfService[],
  hour: number,
  map: MissionWatch,
  plan: ReturnType<typeof schedule>,
  world?: Snapshot,
  leans?: Leans,
) {
  for (const group of plan.groups) dispatch(records, hour, map, group, world, leans);
  confer(records, plan.roster, hour, foundryOf);
  rememberUnions(records, hour, groupOf);
  watchTrends(records, hour, plan.roster, (id) => unionName(id, records[id]!));
  for (const record of records) scheduleFarewell(record, hour);
  return records;
}

export function advance(
  records: RecordOfService[],
  hour: number,
  fronts: readonly Front[],
  leave: Set<string>,
  world?: Snapshot,
) {
  const map = missionWatch({ ...begin(hour), fronts, orbits: [] }, { serial: 0, sites: {} });
  return choices(records, hour, map, schedule(records, hour, leave, fronts, world), world);
}

async function watchHour(
  database: Db,
  records: RecordOfService[],
  hour: number,
  map: MissionWatch,
  leave: Set<string>,
  world?: Snapshot,
  leans?: Leans,
) {
  if (world) unions.enroll(world.state, records);
  await unions.watchDawn(database, world, records, hour);
  const plan = schedule(records, hour, leave, map.war.fronts, world, leans?.unions(map.war, world?.state));
  await leans?.know(plan.groups);
  const damaged = await embark(database, records, plan.groups.flat());
  for (const id of damaged) {
    world?.damaged?.add('p' + id);
    records[id]!.order = 'Refitting';
  }
  // A recovered archive or a just-landed live mission can already contain this
  // watch's pilot reports. Never launch the same crew into the same hour twice.
  plan.groups = plan.groups.filter(
    (group) =>
      !group.some((id) => damaged.has(id) || records[id]!.hold?.crew.reports.some(({ at }) => at >= hour * HOUR)),
  );
  choices(records, hour, map, plan, world, leans);
}

/** Hours an outage plays back: 24 for the first pilots, fewer as the watch grows, for the memory one request has. */
export const replayed = (pilots: number) => Math.floor((24 * POPULATION) / pilots);

// A cold worker reads one generation of the checkpoint. Only the first read after the turn of the hour writes it.
let cache: { database: Db; hour: number; records: RecordOfService[] } | undefined;
export async function population(database: Db, requested: number, opening = false) {
  const target = Math.floor(requested / HOUR);
  if (!opening && cache?.database === database && cache.hour >= target) return cache.records;
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await unions.currentWatch(database);
    const now = row ? requested : await unions.firstWatch(database, requested);
    if (now === undefined) continue;
    const hour = Math.floor(now / HOUR);
    const saved = row ? await readArchive(database, row) : undefined;
    if (row && !saved) continue;
    const records = saved?.records ?? startWatch();
    const founded = saved?.founded ?? hour;
    linkUnions(records, groupOf);
    if (row)
      records.forEach((record, index) => {
        // Only the private table may supply equipment, even on a resumed watch.
        delete record.hold;
        disposition(index, record);
      });
    // Radio and roster reads must not spend a saved fleet's Credits between turns.
    // Only the register can request a same-hour opening. A new hour still runs normally.
    if (opening && row?.opening && row.hour >= hour) {
      if (!(await unions.installed(database, records, row, now, saved))) continue;
    } else if (!row || row.hour < hour) {
      const previous = row?.hour ?? hour - 1;
      const [map, attached, queued] = await database.batch<{
        body: string;
        pilot: string;
        version: number;
        reports: number;
        talks: number;
        equipped: number;
        deferred: number;
        enabled: number;
      }>([
        database.prepare('SELECT version, body FROM war WHERE id = 1'),
        database
          .prepare(
            `SELECT pilot FROM command_duty WHERE until > ?1 UNION
          SELECT value AS pilot FROM command_flights, json_each(command_flights.pilots) WHERE until > ?1`,
          )
          .bind(now),
        database.prepare(`SELECT coalesce((SELECT max(seq) FROM command_sorties), 0) AS reports,
          coalesce((SELECT max(seq) FROM command_conversations), 0) AS talks,
          EXISTS(SELECT 1 FROM command_sorties WHERE deferred=1) AS deferred,
          EXISTS(SELECT 1 FROM command_vessels) AS equipped,(SELECT enabled FROM union_clock) AS enabled`),
      ]);
      const war = map?.results[0]?.body;
      const version = map?.results[0]?.version ?? null;
      const source = war ? (JSON.parse(war) as War) : undefined;
      const incidents: Incidents = saved?.incidents ?? { serial: 0, sites: {} };
      const watchAt = (tick: number) => missionWatch(campaignAt(source, tick, founded), incidents);
      const leave = new Set(attached?.results.map(({ pilot }) => pilot));

      const from = Math.max(previous + 1, hour + 1 - replayed(records.length));
      const pending = queued!.results[0]!;
      const world = pending.enabled ? await unions.watchRegister(database, records, from, now) : undefined;
      const previousSeq = row?.last_seq ?? 0;
      const { arrivals: receipts, lastSeq } = await pendingReceipts(
        database,
        previousSeq,
        pending.reports,
        !!pending.deferred,
      );
      // A forged report for a future ID cannot create a career or be paid on its debut.
      const arrivals = receipts.filter(({ pilot }) => !!records[Number(pilot.slice(1))]);
      // Nobody can have flown a background run with a weapon still at the front.
      const lastTalk = await readDiscussions(database, records, row?.last_talk ?? 0, pending.talks, now);
      const waiting = new Set([...leave, ...arrivals.map((row) => row.pilot)]);
      const leans = await leansOf(database);
      for (let tick = from; tick < hour; tick++) {
        introduce(records, founded, tick);
        await watchHour(database, records, tick, watchAt(tick), waiting, world, leans);
      }
      introduce(records, founded, hour);
      const damaged = await embark(
        database,
        records,
        arrivals.map((row) => Number(row.pilot.slice(1))),
      );
      for (const id of damaged) world?.damaged?.add('p' + id);
      for (const report of arrivals) {
        const index = Number(report.pilot.slice(1));
        if (!damaged.has(index)) land(index, records[index]!, report, hour, now);
      }
      // Empty installations can start directly. If only the public checkpoint is
      // missing, hydrate the surviving vessels before any first-watch purchase.
      const current = watchAt(hour);
      if (row || pending.equipped || world) await watchHour(database, records, hour, current, leave, world, leans);
      else choices(records, hour, current, schedule(records, hour, leave, current.war.fronts));
      // The first board also needs a recruiting round. Do it after this
      // watch's flights so a new charter earns no retroactive mission credit.
      if (world && !world.revision && Math.floor(from / 24) === Math.floor(hour / 24)) {
        await unions.watchDawn(database, world, records, hour, true);
        musterUnions(records, hour, current.war.fronts, leave, world.state);
      }
      // A new archive may only insert. Matching the artificial previous hour on conflict
      // would overwrite a real checkpoint if two cold requests straddled the hour.
      const stamp = crypto.randomUUID();
      const saves = unload(database, records, stamp, true);
      // Unreadable ships alone keep their place in the queue. Clearing a flag,
      // advancing the public cursor and paying the private vessel are one write.
      if (damaged.size || pending.deferred) {
        const held = JSON.stringify([...damaged].map((id) => 'p' + id));
        saves.push(
          database
            .prepare(
              `UPDATE command_sorties SET deferred=1-deferred
          WHERE (deferred=1 OR (seq>?1 AND seq<=?2))
          AND deferred != (pilot IN (SELECT value FROM json_each(?3)))
          AND EXISTS (SELECT 1 FROM command_population WHERE id=1 AND stamp=?4)`,
            )
            .bind(previousSeq, lastSeq, held, stamp),
        );
      }
      // Only the current watch can influence a front. A delayed job never
      // replays past victories against today's map. Where missions or Union orders
      // won every other try, the last one saves the hour and leaves the map alone.
      const supported = attempt < 3 && current.close();
      if (supported && (!source || (source.hour <= hour && source !== supported))) {
        saves.push(
          database
            .prepare(
              `INSERT INTO war(id,version,body)
          SELECT 1,?1,?2 WHERE EXISTS(SELECT 1 FROM command_population WHERE id=1 AND stamp=?3)
          ON CONFLICT(id) DO UPDATE SET version=excluded.version,body=excluded.body`,
            )
            .bind((version ?? 0) + 1, JSON.stringify(supported), stamp),
        );
      }
      if (world) saves.push(...unions.saveRegister(database, world, records, stamp, now));
      const packed = packArchive(database, records, stamp, founded, incidents);
      const checkpoint = database
        .prepare(
          `INSERT INTO command_population(id,hour,body,last_seq,last_talk,stamp) SELECT 1,?1,?2,?4,?5,?6 WHERE EXISTS(SELECT 1 FROM union_clock WHERE enabled=?8 AND (?9 IS NULL OR (revision=?9 AND coalesce((SELECT max(seq) FROM union_events),0)=?10)))
          AND (?12 OR (SELECT version FROM war WHERE id=1) IS ?11)
        ON CONFLICT(id) DO UPDATE SET hour=?1,body=?2,last_seq=?4,last_talk=?5,stamp=?6
        WHERE hour=?3 AND stamp=?7`,
        )
        .bind(
          hour,
          packed.body,
          row?.hour ?? null,
          lastSeq,
          lastTalk,
          stamp,
          row?.stamp ?? null,
          pending.enabled,
          world?.revision ?? null,
          world?.frontier ?? null,
          version,
          Number(!supported),
        );
      const [write] = await database.batch([checkpoint, ...packed.writes, ...saves]);
      if (!write!.meta.changes || hour < target) continue;
    }
    const savedHour = Math.max(row?.hour ?? hour, hour);
    if (cache?.database === database && cache.hour > savedHour) return cache.records;
    // The turn may have opened the register, or moved someone to another Union.
    linkUnions(records, groupOf);
    cache = { database, hour: savedHour, records };
    return records;
  }
  throw Error('Population changed during the watch.');
}

const deck = ['Checking equipment', 'At the chart', 'Standing by', 'At the pads'];
const cycle = (seed: number, now: number) => Math.floor((now / 1000 + (seed % 241)) / 117);

export function pilot(index: number, record: RecordOfService, now: number): Pilot {
  const seed = seedOf(index);
  const name = nameOf(index);
  const hour = Math.floor(now / HOUR);
  const level = careerOf(record.xp).level;
  const field = doctrine(index, record, hour);
  const drill = brief(index, record, hour);
  if (drill) field.drill = drill;
  prepareDiscovery(index, record, hour, field);
  const wing = slotOf(index);
  const home = index % 5 === 0 ? 'raum' : station(index);
  const port = (record.patrol || record.front.split('/')[0] || home).toLowerCase();
  const online = record.retired === undefined && record.order !== 'Off duty';
  const task =
    record.order === 'On patrol' && respite(index, record, hour, Math.floor((now % HOUR) / 60000))
      ? 'Taking a break'
      : record.order;
  const open = online && record.front && roll(wing + Math.floor(now / 600000)) % 4 === index % 4;
  const points = record.modules;
  const modules = Math.floor((points + 2) / 3) + 4 * Math.floor((points + 1) / 3) + 16 * Math.floor(points / 3);
  return posted(
    {
      ...regalia(record),
      id: 'p' + index,
      seed,
      name,
      level,
      pledge: foundryOf(index),
      vessel: vesselName(index),
      role: identity(index).role,
      trait: trait(index, disposition(index, record)),
      mind: {
        ...outlook(record.temper!, nameOf, hour),
        field,
        campaign: campaign(index, record, hour, nameOf),
      },
      union: unionName(index, record),
      task,
      planet: port[0]!.toUpperCase() + port.slice(1),
      online,
      sorties: record.sorties,
      wins: record.wins,
      modules,
      kit: record.kit,
      wing: callsigns[wing % callsigns.length]! + ' ' + (Math.floor(wing / callsigns.length) + 1),
      listing: open ? record.order + ' · ' + challenges[grade(index, record, hour)]! : '',
    },
    record,
  );
}

export function aboard(shipmate: Pilot, now: number, planet: string): Pilot {
  return { ...shipmate, online: true, task: deck[cycle(shipmate.seed, now) % deck.length]!, planet, listing: '' };
}
