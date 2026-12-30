import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Settlement } from './settlement.ts';

test('a late payment after leaving the room reloads once, only on a safe frame', async () => {
  const checks: unknown[] = [];
  let reloads = 0;
  const pending = new Settlement(
    () => 'same',
    (slot, receipt) => {
      checks.push([slot, receipt]);
      return Promise.resolve(checks.length > 1);
    },
    () => void reloads++,
  );
  pending.watch(2, 'flight');
  pending.watch(2, 'flight');
  pending.frame(0, true);
  await Promise.resolve();
  pending.frame(999, true);
  assert.equal(checks.length, 1);
  pending.frame(1000, true);
  pending.frame(5000, true);
  await Promise.resolve();
  pending.frame(6000, false);
  assert.equal(reloads, 0);
  pending.frame(7000, true);
  pending.frame(8000, true);
  assert.deepEqual(checks, [
    [2, 'flight'],
    [2, 'flight'],
  ]);
  assert.equal(reloads, 1);
});

test('an offline return retries on network recovery and ignores a stale account or commander', async () => {
  let owner = 'account/slot/alias/seed';
  let checks = 0;
  const pending = new Settlement(
    () => owner,
    () => (++checks === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(true)),
    () => assert.fail('changed owner'),
  );
  pending.watch(0, 'first');
  pending.frame(0, true);
  await Promise.resolve();
  pending.frame(1, true);
  assert.equal(checks, 1);
  pending.networkBack();
  pending.frame(2, true);
  owner = 'replacement';
  await Promise.resolve();
  pending.frame(3, true);
  pending.frame(30_000, true);
  assert.equal(checks, 2);
});

test('two rooms may both number a flight one, but only its own receipt settles each', async () => {
  let reloads = 0;
  let second = false;
  const pending = new Settlement(
    () => 'pilot',
    (_slot, id) => Promise.resolve(id === 'one' || second),
    () => void reloads++,
  );
  pending.watch(0, 'one');
  pending.watch(0, 'other');
  pending.frame(0, true);
  await Promise.resolve();
  pending.frame(10, true);
  assert.equal(reloads, 1);
  second = true;
  pending.frame(1000, true);
  await Promise.resolve();
  pending.frame(1100, true);
  assert.equal(reloads, 2);
});

test('a mission joined again and paid by its room does not reload the deck a second time', async () => {
  let checks = 0;
  const pending = new Settlement(
    () => 'pilot',
    () => (checks++, Promise.resolve(true)),
    () => assert.fail('its room has reloaded the deck already'),
  );
  pending.watch(0, 'flight');
  pending.frame(0, false);
  await Promise.resolve();
  pending.forget('flight');
  pending.frame(1000, true);
  assert.equal(checks, 1);
});
