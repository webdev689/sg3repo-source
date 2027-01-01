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
import { learnReturn, prepareDiscovery, rehearseFlight, rememberKit } from './commandRehearsal.ts';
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
import { doctrine, fieldReport, fieldRun } from './commandExperience.ts';
import { pilotResult } from './commandMemory.ts';
import { agePeers, confer, debrief, outlook, rivals } from './commandPeers.ts';
import { disposition, learned, nextWatch, pace, returned, roll, seedOf, type Temper, trait } from './commandTemper.ts';
import type { Db } from './database.ts';
import { HOUR } from './limits.ts';

import { grantService } from '../../shared/crew/debrief.ts';
import { addCurrency } from '../../shared/loot.ts';
import { embark, unload } from './commandStores.ts';
import { type Vessel, prepare, project, settle } from './commandVessel.ts';
import { grade, posting } from './commandPosting.ts';
export { grade, posting };
import { type MissionWatch, type Incidents, campaignAt, missionWatch } from './commandFronts.ts';
import { simulateFlight } from './commandSpoils.ts';
import { reflect, study, type School } from './commandLearning.ts';
import { brief, practiceRun, readDiscussions } from './commandLessons.ts';
import { applyReceipt, pendingReceipts } from './commandReturns.ts';
export { introduce, startWatch, POPULATION, roll };

const stops = ['raum', ...PLANETS.keys()];

