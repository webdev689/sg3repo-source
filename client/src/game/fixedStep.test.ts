import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FixedStep } from './fixedStep.ts';

test('a tick is played every sixtieth of a second, at any frame rate', () => {
  for (const rate of [30, 60, 144, 240]) {
    const step = new FixedStep();
    let ticks = 0;
    for (let frame = 0; frame < rate * 10; frame++) ticks += step.advance(1 / rate);
    assert.ok(Math.abs(ticks - 600) <= 1, `${rate} frames a second played ${ticks} ticks in ten seconds`);
  }
});

test('a frame that runs backwards plays nothing, and takes nothing from the next', () => {
  const step = new FixedStep();
  assert.equal(step.advance(-1), 0);
  assert.equal(step.advance(1.5 / 60), 1);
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

test('a frame plays its ticks until one lets the rest go, which no later frame makes up', () => {
  const step = new FixedStep();
  const played = (seconds: number, letsGo: boolean) => {
    let ticks = 0;
    step.play(seconds, () => ((ticks += 1), letsGo));
    return ticks;
  };
  assert.equal(played(0.14, false), 8);
  for (let frame = 0; frame < 5; frame++) assert.equal(played(0.14, true), 1, 'a page behind its mission');
  assert.equal(played(1.5 / 60, false), 1);
});
