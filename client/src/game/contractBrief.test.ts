import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planExpedition } from '../mission/operations/expeditionPlan.ts';
import { contractAction, contractNames, contractOf } from '../mission/operations/shiftContract.ts';
import { contractBrief } from './contractBrief.ts';

test('the chart never invents a second pin at the recorder or guesses a future sample site', () => {
  const start = [0, 1, 5, 9, 12, 16, 20, 23, 27];
  for (let seed = 108; seed <= 126; seed++) {
    const plan = planExpedition(seed, 2);
    const kind = contractOf(seed);
    const forecast = contractBrief(
      plan,
      (point) => plan.rooms.find((room) => room.x === point.x && room.z === point.z)!.name,
    );
    if (!kind) {
      assert.equal(forecast, undefined);
      continue;
    }
    assert.ok(forecast);
    assert.equal(forecast.contract.title, contractNames[kind]);
    const first = forecast.jobs[0]!;
    assert.equal(first.task, 'contract');
    assert.equal(first.action, contractAction(start[kind]!));
    assert.equal(new Set(forecast.jobs.map((job) => job.x + '/' + job.z)).size, forecast.jobs.length);
    assert.equal(forecast.jobs.filter((job) => job.x === plan.box.x && job.z === plan.box.z).length, 1);
    if (kind === 8) assert.equal(forecast.jobs.length, 2);
  }
});