export interface RecordOfService extends MindRecord {
  session?: Session;
  scene?: Scene;
  joined?: number;
  retired?: number;
  causes?: CauseBook;
  society?: UnionBook;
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

function develop(record: RecordOfService, success: boolean, level: number, pay: number, injury = false) {
  learned(record.temper!, success, level, injury);

  record.sorties++;
  record.wins += Number(success);
  record.xp = addCurrency(record.xp, pay);
  record.losses = success ? 0 : record.losses + 1;
}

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

export function dispatch(records: RecordOfService[], hour: number, map: MissionWatch, group: number[]) {
  const index = group[0]!;
  const target = posting(
    index,
    hour,
    map.war.fronts,
    records[slotOf(index) * 4]!.front,
    records[index]!,
    group,
    map.war,
  );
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

function planFlights(records: RecordOfService[], hour: number, ready: Set<number>) {
  const groups: number[][] = [];
  function launch(group: number[]) {
    groups.push(group);
    for (const id of group) ready.delete(id);
  }
  for (const flight of rendezvous(records, ready, hour)) launch(flight);
  for (const index of ready) {
    const record = records[index]!;
    const person = record.temper!;
    const candidate = person.flight?.id ?? record.partner;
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
    const together = planned || (pairing && willing);
    launch(together ? [index, candidate] : [index]);
  }
  return groups;
}

function schedule(records: RecordOfService[], hour: number, leave: Set<string>, fronts: readonly Front[]) {
  // Rotate a pair of duty watches through each system. They have a single posting, including
  // while the room is empty. A pilot on patrol cannot also earn an off-screen combat victory.
  musterUnions(records, hour, fronts, leave);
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
  return { roster: present, groups: planFlights(records, hour, ready) };
}
function choices(records: RecordOfService[], hour: number, map: MissionWatch, plan: ReturnType<typeof schedule>) {
  for (const group of plan.groups) dispatch(records, hour, map, group);
  confer(records, plan.roster, hour, foundryOf);
  rememberUnions(records, hour, groupOf);
  watchTrends(records, hour, plan.roster, (id) => unionName(id, records[id]!));
  for (const record of records) scheduleFarewell(record, hour);
  return records;
}

export function advance(records: RecordOfService[], hour: number, fronts: readonly Front[], leave: Set<string>) {
  const map = missionWatch({ ...begin(hour), fronts, orbits: [] }, { serial: 0, sites: {} });
  return choices(records, hour, map, schedule(records, hour, leave, fronts));
}

async function watchHour(
  database: Db,
  records: RecordOfService[],
  hour: number,
  map: MissionWatch,
  leave: Set<string>,
) {
  const plan = schedule(records, hour, leave, map.war.fronts);
  const damaged = await embark(database, records, plan.groups.flat());
  for (const id of damaged) records[id]!.order = 'Refitting';
  // A recovered archive or a just-landed live mission can already contain this
  // watch's pilot reports. Never launch the same crew into the same hour twice.
  plan.groups = plan.groups.filter(
    (group) =>
      !group.some((id) => damaged.has(id) || records[id]!.hold?.crew.reports.some(({ at }) => at >= hour * HOUR)),
  );
  choices(records, hour, map, plan);
}

interface Archive {
  stamp: string;
  last_seq: number;
  last_talk: number;
  hour: number;
  body: string;
}

// A cold worker reads one generation of the checkpoint. Only the first read after the turn of the hour writes it.
let cache: { database: Db; hour: number; records: RecordOfService[] } | undefined;
export async function population(database: Db, now: number) {
  const hour = Math.floor(now / HOUR);
  if (cache?.database === database && cache.hour >= hour) return cache.records;
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await database
      .prepare('SELECT hour, body, last_seq, last_talk, stamp FROM command_population WHERE id = 1')
      .first<Archive>();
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
    if (!row || row.hour < hour) {
      const previous = row?.hour ?? hour - 1;
      const [map, attached, queued] = await database.batch<{
        body: string;
        pilot: string;
        version: number;
        reports: number;
        talks: number;
        equipped: number;
        deferred: number;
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
          EXISTS(SELECT 1 FROM command_vessels) AS equipped`),
      ]);
      const war = map?.results[0]?.body;
      const version = map?.results[0]?.version ?? null;
      const source = war ? (JSON.parse(war) as War) : undefined;
      const incidents: Incidents = saved?.incidents ?? { serial: 0, sites: {} };
      const watchAt = (tick: number) => missionWatch(campaignAt(source, tick, founded), incidents);
      const leave = new Set(attached?.results.map(({ pilot }) => pilot));

      const pending = queued!.results[0]!;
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
      for (let tick = Math.max(previous + 1, hour - 23); tick < hour; tick++) {
        introduce(records, founded, tick);
        await watchHour(database, records, tick, watchAt(tick), waiting);
      }
      introduce(records, founded, hour);
      const damaged = await embark(
        database,
        records,
        arrivals.map((row) => Number(row.pilot.slice(1))),
      );
      for (const report of arrivals) {
        const index = Number(report.pilot.slice(1));
        if (damaged.has(index)) continue;
        const record = records[index]!;
        const result = pilotResult(report.result);
        const actual = applyReceipt(record, report);
        if (actual === null) continue;
        // Older rooms sent the result only. Preserve their one-time service credit, never roll loot for them.
        const pay = actual?.credits ?? (report.won ? 145 + 62 * (result?.level ?? 1) : 38);
        if (!actual) {
          record.bank = addCurrency(record.bank, pay);
          if (record.hold) {
            const { crew } = record.hold;
            crew.credits = addCurrency(crew.credits, pay);
            crew.banked = addCurrency(crew.banked ?? 0, pay);
          }
        }
        develop(record, !!report.won, result?.level ?? 1, pay, actual?.soldier?.injury);
        if (result) {
          returned(record.temper!, result);
          if (actual) learnReturn(index, record, Math.floor(report.at / HOUR), result.samples);
          if (actual && result.drill)
            reflect(index, record, Math.floor(report.at / HOUR), {
              drill: result.drill,
              won: result.regrouped ?? !!report.won,
              injury: actual.soldier?.injury ?? false,
              left: result.regrouped === undefined && result.status === 'left',
              aid: result.aid,
            });
          fieldReport(index, record, Math.floor(report.at / HOUR), !!report.won, result, hour, actual?.soldier);
        }
        if (record.hold) project(record);
        if (actual?.soldier && result && report.at <= now) {
          const soldier = actual.soldier;
          const junior = record.crew.some(([, points, serial]) => serial === soldier.serial && points < 10);
          rememberDeployment(
            record,
            Math.floor(report.at / HOUR),
            result.region,
            !!report.won,
            !soldier.injury && !soldier.dead && result.status !== 'left',
            junior,
            true,
            result.order,
          );
        }
      }
      // Empty installations can start directly. If only the public checkpoint is
      // missing, hydrate the surviving vessels before any first-watch purchase.
      const current = watchAt(hour);
      if (row || pending.equipped) await watchHour(database, records, hour, current, leave);
      else choices(records, hour, current, schedule(records, hour, leave, current.war.fronts));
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
      // replays past victories against today's map.
      const supported = current.close();
      if (!source || (source.hour <= hour && source !== supported)) {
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
      const packed = packArchive(database, records, stamp, founded, incidents);
      const checkpoint = database
        .prepare(
          `INSERT INTO command_population(id,hour,body,last_seq,last_talk,stamp)
        SELECT 1,?1,?2,?4,?5,?6 WHERE (SELECT version FROM war WHERE id=1) IS ?8
        ON CONFLICT(id) DO UPDATE SET hour=?1,body=?2,last_seq=?4,last_talk=?5,stamp=?6
        WHERE hour=?3 AND stamp=?7`,
        )
        .bind(hour, packed.body, row?.hour ?? null, lastSeq, lastTalk, stamp, row?.stamp ?? null, version);
      const [write] = await database.batch([checkpoint, ...packed.writes, ...saves]);
      if (!write!.meta.changes) continue;
    }
    const savedHour = Math.max(row?.hour ?? hour, hour);
    if (cache?.database === database && cache.hour > savedHour) return cache.records;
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
