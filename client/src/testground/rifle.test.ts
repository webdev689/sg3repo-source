import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLACEHOLDER_ROUNDS } from '../../../generated/messages/ts/combatLayout.ts';
import { armed, readArms } from '../rules/combat.ts';
import { standingAt } from '../rules/walker.ts';
import { Recoil, rifleOf } from './rifle.ts';

const STOWED = readArms(armed(standingAt(0, 0, 0, 0)));

test('the rifle shows its shot frame, its reload frame and the rounds left as its arms read', () => {
  const reloading = { firing: false, frame: 0, reloading: 0.55, spent: 12 };
  assert.deepEqual(rifleOf({ ...STOWED, rifle: reloading }), {
    firing: false,
    frame: 0,
    reloading: 0.55,
    changeFrame: 5,
    rounds: 0,
  });
  const firing = rifleOf({ ...STOWED, rifle: { firing: true, frame: 2, reloading: null, spent: 3 } });
  assert.deepEqual(
    [firing.firing, firing.frame, firing.changeFrame, firing.rounds],
    [true, 2, null, PLACEHOLDER_ROUNDS - 3],
  );
});

test("a shot's kick rises at once and rides back down", () => {
  const recoil = new Recoil();
  recoil.punch(2.5);
  const first = recoil.step(0.01);
  assert.ok(first > 0 && first <= 2.5);
  assert.ok(Math.abs(recoil.step(1)) < 0.05);
});
