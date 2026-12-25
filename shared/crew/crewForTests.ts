// A crew of any size with nothing but its rules around it, and the missions it flies, for the tests of its desks.
import { syncCrew } from './commanderCrew.ts';
import type { CrewOwner } from './crewOwner.ts';
import { economy, type Roster } from './recruitRoster.ts';
import { inspectRecruitBoard, recruitDesk } from './recruitDesk.ts';
import { recruitFile } from './recruitSave.ts';
import type { Sent, Sortie } from './sortie.ts';

export const now = 20_000 * 86_400_000;
export const minute = 60_000;

export const sent = (person: { id: string; call: string; name: string }, how: Partial<Sent> = {}): Sent => ({
  ...{ id: person.id, call: person.call, name: person.name, status: 'standing', maxHp: 100, damage: 0, downs: 0 },
  ...{ kills: 0, rescued: [], lastStand: false, cause: '', site: '' },
  ...how,
});
export const sortie = (id: string, team: readonly Sent[], how: Partial<Sortie> = {}): Sortie => ({
  ...{ id, team, at: now, place: 'Relay', objective: 'Clear the route', primary: true, credits: 100 },
  ...how,
});

/** The crew of `size` of the commander `alias`, on a page's storage: flown again with what their missions brought. */
export function crewOf(size: number, alias = 'Mariner') {
  const kept = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  const owner: CrewOwner = {
    ...{ alias, faction: 'Jovian', earned: economy.hire * (size - 1) },
    survivor: { seed: 9, points: 0, kills: 3 },
  };
  syncCrew(open, owner, now);
  for (let hired = 1; hired < size; hired++) {
    const { revision, candidates } = inspectRecruitBoard(open, alias, 'Jovian', now, owner.survivor);
    const hire = { kind: 'hire', revision, id: candidates[0]!.id, mode: 'credits' } as const;
    recruitDesk(open, alias, 'Jovian', now, hire, owner.survivor);
  }
  let { earned } = owner;
  const crew = () => recruitFile(open, alias).crew!;
  /** Has the crew as `change` leaves it. */
  const have = (change: (crew: Roster) => void) => {
    const file = recruitFile(open, alias);
    change(file.crew!);
    file.write(file.crew!);
  };
  const fly = (sorties: readonly Sortie[], when = now) => {
    earned += sorties.reduce((sum, { credits }) => sum + credits, 0);
    return syncCrew(open, { ...owner, earned, sorties }, when);
  };
  return { open, owner, crew, have, fly, kept };
}
