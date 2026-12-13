import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Arms, PLACEHOLDER_DRAW_FRAME_SECONDS } from './arms.ts';

/** Arms whose every draw and holster is 5 frames, but those `missing`. */
const armsWith = (missing: readonly string[] = []) => new Arms((move) => (missing.includes(move) ? 0 : 5));
const DRAW = 5 * PLACEHOLDER_DRAW_FRAME_SECONDS;

test('a weapon is drawn from where it is stowed, through its draw, into the hand', () => {
  const arms = armsWith();
  arms.toggled('blade');
  arms.step(0);
  assert.deepEqual(arms.act, { move: 'blade_draw', progress: 0 });
  assert.equal(arms.carryOf('blade'), 'moving');
  assert.equal(arms.carryOf('rifle'), 'stowed');
  assert.equal(arms.ready, 'none');
  arms.step(DRAW / 2);
  assert.ok(Math.abs((arms.act?.progress ?? 0) - 0.5) < 1e-9);
  arms.step(DRAW);
  assert.equal(arms.act, null);
  assert.equal(arms.ready, 'blade');
  assert.equal(arms.carryOf('blade'), 'held');
});

test('asked for another weapon, the one in hand is holstered first, then the other drawn', () => {
  const arms = armsWith();
  arms.toggled('blade');
  arms.step(DRAW * 2);
  arms.toggled('rifle');
  arms.step(0);
  assert.equal(arms.act?.move, 'blade_holster');
  arms.step(DRAW);
  assert.equal(arms.act?.move, 'rifle_draw');
  assert.equal(arms.carryOf('blade'), 'stowed');
  arms.step(DRAW);
  assert.equal(arms.ready, 'rifle');
  assert.equal(arms.shown, 'rifle');
});

test("a weapon's own key puts it away, and the ready key draws the last one again", () => {
  const arms = armsWith();
  arms.toggled('rifle');
  arms.step(DRAW * 3);
  arms.toggled('rifle');
  arms.step(DRAW * 3);
  assert.equal(arms.ready, 'none');
  arms.readied();
  arms.step(DRAW * 3);
  assert.equal(arms.ready, 'rifle');
  arms.readied();
  assert.equal(arms.shown, 'none');
});

test('a draw or a holster the forge has no frames for is done at once', () => {
  const arms = armsWith(['blade_draw', 'blade_holster']);
  arms.wanted = 'blade';
  arms.step(0);
  assert.equal(arms.ready, 'blade');
  arms.wanted = 'rifle';
  arms.step(0);
  assert.equal(arms.act?.move, 'rifle_draw');
});

test('a long frame runs a holster and the next draw through in one step', () => {
  const arms = armsWith();
  arms.wanted = 'blade';
  arms.step(DRAW);
  arms.wanted = 'rifle';
  arms.step(DRAW * 2 + 0.01);
  assert.equal(arms.ready, 'rifle');
});
