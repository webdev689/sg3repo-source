import { compareEvidence } from './commandCognitionFlight.ts';
// The lesson is a condition and a procedure. A source chain contains only pilot numbers.
// Neither the player's identity nor the language of the lesson is passed to another crew.
import { exchangeHabits } from './commandHabits.ts';
import { share } from './commandDiscovery.ts';
import { PILOT_LIMIT, validDrill, type Drill } from '../../shared/commanders.ts';
import { credibility } from './commandBelief.ts';
import { anticipate, rehearse } from './commandForecast.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { rating, seedOf } from './commandTemper.ts';
export { belief, type Belief } from './commandBelief.ts';

// The watch checkpoint also holds other careers. Store four rules, each with up to five
// recent trials, one report and the complete path of at most four pilot transfers.
type Report = [source: number, trial: number];
type Page = [
  rule: number,
  path: number[],
  learned: number,
  trials: number[],
  report?: Report | null,
  pupil?: [student: number, hour: number],
];
export type School = Page[];

export interface Forecast {
  drill: Drill;
  origin: number;
  source?: number;
  learned: number;
  depth: number;
  wins: number;
  losses: number;
  practices: number;
  practiceWins: number;
  report?: { source: number; at: number; won: boolean; simulated: boolean };
  confidence: number;
  clear: number;
  pinned: number;
  score: number;
  reason: 'lesson' | 'mentor' | 'evidence' | 'setback' | 'doubt';
  alternative: Drill;
  alternativeScore: number;
  active: boolean;
}

interface Outcome {
  drill?: Drill;
  won: boolean;
  injury?: boolean;
  aid?: boolean;
  left?: boolean;
  simulated?: boolean;
}

// Fixed ordinal fields keep older saves readable even if new combinations become legal.
// Only the shared room validator decides which combinations are executable.
const triggers = ['down', 'pinned', 'separated', 'extract'] as const;
const actions = ['rescue', 'cover', 'regroup', 'flank', 'hold', 'push'] as const;
const roles = ['nearest', 'medic', 'any'] as const;
const steps = ['cover', 'regroup', 'none'] as const;
const codeOf = (drill: Drill) =>
  triggers.indexOf(drill.when) * 256 +
  actions.indexOf(drill.act) * 16 +
  roles.indexOf(drill.by) * 4 +
  steps.indexOf(drill.then);
const patterns = new Map<number, Drill>();
for (const when of triggers)
  for (const act of actions)
    for (const role of roles)
      for (const then of steps) {
        const drill = { when, act, by: role, then };
        if (validDrill(drill)) patterns.set(codeOf(drill), Object.freeze(drill));
      }

// Only the four approved fields can cross a journal or radio boundary.
export function readProcedure(value: string) {
  if (value.length > 100 || !value.startsWith('{')) return;
  try {
    const candidate: unknown = JSON.parse(value);
    return validDrill(candidate) ? patterns.get(codeOf(candidate)) : undefined;
  } catch {
    return;
  }
}

const day = 24;
const pilotID = (index: number) => Number.isInteger(index) && index >= 0 && index < PILOT_LIMIT;
const watch = (hour: number) => Number.isSafeInteger(hour) && hour >= 0 && hour < Number.MAX_SAFE_INTEGER / 16 - 1;

// One signed integer keeps the hour, result and evidence class of a trial.
// Positive means the run succeeded and the pilot got out. Neither result proves causation.
const simulated = 1;
const wounded = 2;
const helped = 4;
const missed = 8;
const time = (trial: number) => Math.floor(Math.abs(trial) / 16) - 1;
const marked = (trial: number, flag: number) => !!(Math.abs(trial) & flag);
const validTrial = (value: number) => Number.isSafeInteger(value) && time(value) >= 0;

