// Personal knowledge belongs to one human and one pilot. A pilot has one public
// personality, even when two players have very different histories with them.
import { challenges, type Connection, type Pilot, type Plan } from '../../shared/commanders.ts';
import { HOUR } from './limits.ts';
import { connection } from './commandMemory.ts';

export interface Experience {
  history: number;
  memory: string;
  seen: number;
  bond: string;
  trust: number;
  respect: number;
  resentment: number;
  episodes: string;
  veterans?: string;
  agreement: string | null;
  agreed_at: number;
  flown_at: number | null;
  flown_level: number | null;
}

export function experience(tie: Experience | undefined, now: number): Connection | undefined {
  if (!tie || tie.bond === 'blocked') return;
  const past = connection(tie, now);
  if (past && tie.memory) past.latest = tie.memory;
  if (!tie.agreement || now - (tie.flown_at ?? tie.agreed_at) > 7 * 24 * HOUR) return past;
  const promise = JSON.parse(tie.agreement) as Plan;
  const result: Connection = { ...(past ?? { trust: 50, respect: 50, resentment: 0, episodes: [] }), promise };
  if (tie.flown_at !== null) {
    const level = tie.flown_level === null ? undefined : challenges[tie.flown_level];
    result.outcome = !level
      ? 'We flew together after that.'
      : level === promise.difficulty
        ? 'We flew ' + level + ' together, like we said.'
        : 'Our next run together was on ' + level + '.';
  }
  return result;
}

// Don't leak a silenced callsign through somebody else's memories.
export function respectSilence(people: Pilot[], contacts: Iterable<{ pilot: string; bond: string; muted: number }>) {
  const silent = new Set<string>();
  for (const contact of contacts) {
    if (contact.bond !== 'blocked' && !contact.muted) continue;
    const name = people[Number(contact.pilot.slice(1))]?.name;
    if (name) silent.add(name);
  }
  if (!silent.size) return;
  for (const person of people) {
    if (!person.mind) continue;
    const mind = { ...person.mind };
    for (const key of ['friend', 'rival', 'memory', 'rumor'] as const) {
      if (mind[key]?.split(/\W+/).some((word) => silent.has(word))) delete mind[key];
    }
    const names = (line: string) => line.split(/\W+/).some((word) => silent.has(word));
    if (mind.campaign) {
      const group = { ...mind.campaign };
      for (const key of ['mentor', 'protege', 'circle', 'rationale', 'strategy'] as const) {
        const line = group[key];
        if (line && names(line)) delete group[key];
      }
      if (group.neighbors) group.neighbors = group.neighbors.filter((line) => !names(line));
      if (group.history) group.history = group.history.filter((line) => !names(line));
      mind.campaign = group;
    }
    person.mind = mind;
  }
}

export function willingness(bond?: Connection) {
  if (!bond) return 0;
  const feeling = (bond.trust - 50) * 0.3 + (bond.respect - 50) * 0.15 - bond.resentment * 0.45;
  return Math.max(-20, Math.min(20, feeling)) + (bond.promise && !bond.outcome ? 6 : 0);
}

export function reminisce(bond: Connection | undefined, last: string, latest: string) {
  if (!bond?.episodes.length) return latest;
  const distinct = [...new Set([latest, ...bond.episodes].filter(Boolean))];
  return distinct[(distinct.indexOf(last) + 1) % distinct.length] ?? latest;
}
