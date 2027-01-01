import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { HOLD, together } from './missionForTests.ts';

test('a Union mission uses only serving launch seats and sends the same private witness list to each settlement', async () => {
  const { pass, over, paid } = await together();
  pass(2);
  over.how = true;
  over.done = true;
  pass(3);
  await settled();
  assert.equal(paid.length, 2);
  for (const payment of paid) {
    assert.ok('front' in payment && payment.front === HOLD.at);
    assert.ok('witnesses' in payment && Array.isArray(payment.witnesses));
    assert.deepEqual(
      payment.witnesses.map((w: { account: string }) => w.account),
      ['ada', 'ben'],
    );
    assert.equal('witnesses' in payment.sortie, false);
  }
  assert.equal(paid[0]!.sortie.id, paid[1]!.sortie.id);
});

test('a commander who returned to their vessel just before extraction cannot earn Union credit', async () => {
  const { pass, over, paid, ben } = await together();
  pass(3);
  ben.says({ down: null, at: 'vessel' });
  pass(0.2);
  over.how = true;
  over.done = true;
  pass(2);
  await settled();
  assert.equal(paid.length, 2);
  const [ada, departed] = paid;
  assert.ok(ada && 'witnesses' in ada && Array.isArray(ada.witnesses));
  assert.deepEqual(
    ada.witnesses.map((w: { account: string }) => w.account),
    ['ada'],
  );
  assert.ok(departed && !('witnesses' in departed) && !('front' in departed));
});
