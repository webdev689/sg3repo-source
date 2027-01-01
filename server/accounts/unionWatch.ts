import { register, type Registry } from '../../shared/union/state.ts';
import { advance, fitCrew } from '../../shared/union/pilots.ts';
import { erase, report } from '../../shared/union/registry.ts';
import { identity } from './commandNames.ts';
import { packArchive } from './commandArchive.ts';
import type { Incidents } from './commandFronts.ts';
import type { RecordOfService } from './commandPopulation.ts';
import type { Db, Statement } from './database.ts';
import { closeBoard, settleEvents, committed, DAY, pagesFor, snapshot, type Snapshot } from './unionStore.ts';
import { embark } from './commandStores.ts';
import { clearWatch, stageWatch } from './commandVessel.ts';
import { uniform } from '../../shared/union/uniform.ts';

interface Archive {
  opening: number;
  stamp: string;
  last_seq: number;
  last_talk: number;
  hour: number;
  body: string;
}

export function currentWatch(database: Db) {
  return database
    .prepare(
      `SELECT hour, body, last_seq, last_talk, stamp,
        EXISTS(SELECT 1 FROM union_clock WHERE enabled=1 AND revision=0) AS opening FROM command_population WHERE id = 1`,
    )
    .first<Archive>();
}

// An existing campaign can receive Unions between departures. Open the
// register at its current hour with the private balances, without replaying
// any sorties, pay or conversations. Only the caller holding both stamps wins.
export async function installed(
  database: Db,
  records: RecordOfService[],
  row: Archive,
  now: number,
  { founded = row.hour, incidents }: { founded?: number | undefined; incidents?: Incidents } = {},
) {
  const world = await watchRegister(database, records, row.hour, now);
  if (world.revision) return false;
  await watchDawn(database, world, records, row.hour, true);
  const stamp = crypto.randomUUID();
  const register = saveRegister(database, world, records, stamp, now);
  const packed = packArchive(database, records, stamp, founded, incidents);
  const checkpoint = database
    .prepare(
      `UPDATE command_population SET body=?1,stamp=?2 WHERE id=1 AND stamp=?3 AND hour=?4
     AND EXISTS(SELECT 1 FROM union_clock WHERE enabled=1 AND revision=0)
     AND coalesce((SELECT max(seq) FROM union_events),0)=?5`,
    )
    .bind(packed.body, stamp, row.stamp, row.hour, world.frontier);
  const [write] = await database.batch([checkpoint, ...packed.writes, ...register]);
  return !!write!.meta.changes;
}

// Fix the first turn before the size of the launch party can reorder two cold
// workers. Either worker can finish the reserved turn, even after a crash.
// A null result means the archive appeared while this worker was starting.
export async function firstWatch(database: Db, requested: number) {
  const row = await database
    .prepare(
      `UPDATE union_clock SET first_watch=coalesce(first_watch,?1)
       WHERE id=1 AND NOT EXISTS(SELECT 1 FROM command_population WHERE id=1)
       RETURNING first_watch`,
    )
    .bind(requested)
    .first<{ first_watch: number }>();
  return row?.first_watch;
}

/** Every serving commander, with the wallet the watch keeps. One who has retired leaves as a deleted account does. */
export function enroll(state: Registry, records: RecordOfService[]) {
  records.forEach((record, index) => {
    const id = 'p' + index;
    if (record.retired !== undefined) {
      erase(state, id);
      record.union = '';
      return;
    }
    const { name, pledge } = identity(index);
    record.union = register(state, { id, name, foundry: pledge, ai: true, credits: record.bank }).tag;
  });
}

