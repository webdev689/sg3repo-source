import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { comparison } from './compare.ts';
test('locked camera comparison ignores mismatched work, warms each tier twice and orders the results', () => {
  const run = comparison();
  let result;
  const order: number[] = [];
  assert.equal(run.record(0, 1), undefined);
  for (let i = 0; i < 180; i++) {
    const tier = run.tier();
    if (i % 30 === 0) order.push(tier);
    result = run.record(tier, i % 30 < 5 ? 300 : 10 * (1 + tier) + (i % 30) - 5);
  }
  assert.deepEqual(order, [2, 1, 0, 0, 1, 2]);
  assert.deepEqual(result, [
    { median: 22, p95: 33 },
    { median: 32, p95: 43 },
    { median: 42, p95: 53 },
  ]);
});
