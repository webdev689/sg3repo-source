import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLine } from '../../shared/chat.ts';
import { encodePlan, matchesPlan } from '../../shared/commandPlan.ts';
import { causeBook, compareTrial, evidence, fieldResult, validCauseBook } from './commandCause.ts';
import { refineOrders, studyMove } from './commandCauseFlight.ts';
import { trialReply } from './commandCauseTalk.ts';
import { discoveries, manifest, observe } from './commandDiscovery.ts';
import { pilot, startWatch } from './commandPopulation.ts';
import { orders } from './commandOrders.ts';
import { learnReturn, prepareDiscovery } from './commandRehearsal.ts';
import { HOUR } from './limits.ts';

const h = 504000,
  scene = 19,
  a = encodePlan(63, scene, 2, 1),
  b = encodePlan(63, scene, 2, 3);
const result = (plan: number) => ({ alive: true, goal: plan === b, score: plan === a ? -30 : 40 });
test('all 500 require repeatable evidence and use it after hydration without changing a drill, career or player', () => {
  for (const [id, row] of startWatch().entries()) {
    for (let j = 0; j < 3; j++) observe(id, row, scene, a, 51, h - 4 + j, 'practice');
    assert.deepEqual(manifest(id, row, h), [a]);
    pilot(id, row, h * HOUR); // Hydrate the existing career ledger before comparing saved records.
    const old = JSON.stringify(row);
    const book = causeBook(id);
    for (let j = 0; j < 3; j++) {
      assert.equal(evidence(book, h + j, scene, a, b).decision, a);
      assert.equal(compareTrial(book, h + j, scene, a, b, result), true);
    }
    row.causes = JSON.parse(JSON.stringify(book)) as typeof book;
    assert.ok(validCauseBook(row.causes, id));
    assert.equal(validCauseBook(book, (id + 1) % 500), false);
    assert.equal(manifest(id, row, h + 3)[0], b);
    const actual = orders(pilot(id, row, (h + 3) * HOUR))!;
    assert.doesNotMatch(JSON.stringify(actual), /causes|history|trial|book|owner|pairs/);
    const { plan: selected, ...base } = actual;
    assert.equal(selected, b);
    const drill = { when: 'separated', act: 'regroup', by: 'any', then: 'none' } as const;
    const direct = { ...base, drill };
    prepareDiscovery(id, row, h + 3, direct);
    assert.deepEqual(direct, { ...base, drill });
    const answer = trialReply(id, row, h + 3, 'what did you test?');
    assert.ok(cleanLine(answer.text));
    assert.match(answer.text, /same 3 draws/);
    assert.match(trialReply(id, row, h + 3, 'why?', answer.thread).text, /70\.0/);
    assert.match(trialReply(id, row, h + 3, 'what about survival?', answer.thread).text, /same number alive/);
    assert.match(trialReply(id, row, h + 3, 'would you use it?', answer.thread).text, /second/);
    assert.match(trialReply(id, row, h + 510, 'why?', answer.thread).text, /no longer/);
    const { causes: saved, ...after } = row;
    assert.deepEqual(saved, book);
    assert.equal(JSON.stringify(after), old);
  }
});
test('the rejected option is run on the same draw once, even after a reverse-order retry', () => {
  const book = causeBook(40);
  let calls = 0;
  const run = (plan: number) => {
    calls++;
    return result(plan);
  };
  assert.equal(compareTrial(book, h, scene, b, a, run), true);
  assert.equal(compareTrial(book, h, scene, a, b, run), false);
  assert.equal(compareTrial(book, h - 1, scene, a, b, run), false);
  assert.equal(compareTrial(book, h + 1, scene, a, encodePlan(1, 1, 2, 1), run), false);
  assert.equal(compareTrial(book, h + 1, scene + 1, a, b, run), false);
  assert.equal(calls, 2);
  const left = evidence(book, h, scene, a, b),
    right = evidence(book, h, scene, b, a);
  assert.equal(left.delta, -right.delta);
  assert.equal(left.objectives, -right.objectives);
  assert.equal(left.helped, right.harmed);
  assert.equal(left.n, 1);
  assert.equal(evidence(book, h - 1, scene, a, b).n, 0);
  assert.equal(evidence(book, h + 505, scene, a, b).n, 0);
  assert.equal(evidence(book, h + 1, scene + 1, a, b).n, 0);
});
test('cyclic replacement, long gaps, survival and conflicting outcomes cannot silently reverse safety gates', () => {
  const book = causeBook(33);
  for (let i = 0; i < 18; i++) compareTrial(book, h + i, scene, a, b, result);
  assert.equal(evidence(book, h + 17, scene, a, b).n, 12);
  assert.equal(evidence(book, h + 520, scene, a, b).n, 2);
  compareTrial(book, h + 521, scene, a, b, result);
  assert.equal(evidence(book, h + 521, scene, a, b).n, 2);
  for (let i = 0; i < 5; i++)
    compareTrial(book, h + 522 + i, scene, a, b, (plan) => ({
      score: plan === b ? -100 : 100,
      alive: plan === a,
      goal: plan === a,
    }));
  const after = evidence(book, h + 526, scene, a, b);
  assert.equal(after.decision, a);
  assert.equal(after.safer, -5);
  assert.equal(after.alternativeGoals, 1); // One surviving practice record from hour 521.
  for (let i = 0; i < 16; i++)
    compareTrial(book, h + 527 + i, scene, a, b, (plan) => ({
      score: plan === b ? (i % 2 === 0 ? 100 : -75) : 0,
      alive: true,
      goal: true,
    }));
  const noisy = evidence(book, h + 550, scene, a, b);
  assert.ok(noisy.delta > 0 && noisy.low < 0 && noisy.high > 0);
  assert.equal(noisy.decision, a);
  assert.equal(evidence(book, h + 1100, scene, a, b).n, 0);
});
test('only verified failures activate the experimental veto, independently of the launch policy', () => {
  const row = startWatch()[0]!,
    book = causeBook(0);
  row.causes = book;
  for (let i = 0; i < 4; i++) compareTrial(book, h + i, scene, a, b, result);
  const bits = scene | (2 << 6) | (3 << 9) | 32768;
  learnReturn(0, row, h + 4, [{ plan: b, sample: bits }]);
  assert.equal(book.warnings.length, 0);
  assert.equal(evidence(book, h + 4, scene, a, b).decision, b);
  learnReturn(0, row, h + 4, [{ plan: b, sample: bits | 4096 }]);
  assert.equal(book.warnings.length, 1);
  assert.equal(evidence(book, h + 75, scene, a, b).decision, a);
  assert.equal(evidence(book, h + 76, scene, a, b).decision, b);
  fieldResult(book, h + 1, scene, b, -90, false);
  assert.equal(book.warnings.length, 1);
  assert.equal(evidence(book, h + 5, scene, a, b).n, 4);
});
test('a gate may narrow but cannot lose its fallback or evict a full loadout', () => {
  const row = startWatch()[5]!,
    book = causeBook(5);
  row.causes = book;
  for (let i = 0; i < 3; i++) compareTrial(book, h + i, scene, a, b, result);
  const broad = encodePlan(1, 1, 2, 1);
  assert.deepEqual(refineOrders(5, row, h + 3, [broad], []), [b, broad]);
  const other = [broad, encodePlan(63, 0, 1, 1), encodePlan(63, 16, 2, 2)];
  assert.deepEqual(refineOrders(5, row, h + 3, other, []), other);
  assert.deepEqual(refineOrders(4, row, h + 3, [a], []), [a]);
  assert.deepEqual(refineOrders(5, row, h + 3, [], []), []);
  assert.deepEqual(refineOrders(5, row, h + 3, [encodePlan(63, 18, 2, 1)], []), [encodePlan(63, 18, 2, 1)]);
});
test('bad clocks, malformed outcomes, poisoned history and unsupported plans fail closed', () => {
  const book = causeBook(2);
  const runs = [
    { score: NaN, goal: false, alive: false },
    { score: 101, alive: true, goal: false },
    { score: 30, alive: false, goal: true },
  ];
  for (const attempt of runs)
    assert.equal(
      compareTrial(book, h, scene, a, b, () => attempt),
      false,
    );
  for (const time of [-1, NaN, Infinity, 0.5]) assert.equal(compareTrial(book, time, scene, a, b, result), false);
  assert.equal(book.pairs.length, 0);
  for (const value of ['$$$!', 'ff', '0000'.repeat(13), '____', '00000000', '0g00']) {
    const raw = { id: 2, pairs: [[scene, 9, 18, h, value]], warnings: [] };
    assert.ok(!validCauseBook(raw, 2), value);
  }
  assert.throws(() => causeBook(1500));
  assert.throws(() => causeBook(-1));
});
test('single phase experiments stay legal for every scene and action and bound saved knowledge', () => {
  const row = startWatch()[7]!;
  let time = h;
  for (let j = 0; j < 64; j++) {
    for (let k = 0; k < 25; k++) {
      const base = encodePlan(63, j, (k % 5) + 1, Math.floor(k / 5) + 1);
      assert.ok(
        studyMove(7, row, time++, j, base, [], time, (plan) => {
          assert.ok(matchesPlan(plan, j));
          assert.ok(((plan >>> 12) & 7) === ((base >>> 12) & 7) || plan >>> 15 === base >>> 15);
          return result(plan);
        }),
      );
    }
    assert.ok(validCauseBook(row.causes, 7));
    assert.ok(row.causes.pairs.length <= 8);
    assert.ok(JSON.stringify(row.causes).length < 750);
  }
});

