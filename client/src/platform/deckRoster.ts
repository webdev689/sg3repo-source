import { dressFor, type Dress, type Equipment } from '../../../shared/union/uniform.ts';
// Just the data needed to animate a watch. No inventory, medical history or mission orders go to the renderer.
import { crewRow, ownsCrew, starfarerRecord } from '../../../shared/crew/starfarer.ts';

export interface WatchMember {
  uniform?: Dress;
  readonly id: string;
  readonly call: string;
  readonly seed: number;
  readonly faction: string;
  /** Milliseconds to wait, by the clock of the crew's keeper. */
  readonly wait: number;
}
export interface WatchRequest {
  readonly kind: 'readWatch';
  readonly request: number;
  readonly slot: number;
  readonly commander: string | null;
  readonly localCrew: boolean;
}
export interface WatchReply {
  readonly kind: 'crewWatch';
  readonly request: number;
  readonly members: readonly WatchMember[];
}

/** Keep the roster order, including fit reserves. Never use a candidate, a casualty, or a second copy of a record. */
export function watchMembers(state: unknown, commander: string, now: number): WatchMember[] {
  if (!ownsCrew(state, commander) || !Number.isFinite(now)) return [];
  const ids = new Set<string>();
  const people: WatchMember[] = [];
  for (const row of state.soldiers) {
    if (!crewRow(row) || row['faction'] !== state['faction']) continue;
    const until = row['recoveryUntil'];
    if (typeof until !== 'number' || !Number.isSafeInteger(until) || until < 0) continue;
    const person = starfarerRecord(row, commander);
    if (!person || ids.has(person.id)) continue;
    const { id, seed, call, faction } = person;
    const uniform = dressFor(state['unionKit'] as Equipment, Number(row['serial']));
    people.push({ id, seed, call, faction, ...(uniform && { uniform }), wait: Math.max(0, until - now) });
    ids.add(id);
  }
  return people;
}
