import assert from 'node:assert/strict';
import { test } from 'node:test';
import { armed, readArms } from '../rules/combat.ts';
import { standingAt } from '../rules/walker.ts';
import { AIM, AIM_FRAMES, aimEased, aimMoves, aimOf, SIGHT_ZOOM, STEADY_AIMED } from './aim.ts';

const STOWED = readArms(armed(standingAt(0, 0, 0, 0)));
/** The aim held with the rifle `raised` of the way to its sights. */
const raised = (share: number) => aimOf({ ...STOWED, aim: { ...STOWED.aim, holding: true, raised: share } }, 0.5);

test('third person eases into its aim over the shoulder and back out', () => {
  assert.equal(aimEased(0, true, 1 / AIM.ease), 1);
  assert.ok(Math.abs(aimEased(0, true, 0.05) - 0.6) < 1e-9);
  assert.equal(aimEased(1, false, 1), 0);
});

test('the rifle shows its four raise frames as it rises to the sights, the view zooming and steadying with it', () => {
  assert.deepEqual([raised(0).raiseFrame, raised(1 / 8).raiseFrame, raised(0.5).raiseFrame], [null, 0, 2]);
  assert.equal(raised(0.95).raiseFrame, AIM_FRAMES.raise - 1);
  const sighted = raised(1);
  assert.deepEqual(
    [sighted.atSights, sighted.raiseFrame, sighted.firstZoom('optic'), sighted.steadiness, sighted.third],
    [true, null, SIGHT_ZOOM.optic, STEADY_AIMED, 0.5],
  );
  assert.deepEqual([raised(0).firstZoom('iron'), raised(0).steadiness, raised(0).atSights], [1, 1, false]);
});

test('each sight has its raise, its hold and its shot', () => {
  assert.deepEqual(aimMoves('reddot'), {
    raise: 'rifle_aim_in_reddot',
    hold: 'rifle_aim_reddot',
    shot: 'rifle_aim_shot_reddot',
  });
});
