import { suggestion } from './commandAcademy.ts';
import { archiveExercise } from './commandSociety.ts';
import { fieldResult } from './commandCause.ts';
import { owned, studyMove } from './commandCauseFlight.ts';
import { mind8 } from './commandCognition.ts';
import { ownResult, testMove, rangeQuestion } from './commandCognitionFlight.ts';
// Practice is a small two-stage estimate. Movement affects time in the open,
// distance changes accuracy, and suppression can prevent the next shot.
// These runs never grant a kill, a rescue, a shared reward or a real field win.
import type { Tactics } from '../../shared/commanders.ts';
import { steps } from '../../shared/commandPlan.ts';
import { observations, sampleScore, type Observation } from '../../shared/commandSample.ts';
import { utilityOf } from '../../shared/crew/supplies.ts';
import type { Mustered } from '../../shared/crew/muster.ts';
import { discoveries, manifest, observe, propose } from './commandDiscovery.ts';
import { habits, noteHabit } from './commandHabits.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { roll, seedOf } from './commandTemper.ts';

// D1 refuses a row of two million bytes, and one refused save would end the watch for all 500.
const ROOM = 1_800_000;
/** The watch as it is saved. Past its room, every pilot's oldest practice pages and comparisons go first. */
export function archive(records: RecordOfService[]) {
  let body = JSON.stringify(records);
  for (let keep = 9; body.length > ROOM && keep >= 0; keep--) {
    for (const { research, causes } of records) {
      if (research) research.pages = research.pages.sort((a, b) => b[1] - a[1]).slice(0, keep);
      if (causes) causes.pairs = causes.pairs.sort((a, b) => b[3] - a[3]).slice(0, keep);
    }
    body = JSON.stringify(records);
  }
  return body;
}
export function learnReturn(id: number, record: RecordOfService, landed: number, samples?: Observation[]) {
  // A talk or a range run may have reached these notes before a report from the hour just gone. It is still learned.
  const pages = record.research?.pages.map((page) => page[1]) ?? [];
  const hour = Math.max(landed, record.cognition?.[0] ?? 0, record.patterns?.[0] ?? 0, ...pages);
  for (const { plan, sample } of observations(samples) ?? []) {
    const score = sampleScore(sample);
    const source = sample & 4096 ? 'field' : 'observed';
    observe(id, record, sample & 63, plan, score, hour, source);
    ownResult(id, record, hour, plan, sample, score);
    if (source === 'field' && score <= -65)
      fieldResult(owned(id, record), hour, sample & 63, plan, score, !!(sample & 32768));
    noteHabit(record, hour, (sample >>> 21) & 15, sample >>> 28, (sample >>> 25) & 7, score, source);
  }
}

export function exercise(context: number, plan: number, seed: number, level: number, skill: number) {
  return trialOutcome(context, plan, seed, level, skill).score;
}

export function trialOutcome(context: number, plan: number, seed: number, level: number, skill: number) {
  const sight = !!(context & 16);
  const pinned = !!(context & 1);
  const rushed = !!(context & 8);
  const initial = context & 2 ? 11 + (seed % 6) : 2 + (seed % 3);
  const initialHealth = context & 32 ? 32 : 86;
  let health = initialHealth;
  let gap = initial;
  let threat = sight ? 54 + level * 9 : 0;
  let exposure = sight ? (pinned ? 0.82 : 0.48) : 0;
  let pressure = 0;
  const phases = steps(plan);
  for (let t = 0; t < 9 && health > 0; t++) {
    const action = phases[Number(t >= 3)]!;
    const closing = action === 3 || action === 5;
    const speed = action === 3 ? 3.1 : action === 5 ? 2.2 : action === 4 ? 1.6 : 0;
    if (closing) gap = Math.max(1, gap - speed);
    if (action === 4) gap += speed / 4;
    if (action === 1) exposure = Math.max(0.12, exposure - 0.14);
    if (action === 4) exposure = Math.max(0.18, exposure - 0.1);
    if (!sight || threat <= 0) continue;
    const risk = exposure + speed * 0.035 - pressure;
    if (roll(seed + t * 29) % 100 < 75 * risk) health -= 10 + level * 2;
    const accuracy = 57 + skill - speed * 12 - (pinned ? 6 : 0);
    if (roll(seed + 601 + t * 43) % 100 < accuracy) threat -= 12 + skill / 3;
    pressure = action === 2 ? 0.36 : pressure * 0.5;
  }
  if (health <= 0) return { score: -100, alive: false, goal: false };
  const safe = gap <= 6;
  const lost = initialHealth - health;
  const cleared = threat <= 0;
  const support = context & 4 || initial > 6 || rushed;
  const covered = cleared || !pinned || lost === 0;
  const goal = support ? safe && covered : cleared || lost === 0;
  const outcome = (goal ? 38 : -36) + (safe ? 8 : -8) + (cleared && sight ? 12 : 0) - lost * 0.85 + (initial - gap);
  return { score: Math.max(-100, Math.min(100, Math.round(outcome))), alive: true, goal: !!goal };
}