export async function watchRegister(database: Db, records: RecordOfService[], hour: number, now: number) {
  const world = { ...(await snapshot(database, now, true)), damaged: new Set<string>() };
  if (!world.revision) world.state.day = Math.floor(hour / 24);
  // A live launch may have spent money or settled a return since the last hourly
  // public projection. A pilot's private wallet wins, even while the pilot sleeps.
  const balances = await database
    .prepare(
      `SELECT pilot, CASE WHEN json_valid(body) THEN json_extract(body,'$.crew.credits') END AS credits FROM command_vessels`,
    )
    .all<{ pilot: string; credits: number | null }>();
  for (const { pilot, credits } of balances.results) {
    const record = records[Number(pilot.slice(1))];
    if (!record) continue;
    if (credits === null || !Number.isSafeInteger(credits) || credits < 0) world.damaged.add(pilot);
    else record.bank = credits;
  }
  enroll(world.state, records);
  settleEvents(world);
  return world;
}

function decisions(state: Registry, records: RecordOfService[], day: number, damaged?: Set<string>, opening = false) {
  enroll(state, records);
  // Never use a public estimate to fund a charter or a pledge for an
  // unreadable private save. A later repair restores the real balance.
  const unavailable = new Map<string, number>();
  for (const pilot of damaged ?? []) {
    const member = state.members[pilot];
    if (!member) continue;
    unavailable.set(pilot, member.writs);
    member.credits = 0;
    member.writs = 0;
  }
  state.day = Math.max(state.day, day - 1);
  advance(state, day, opening);
  for (const [pilot, writs] of unavailable) {
    const member = state.members[pilot]!;
    member.credits = records[Number(pilot.slice(1))]!.bank;
    member.writs = writs;
  }
}

function applyDawn(world: Snapshot, records: RecordOfService[]) {
  const { state } = world;
  records.forEach((record, i) => {
    const member = state.members['p' + i];
    if (!member) return;
    record.union = member.tag;
    if (world.damaged?.has(member.id)) return;
    fitCrew(
      state,
      member,
      record.crew.map((entry) => entry[2]),
    );
    if (member.credits > record.bank) throw Error('Unexpected subsidy');
    record.bank = member.credits;
    stageWatch(record, uniform(member, state.unions[member.tag]?.sigil));
  });
}

// A retained in-memory fleet already owns every balance it projects.
export function dawn(world: Snapshot | undefined, records: RecordOfService[], hour: number) {
  const day = Math.floor(hour / 24);
  if (!world || world.state.day >= day) return;
  decisions(world.state, records, day, world.damaged);
  applyDawn(world, records);
}