function pages(index: number, record: RecordOfService) {
  if (!Array.isArray(record.school) || !pilotID(index)) return [];
  return record.school.slice(0, 4).filter((page) => {
    if (!Array.isArray(page)) return false;
    const [code, path, learned, trials, report, pupil] = page;
    return (
      page.length <= 6 &&
      patterns.has(code) &&
      watch(learned) &&
      Array.isArray(path) &&
      path.length <= 4 &&
      path.every(pilotID) &&
      !path.includes(index) &&
      new Set(path).size === path.length &&
      Array.isArray(trials) &&
      trials.length <= 5 &&
      trials.every(validTrial) &&
      (report === undefined ||
        report === null ||
        (Array.isArray(report) &&
          report.length === 2 &&
          pilotID(report[0]) &&
          report[0] !== index &&
          validTrial(report[1]))) &&
      (pupil === undefined ||
        (Array.isArray(pupil) && pupil.length === 2 && pilotID(pupil[0]) && pupil[0] !== index && watch(pupil[1])))
    );
  });
}

// An explicit correction can supersede an earlier preference without erasing its bad outcomes.
// A rumor cannot evict a direct lesson or any technique that has already been practiced.
function append(record: RecordOfService, book: School, next: Page) {
  if (book.length === 4) {
    const replace = book.findLastIndex((entry) => entry[1].length && !entry[3].length);
    if (replace < 0 && next[1].length) return false;
    book.splice(replace < 0 ? book.length - 1 : replace, 1);
  }
  record.school = [next, ...book];
  return true;
}

export function teach(index: number, record: RecordOfService, drill: Drill, hour: number) {
  if (!pilotID(index) || !validDrill(drill) || !watch(hour)) return;
  const code = codeOf(drill);
  const book = pages(index, record);
  const existing = book.findIndex((entry) => entry[0] === code);
  if (existing >= 0) {
    if (book[existing]![2] > hour) return;
    const prior = book.splice(existing, 1)[0]!;
    prior[1] = [];
    prior[2] = Math.max(hour, prior[2]);
    append(record, book, prior);
  } else append(record, book, [code, [], hour, []]);
}

// Call only with a matched rule on an accepted room receipt or an actual background
// rehearsal. The receipt cursor distinguishes separate flights inside one watch.
export function reflect(index: number, record: RecordOfService, hour: number, outcome: Outcome) {
  if (!watch(hour) || !validDrill(outcome.drill) || typeof outcome.won !== 'boolean') return;
  const code = codeOf(outcome.drill);
  const page = pages(index, record).find((entry) => entry[0] === code && entry[2] <= hour);
  if (!page) return;
  const trials = page[3];
  const flags =
    (outcome.simulated ? simulated : 0) |
    (outcome.injury ? wounded : 0) |
    (outcome.aid ? helped : 0) |
    (outcome.left ? missed : 0);
  if (outcome.simulated && trials.some((entry) => marked(entry, simulated) && time(entry) === hour)) return;
  trials.unshift((outcome.won && !outcome.left ? 1 : -1) * ((hour + 1) * 16 + flags));
  trials.sort((a, b) => time(b) - time(a));
  if (trials.length > 5) trials.pop();
}

