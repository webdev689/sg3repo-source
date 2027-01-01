// A pilot's own results shape their interests. No human identifier, unverified
// report or chat message goes into this public history.
import { objectives } from '../../shared/crew/commandPayment.ts';
import type { MissionKind } from '../../shared/rooms/rally.ts';
import { assignment, type Assignment } from './commandEncounter.ts';
import { soughtKind } from './commandGoals.ts';
import { nextTask } from './commandHonours.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { roll, seedOf } from './commandTemper.ts';

const kinds = Object.keys(objectives) as MissionKind[];
type Sample = [visits: number, reward: number];
type Modes = Partial<Record<Assignment, Sample>>;

export interface Life {
  collector?: true;
  modes?: Modes;
  favorite?: Assignment;
  tried?: [task: string, progress: number, misses: number];
  pause?: [title: number, task: string, until: number];
  pauses?: number;
  resumed?: number;
  strain?: [hour: number, load: number];
  restUntil?: number;
  rests?: number;
  returns?: number;
  meet?: [captain: number, hour: number];
  joined?: number;
  trained?: number;
  friends?: number;
  conflicts?: number;
}

export function lifeOf(index: number, row: RecordOfService): Life {
  return (row.temper!.life ??= roll(seedOf(index) + 6947) % 7 === 0 ? { collector: true } : {});
}

function learn(life: Life, order: Assignment, won: boolean, safe: boolean) {
  const modes: Modes = (life.modes ??= {});
  const result: Sample = (modes[order] ??= [0, 0]);
  result[0] = Math.min(32, result[0] + 1);
  result[1] = Math.round(result[1] * 0.85) + (won ? 6 : -5) + (safe ? 2 : -3);
  if (Object.keys(modes).length < 2) return;
  const score = (job: Assignment) => {
    const sample = modes[job];
    return sample && sample[0] >= 3 ? sample[1] : 0;
  };
  let best = life.favorite;
  let high = best ? score(best) + 4 : 0;
  for (const kind of kinds) {
    const job = objectives[kind];
    if (score(job) > high) {
      best = job;
      high = score(job);
    }
  }
  if (best && score(best) >= 8) life.favorite = best;
  else delete life.favorite;
}

// A new pilot experiments before settling on a favourite. A collector keeps
// looking for missing tasks. Neither can select a mission absent on this front.
export function preferredMission(record: RecordOfService, choices: readonly MissionKind[], choice: number) {
  const life = record.temper?.life;
  if (choice % 5 < (life?.collector ? 4 : 3)) {
    const goal = soughtKind(record, choices);
    if (goal) return goal;
  }
  if (!life || choices.length < 2 || roll(choice + 61) % 2) return;
  if (record.joined !== undefined && record.sorties < 20) {
    const unseen = choices.filter((kind) => !life.modes?.[objectives[kind]]);
    if (unseen.length) return unseen[roll(choice) % unseen.length];
  }
  if (life.favorite) return choices.find((kind) => objectives[kind] === life.favorite);
  return;
}

export function reviewLife(index: number, record: RecordOfService, hour: number) {
  const life = lifeOf(index, record);
  if (life.meet && hour > life.meet[1]) delete life.meet;
  const pause = life.pause;
  if (!pause) return;
  if (record.honours?.[1] !== pause[0] || record.honours[2] !== pause[1]) delete life.pause;
  else if (hour >= pause[2]) {
    life.resumed = (life.resumed ?? 0) + 1;
    delete life.pause;
    delete life.tried;
  }
}

// Shelve a stalled task only after relevant flights. The same task may
// progress or even complete during the break. Never alter the title ledger.
export function learnDeployment(
  record: RecordOfService,
  hour: number,
  won: boolean,
  safe: boolean,
  together: boolean,
  order = record.acted === hour ? assignment(record.order) : undefined,
) {
  const life = record.temper?.life;
  if (!life || !order) return;
  const [last, load] = life.strain ?? [hour, 0];
  if (hour < last) return;
  const effort = 6 + (won ? 0 : 4) + (safe ? 0 : 3);
  life.strain = [hour, Math.min(100, Math.max(0, load - (hour - last)) + effort)];
  learn(life, order, won, safe);
  const goal = record.honours;
  if (!goal || !goal[1] || !goal[2]) return;
  if (life.pause) {
    if (goal[1] === life.pause[0] && goal[2] === life.pause[1]) return;
    delete life.pause;
  }
  const task = nextTask(record);
  if (!task) return;
  if (!life.tried || life.tried[0] !== goal[2] || life.tried[1] !== goal[3]) {
    life.tried = [goal[2], goal[3], 0];
    return;
  }
  const wanted = soughtKind(record, kinds);
  if (wanted && objectives[wanted] !== order) return;
  if ((task.moment === 'rescue' || task.moment === 'stand') && !together) return;
  if (++life.tried[2] < (life.collector ? 8 : 5)) return;
  life.pause = [goal[1], goal[2], hour + 24 * (2 + (roll(record.sorties + hour) % 4))];
  life.pauses = (life.pauses ?? 0) + 1;
  delete life.tried;
}

// Burnout follows actual sustained pressure. Single bad runs use ordinary
// refitting. Take time off after the flight, never partway through it.
export function needRest(index: number, row: RecordOfService, hour: number) {
  const life = row.temper?.life;
  if (!life?.strain || life.restUntil || !row.session || life.strain[0] !== hour - 1) return;
  const seed = seedOf(index);
  const load = life.strain[1];
  const exhausted = row.temper!.fatigue >= 55 || row.losses >= 2 || row.session[3] >= 3;
  if (load < 48 + (seed % 20) || (!exhausted && load < 90)) return;
  const veteran = row.sorties >= 80 && roll(seed + hour) % 5 === 0;
  const days = (veteran ? 14 : 2) + (roll(seed + hour * 17) % 4);
  life.restUntil = hour + days * 24;
  life.rests = (life.rests ?? 0) + 1;
  delete life.strain;
  delete life.meet;
}

export function greet(index: number, row: RecordOfService, hour: number) {
  const life = lifeOf(index, row);
  if (row.session && hour - row.session[1] >= 14 * 24) {
    life.returns = (life.returns ?? 0) + 1;
    row.temper!.review = -1;
  }
  delete life.restUntil;
}
