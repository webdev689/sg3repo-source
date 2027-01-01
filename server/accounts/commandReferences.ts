// Word of mouth is a private projection for this account. Only direct witnesses
// count. It never becomes another pilot's memory or alters the global population.
import type { Connection, Pilot } from '../../shared/commanders.ts';
import { HOUR } from './limits.ts';

interface Witness {
  muted: number;
  bond: string;
  seen: number;
  history: number;
  feeling?: Connection;
}

export function references(people: readonly Pilot[], ties: ReadonlyMap<string, Witness>, now: number) {
  const names = new Map<string, number>();
  for (const [id, tie] of ties) {
    const view = tie.feeling;
    if (
      tie.muted ||
      tie.bond === 'blocked' ||
      !view ||
      !tie.history ||
      now < tie.seen ||
      now - tie.seen >= 30 * 24 * HOUR
    )
      continue;
    const name = people[Number(id.slice(1))]?.name;
    if (!name) continue;
    const opinion = (view.trust - 50) * 0.45 + (view.respect - 50) * 0.25 - view.resentment * 0.4;
    names.set(name, opinion * (1 - (now - tie.seen) / (30 * 24 * HOUR)));
  }
  const views = new Map<string, number>();
  if (!names.size) return views;
  for (const person of people) {
    const own = ties.get(person.id);
    if (own?.history || own?.muted || own?.bond === 'blocked') continue;
    const mind = person.mind;
    const friends = new Set([mind?.friend, mind?.campaign?.mentor, ...(mind?.campaign?.neighbors ?? [])]);
    let sum = 0;
    for (const peer of friends) if (peer && peer !== person.name && peer !== mind?.rival) sum += names.get(peer) ?? 0;
    if (Math.abs(sum) >= 4) views.set(person.id, Math.sign(sum) * Math.min(8, Math.round(Math.abs(sum) / 2)));
  }
  return views;
}