// Run only after a real scheduled background flight is ready to settle.
// Recreate a fresh circumstance independently of the mission win roll.
export function rehearseFlight(
  id: number,
  record: RecordOfService,
  hour: number,
  issued: Mustered,
  level: number,
  squad: number[],
  won: boolean,
  result: { injury: boolean; dead: boolean },
) {
  const size = squad.length;
  mind8.cognitionDuty(id, record, hour, squad, won, result);
  const seed = roll(seedOf(id) + hour * 97);
  const fire = seed % 100 < 25 + level * 11;
  const spread = size > 1 && roll(seed + 1) % 4 === 0;
  const event = roll(seed + 17) % 12;
  let context =
    16 + Number(fire) + Number(spread) * 2 + (event === 0 ? 8 : event === 1 && size > 1 ? 4 : event === 2 ? 32 : 0);
  // Bring a report or a witnessed action to the range before it can become a regular move.
  const known = discoveries(id, record, hour);
  const prompt = known.find(
    (view) =>
      view.trials < 3 &&
      (view.observed || view.teacher !== undefined) &&
      view.reason !== 'expired' &&
      view.reason !== 'serious',
  );
  const question = !prompt && rangeQuestion(id, record, hour);
  if (prompt) context = prompt.last?.context ?? (prompt.plan >>> 6) & 63;
  else if (question) context = question.scene;
  const challenge = question && (question.reason === 'disagreement' || question.reason === 'untested report');
  // Occasionally try a population suggestion in a free slot. A personal discovery,
  // a field rejection or a pending investigation takes precedence over it.
  const slot = roll(seed + 373);
  // Rotate in combinations the ordinary encounter generator rarely sees, including
  // rescues without contact. These scenes still need two good personal attempts.
  if (!prompt && !question && slot % 9 === 0) context = roll(seed + 503) & 63;
  const inherited = !prompt && !question && slot % 8 === 0 ? archiveExercise(id, record, hour, context) : undefined;
  const hint = inherited ?? (!prompt && !question && slot % 3 === 0 ? suggestion(context) : undefined);
  const fresh = hint && !known.some((entry) => entry.plan === hint) ? hint : undefined;
  const opening = prompt?.plan ?? (challenge ? question.plan : fresh);
  const skill = Math.min(12, issued.person.points) + (issued.grade?.tier ?? 0) * 2;
  let first = 0;
  for (let pass = 0; pass < 3; pass++) {
    const candidate = !pass && opening ? opening : propose(id, record, context, hour);
    const plan = pass === 2 ? testMove(id, record, hour, context, candidate) : candidate;
    if (!pass) first = plan;
    const score = exercise(context, plan, roll(seed + pass * 719), level, skill);
    observe(id, record, context, plan, score, hour, 'practice');
    mind8.cognitionTrial(id, record, hour, { scene: context, plan, score, practice: true });
  }
  // One extra paired replay per settled flight. Neither branch enters the
  // R7/R8 success counters or the economy. The room sees only issued plans.
  const draw = roll(seed + 3317);
  studyMove(id, record, hour, context, first, discoveries(id, record, hour), draw, (plan) =>
    trialOutcome(context, plan, draw, level, skill),
  );
}

export function rememberKit(record: RecordOfService, hour: number, issued: Mustered, won: boolean, injury: boolean) {
  if (!issued.gun) return;
  const kind = utilityOf(issued.person);
  const device = kind === 'medkit' ? 1 : kind === 'repairTool' ? 2 : kind === 'none' ? 0 : 3;
  noteHabit(record, hour, 1 + (issued.gun.variant >> 1), device, 0, won ? (injury ? 4 : 18) : -11, 'practice');
}

export function prepareDiscovery(index: number, record: RecordOfService, hour: number, field: Tactics) {
  if (!field.drill && record.research) {
    const [plan, backup, reserve] = manifest(index, record, hour);
    if (plan) field.plan = plan;
    if (backup) field.backup = backup;
    if (reserve) field.reserve = reserve;
  }
  const priority = habits(record, hour).priority;
  if (priority) field.priority = priority;
}
