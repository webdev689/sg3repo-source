// What the next Company can inherit. A room takes a snapshot before landing. Only the rules can send evidence back.
import { hasGround } from './galaxy.ts';
import type { War } from './war.ts';

export const AFTER_TAG = 0x41465452;
export const After = { power: 1, engineers: 2, infested: 4, intel: 8, crossing: 16 } as const;
type Key = keyof typeof After;
const keys = Object.keys(After) as Key[];
// A region rests for 36 h. One shift of repairs restores the crossing, but clearing its approaches takes longer.
const span = { power: 72, engineers: 72, infested: 72, intel: 48, crossing: 72 };
// Only the two consumable conditions need a serial. Restoring power during a hunt must never cancel the kill.
type Site = Partial<Record<Key, number>> & { target?: number; outbreak?: number };
export type Aftermath = Readonly<Record<string, Readonly<Site>>>;

export type Evidence =
  | { kind: 'expedition'; power: boolean; intel: boolean }
  | { kind: 'open'; engineers: boolean; target?: number }
  | { kind: 'hold'; lost: true }
  | { kind: 'hold'; lost: false; reclaimed: number };

export interface Change {
  readonly added: number;
  readonly cleared: number;
}

const serial = (n: number | undefined) => n !== undefined && Number.isSafeInteger(n) && n > 0;
export function validEvidence(observation: Evidence, out: boolean) {
  if (!observation || typeof observation !== 'object') return false;

  switch (observation.kind) {
    case 'expedition':
      return (
        typeof observation.power === 'boolean' && typeof observation.intel === 'boolean' && (!observation.intel || out)
      );
    case 'open':
      return (
        typeof observation.engineers === 'boolean' &&
        (!observation.engineers || out) &&
        (observation.target === undefined || serial(observation.target))
      );
    case 'hold':
      return observation.lost === true ? !out : observation.lost === false && serial(observation.reclaimed);
    default:
      return false;
  }
}

export function validAftermath(value: Aftermath, hour: number) {
  return (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([region, site]) =>
        hasGround(region) &&
        site &&
        typeof site === 'object' &&
        !Array.isArray(site) &&
        keys.some((key) => site[key] !== undefined) &&
        (site.intel !== undefined ? serial(site.target) : site.target === undefined) &&
        (site.infested !== undefined ? serial(site.outbreak) : site.outbreak === undefined) &&
        Object.keys(site).every((key) => key === 'target' || key === 'outbreak' || keys.includes(key as Key)) &&
        keys.every((key) => {
          const end = site[key];
          return end === undefined || (Number.isSafeInteger(end) && end > hour && end <= hour + span[key]);
        }),
    )
  );
}

export function surveyOf(war: Pick<War, 'hour' | 'aftermath'>, region: string) {
  const site = war.aftermath?.[region];
  const flags = keys.reduce((mask, key) => mask | ((site?.[key] ?? 0) > war.hour ? After[key] : 0), 0);
  return {
    flags,
    target: flags & After.intel ? site?.target : undefined,
    outbreak: flags & After.infested ? site?.outbreak : undefined,
  };
}

export function ageSites(war: War): War {
  if (!war.aftermath) return war;
  let aftermath: Record<string, Site> | undefined;
  for (const [region, old] of Object.entries(war.aftermath)) {
    const expired = keys.filter((key) => (old[key] ?? Infinity) <= war.hour);
    if (!expired.length) continue;
    aftermath ??= { ...war.aftermath };
    const site = { ...old };
    for (const key of expired) delete site[key];
    if (!site.intel) delete site.target;
    if (!site.infested) delete site.outbreak;
    if (keys.some((key) => site[key] !== undefined)) aftermath[region] = site;
    else delete aftermath[region];
  }
  return aftermath ? { ...war, aftermath } : war;
}

/** Apply only new facts. Repeated losses never extend a siege. A stale squad cannot remove a later outbreak. */
export function recordSite(
  war: War,
  region: string,
  observation?: Evidence,
  crossing = false,
): { war: War; change?: Change } {
  if (!observation && !crossing) return { war };
  const old = war.aftermath?.[region];
  const site: Site = { ...old };
  const sequence = (war.siteSerial ?? 0) + 1;
  let added = 0,
    cleared = 0;
  function mark(key: Key) {
    if ((site[key] ?? 0) > war.hour) return;
    added |= After[key];
    site[key] = war.hour + span[key];
    if (key === 'intel') site.target = sequence;
    if (key === 'infested') site.outbreak = sequence;
  }
  function clear(key: 'intel' | 'infested', revision: number | undefined) {
    const id = key === 'intel' ? 'target' : 'outbreak';
    if ((site[key] ?? 0) <= war.hour || !revision || revision !== site[id]) return;
    cleared |= After[key];
    delete site[key];
    delete site[id];
  }
  if (crossing) mark('crossing');
  if (observation?.kind === 'expedition') {
    if (observation.power) mark('power');
    if (observation.intel) mark('intel');
  }
  if (observation?.kind === 'open') {
    if (observation.engineers) mark('engineers');
    clear('intel', observation.target);
  }
  if (observation?.kind === 'hold') {
    if (observation.lost) mark('infested');
    else clear('infested', observation.reclaimed);
  }
  if (!(added || cleared)) return { war };
  // A monotonic serial survives the last active effect disappearing, including multiple reports in one hour.
  const aftermath = { ...war.aftermath, [region]: site };
  if (!keys.some((key) => site[key] !== undefined)) delete aftermath[region];
  return { war: { ...war, siteSerial: sequence, aftermath }, change: { added, cleared } };
}
