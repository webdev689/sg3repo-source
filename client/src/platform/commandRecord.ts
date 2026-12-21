// Read the owning crew's settled Sol Court reports. A sortie in progress, the current Starfarer
// and a commander's independent room progression cannot contribute to these totals.
import type { CommandBank } from './loot.ts';
import { factions } from './portrait/config.ts';
import { crewLabel as label, crewRow as row, localCrew, ownsCrew } from './starfarer.ts';

interface CommandResult {
  call: string;
  status: string;
  kills: number;
  rescues: number;
}
export interface CommandReport {
  place: string;
  objective: string;
  success: boolean;
  primary: boolean;
  credits: number;
  results: readonly CommandResult[];
}
export interface CommandRecord {
  faction: string | null;
  credits: number;
  active: number;
  berths: number;
  reports: readonly CommandReport[];
  kills: number;
  rescues: number;
  wins: number;
}

const whole = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

// The linked Sol Court roster owns recruitment Credits. Without that roster the
// campaign bank owns all three balances. Never add the two credit ledgers, count
// field pickups or treat a weapon's salvage as currency.
export function commandFunds(record: CommandRecord | null, bank?: CommandBank) {
  const saved = (value: unknown) => (whole(value) && value <= 0xffffffff ? value : null);
  const credits = record ? record.credits : saved(bank?.credits);
  const alloy = saved(bank?.alloy);
  const shards =
    bank?.shards === undefined && alloy !== null && saved(bank?.credits) !== null ? 0 : saved(bank?.shards);
  return { credits, alloy, shards };
}

function closedReport(entry: unknown, owned: ReadonlySet<string>, seen: Set<string>): CommandReport | null {
  if (!row(entry) || entry.practice || entry.cancelled || entry.canceled || entry.abandoned) return null;
  const { id, place, objective, success, primary, credits, weaponReward } = entry;
  if (
    !label(id) ||
    seen.has(id) ||
    !label(place) ||
    !label(objective) ||
    typeof success !== 'boolean' ||
    typeof primary !== 'boolean' ||
    (success && !primary) ||
    !whole(credits) ||
    !Array.isArray(entry.results) ||
    !entry.results.length ||
    entry.results.length > 4
  )
    return null;
  seen.add(id);
  if (weaponReward !== undefined && !row(weaponReward)) return null;
  const salvage = weaponReward?.salvage;
  if (salvage !== undefined && !whole(salvage)) return null;
  const members = new Set<string>();
  const results: CommandResult[] = [];
  for (const result of entry.results as unknown[]) {
    if (!row(result)) return null;
    const { id: member, call, status, kills, rescued } = result;
    // A rescued squadmate may belong to a different commander in the same deployment.
    if (
      !label(member) ||
      !owned.has(member) ||
      members.has(member) ||
      !label(call) ||
      (status !== 'standing' && status !== 'carried' && status !== 'left') ||
      !whole(kills) ||
      !Array.isArray(rescued) ||
      rescued.length > 3 ||
      !rescued.every(label) ||
      rescued.includes(member) ||
      new Set(rescued).size !== rescued.length
    )
      return null;
    members.add(member);
    results.push({ call, status, kills, rescues: rescued.length });
  }
  // Success is the debrief's team result. The local report includes only this commander's people.
  return { place, objective, success, primary, credits, results };
}

export function commandRecord(state: unknown, commander: string): CommandRecord | null {
  if (!ownsCrew(state, commander) || !Array.isArray(state.reports)) return null;
  const { faction, credits, salvage, berths } = state;
  if (
    (faction !== null && (!label(faction) || !factions.some((name) => name === faction))) ||
    !whole(credits) ||
    (salvage !== undefined && !whole(salvage)) ||
    !whole(berths) ||
    ![8, 10, 12].includes(berths)
  )
    return null;
  const owned = new Set<string>();
  let active = 0;
  for (const soldier of state.soldiers) {
    if (!row(soldier) || soldier.owner !== state.commander || !faction || soldier.faction !== faction) return null;
    const { id, status } = soldier;
    if (!label(id) || owned.has(id) || !label(status) || !['active', 'retired', 'dead', 'loan'].includes(status))
      return null;
    owned.add(id);
    if (status === 'active') active++;
  }
  if (active > berths) return null;
  const seen = new Set<string>();
  const reports: CommandReport[] = [];
  let kills = 0,
    rescues = 0,
    wins = 0;
  for (const entry of state.reports) {
    const report = closedReport(entry, owned, seen);
    if (!report) return null;
    reports.push(report);
    if (report.success) wins++;
    for (const result of report.results) {
      kills += result.kills;
      rescues += result.rescues;
    }
  }
  if (!whole(kills)) return null;
  return { faction, credits, active, berths, reports, kills, rescues, wins };
}

export function localCommandRecord(
  storage: () => { getItem(name: string): string | null },
  commander: string,
): CommandRecord | null {
  return commandRecord(localCrew(storage, commander), commander);
}