test('a lower margin exactly on the two-point boundary cannot promote a move', () => {
  const x = 109823,
    y = 138495,
    record = causeBook(194);
  const days = [152, 156, 158, 160, 165, 168];
  for (const [i, score] of [-61, -100, -57, -100, -46, -100].entries()) {
    assert.ok(
      compareTrial(record, h + days[i]! * 24 + 6, 51, x, y, (plan) => ({
        score: plan === x ? -100 : score,
        alive: plan === y && score !== -100,
        goal: false,
      })),
    );
  }
  const time = h + 171 * 24;
  const pair = evidence(record, time, 51, x, y);
  assert.equal(pair.n, 6);
  assert.equal(pair.low, 2);
  assert.equal(pair.decision, x);
  assert.equal(evidence(record, time, 51, y, x).high, -2);
});

test('a bad return prioritizes a matched retest without presuming that an unobserved choice was safe', () => {
  const row = startWatch()[14]!,
    book = causeBook(14);
  row.causes = book;
  const third = encodePlan(63, scene, 2, 2);
  for (let i = 0; i < 4; i++) compareTrial(book, h + i, scene, a, b, result);
  compareTrial(book, h + 4, scene, a, third, result);
  fieldResult(book, h + 5, scene, b, -100, true);
  assert.equal(evidence(book, h + 5, scene, a, b).decision, a); // experimental arm E
  assert.deepEqual(refineOrders(14, row, h + 5, [a], []), [b]);
  const seen: number[] = [];
  studyMove(14, row, h + 6, scene, a, [], 146, (plan) => {
    seen.push(plan);
    return result(plan);
  });
  assert.deepEqual(seen, [a, b]);
  const actual = scene | (2 << 6) | (3 << 9) | 32768 | 4096;
  learnReturn(14, row, h + 7, [{ plan: b, sample: actual }]);
  const current = discoveries(14, row, h + 7);
  assert.ok(current.some((discovery) => discovery.plan === b && discovery.reason === 'serious'));
  assert.deepEqual(refineOrders(14, row, h + 7, [a], current), [a]);
});
