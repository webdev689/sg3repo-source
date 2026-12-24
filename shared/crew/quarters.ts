// The crew's quarters as the console shows them: who is off duty and until when, what each has learned and from whom,
// what they say, and the memorial. Their orders are done here too: a drill learned, a mentor chosen, a message
// answered.
import type { Fallen, Report } from './debrief.ts';
import { say } from './crewLines.ts';
import { boardOf, stale } from './gearDesk.ts';
import { aboard, type Applicant, type Roster } from './recruitRoster.ts';
import { recruitFile, type RecruitStore } from './recruitSave.ts';
import { trainingSlots } from './serviceRank.ts';
import { canLearn, type Drill, drills, mentorsFor, pair, train } from './training.ts';

export type QuartersOrder = { readonly revision: string; readonly id: string } & (
  | { readonly kind: 'train'; readonly drills: readonly Drill[] }
  | { readonly kind: 'mentor'; readonly mentor: string }
  /** `id` answers the message left for one of the fallen. */
  | { readonly kind: 'reply'; readonly fallen: string }
);

type Named = Pick<Applicant, 'id' | 'call'>;
export interface Bunk {
  readonly id: string;
  /** When they are back on duty, past for one who is, and what keeps them from it. */
  readonly recoveryUntil: number;
  readonly injury: string;
  readonly slots: number;
  readonly drills: readonly Drill[];
  /** Who looks after them, and who could: null for one who has no more to learn. */
  readonly mentor: string;
  readonly mentors: readonly Named[] | null;
  /** What they say, the newest first. */
  readonly says: readonly string[];
}
export interface Quarters {
  readonly bunks: readonly Bunk[];
  readonly memorial: readonly (Fallen & { readonly answers: readonly Named[] })[];
  readonly report: Report | null;
}

const named = ({ id, call }: Applicant): Named => ({ id, call });

function says({ soldiers }: Roster, { personality, conversation, memories, bionics }: Applicant): string[] {
  const memory = memories[0];
  const near = memory && soldiers.some(({ id, status }) => id === memory.other && status === 'active');
  const limb = bionics.at(-1);
  return [
    ...(conversation ? [conversation] : []),
    ...(near ? [say(personality, memory.rescuer ? 'rescuer' : 'rescued')] : []),
    ...(limb ? [say(personality, limb.endsWith('arm') ? 'arm' : 'leg')] : []),
  ];
}

/** Who can answer what was left for `fallen`: another who came back from there, while whoever left it still feels the
 *  Empty Seat. */
function answers(crew: Roster, { reply, survivors, authors, mission }: Fallen): Applicant[] {
  if (reply) return [];
  const crewmates = crew.soldiers.filter(({ status }) => status === 'active');
  const waiting = crewmates.filter(
    ({ id, effects }) => authors.includes(id) && effects.some((each) => each.id === 'E4' && each.mission === mission),
  );
  return crewmates.filter(({ id }) => survivors.includes(id) && waiting.some((author) => author.id !== id));
}

function quartersOf(crew: Roster): Quarters {
  return {
    bunks: aboard(crew).map((person) => ({
      ...{ id: person.id, recoveryUntil: person.recoveryUntil, injury: person.injury ?? '' },
      slots: person.loan ? 0 : trainingSlots(person.points),
      drills: drills.filter((drill) => person.drills.includes(drill)),
      mentor: person.mentor ?? '',
      mentors: canLearn(person) ? mentorsFor(crew, person).map(named) : null,
      says: says(crew, person),
    })),
    memorial: crew.memorial.map((fallen) => ({ ...fallen, answers: answers(crew, fallen).map(named) })),
    report: crew.reports[0] ?? null,
  };
}

/** The quarters of the commander's crew, or null for one with no crew, after `order` where one is given. */
export function quarters(open: () => RecruitStore, commander: string, order?: QuartersOrder): Quarters | null {
  const file = recruitFile(open, commander);
  const { crew } = file;
  if (!crew || !order) return crew && quartersOf(crew);
  if (order.revision !== boardOf(crew).revision) throw Error(stale);
  if (order.kind === 'train') train(crew, order.id, order.drills);
  else if (order.kind === 'mentor') pair(crew, order.id, order.mentor);
  else {
    const fallen = crew.memorial.find(({ id }) => id === order.fallen);
    const person = fallen && answers(crew, fallen).find(({ id }) => id === order.id);
    if (!person) throw Error('Choose another who came back, while the Empty Seat lasts.');
    fallen.reply = person.id;
    fallen.messages.push(`${person.call} · ${say(person.personality, 'reply')}`);
  }
  file.write(crew);
  return quartersOf(crew);
}
