// Run with node tools/stargrim/academy.ts [--input examples.jsonl] [--write].
// This program opens no database. It keeps counts and score totals only, by decision.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Domain } from '../../server/accounts/commandAcademy.ts';
import { debrief, witnessed } from '../../server/accounts/commandPeers.ts';
import { startWatch } from '../../server/accounts/commandPopulation.ts';
import { trialOutcome } from '../../server/accounts/commandRehearsal.ts';
import { learned, nextWatch, roll } from '../../server/accounts/commandTemper.ts';
import { encodePlan, steps } from '../../shared/commandPlan.ts';
import { observations, sampleScore } from '../../shared/commandSample.ts';
import { priceOf } from '../../shared/crew/market.ts';
import { INFLUENCE } from '../../shared/war/war.ts';

const dimensions = ['social', 'market', 'strategy', 'schedule'] as const;
const days = 730;
const training = 2048;
const validation = 256;
const firstValidation = 182017;
const firstCampaign = 71381;
const maxBytes = 16 * 1024 * 1024;
const example = (first: number, second: number) => (first - 1) * 5 + second - 1;
// Hold then cover, cover then hold, or hold then advance.
const routines = [example(1, 2), example(2, 1), example(1, 5)];
const material = priceOf({ kind: 'material', id: 'material', name: 'Materials' });

function empty() {
  return { total: 0, count: 0 };
}
type Bin = ReturnType<typeof empty>;
function add(bin: Bin, score: number) {
  bin.count++;
  bin.total += Math.max(-100, Math.min(100, score));
}
function book() {
  const choices = () => [
    [empty(), empty()],
    [empty(), empty()],
  ];
  return {
    social: choices(),
    market: choices(),
    strategy: choices(),
    schedule: choices(),
    mission: Array.from({ length: 64 }, () => Array.from({ length: 25 }, empty)),
  };
}
type Book = ReturnType<typeof book>;

function ingest(target: Book, raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !('domain' in raw)) return false;
  const fields = Object.keys(raw).length;
  if (raw.domain === 'mission' && fields === 2 && 'samples' in raw) {
    const list = observations(raw.samples);
    if (!list) return false;
    for (const { plan, sample } of list)
      add(target.mission[sample & 63]![example(...steps(plan))]!, sampleScore(sample));
    return true;
  }
  const domain = dimensions.find((key) => key === raw.domain);
  if (
    !domain ||
    fields !== 4 ||
    !('flag' in raw) ||
    typeof raw.flag !== 'boolean' ||
    !('action' in raw) ||
    typeof raw.action !== 'boolean' ||
    !('score' in raw) ||
    typeof raw.score !== 'number' ||
    !Number.isInteger(raw.score) ||
    Math.abs(raw.score) > 100
  )
    return false;
  add(target[domain][Number(raw.flag)]![Number(raw.action)]!, raw.score);
  return true;
}

export function readExamples(lines: string) {
  if (Buffer.byteLength(lines) > maxBytes) throw Error('Examples exceed 16 MiB.');
  const result = book();
  let count = 0;
  for (const [index, line] of lines.split('\n').entries()) {
    if (!line.trim()) continue;
    try {
      if (count < 100000 && line.length <= 1024 && ingest(result, JSON.parse(line))) {
        count++;
        continue;
      }
    } catch {
      // A parse error may itself contain private input. Report only its position.
    }
    throw Error('Invalid anonymous example at line ' + (index + 1));
  }
  if (!count) throw Error('Supply 1 to 100000 anonymous examples.');
  return { count, result };
}

function pair(target: Book, domain: Domain, flag: boolean, decline: number, accept: number) {
  const bins = target[domain][Number(flag)]!;
  add(bins[0]!, decline);
  add(bins[1]!, accept);
}
const plans = Array.from({ length: 64 }, (_unused, scene) =>
  Array.from({ length: 25 }, (_unused, index) => encodePlan(63, scene, Math.floor(index / 5) + 1, (index % 5) + 1)),
);

