import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  Blade,
  CHAIN_RESTS,
  elementPulse,
  HIT_FRAME,
  pacedStep,
  PULSE,
  STRIKE_FRAMES,
  SWING_SECONDS,
} from './blade.ts';

const TICK = SWING_SECONDS / STRIKE_FRAMES;
const LANDS = HIT_FRAME * TICK;

test('a press swings once, the side cut first, its blow landing as the third frame begins', () => {
  const blade = new Blade();
  assert.equal(blade.update(0, true, false), false);
  assert.equal(blade.striking, 'left');
  assert.equal(blade.update(LANDS - 0.01, false, false), false);
  assert.equal(blade.update(0.02, false, false), true);
  assert.equal(blade.frame, HIT_FRAME);
  blade.update(SWING_SECONDS, false, false);
  assert.equal(blade.striking, null);
  assert.equal(blade.frame, 0);
});

test('held, the blade swings again as each swing ends; a press once the blow has landed swings at once', () => {
  const blade = new Blade();
  blade.update(0, false, true);
  assert.equal(blade.striking, 'left');
  blade.update(SWING_SECONDS, false, true);
  assert.equal(blade.striking, 'down');
  const pressed = new Blade();
  pressed.update(0, true, false);
  pressed.update(LANDS + TICK + 0.01, true, false);
  assert.equal(pressed.progress, 0);
});

test("a swing's frames run fast before the blow and slower after it", () => {
  assert.equal(pacedStep(0, TICK, STRIKE_FRAMES), 0);
  assert.equal(pacedStep(LANDS * 0.9, TICK, STRIKE_FRAMES), 1);
  assert.equal(pacedStep(LANDS, TICK, STRIKE_FRAMES), 2);
  assert.equal(pacedStep(LANDS + LANDS * 0.6, TICK, STRIKE_FRAMES), null);
});

test('put away mid-swing, the blade stops at once', () => {
  const blade = new Blade();
  blade.update(0, true, false);
  blade.cancel();
  assert.equal(blade.striking, null);
  assert.equal(blade.progress, null);
});

test('the swings chain side cut, overhead and thrust, and start over after a second without a swing', () => {
  const blade = new Blade();
  const ways = [0, 1, 2, 3].map(() => {
    blade.update(0, true, false);
    const way = blade.striking;
    blade.update(SWING_SECONDS, false, false);
    return way;
  });
  assert.deepEqual(ways, ['left', 'down', 'up', 'left']);
  blade.update(CHAIN_RESTS - 0.01, false, false);
  blade.update(0, true, false);
  assert.equal(blade.striking, 'down');
  blade.update(SWING_SECONDS, false, false);
  blade.update(CHAIN_RESTS, false, false);
  blade.swing();
  assert.equal(blade.striking, 'left');
});

test('each swing begun is counted, and its time kept until it ends', () => {
  const blade = new Blade();
  assert.deepEqual([blade.swings, blade.elapsed], [0, null]);
  blade.update(0, true, false);
  blade.update(0.1, false, false);
  assert.equal(blade.swings, 1);
  assert.ok(Math.abs((blade.elapsed ?? 0) - 0.1) < 1e-9);
  blade.update(SWING_SECONDS, false, true);
  assert.equal(blade.swings, 2, 'held, the next swing begins as this one ends');
});

test("the element's pulse climbs from none to its height and back once a beat", () => {
  assert.equal(elementPulse(0), 0);
  assert.ok(Math.abs(elementPulse(PULSE.seconds / 2) - PULSE.steps) < 1e-9);
  assert.ok(Math.abs(elementPulse(PULSE.seconds)) < 1e-9);
  assert.ok(elementPulse(PULSE.seconds / 4) > 0 && elementPulse(PULSE.seconds / 4) < PULSE.steps);
});
