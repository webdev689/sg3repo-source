// Only a settled pilot payment advances tasks. A room verifies the special jobs, while
// a background flight can only attest to its own simulated combat and extraction.
import { careerOf, hardestAt } from '../../shared/crew/commanderCareer.ts';
import { objectives } from '../../shared/crew/commandPayment.ts';
import type { Sortie } from '../../shared/crew/sortie.ts';
import {
  countDeeds,
  deedsOf,
  isTitleRecord,
  progressOf,
  taskDone,
  type Deeds,
  type TitleRecord,
} from '../../shared/crew/titleTasks.ts';
import { titleOf, titles } from '../../shared/crew/titles.ts';
import { location } from './commandEncounter.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { roll } from './commandTemper.ts';

export type Honours = [earned: number, desired: number, task: string, progress: number, target: number];
const blank: TitleRecord = { earned: [], tasks: {} };
const tasks = new Map(titles.flatMap((title) => title.tasks.map((task) => [task.id, task] as const)));

export function validHonours(record: unknown) {
  if (
    !isTitleRecord(record) ||
    Array.isArray(record.tasks) ||
    record.earned.length > titles.length ||
    new Set(record.earned).size !== record.earned.length ||
    !record.earned.every((id) => titleOf(id))
  )
    return false;
  for (const [id, value] of Object.entries(record.tasks)) {
    const task = tasks.get(id);
    if (!task) return false;
    if (task.distinct) {
      if (
        !Array.isArray(value) ||
        value.length > task.target ||
        new Set(value).size !== value.length ||
        !value.every((region: unknown) => typeof region === 'string' && !!location(region))
      )
        return false;
    } else if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return false;
  }
  // Progress thresholds can rise after a title was awarded. Existing grants persist.
  return true;
}

export function nextTask(record: RecordOfService) {
  const goal = record.honours;
  return goal && titleOf(goal[1])?.tasks.find((task) => task.id === goal[2]);
}

// Check personal counters against the one owned pad and the common facts against the flight.
// Keep the ordinary settlement when the room predates title evidence.
export function confirmed(sortie: Sortie, raw: unknown) {
  const deeds = deedsOf(raw);
  if (!deeds || !sortie.cargo || sortie.cargo.length !== 1) return;
  // The shared reader tolerates old partial receipts. A relief claim must actually
  // specify the result, the extraction and every special job without duplicates.
  if (
    !raw ||
    typeof raw !== 'object' ||
    !('won' in raw) ||
    raw.won !== deeds.won ||
    !('home' in raw) ||
    raw.home !== deeds.home ||
    !('jobs' in raw) ||
    !Array.isArray(raw.jobs) ||
    raw.jobs.length !== deeds.jobs.length
  )
    return;
  const own = sortie.team.find((member) => member.id === sortie.cargo![0]!.id);
  if (
    !own ||
    own.id.startsWith('other-') ||
    deeds.level !== sortie.level ||
    location(deeds.region) !== sortie.place ||
    objectives[deeds.kind] !== sortie.objective ||
    deeds.kills !== own.kills ||
    deeds.rescues !== own.rescued.length ||
    deeds.stands !== Number(own.lastStand && own.status !== 'left') ||
    deeds.home !== sortie.team.every((member) => member.status !== 'left') ||
    deeds.won !== (sortie.primary && sortie.team.some((member) => member.status === 'standing'))
  )
    return;
  return deeds;
}

export function sharedEvidence(sortie: Sortie, raw: unknown, witness: Deeds | null | undefined) {
  const deeds = confirmed(sortie, raw);
  if (
    !deeds ||
    !witness ||
    witness.kind !== deeds.kind ||
    witness.region !== deeds.region ||
    witness.level !== deeds.level ||
    witness.won !== deeds.won ||
    witness.home !== deeds.home ||
    witness.jobs.length !== deeds.jobs.length ||
    !deeds.jobs.every((job) => witness.jobs.includes(job))
  )
    return;
  return deeds;
}

export function earn(record: RecordOfService, sortie: Sortie, raw: unknown) {
  const deeds = confirmed(sortie, raw);
  if (deeds && record.hold) record.hold.titles = countDeeds(record.hold.titles ?? blank, deeds);
}

export function projectHonours(record: RecordOfService) {
  if (!record.hold) return;
  const ledger = record.hold.titles ?? blank;
  const earned = Math.max(0, ...ledger.earned);
  const ceiling = hardestAt(careerOf(record.xp).level);
  const name = record.hold.crew.commander;
  const seed = Array.from(name).reduce((value, letter) => roll(value + letter.charCodeAt(0)), 0);
  // Keep the pilot's choice while it has an accessible task. Rotate the initial
  // preference through the catalog so a new crew doesn't all pursue the same title.
  const preferred = record.honours?.[1];
  for (let index = -1; index < titles.length; index++) {
    const title = index < 0 ? titleOf(preferred) : titles[(seed + index) % titles.length];
    if (!title || ledger.earned.includes(title.id)) continue;
    const eligible = title.tasks.filter(
      (task) =>
        !taskDone(task, ledger) && (!task.when?.level || task.when.level.some((level) => Number(level) <= ceiling)),
    );
    const task = eligible.find((task) => task.moment !== 'job') ?? eligible[0];
    if (!task) continue;
    record.honours = [earned, title.id, task.id, progressOf(task, ledger), task.target];
    return;
  }
  record.honours = [earned, 0, '', 0, 0];
}