// A campaign follows a pair for two years, sampling one decision point per day.
// Competing actions see the same threat and loss rolls. The next day follows a neutral
// exploratory branch, never a policy learned from the validation campaigns.
export function simulate(first: number, campaigns: number) {
  const target = book();
  let pilots = startWatch();
  for (let run = 0; run < campaigns; run++) {
    const offset = (2 * run) % pilots.length;
    if (run && !offset) pilots = startWatch();
    const captain = pilots[offset]!;
    const other = offset + 1;
    const mate = pilots[other]!;
    const person = captain.temper!;
    const seed = roll(first + run);
    let stock = seed % 4;
    for (let day = 0; day < days; day++) {
      const hour = day * 24;
      const draw = roll((first + run) * 1024 + day);
      const branch = roll(draw + 109);
      nextWatch(offset, captain, hour);
      nextWatch(offset, captain, hour + 1);
      const feud = (person.peers[0]?.resentment ?? 0) >= 25;
      const setback = captain.losses > 0;
      const tired = person.fatigue > 55;
      const low = stock < 1;
      const skill = Math.max(0, (draw % 17) + 3 - Math.floor(person.fatigue / 9) - Number(setback) * 4);
      const level = (draw >>> 8) % 4;
      const scene = 16 | ((draw >>> 12) & 15) | (setback || tired ? 32 : 0);
      // Three trained action pairs and a free exploratory slot. The maneuver table
      // being fitted never influences the score it is evaluated against.
      const option = (draw >>> 16) % 4;
      const plan = plans[scene]![option === 3 ? (draw >>> 21) % 25 : routines[option]!]!;
      const safe = trialOutcome(scene, plan, draw, level, skill);
      const bold = trialOutcome(scene, plan, draw, level + 1, skill);
      const strategic = (trial: typeof safe, grade: number) =>
        trial.goal ? INFLUENCE[grade]! / 3 : trial.alive ? 0 : setback ? -90 : -30;
      pair(target, 'strategy', setback, strategic(safe, level), strategic(bold, level + 1));

      // Project the value of helping or making peace given the same wing's availability.
      const friendly = (branch >>> 9) % 100 < (person.warmth + mate.temper!.warmth) / 2;
      const ready = !feud || friendly;
      const together = trialOutcome(scene, plan, draw, level, skill + 5);
      pair(target, 'social', feud, safe.score, ready ? together.score + (friendly ? 10 : 0) : safe.score - 13);

      // Order before learning demand. A delivery cannot cover yesterday's shortage.
      const demand = (branch >>> 15) % 3;
      const cost = (quantity: number) => -material * (quantity + 5 * Math.max(0, demand - stock - quantity));
      pair(target, 'market', low, cost(0), cost(1));
      stock = Math.max(0, Math.min(4, stock + Number(!!(branch & 1)) + Number(!!(branch & 2)) - demand));

      // A missed sortie costs progress, while standing down recovers readiness.
      const rest = Math.floor(person.fatigue / 2) - 20;
      const pressing = branch & 4 ? bold : safe;
      pair(target, 'schedule', tired, strategic(pressing, branch & 4 ? level + 1 : level), rest);
      if (branch & 8) {
        captain.order = 'Off duty';
      } else {
        captain.order = 'On patrol';
        captain.losses = pressing.goal ? 0 : captain.losses + 1;
        learned(person, pressing.goal, branch & 4 ? level + 1 : level, !pressing.alive);
        if (branch & 16) {
          if (feud && friendly) witnessed(pilots, offset, other, hour, 'settled');
          else if (!ready) witnessed(pilots, offset, other, hour, 'objected');
          else {
            mate.losses = captain.losses;
            debrief(pilots, offset, other, hour);
            debrief(pilots, other, offset, hour);
          }
        }
      }
      // Independently sampled encounters include quiet scenes and every legal action pair.
      if (day % 16 === 0) {
        const context = (branch >>> 22) & 63;
        const bins = target.mission[context]!;
        const maneuvers = plans[context]!;
        for (const [index, candidate] of maneuvers.entries())
          add(bins[index]!, trialOutcome(context, candidate, draw, (branch >>> 5) % 5, skill).score);
      }
    }
  }
  return target;
}

