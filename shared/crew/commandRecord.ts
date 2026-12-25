// Read the owning crew's settled Sol Court reports. A sortie in progress, the current Starfarer
// and a commander's independent room progression cannot contribute to these totals.
import type { CommandBank } from '../loot.ts';
import { factions } from './portrait.ts';
import { crewLabel as label, crewRow as row, ownsCrew } from './starfarer.ts';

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
  shards: number;
  active: number;
  berths: number;
  reports: readonly CommandReport[];
  /** How many there were in all: the crew keeps the last few. */
  missions: number;
  kills: number;
  rescues: number;
  wins: number;
}

const whole = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

// The crew holds the Credits, its missions' pay among them (`commanderCrew.ts` pays it in once), and the Shards. The
// campaign bank holds the Alloy, and without a crew the Credits. Never add the bank's Credits to the crew's here, count
// field pickups or treat a weapon's salvage as currency. While the accounts have not `said` whether there is a crew,
// its Credits are unknown: the bank has all that was ever earned, spent or not.
export function commandFunds(record: CommandRecord | null, bank?: CommandBank, said = true) {
  const saved = (value: unknown) => (whole(value) && value <= 0xffffffff ? value : null);
  const credits = record ? record.credits : said ? saved(bank?.credits) : null;
  const alloy = saved(bank?.alloy);
  const shards = record ? record.shards : said && bank ? 0 : null;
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
  const { faction, credits, shards = 0, salvage, berths, memorial = [] } = state;
  if (
    (faction !== null && (!label(faction) || !factions.some((name) => name === faction))) ||
    !whole(credits) ||
    !whole(shards) ||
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
  // The reports still name the fallen, who are the memorial's.
  if (!Array.isArray(memorial)) return null;
  for (const fallen of memorial) {
    if (!row(fallen) || !label(fallen.id) || !label(fallen.call) || !label(fallen.name)) return null;
    owned.add(fallen.id);
  }
  if (active > berths) return null;
  const seen = new Set<string>();
  const reports: CommandReport[] = [];
  const before = state.tally ?? { missions: 0, wins: 0, kills: 0, rescues: 0 };
  if (!row(before)) return null;
  let { missions, wins, kills, rescues } = before;
  if (!whole(missions) || !whole(wins) || !whole(kills) || !whole(rescues)) return null;
  for (const entry of state.reports) {
    const report = closedReport(entry, owned, seen);
    if (!report) return null;
    reports.push(report);
    missions++;
    if (report.success) wins++;
    for (const result of report.results) {
      kills += result.kills;
      rescues += result.rescues;
    }
  }
  if (!whole(kills)) return null;
  return { faction, credits, shards, active, berths, reports, missions, kills, rescues, wins };
}
