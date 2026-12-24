// A crew of any size with nothing but its rules around it, and the missions it flies, for the tests of its desks.
import { settleMission, syncCrew } from './commanderCrew.ts';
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

/** Mariner's crew of `size`, on a page's storage, and the missions they fly. */
export function crewOf(size: number) {
  const kept = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  const owner: CrewOwner = {
    ...{ alias: 'Mariner', faction: 'Jovian', earned: economy.hire * (size - 1) },
    survivor: { seed: 9, points: 0, kills: 3 },
  };
  syncCrew(open, owner, now);
  for (let hired = 1; hired < size; hired++) {
    const { revision, candidates } = inspectRecruitBoard(open, 'Mariner', 'Jovian', now, owner.survivor);
    const hire = { kind: 'hire', revision, id: candidates[0]!.id, mode: 'credits' } as const;
    recruitDesk(open, 'Mariner', 'Jovian', now, hire, owner.survivor);
  }
  let { earned } = owner;
  const crew = () => recruitFile(open, 'Mariner').crew!;
  /** Has the crew as `change` leaves it. */
  const have = (change: (crew: Roster) => void) => {
    const file = recruitFile(open, 'Mariner');
    change(file.crew!);
    file.write(file.crew!);
  };
  const fly = (sorties: readonly Sortie[], when = now) => {
    earned += sorties.reduce((sum, { credits }) => sum + credits, 0);
    for (const each of sorties) settleMission(open, 'Mariner', each, when);
    return syncCrew(open, { ...owner, earned }, when);
  };
  return { open, owner, crew, have, fly, kept };
}
