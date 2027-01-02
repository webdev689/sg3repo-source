// These receipts only enter through the accounts worker's room binding. Require an exact pad,
// end time and receipt. A pilot never needs another account's name or private equipment.
import type { Deeds } from '../../shared/crew/titleTasks.ts';
import { confirmed, sharedEvidence } from './commandHonours.ts';
import { observations, type Observation } from '../../shared/commandSample.ts';
import { type Sortie, sortieOf } from '../../shared/crew/sortie.ts';
import type { PilotPayment } from '../../shared/crew/commandPayment.ts';
import { REPORTS_MOST } from '../../shared/crew/debrief.ts';
import { crewRow } from '../../shared/crew/starfarer.ts';
import { type Drill, validDrill, validPilot } from '../../shared/commanders.ts';
import type { Db, Statement } from './database.ts';
import { pilotResult } from './commandMemory.ts';
import { validMissionPay } from '../../shared/missionPay.ts';
import { type Lived, livedIn } from '../../shared/minds/life.ts';
import { type RecordOfService } from './commandPopulation.ts';
import type { Manifest } from './commandStores.ts';
import { project, settle } from './commandVessel.ts';
import { rememberDeployment } from './commandAmbition.ts';
import { fieldReport } from './commandExperience.ts';
import { reflect } from './commandLearning.ts';
import { learnReturn } from './commandRehearsal.ts';
import { learned, returned } from './commandTemper.ts';
import { HOUR } from './limits.ts';
import { addCurrency } from '../../shared/loot.ts';

export function returnedPay(
  pilot: string,
  pad: number,
  flight: Sortie,
  list: unknown,
  witness?: Deeds | null,
):
  (PilotPayment & { deeds?: Deeds; drill?: Drill; samples?: Observation[]; regrouped?: boolean; life?: Lived }) | null {
  if (!Array.isArray(list) || list.length > 3) return null;
  const rows = (list as Record<string, unknown>[]).filter((one) => one?.pilot === pilot || one?.pad === pad);
  if (rows.length !== 1 || rows[0]!.pilot !== pilot || rows[0]!.pad !== pad) return null;
  const { alloy, shards, sortie: raw } = rows[0]!;
  const sortie = sortieOf(raw);
  if (!sortie || !validMissionPay('alloy', alloy) || !validMissionPay('shards', shards)) return null;
  if (
    sortie.id !== flight.id ||
    sortie.at !== flight.at ||
    sortie.level !== flight.level ||
    sortie.primary !== flight.primary ||
    sortie.place !== flight.place ||
    sortie.objective !== flight.objective ||
    sortie.team.length !== flight.team.length
  )
    return null;
  const own = sortie.team[pad];
  const visitor = flight.team[pad];
  if (
    !own ||
    own.id.startsWith('other-') ||
    sortie.cargo?.length !== 1 ||
    sortie.cargo[0]?.id !== own.id ||
    visitor?.id !== 'other-' + pad ||
    visitor.name !== own.name ||
    visitor.call !== own.call
  )
    return null;
  for (const [index, member] of sortie.team.entries()) {
    const seen = flight.team[index]!;
    if (
      member.status !== seen.status ||
      member.kills !== seen.kills ||
      member.damage !== seen.damage ||
      member.maxHp !== seen.maxHp ||
      member.downs !== seen.downs ||
      member.lastStand !== seen.lastStand ||
      member.cause !== seen.cause ||
      member.site !== seen.site ||
      member.limb !== seen.limb ||
      member.rescued.length !== seen.rescued.length ||
      member.rescued.some(
        (id) => !seen.rescued.includes(flight.team[sortie.team.findIndex((other) => other.id === id)]!.id),
      )
    )
      return null;
    if (
      index !== pad &&
      (member.id !== 'other-' + index || member.name !== 'Squadmate ' + (index + 1) || member.call !== member.name)
    )
      return null;
  }
  const { drill } = rows[0]!;
  const deeds = sharedEvidence(sortie, rows[0]!.deeds, witness);
  const regrouped = rows[0]!.regrouped;
  const samples = observations(rows[0]!.samples);
  const life = livedIn(rows[0]!.life);
  return {
    alloy,
    shards,
    sortie,
    ...(deeds && { deeds }),
    ...(samples && { samples }),
    ...(life && { life }),
    ...(validDrill(drill) && {
      drill,
      ...(drill.when === 'separated' && drill.act === 'regroup' && typeof regrouped === 'boolean' && { regrouped }),
    }),
  };
}