const mean = (bin: Bin) => bin.total / Math.max(1, bin.count);
// Shrink observations toward the simulator when scarce. Even a flood of identical
// examples cannot have more than half the weight or bypass individual rehearsal.
function estimate(model: Bin, history: Bin) {
  const weight = Math.min(0.5, history.count / (history.count + 32));
  return mean(model) * (1 - weight) + mean(history) * weight;
}
export function fit(model: Book, examples: Book = book()) {
  function policy(domain: Domain) {
    return model[domain].map((bins, flag) => {
      const seen = examples[domain][flag]!;
      const diff = estimate(bins[1]!, seen[1]!) - estimate(bins[0]!, seen[0]!);
      return Math.max(-8, Math.min(8, Math.round(diff / 2)));
    });
  }
  const preferences = {
    social: policy('social'),
    market: policy('market'),
    strategy: policy('strategy'),
    schedule: policy('schedule'),
  };
  const proposals = model.mission.map((bins, context) => {
    const scores = bins.map((bin, index) => estimate(bin, examples.mission[context]![index]!));
    return scores.indexOf(Math.max(...scores));
  });
  return { preferences, proposals };
}

type Advice = ReturnType<typeof fit>;
// Uniformly random choices are the untrained reference, averaged over the same draws.
// This measures the recommendations in isolation, not a change in live win rate.
export function evaluate(advice: Advice, held: Book) {
  function measure(groups: Bin[][], chosen: number[]) {
    let trials = 0,
      uniform = 0,
      trained = 0;
    for (const [index, group] of groups.entries()) {
      trials += group[0]!.count;
      const average = group.reduce((sum, bin) => sum + bin.total, 0) / group.length;
      uniform += average;
      trained += group[chosen[index]!]?.total ?? average;
    }
    return { trials, uniform: +(uniform / trials).toFixed(3), trained: +(trained / trials).toFixed(3) };
  }
  function compare(domain: Domain) {
    const selected = advice.preferences[domain].map((value) => (value === 0 ? -1 : Number(value > 0)));
    return measure(held[domain], selected);
  }
  return {
    social: compare('social'),
    market: compare('market'),
    schedule: compare('schedule'),
    strategy: compare('strategy'),
    mission: measure(held.mission, advice.proposals),
  };
}

export function train(examples?: Book) {
  const advice = fit(simulate(firstCampaign, training), examples);
  const held = simulate(firstValidation, validation);
  return { advice, scores: evaluate(advice, held), training, validation, days };
}

export function source({ preferences, proposals }: Advice) {
  const rows = dimensions.map((key) => '  ' + key + ': [' + preferences[key].join(', ') + '],');
  const table = Array.from(
    { length: 4 },
    (_unused, index) => '  ' + proposals.slice(index * 16, index * 16 + 16).join(', ') + ',',
  );
  return [
    '// Exported by tools/stargrim/academy.ts. Each preference is [ordinary, flagged].',
    'export const preferences = {',
    ...rows,
    '} as const;',
    '// The action pair at each six-bit scene is indexed from zero in reading order.',
    '// prettier-ignore',
    'export const proposals: readonly number[] = [',
    ...table,
    '];',
    '',
  ].join('\n');
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const write = args.at(-1) === '--write';
  if (write) args.pop();
  if (args.length && (args.length !== 2 || args[0] !== '--input'))
    throw Error('Expected [--input examples.jsonl] [--write].');
  const path = args[1];
  if (path !== undefined) {
    const stat = statSync(path);
    if (!stat.isFile() || stat.size > maxBytes) throw Error('Use a file up to 16 MiB.');
  }
  const input = path ? readExamples(readFileSync(path, 'utf8')) : undefined;
  const report = train(input?.result);
  if (write)
    writeFileSync(
      new URL('../../server/accounts/commandAcademyData.ts', import.meta.url),
      (input ? '// Includes anonymous examples.\n' : '') + source(report.advice),
    );
  console.log(JSON.stringify({ ...report, examples: input?.count ?? 0 }, null, 2));
}
