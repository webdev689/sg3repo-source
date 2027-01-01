// Only actual wins from completed independent flights feed this tally. This
// module receives no human commands, inventory, usernames or training data.
import type { Foundry } from '../../shared/armory.ts';
import type { Planned } from '../../shared/rooms/rally.ts';
import { causeOf, frontAt } from '../../shared/war/cause.ts';
import { FACTIONS, reinforce, shares, type Tally, type War } from '../../shared/war/war.ts';
import { hasGround } from '../../shared/war/galaxy.ts';
import type { Db } from './database.ts';
import { location } from './commandEncounter.ts';
import type { Incidents } from './commandFronts.ts';

export interface DispatchDay {
  day: number;
  flown: number;
  won: number;
  pilots: number;
  moved: number;
  settled: number;
  busiest: string;
  visits: Record<string, number>;
}

export function validDays(rows: DispatchDay[], hour: number) {
  return (
    Array.isArray(rows) &&
    rows.length <= 31 &&
    rows.every(
      (row, index) =>
        !!row &&
        Number.isSafeInteger(row.day) &&
        row.day >= 0 &&
        row.day <= Math.floor(hour / 24) &&
        (index === 0 || rows[index - 1]!.day < row.day) &&
        [row.flown, row.won, row.pilots, row.moved, row.settled].every((n) => Number.isSafeInteger(n) && n >= 0) &&
        row.won <= row.flown &&
        row.pilots >= row.flown &&
        row.pilots <= row.flown * 4 &&
        row.visits &&
        typeof row.visits === 'object' &&
        !Array.isArray(row.visits) &&
        (row.busiest === '' ? row.flown === 0 : hasGround(row.busiest)) &&
        Object.entries(row.visits).every(([key, n]) => hasGround(key) && Number.isSafeInteger(n) && n > 0) &&
        Object.values(row.visits).reduce((a, b) => a + b, 0) === row.flown,
    )
  );
}

export function commandSupport(source: War, book: Incidents) {
  const totals = new Map<string, Record<Foundry, number>>();
  const visits = new Map<string, number>();
  let pilots = 0,
    wins = 0;
  let closed: War | undefined;
  function flew(plan: Planned, pledges: Foundry[], won: boolean) {
    if (
      closed ||
      !plan.cause ||
      !pledges.length ||
      pledges.length > 4 ||
      ![...pledges].every((team) => FACTIONS.includes(team))
    )
      return;
    const { at: region, kind, level } = plan;
    if (!Number.isInteger(level) || level < 0 || level > 4 || !hasGround(region)) return;
    const front = frontAt(source, region);
    if (!front || front.opened > source.hour || (front.ends !== null && front.ends <= source.hour)) return;
    const active = causeOf(source, region, kind, pledges);
    if (
      typeof active === 'string' ||
      active.front !== plan.cause.front ||
      active.sides?.ours !== plan.cause.sides?.ours ||
      active.sides?.theirs !== plan.cause.sides?.theirs ||
      active.sides?.attacks !== plan.cause.sides?.attacks
    )
      return;
    visits.set(region, (visits.get(region) ?? 0) + 1);
    pilots += pledges.length;
    if (!won) return;
    wins++;
    const points: Tally = shares({ level, pledges, out: true });
    const offer = totals.get(region) ?? { Crimson: 0, Jovian: 0, Dorset: 0, Saturnian: 0 };
    for (const team of FACTIONS) offer[team] += points[team];
    totals.set(region, offer);
  }
  function close() {
    if (closed) return closed;
    const day = Math.floor(source.hour / 24);
    const days = (book.days ??= []).filter((one) => one.day > day - 31 && one.day <= day);
    book.days = days;
    let row = days.at(-1);
    if (!row || row.day !== day) {
      row = { day, flown: 0, won: 0, pilots: 0, moved: 0, settled: 0, busiest: '', visits: {} };
      days.push(row);
    }
    row.pilots += pilots;
    row.won += wins;
    for (const [site, count] of visits) {
      row.flown += count;
      const visitsHere = (row.visits[site] = (row.visits[site] ?? 0) + count);
      if (visitsHere > (row.visits[row.busiest] ?? 0)) row.busiest = site;
    }
    // Apply changes to the actual front snapshot. Never copy private
    // infestations, filtered orbits or the watch's survey over the live map.
    let current = source;
    for (const front of source.fronts) {
      const points = totals.get(front.region);
      if (!points) continue;
      const next = reinforce(current, front, points);
      if (next !== current) row.moved++;
      if (next.fronts.length < current.fronts.length) row.settled++;
      current = next;
    }
    closed = current;
    return current;
  }
  return { flew, close };
}

export const asksForWar = (prompt: string) =>
  /\b(?:(?:war|galaxy|front) (?:recap|summary|report)|what (?:happened|changed) (?:in the (?:war|galaxy)|while i was (?:gone|away)))\b/.test(
    prompt,
  );

// The same public, completed-flight totals at Court and aboard ship.
// A missing day never becomes a report of invented activity.
export async function warRecap(database: Db, hour: number, prompt: string) {
  const row = await database
    .prepare("SELECT json_extract(body, '$.incidents.days') AS days FROM command_population WHERE id=1 AND hour=?1")
    .bind(hour)
    .first<{ days: string | null }>();
  if (!row?.days) return;
  const days = JSON.parse(row.days) as DispatchDay[];
  if (!validDays(days, hour)) return;
  const span = /\bmonth\b/.test(prompt) ? 31 : /\btoday\b/.test(prompt) ? 1 : 7;
  const visits = new Map<string, number>();
  let flown = 0,
    won = 0,
    settled = 0;
  for (const day of days) {
    if (day.day <= Math.floor(hour / 24) - span) continue;
    flown += day.flown;
    won += day.won;
    settled += day.settled;
    for (const [key, count] of Object.entries(day.visits)) visits.set(key, (visits.get(key) ?? 0) + count);
  }
  const busiest = [...visits].sort((left, right) => right[1] - left[1])[0];
  if (!busiest) return;
  const period = span === 1 ? 'Today UTC' : 'Last ' + span + ' UTC days';
  const text =
    period +
    '. Independent crews won ' +
    won +
    ' of ' +
    flown +
    ' flights and settled ' +
    settled +
    (settled === 1 ? ' front.' : ' fronts.') +
    ' Busiest was ' +
    location(busiest[0]) +
    '.';
  return { text, thread: { topic: 'war', depth: 1 } };
}