// Only validate unloaded contributors when a day turns. A vessel with
// parseable credits can still fail the real inventory loader. Probe in
// bounded batches, without changing crew, service history or flight plans.
// If a debit fails validation, recalculate the day so other volunteers can
// cover it. Every retry removes at least one pilot from the eligible pool.
export async function watchDawn(
  database: Db,
  world: Snapshot | undefined,
  records: RecordOfService[],
  hour: number,
  opening = false,
) {
  const day = Math.floor(hour / 24);
  if (!world || world.state.day > day || (world.state.day === day && !opening)) return;
  const damaged = (world.damaged ??= new Set<string>());
  const checked = new Set<number>();
  while (true) {
    const before = damaged.size;
    const preview = structuredClone(world.state);
    decisions(preview, records, day, damaged, opening);
    const donors = records.flatMap((record, index) => {
      if (record.hold || record.retired !== undefined || checked.has(index)) return [];
      const pilot = 'p' + index;
      const member = preview.members[pilot]!;
      return member.credits < record.bank || member.spent > (world.state.members[pilot]?.spent ?? 0) ? [index] : [];
    });
    for (let start = 0; start < donors.length; start += 12) {
      const batch = donors.slice(start, start + 12);
      const sample: RecordOfService[] = [];
      for (const index of batch) {
        checked.add(index);
        sample[index] = structuredClone(records[index]!);
      }
      const invalid = await embark(database, sample, batch);
      for (const index of invalid) damaged.add('p' + index);
    }
    if (damaged.size !== before) continue;
    if (!opening) closeBoard(world.state, preview);
    world.state = preview;
    applyDawn(world, records);
    settleEvents(world);
    return;
  }
}
export function flight(
  world: Snapshot | undefined,
  hour: number,
  group: number[],
  region: string,
  won: boolean,
  level: number,
) {
  if (world)
    report(world.state, {
      key: 'watch-' + hour + '-' + group[0],
      members: group.map((id) => 'p' + id),
      planet: region.split('/')[0]!,
      won,
      hard: level >= 2,
    });
}
export function saveRegister(
  database: Db,
  world: Snapshot,
  records: RecordOfService[],
  stamp: string,
  now: number,
): Statement[] {
  const { state } = world;
  const changes = records.flatMap((record, i) => {
    clearWatch(record);
    const member = state.members['p' + i];
    if (!member) return [];
    member.credits = record.bank;
    if (world.damaged?.has(member.id)) return [];
    return [[member.id, record.bank, uniform(member, state.unions[member.tag]?.sigil) ?? null] as const];
  });
  return [
    database
      .prepare(
        `UPDATE union_clock SET stamp=?1,revision=revision+1
 WHERE id=1 AND revision=?2 AND EXISTS(SELECT 1 FROM command_population WHERE id=1 AND stamp=?1)`,
      )
      .bind(stamp, world.revision),
    ...pagesFor(database, world, stamp),
    database
      .prepare(
        `UPDATE command_vessels SET body=CASE
 WHEN json_type(body,'$.crew.unionKit') IS NULL AND json_extract(entry.value,'$[2]') IS NULL
 THEN json_set(body,'$.crew.credits',json_extract(entry.value,'$[1]'))
 ELSE json_set(body,'$.crew.credits',json_extract(entry.value,'$[1]'),
 '$.crew.unionKit',json(json_extract(entry.value,'$[2]'))) END FROM json_each(?2) AS entry
 WHERE pilot=json_extract(entry.value,'$[0]') AND ${committed} AND CASE WHEN json_valid(body) THEN
 (json_extract(body,'$.crew.credits') IS NOT json_extract(entry.value,'$[1]')
 OR json_extract(body,'$.crew.unionKit') IS NOT json_extract(entry.value,'$[2]')) ELSE 0 END`,
      )
      .bind(stamp, JSON.stringify(changes)),
    database.prepare(`DELETE FROM union_commands WHERE at<?2 AND ${committed}`).bind(stamp, now - 30 * DAY),
    database.prepare(`DELETE FROM union_positions WHERE until<=?2 AND ${committed}`).bind(stamp, now),
  ];
}

// A pending promise to a particular pilot has priority over a general rally.
// Invitations cannot draft an off-duty commander or a member of an opposing foundry.
export function unionMate(
  world: Snapshot,
  index: number,
  hour: number,
  ready: Set<number>,
  eligible: (other: number) => boolean,
) {
  const { state } = world;
  const one = state.members['p' + index];
  const house = one && state.unions[one.tag];
  if (!house || (index + hour) % 3 !== 0) return;
  const partners = house.allies.map((tag) => state.unions[tag]!).filter((friend) => friend.goal);
  const reserve = partners.flatMap((friend) => friend.ids);
  const order = (hour + index) % 2 ? [...house.ids, ...reserve] : [...reserve, ...house.ids];
  for (let i = 0; i < order.length; i++) {
    const mate = order[(i + Math.floor(hour / 3)) % order.length]!;
    if (!mate.startsWith('p')) continue;
    const other = Number(mate.slice(1));
    if (other !== index && ready.has(other) && eligible(other)) return other;
  }
  return undefined;
}
export function assignment(world: Snapshot | undefined, index: number) {
  const state = world?.state;
  const task = state?.unions[state.members['p' + index]?.tag ?? ''];
  return task?.goal || task?.allies.map((tag) => state!.unions[tag]!.goal).find(Boolean);
}
