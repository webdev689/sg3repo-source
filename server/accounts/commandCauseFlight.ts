import { conditionMask, encodePlan, matchesPlan, steps } from '../../shared/commandPlan.ts';
import { causeBook, compareTrial, evidence, validCauseBook, type CauseBook, type Trial } from './commandCause.ts';
import type { Discovery } from './commandDiscovery.ts';
import type { RecordOfService } from './commandPopulation.ts';

export function owned(id: number, row: RecordOfService): CauseBook {
  if (!validCauseBook(row.causes, id)) row.causes = causeBook(id);
  return row.causes;
}
function exact(scene: number, code: number) {
  return encodePlan(63, scene, code & 7, code >>> 3);
}
function oneChange(a: number, b: number) {
  const [x, y] = steps(a),
    [nextOpening, nextFollow] = steps(b);
  return (x === nextOpening) !== (y === nextFollow);
}

// Use a repeated contrast for this situation. A teacher or eyewitness may
// suggest the alternative, but their opinion never enters the effect estimate.
export function studyMove(
  id: number,
  row: RecordOfService,
  hour: number,
  scene: number,
  opening: number,
  candidates: Discovery[],
  seed: number,
  run: (plan: number) => Trial,
) {
  const store = owned(id, row);
  const options = candidates.filter(
    (x) => matchesPlan(x.plan, scene) && x.reason !== 'serious' && x.reason !== 'expired',
  );
  const a = options.find((x) => x.active)?.plan ?? opening;
  const code = a >>> 12;
  const recent = store.pairs.find(
    ([situation, x, y, time]) =>
      situation === scene && hour >= time && hour - time <= 504 && (code === x || code === y),
  );
  let b = recent ? exact(scene, recent[1] === code ? recent[2] : recent[1]) : undefined;
  // Reconsider a challenger after a full window. Vary one phase at a time.
  if (!b || (recent && recent[4].length === 48 && seed % 3 === 0)) {
    const eligible = options.filter((choice) => oneChange(choice.plan, a));
    b = eligible.find((choice) => choice.teacher !== undefined || choice.observed)?.plan ?? eligible[0]?.plan;
    if (!b) {
      const pair = steps(a);
      const i = seed % 2;
      pair[i] = ((pair[i]! + ((seed >>> 1) % 4)) % 5) + 1;
      b = encodePlan(63, scene, ...pair);
    }
  }
  // A mishap may come from the mission itself. Prioritize a fresh comparison
  // of that move with the current order, never infer that the other move was safer.
  const retest = store.warnings.find(
    ([situation, move, time]) =>
      situation === scene && time <= hour && hour - time < 72 && oneChange(a, exact(situation, move)),
  );
  return compareTrial(store, hour, scene, a, retest ? exact(scene, retest[1]) : b, run);
}

// Keep experimental field vetoes separate. The ordinary field-failure guard
// still applies to the actual discovery, including a bad return from the room.
export function rangeEvidence(book: CauseBook, hour: number, scene: number, a: number, b: number) {
  return evidence(book.warnings.length ? { ...book, warnings: [] } : book, hour, scene, a, b);
}

// Preserve the R8 manifest and the room's first-match order. Never change the
// meaning of a broad condition based on evidence from just one concrete scene.
export function refineOrders(id: number, row: RecordOfService, hour: number, initial: number[], ideas: Discovery[]) {
  const book = row.causes;
  if (!initial.length || !validCauseBook(book, id)) return initial;
  const decisions = initial.slice();
  const changed = new Set<number>();
  for (const [scene, x, y] of book.pairs) {
    if (changed.has(scene)) continue;
    const slot = decisions.findIndex((plan) => matchesPlan(plan, scene));
    if (slot < 0) continue;
    const a = decisions[slot]!;
    const code = a >>> 12;
    if (code !== x && code !== y) continue;
    const b = exact(scene, code === x ? y : x);
    const result = rangeEvidence(book, hour, scene, a, b);
    if (result.decision !== b || result.objectives < 0 || result.alternativeGoals < 2) continue;
    // A new sequence can earn its own place in controlled trials, but may
    // not override a recent failed field decision or two successive failures.
    if (
      ideas.some(
        (discovery) =>
          discovery.plan >>> 12 === b >>> 12 &&
          matchesPlan(discovery.plan, scene) &&
          (discovery.reason === 'serious' || discovery.reason === 'consecutive'),
      )
    )
      continue;
    if (conditionMask(a) === 63) decisions[slot] = b;
    else if (decisions.length < 3) decisions.splice(slot, 0, b);
    changed.add(scene);
  }
  return decisions;
}