function judgment(record: RecordOfService, page: Page, hour: number) {
  const [, path, learned, trials, hearsay] = page;
  const source = path.at(-1);
  const trust = source === undefined ? 100 : credibility(record, source, hour);
  // A prior weakens if nobody has tried the advice. Recent firsthand outcomes carry
  // more weight than practice. Contradiction increases the denominator on both sides.
  const age = hour - learned;
  let balance = (source === undefined ? 0.85 : (trust - 40) / 100) * 2 ** (-age / (day * 21));
  let weight = 2;
  let wins = 0;
  let losses = 0;
  let practices = 0;
  let practiceWins = 0;
  for (const trial of trials) {
    if (time(trial) > hour) continue;
    if (marked(trial, simulated)) {
      practices++;
      if (trial > 0) practiceWins++;
    } else if (trial > 0) wins++;
    else losses++;
    const impact = marked(trial, simulated) ? 0.4 : 1.5;
    const value = impact * 2 ** (-(hour - time(trial)) / (day * 10));
    const danger = marked(trial, missed) ? 1.45 : marked(trial, wounded) ? 1.15 : 1;
    const benefit = marked(trial, wounded) ? 0.45 : marked(trial, helped) ? 1.15 : 1;
    const strength = value * (trial > 0 ? benefit : danger);
    balance += trial > 0 ? strength : -strength;
    weight += strength;
  }
  let report: Forecast['report'];
  if (hearsay) {
    const [speaker, trial] = hearsay;
    const tick = time(trial);
    if (tick <= hour && hour - tick < 72) {
      report = { source: speaker, at: tick, won: trial > 0, simulated: marked(trial, simulated) };
      const belief = (credibility(record, speaker, hour) / 100) * (1 - (hour - tick) / 72);
      // Crews may have practiced together or shared a mission. The speaker's
      // account of that watch is useful context, never a second result.
      const witnessed = trials.some((entry) => time(entry) === tick);
      const strength = witnessed ? 0 : belief * (report.simulated ? 0.16 : 0.6);
      balance += trial > 0 ? strength : -strength;
      weight += strength;
    }
  }
  const confidence = rating(50 + (42 * balance) / weight);
  const reason: Forecast['reason'] =
    confidence < 43
      ? 'doubt'
      : losses > wins || practices > 2 * practiceWins
        ? 'setback'
        : wins + losses + practices
          ? 'evidence'
          : source === undefined
            ? 'lesson'
            : 'mentor';
  return { origin: path[0], source, wins, losses, practices, practiceWins, report, confidence, reason };
}

export function lessons(index: number, record: RecordOfService, hour: number): Forecast[] {
  if (!record.school?.length || !record.temper || !watch(hour)) return [];
  const scene = anticipate(record, hour);
  const forecasts: Forecast[] = [];
  for (const page of pages(index, record)) {
    const [code, path, learned] = page;
    if (learned > hour) continue;
    const drill = patterns.get(code)!;
    const { source, origin, report, ...result } = judgment(record, page, hour);
    const { clear, pinned, utility } = rehearse(drill, scene);
    const direct = source === undefined;
    const freshness = Math.max(0, 1 - (hour - learned) / (day * 3));
    const score = rating(utility * 0.55 + result.confidence * 0.45 + (direct ? 8 : 3) * freshness);
    let alternative: Drill | undefined;
    let alternativeScore = -1;
    for (const option of patterns.values()) {
      if (option.when !== drill.when || option.act === drill.act) continue;
      const estimate = rating(rehearse(option, scene).utility * 0.55 + 50 * 0.45);
      if (estimate > alternativeScore) {
        alternativeScore = estimate;
        alternative = option;
      }
    }
    // Permit a trial of an unfamiliar procedure. Reconsider it after setbacks or
    // if another move better meets this crew's priorities under current pressure.
    const untried = !result.practices && !result.losses && !result.wins;
    const active = result.confidence >= 43 && ((untried && freshness > 0) || score + 5 >= alternativeScore);
    forecasts.push({
      drill,
      learned,
      depth: path.length,
      origin: origin ?? index,
      ...(source !== undefined && { source }),
      ...(report && { report }),
      ...result,
      clear,
      pinned,
      score,
      alternative: alternative!,
      alternativeScore,
      active,
    });
  }
  // Fresh direct orders have first refusal. Once tried, compare actual records
  // and current alternatives, rather than remembering only the most recent speaker.
  const priority = (item: Forecast) =>
    Number(item.active) * 300 + (item.depth === 0 && hour - item.learned < 24 ? 120 : item.score);
  return forecasts.sort((a, b) => priority(b) - priority(a) || b.learned - a.learned);
}

type Trigger = Drill['when'];
export function decide(index: number, record: RecordOfService, hour: number, when?: Trigger) {
  return lessons(index, record, hour).find((plan) => !when || plan.drill.when === when);
}

