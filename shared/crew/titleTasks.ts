// How missions earn titles. The room that ran a mission says what a commander did there, the accounts count it once
// into their record (`server/accounts/earnings.ts`), and the page shows the record.
import type { MissionKind } from '../rooms/rally.ts';
import { commanderLevel } from './commanderCareer.ts';
import { type Field, type Moment, type Task, type Title, titleOf, titles } from './titles.ts';

/** A mission's special jobs: the hunted target killed, the engineers or the recording brought out, the power restored,
 *  an infested region taken back, and a Conquest won holding the fleet's relay, or every post. */
const jobs = ['target', 'engineers', 'recorder', 'power', 'reclaimed', 'relay', 'posts'] as const;
export type Job = (typeof jobs)[number];
const kinds: readonly MissionKind[] = ['open', 'hold', 'conquest', 'expedition'];

/** What a commander did on one mission, as its room saw it end. */
export interface Deeds {
  readonly kind: MissionKind;
  readonly level: number;
  readonly region: string;
  /** Its objective was done and the squad extracted. */
  readonly won: boolean;
  /** Nobody who went was left behind. */
  readonly home: boolean;
  readonly jobs: readonly Job[];
  /** What the commander's own soldiers did: enemies killed, squadmates revived or carried out, and last stands they
   *  came home from. */
  readonly kills: number;
  readonly rescues: number;
  readonly stands: number;
}

/** What a commander has earned and how far each task is: a count, or the different ones it has had. */
export interface TitleRecord {
  /** The titles that are theirs, the first earned first. */
  readonly earned: readonly number[];
  readonly tasks: Readonly<Record<string, number | readonly string[]>>;
}

const whole = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** Whether what the accounts said is how far a commander's titles are. */
export const isTitleRecord = (said: unknown): said is TitleRecord =>
  typeof said === 'object' &&
  said !== null &&
  'earned' in said &&
  Array.isArray(said.earned) &&
  'tasks' in said &&
  typeof said.tasks === 'object' &&
  said.tasks !== null;

/** What a room said a commander did, or null for what no mission is. */
export function deedsOf(raw: unknown): Deeds | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const said = raw as Partial<Record<keyof Deeds, unknown>>;
  const { level, region, won, home, kills, rescues, stands } = said;
  const kind = kinds.find((each) => each === said.kind);
  if (!kind || !whole(level) || typeof region !== 'string' || !region || !Array.isArray(said.jobs)) return null;
  if (!whole(kills) || !whole(rescues) || !whole(stands)) return null;
  const done = jobs.filter((job) => (said.jobs as unknown[]).includes(job));
  return { kind, level, region, won: won === true, home: home === true, jobs: done, kills, rescues, stands };
}

interface Happened {
  readonly moment: Moment;
  readonly times: number;
  readonly fields: Readonly<Partial<Record<Field, string>>>;
}

function momentsOf({ kind, level, region, won, home, jobs: done, kills, rescues, stands }: Deeds): Happened[] {
  const fields = { kind, level: String(level), region, home: home ? 'all' : 'some' };
  return [
    { moment: 'win', times: Number(won), fields },
    ...done.map((job) => ({ moment: 'job' as const, times: 1, fields: { ...fields, job } })),
    { moment: 'kill', times: kills, fields },
    { moment: 'rescue', times: rescues, fields },
    { moment: 'stand', times: stands, fields },
  ];
}

/** Whether `task` counts what `happened`: a field it asks for that the moment lacks matches nothing. */
const counts = ({ moment, when = {} }: Task, happened: Happened) =>
  happened.times > 0 &&
  happened.moment === moment &&
  Object.entries(when).every(([field, values]) => values.includes(happened.fields[field as Field] ?? ''));

/** How far `task` is, never past its target. */
export function progressOf({ id, target }: Task, { tasks }: TitleRecord): number {
  const had = tasks[id] ?? 0;
  return Math.min(target, typeof had === 'number' ? had : had.length);
}
export const taskDone = (task: Task, record: TitleRecord): boolean => progressOf(task, record) >= task.target;
export const tasksDone = ({ tasks }: Title, record: TitleRecord): number =>
  tasks.filter((task) => taskDone(task, record)).length;

function counted(task: Task, record: TitleRecord, happened: readonly Happened[]): number | readonly string[] {
  const had = record.tasks[task.id];
  const { distinct, target } = task;
  // Kept past the target, so that a target raised later takes nothing back.
  if (!distinct) return happened.reduce((sum, { times }) => sum + times, typeof had === 'number' ? had : 0);
  const seen = happened.flatMap(({ fields }) => fields[distinct] ?? []);
  return [...new Set([...(Array.isArray(had) ? (had as string[]) : []), ...seen])].slice(0, target);
}

/** `record` with one mission's `deeds` counted. A title is theirs the moment its last task is done, and stays theirs
 *  whatever its tasks become later. */
export function countDeeds(record: TitleRecord, deeds: Deeds): TitleRecord {
  const happened = momentsOf(deeds);
  const tasks = { ...record.tasks };
  for (const task of titles.flatMap((title) => title.tasks)) {
    const met = happened.filter((each) => counts(task, each));
    if (met.length) tasks[task.id] = counted(task, record, met);
  }
  const next = { ...record, tasks };
  const due = titles.filter(
    (title) => !record.earned.includes(title.id) && tasksDone(title, next) === title.tasks.length,
  );
  return due.length ? { ...next, earned: [...record.earned, ...due.map(({ id }) => id)] } : next;
}

/** The level each title came at while levels gave them. */
const LEVELS: readonly (readonly [id: number, level: number])[] = [
  [9, 15],
  [12, 30],
  [15, 45],
  [18, 60],
  [21, 75],
  [24, 90],
];
/** The record of a commander the accounts have none for yet: the titles their level had already given them. */
export const recordAt = (level: number): TitleRecord => ({
  earned: LEVELS.filter(([, given]) => given <= commanderLevel(level)).map(([id]) => id),
  tasks: {},
});

/** What a record has that `before` had not, in words for the player: each task done, then each title earned. */
export function titleNews(before: TitleRecord, after: TitleRecord): string[] {
  const done = titles
    .flatMap(({ tasks }) => tasks)
    .filter((task) => taskDone(task, after) && !taskDone(task, before))
    .map(({ name, words }) => `Task done: ${name}. ${words}`);
  const earned = after.earned
    .filter((id) => !before.earned.includes(id))
    .flatMap((id) => titleOf(id) ?? [])
    .map(({ name }) => `Title earned: ${name}. Equip it from Titles in the pause menu.`);
  return [...done, ...earned];
}
