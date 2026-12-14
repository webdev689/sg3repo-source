import assert from 'node:assert/strict';
import { test } from 'node:test';
import { armed, readArms } from '../rules/combat.ts';
import { standingAt } from '../rules/walker.ts';
import { bladeOf, elementPulse, HIT_FRAME, pacedStep, PULSE, STRIKE_FRAMES, SWING_SECONDS } from './blade.ts';

const TICK = SWING_SECONDS / STRIKE_FRAMES;
const LANDS = HIT_FRAME * TICK;
const STOWED = readArms(armed(standingAt(0, 0, 0, 0)));

test("combat's swing is the testground's: three quarters of a second over five frames, landing as the third begins", () => {
  assert.deepEqual([SWING_SECONDS, STRIKE_FRAMES, HIT_FRAME], [0.75, 5, 2]);
});

test('a swing shows its way, its time and its strike frame, and the blade at rest none of them', () => {
  const swinging = bladeOf({ ...STOWED, swing: { way: 'down', elapsed: LANDS }, swings: 3 });
  assert.deepEqual(swinging, {
    striking: 'down',
    elapsed: LANDS,
    progress: LANDS / SWING_SECONDS,
    lands: 0.4,
    frame: 2,
    swings: 3,
  });
  assert.deepEqual(bladeOf(STOWED), { striking: null, elapsed: null, progress: null, lands: 0.4, frame: 0, swings: 0 });
});

test("a swing's frames run fast before the blow and slower after it", () => {
  assert.equal(pacedStep(0, TICK, STRIKE_FRAMES), 0);
  assert.equal(pacedStep(LANDS * 0.9, TICK, STRIKE_FRAMES), 1);
  assert.equal(pacedStep(LANDS, TICK, STRIKE_FRAMES), 2);
  assert.equal(pacedStep(LANDS + LANDS * 0.6, TICK, STRIKE_FRAMES), null);
});

test("the element's pulse climbs from none to its height and back once a beat", () => {
  assert.equal(elementPulse(0), 0);
  assert.ok(Math.abs(elementPulse(PULSE.seconds / 2) - PULSE.steps) < 1e-9);
  assert.ok(Math.abs(elementPulse(PULSE.seconds)) < 1e-9);
  assert.ok(elementPulse(PULSE.seconds / 4) > 0 && elementPulse(PULSE.seconds / 4) < PULSE.steps);
});
