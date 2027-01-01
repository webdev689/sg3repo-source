// These receipts only enter through the accounts worker's room binding. Require an exact pad,
// end time and receipt. A pilot never needs another account's name or private equipment.
import { type Sortie, sortieOf } from '../../shared/crew/sortie.ts';
import type { PilotPayment } from '../../shared/crew/commandPayment.ts';
import { validMissionPay } from '../../shared/missionPay.ts';
import { type RecordOfService } from './commandPopulation.ts';
import type { Manifest } from './commandStores.ts';
import { settle } from './commandVessel.ts';

export function returnedPay(pilot: string, pad: number, flight: Sortie, list: unknown): PilotPayment | null {
  if (!Array.isArray(list) || list.length > 3) return null;
  const rows = (list as Record<string, unknown>[]).filter((one) => one?.pilot === pilot && one.pad === pad);
  if (rows.length !== 1) return null;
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
  if (!own || own.id.startsWith('other-') || sortie.cargo?.length !== 1 || sortie.cargo[0]?.id !== own.id) return null;
  for (const [index, member] of sortie.team.entries()) {
    const seen = flight.team[index]!;
    if (member.status !== seen.status || member.kills !== seen.kills || member.damage !== seen.damage) return null;
    if (
      index !== pad &&
      (member.id !== 'other-' + index || member.name !== 'Squadmate ' + (index + 1) || member.call !== member.name)
    )
      return null;
  }
  return { alloy, shards, sortie };
}

// An immediate re-launch may consume a receipt ahead of the hourly campaign. The vessel
// cursor prevents duplicate loot. Career and social updates still run on the hourly cursor.
export function applyReceipt(record: RecordOfService, report: Manifest) {
  if (!report.result) return;
  let note: { payment?: PilotPayment | null };
  try {
    note = JSON.parse(report.result) as typeof note;
  } catch {
    return;
  }
  if (note?.payment === undefined) return;
  const ignored = { credits: 0, soldier: undefined };
  const { hold } = record;
  const { payment } = note;
  if (!hold || !payment || payment.sortie.id !== report.receipt || payment.sortie.at !== report.at) return ignored;
  const pack = payment.sortie.cargo?.[0];
  if (!pack) return ignored;
  const { crew } = hold;
  const member =
    crew.soldiers.find((person) => person.id === pack.id) ?? crew.memorial.find((person) => person.id === pack.id);
  if (!member) return ignored;
  if (hold.through < report.seq) {
    if (!('serial' in member)) return ignored;
    if (!member.loan && (member.weapon !== pack.equipped || member.secondary !== pack.secondary)) return ignored;
    if (!settle(record, payment)) return ignored;
    hold.through = report.seq;
  }
  const result = crew.reports.find((row) => row.id === report.receipt)?.results.find((row) => row.id === pack.id);
  if (!result) return ignored;
  return {
    credits: payment.sortie.credits,
    soldier: {
      serial: 'serial' in member ? member.serial : Number.parseInt(member.id.split('-').at(-1)!, 36),
      call: member.call,
      dead: result.outcome === 'dead',
      injury: result.outcome !== 'fit',
    },
  };
}
