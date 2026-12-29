// What a Starfarer learns aboard: a drill for each slot their rank gives, and a Veteran to go down with, whose care is
// worth five service points more, once. Sol Court Recruits v2's rules.
import type { Applicant, Roster } from './recruitRoster.ts';
import { serviceThresholds, trainingSlots } from './serviceRank.ts';

export const drills = ['Rescue', 'Equipment', 'Movement'] as const;
export type Drill = (typeof drills)[number];

/** The service points more a Veteran's care is worth. */
export const CARE = 5;
const VETERAN = serviceThresholds[4];
const CORPORAL = serviceThresholds[2];

function own(crew: Roster, id: string): Applicant {
  const person = crew.soldiers.find((each) => each.id === id && each.status === 'active');
  if (!person) throw Error('Only your own Starfarers can train.');
  return person;
}

/** The drills `id` has from here, in place of those before, for nothing. */
export function train(crew: Roster, id: string, chosen: readonly Drill[]): void {
  const person = own(crew, id);
  if (new Set(chosen).size !== chosen.length) throw Error('Choose a different drill for each slot.');
  if (chosen.length > trainingSlots(person.points)) throw Error('A promotion opens the next drill.');
  person.drills = [...chosen];
}

/** Whether `person` can still learn from a Veteran. */
export const canLearn = ({ status, points, mentored }: Applicant): boolean =>
  status === 'active' && points < CORPORAL && !mentored;

/** The Veterans free to look after `junior`: one each. */
export const mentorsFor = ({ soldiers }: Roster, junior: Applicant): Applicant[] =>
  soldiers.filter(
    ({ id, status, points }) =>
      status === 'active' && points >= VETERAN && !soldiers.some((each) => each !== junior && each.mentor === id),
  );

/** Has `teacher` look after `id` from here, or no one for ''. */
export function pair(crew: Roster, id: string, teacher: string): void {
  const junior = own(crew, id);
  delete junior.mentor;
  if (!teacher) return;
  if (!canLearn(junior)) throw Error('Only Recruits and Troopers learn from a Veteran, and only once.');
  if (!mentorsFor(crew, junior).some((each) => each.id === teacher))
    throw Error('Choose a Veteran with no one to train.');
  junior.mentor = teacher;
}

/** Ends the pairings `id` is in, on either side. */
export function unlink({ soldiers }: Roster, id: string): void {
  for (const person of soldiers) if (person.id === id || person.mentor === id) delete person.mentor;
}
