// A lost machine can create a later defense even if no human is playing.
// Outbreaks stay private. Only settled mission pressure reaches the war.
import { commandSupport, type DispatchDay, validDays } from './commandSupport.ts';
import { type Foundry } from '../../shared/armory.ts';
import type { Planned, MissionKind } from '../../shared/rooms/rally.ts';
import {
  type Aftermath,
  type Evidence,
  ageSites,
  recordSite,
  surveyOf,
  validAftermath,
} from '../../shared/war/aftermath.ts';
import { causeOf } from '../../shared/war/cause.ts';
import { taskFor } from '../../shared/war/fleet.ts';
import { REGIONS, hasGround } from '../../shared/war/galaxy.ts';
import { begin, step, type War } from '../../shared/war/war.ts';
import { nextTask } from './commandHonours.ts';
import type { RecordOfService } from './commandPopulation.ts';

export interface Incidents {
  serial: number;
  sites: Aftermath;
  days?: DispatchDay[];
  // Remember which live outbreaks the pilots already cleared on their own watch.
  cleared?: Record<string, number>;
}

export function validIncidents(row: Incidents, hour: number) {
  return (
    !!row &&
    Number.isSafeInteger(row.serial) &&
    row.serial >= 0 &&
    validAftermath(row.sites, hour) &&
    (row.days === undefined || validDays(row.days, hour)) &&
    (row.cleared === undefined ||
      (!!row.cleared &&
        typeof row.cleared === 'object' &&
        !Array.isArray(row.cleared) &&
        Object.entries(row.cleared).every(
          ([region, revision]) => hasGround(region) && Number.isSafeInteger(revision) && revision > 0,
        ))) &&
    Object.values(row.sites).every(
      (site) =>
        site.outbreak !== undefined &&
        site.outbreak <= row.serial &&
        site.infested !== undefined &&
        Object.keys(site).length === 2,
    )
  );
}

export function campaignAt(source: War | undefined, hour: number, founded: number): War {
  const saved = source?.held?.length === REGIONS.length ? source : begin(Math.min(founded, hour));
  if (saved.hour <= hour) return step(saved, hour);
  // Catch-up cannot use tomorrow's survey or a fleet that has yet to arrive.

  return {
    ...saved,
    aftermath: {},
    hour,
    fronts: saved.fronts.filter((front) => front.opened <= hour && (front.ends === null || hour < front.ends)),
    news: saved.news.filter((news) => news.at <= hour),
    orbits: [],
  };
}

export function missionWatch(source: War, book: Incidents) {
  const { hour } = source;
  let own = ageSites({ ...source, siteSerial: book.serial, aftermath: book.sites });
  book.sites = own.aftermath ?? {};
  const sites = { ...source.aftermath };
  // Historical catch-up has no live survey. Retain at most one revision per region.
  const cleared = { ...book.cleared };
  for (const [region, revision] of Object.entries(cleared)) {
    if (surveyOf(source, region).outbreak !== revision) continue;
    const site = { ...sites[region] };
    delete site.infested;
    delete site.outbreak;
    sites[region] = site;
  }
  for (const [region, outbreak] of Object.entries(book.sites)) {
    if (!sites[region]?.outbreak) sites[region] = { ...sites[region], ...outbreak };
  }
  // Every squad leaves on the same snapshot. Consequences first appear next watch.
  const war: War = {
    ...source,
    aftermath: sites,
    orbits: (source.orbits ?? []).filter((task) => task.hour <= hour && hour < task.ends),
  };
  function order(
    region: string,
    kind: MissionKind,
    level: number,
    won: number,
    pledges: Foundry[],
  ): Planned | undefined {
    if (!hasGround(region)) return;
    const cause = causeOf(war, region, kind, pledges);
    if (typeof cause === 'string') return;
    return { at: region, kind, level, day: Math.floor(hour / 24), won, cause, drop: null };
  }
  function resolve(plan: Planned, report: Evidence | undefined) {
    if (report?.kind !== 'hold' || plan.kind !== 'hold') return;
    const active = surveyOf(source, plan.at).outbreak;
    if (active && active !== cleared[plan.at]) {
      if (!report.lost && report.reclaimed === active) (book.cleared ??= {})[plan.at] = active;
      return;
    }
    own = recordSite(own, plan.at, report).war;
    book.sites = own.aftermath ?? {};
    book.serial = own.siteSerial ?? 0;
  }
  return { war, order, resolve, ...commandSupport(source, book) };
}
export type MissionWatch = ReturnType<typeof missionWatch>;

// A pilot can look for an open assignment. They cannot choose the result of that assignment.
export function opportunity(
  war: War | undefined,
  record: RecordOfService,
  region: string,
  opened: number,
  pledge: Foundry,
) {
  if (!war) return 0;
  const jobs = nextTask(record)?.when?.job;
  if (jobs?.includes('reclaimed') && surveyOf(war, region).outbreak) return 65;
  if (jobs?.includes('relay') && taskFor(war, region, opened, pledge)) return 65;
  if (jobs?.includes('target') && surveyOf(war, region).target) return 48;
  return 0;
}