// An immediate re-launch may consume a receipt ahead of the hourly campaign. The vessel
// cursor prevents duplicate loot. Career and social updates still run on the hourly cursor.
export function applyReceipt(record: RecordOfService, report: Manifest) {
  // Only legacy reports return undefined. A corrupt paid report must never earn
  // a synthetic legacy award, or prevent unrelated pilots from returning.
  if (report.result === null) return;
  let note: unknown;
  try {
    note = JSON.parse(report.result);
  } catch {
    return null;
  }
  if (!crewRow(note)) return null;
  const { payment } = note;
  if (payment === undefined) return pilotResult(report.result) ? undefined : null;
  const { hold } = record;
  if (!hold || !crewRow(payment)) return null;
  const { alloy, shards } = payment;
  const sortie = sortieOf(payment.sortie);
  if (
    !sortie ||
    sortie.id !== report.receipt ||
    sortie.at !== report.at ||
    !validMissionPay('alloy', alloy) ||
    !validMissionPay('shards', shards)
  )
    return null;
  const pack = sortie.cargo?.[0];
  if (!pack) return null;
  const { crew } = hold;
  // A busy pilot can relaunch more often than the visible debrief window.
  // The vessel already settled those receipts. Only the public career is pending.
  if (
    hold.through >= report.seq &&
    note['settled'] === 1 &&
    crew.reports.length === REPORTS_MOST &&
    !crew.reports.some((row) => row.id === report.receipt)
  )
    return { credits: sortie.credits, soldier: undefined };
  const member =
    crew.soldiers.find((person) => person.id === pack.id) ?? crew.memorial.find((person) => person.id === pack.id);
  if (!member) return null;
  if (hold.through < report.seq) {
    const deeds = confirmed(sortie, payment.deeds);
    if (!('serial' in member) || !settle(record, { sortie, alloy, shards, ...(deeds && { deeds }) })) return null;
    hold.through = report.seq;
  }
  const result = crew.reports.find((row) => row.id === report.receipt)?.results.find((row) => row.id === pack.id);
  if (!result) return null;
  return {
    credits: sortie.credits,
    soldier: {
      serial: 'serial' in member ? member.serial : Number.parseInt(member.id.split('-').at(-1)!, 36),
      call: member.call,
      dead: result.outcome === 'dead',
      injury: result.outcome !== 'fit',
    },
  };
}

/** A report's result as the careers read it. The mind in it has a turn of its own (`minds/wake.ts`), and it is many
 *  times as long as all the rest. */
export const publicResult =
  "CASE WHEN json_valid(result) THEN json_remove(result,'$.payment.life') ELSE result END AS result";

// A backlog can outgrow a single D1 response. Page it up to the same snapshot for both
// queues so new activity cannot extend a watch while it is being processed.
export async function replay<Item extends { seq: number }>(
  query: Statement,
  cursor: number,
  through: number,
  apply: (item: Item) => void,
) {
  while (cursor < through) {
    const { results } = await query.bind(cursor, through, 256).all<Item>();
    if (!results.length) break;
    for (const item of results) apply(item);
    cursor = results.at(-1)!.seq;
  }
  return cursor;
}

export async function pendingReceipts(database: Db, previousSeq: number, through: number, deferred: boolean) {
  const arrivals: Manifest[] = [];
  const admit = (item: Manifest) => {
    if (validPilot(item.pilot)) arrivals.push(item);
  };
  const manifest = `SELECT seq, pilot, receipt, won, ${publicResult}, at
    FROM command_sorties WHERE seq > ?1 AND seq <= ?2`;
  if (deferred && previousSeq)
    await replay<Manifest>(database.prepare(manifest + ' AND deferred=1 ORDER BY seq LIMIT ?3'), 0, previousSeq, admit);
  const lastSeq = await replay<Manifest>(
    database.prepare(manifest + ' ORDER BY seq LIMIT ?3'),
    previousSeq,
    through,
    admit,
  );
  return { arrivals, lastSeq };
}

export function develop(record: RecordOfService, success: boolean, level: number, pay: number, injury = false) {
  learned(record.temper!, success, level, injury);

  record.sorties++;
  record.wins += Number(success);
  record.xp = addCurrency(record.xp, pay);
  record.losses = success ? 0 : record.losses + 1;
}

/** A live mission's report, paid into the pilot's record and remembered once. */
export function land(index: number, record: RecordOfService, report: Manifest, hour: number, now: number) {
  const result = pilotResult(report.result);
  const actual = applyReceipt(record, report);
  if (actual === null) return;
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
