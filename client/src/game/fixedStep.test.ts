import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FixedStep, TICKS_MOST } from './fixedStep.ts';

test('a tick is played every sixtieth of a second, at any frame rate', () => {
  for (const rate of [30, 60, 144, 240]) {
    const step = new FixedStep();
    let ticks = 0;
    for (let frame = 0; frame < rate * 10; frame++) ticks += step.advance(1 / rate);
    assert.ok(Math.abs(ticks - 600) <= 1, `${rate} frames a second played ${ticks} ticks in ten seconds`);
  }
});

test('a long frame plays a few ticks and lets the rest of its time go; the share left over is a tick at most', () => {
  const step = new FixedStep();
  assert.equal(step.advance(5), TICKS_MOST);
  assert.equal(step.share, 0);
  assert.equal(step.advance(1 / 120), 0);
  assert.ok(Math.abs(step.share - 0.5) < 1e-9);
  assert.equal(step.advance(-1), 0, 'a frame that runs backwards plays nothing');
});

test('a tick held back is one tick fewer played, at any frame rate', () => {
  for (const rate of [30, 60, 144, 240]) {
    const played = (held: boolean) => {
      const step = new FixedStep();
      if (held) step.holdBack();
      // Half a tick first, so no count ends on a tick's edge.
      let ticks = step.advance(1 / 120);
      for (let frame = 0; frame < rate * 10; frame++) ticks += step.advance(1 / rate);
      return ticks;
    };
    assert.equal(played(true), played(false) - 1, `${rate} frames a second`);
  }
  const step = new FixedStep();
  step.holdBack();
  assert.equal(step.advance(1 / 120), 0, 'a frame that has not made up the tick plays none');
});
