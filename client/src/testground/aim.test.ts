import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AIM, Aim, AIM_FRAMES, aimEased, aimMoves, SIGHT_ZOOM, STEADY_AIMED } from './aim.ts';
import { FEEL } from './rifle.ts';

const HELD = { held: true, rifle: true, reloading: false, running: false } as const;
const RAISE = AIM_FRAMES.raise / FEEL.fps;

test('third person eases into its aim over the shoulder and back out', () => {
  assert.equal(aimEased(0, true, 1 / AIM.ease), 1);
  assert.ok(Math.abs(aimEased(0, true, 0.05) - 0.6) < 1e-9);
  assert.equal(aimEased(1, false, 1), 0);
});

test('held, the rifle rises through its four raise frames to the sights, and lowers through them let go', () => {
  const aim = new Aim();
  aim.step(RAISE / 8, HELD);
  assert.equal(aim.raiseFrame, 0);
  aim.step(RAISE / 2, HELD);
  assert.equal(aim.raiseFrame, 2);
  aim.step(RAISE, HELD);
  assert.ok(aim.atSights);
  assert.equal(aim.raiseFrame, null);
  assert.equal(aim.firstZoom('optic'), SIGHT_ZOOM.optic);
  assert.equal(aim.steadiness, STEADY_AIMED);
  aim.step(RAISE / 8, { ...HELD, held: false });
  assert.equal(aim.raiseFrame, AIM_FRAMES.raise - 1);
  aim.step(RAISE, { ...HELD, held: false });
  assert.equal(aim.raised, 0);
  assert.equal(aim.firstZoom('iron'), 1);
});

test('a reload or a run leaves the sights at once, and the rifle comes back up after a reload while held', () => {
  const aim = new Aim();
  aim.step(RAISE, HELD);
  aim.step(0.01, { ...HELD, reloading: true });
  assert.equal(aim.raised, 0);
  assert.ok(aim.holding, 'third person holds its aim through the reload');
  aim.step(RAISE, HELD);
  assert.ok(aim.atSights);
  aim.step(0.01, { ...HELD, running: true });
  assert.equal(aim.raised, 0);
  assert.ok(!aim.holding);
});

test('each sight has its raise, its hold and its shot', () => {
  assert.deepEqual(aimMoves('reddot'), {
    raise: 'rifle_aim_in_reddot',
    hold: 'rifle_aim_reddot',
    shot: 'rifle_aim_shot_reddot',
  });
});