export function practice(index: number, record: RecordOfService, hour: number, when?: Trigger) {
  const candidates = lessons(index, record, hour).filter((plan) => !when || plan.drill.when === when);
  if (!candidates.length) return;
  const cycle = hour + seedOf(index);
  if (cycle % 8 === 0) return candidates[Math.floor(cycle / 8) % candidates.length];
  return candidates.find((item) => item.active);
}

function receptive(record: RecordOfService, other: number, hour: number) {
  const tie = record.temper?.peers.find((item) => item.id === other && item.at <= hour);
  if (!tie || tie.resentment >= 25 || tie.trust < 50) return false;
  return (
    tie.trust >= 55 ||
    record.partner === other ||
    record.campaign?.mentor === other ||
    record.campaign?.protege === other
  );
}

// The teacher can disclose only their own recent outcome, including a reversal.
// The listener can try a secondhand lesson, but must succeed before teaching it onward.
function transmit(
  teacher: number,
  source: RecordOfService,
  student: number,
  target: RecordOfService,
  hour: number,
  subject?: number,
) {
  if (!source.school?.length || !receptive(target, teacher, hour)) return;
  const reverse = source.temper?.peers.find((item) => item.id === student);
  if (!reverse || reverse.at > hour || reverse.resentment >= 25 || reverse.trust < 50) return;
  const known = pages(student, target);
  for (const page of pages(teacher, source)) {
    const [code, path, learned, trials] = page;
    if (learned > hour || path.includes(student) || (subject !== undefined && subject !== code)) continue;
    const latest = trials.find((trial) => time(trial) <= hour && hour - time(trial) < 72);
    const existing = known.find((item) => item[0] === code);
    if (existing) {
      if (latest && (!existing[4] || time(existing[4][1]) < time(latest))) existing[4] = [teacher, latest];
      continue;
    }
    if (subject === undefined && known.some((entry) => entry[1].at(-1) === teacher && entry[2] === hour)) continue;
    if (path.length >= 4 || (latest && latest < 0) || (path.length && (!latest || learned === hour))) continue;
    const view = judgment(source, page, hour);
    if (view.confidence < 50 || (hour - learned > 30 * day && !latest)) continue;
    const next: Page = [code, [...path, teacher], hour, []];
    if (latest) next[4] = [teacher, latest];
    if (append(target, known, next)) {
      page[4] ??= null;
      page[5] = [student, hour];
    }
    return;
  }
}

export function study(records: RecordOfService[], first: number, second: number, hour: number) {
  const a = records[first];
  const b = records[second];
  if (!pilotID(first) || !pilotID(second) || !a || !b || first === second || !watch(hour)) return;
  compareEvidence(first, a, second, b, hour);
  if (a.research) share(first, a, second, b, hour);
  if (b.research) share(second, b, first, a, hour);
  if (a.patterns) exchangeHabits(first, a, second, b, hour);
  if (b.patterns) exchangeHabits(second, b, first, a, hour);
  transmit(first, a, second, b, hour);
  transmit(second, b, first, a, hour);
}

// A teacher knows whom they showed. Whether their student later used the drill
// is unknowable until the learner reports back. Reading never discovers other files.
export function students(index: number, record: RecordOfService, hour: number) {
  return pages(index, record)
    .flatMap(([code, , , , , pupil]) =>
      pupil && pupil[1] <= hour ? [{ student: pupil[0], drill: patterns.get(code)!, at: pupil[1] }] : [],
    )
    .sort((a, b) => b.at - a.at);
}

// A radio readback names one procedure and one instructor. An unrelated idea
// that moved to the front of their notebook during a later watch is ineligible.
export function teachPeer(records: RecordOfService[], first: number, second: number, hour: number, drill: Drill) {
  const source = records[first];
  const target = records[second];
  if (
    !pilotID(first) ||
    !pilotID(second) ||
    !source ||
    !target ||
    first === second ||
    !watch(hour) ||
    !validDrill(drill)
  )
    return;
  transmit(first, source, second, target, hour, codeOf(drill));
}
