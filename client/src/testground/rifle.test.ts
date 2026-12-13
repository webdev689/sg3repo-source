import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRAWN_FRAMES, FEEL, PLACEHOLDER_ROUNDS, Recoil, Rifle } from './rifle.ts';

const FRAME = 1 / FEEL.fps;

test('a click fires one round, shown at once on its shot frame, and the frames settle back to rest', () => {
  const rifle = new Rifle();
  assert.ok(rifle.fire());
  assert.equal(rifle.frame, FEEL.hitFrame);
  assert.equal(rifle.step(0), true);
  assert.equal(rifle.step(0), false);
  for (let frame = 0; frame < DRAWN_FRAMES; frame++) rifle.step(FRAME);
  assert.equal(rifle.firing, false);
  assert.equal(rifle.frame, 0);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS - 1);
});

test('semi-automatic: a second click fires once the last round has shown its frames, never sooner', () => {
  const rifle = new Rifle();
  rifle.fire();
  rifle.step(0);
  assert.equal(rifle.fire(), false);
  rifle.step(FEEL.round * FRAME);
  assert.equal(rifle.fire(), true);
  assert.equal(rifle.step(0), true);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS - 2);
});

test('the last round changes the magazine over the reload, and nothing fires through it', () => {
  const rifle = new Rifle();
  for (let round = 0; round < PLACEHOLDER_ROUNDS; round++) {
    assert.ok(rifle.fire(), `round ${round}`);
    rifle.step(FEEL.round * FRAME + 0.001);
  }
  assert.equal(rifle.fire(), false);
  for (let frame = 0; frame < DRAWN_FRAMES && rifle.reloading === null; frame++) rifle.step(FRAME);
  assert.ok(rifle.reloading !== null);
  assert.equal(rifle.fire(), false);
  assert.equal(rifle.changeFrame, 0);
  rifle.step(FEEL.reload / 2);
  assert.equal(rifle.changeFrame, FEEL.change / 2);
  assert.equal(rifle.rounds, 0, 'the counter shows the empty magazine until the new one is in');
  rifle.step(FEEL.reload);
  assert.equal(rifle.reloading, null);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS);
  assert.ok(rifle.fire());
});

test('the reload key changes a magazine with a round gone, and not a full one', () => {
  const rifle = new Rifle();
  rifle.reload();
  assert.equal(rifle.reloading, null);
  rifle.fire();
  for (let frame = 0; frame <= DRAWN_FRAMES; frame++) rifle.step(FRAME);
  rifle.reload();
  assert.equal(rifle.reloading, 0);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS - 1);
  rifle.step(FEEL.reload);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS);
});

test('the reload key during a shot holds the rounds left and stops the run, changing as the shot settles', () => {
  const rifle = new Rifle();
  rifle.fire();
  rifle.step(FEEL.round * FRAME + 0.001);
  rifle.reload();
  assert.equal(rifle.fire(), false);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS - 1);
  for (let frame = 0; frame < DRAWN_FRAMES && rifle.reloading === null; frame++) rifle.step(FRAME);
  assert.equal(rifle.reloading, 0);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS - 1);
  rifle.step(FEEL.reload);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS);
});

/** The frames `rifle` shows over `count` frames, clicking at each when `clicking`. */
function framesShown(rifle: Rifle, count: number, clicking: boolean): number[] {
  const shown: number[] = [];
  for (let frame = 0; frame < count; frame++) {
    if (clicking) rifle.fire();
    shown.push(rifle.frame);
    rifle.step(FRAME);
  }
  return shown;
}

test('a single click runs the shot, its flicker and the settle; clicks kept coming run the shot and flicker round', () => {
  assert.deepEqual(framesShown(new Rifle(), 1, false), [0]);
  const single = new Rifle();
  single.fire();
  assert.deepEqual([0, ...framesShown(single, 6, false)], [0, 1, 2, 3, 4, 5, 0]);
  assert.deepEqual(framesShown(new Rifle(), 6, true), [1, 2, 1, 2, 1, 2]);
});

test('the shot runs as many frames as the index draws it in', () => {
  const rifle = new Rifle();
  rifle.frames = 4;
  rifle.fire();
  assert.deepEqual(framesShown(rifle, 4, false), [1, 2, 3, 0]);
});

test("a shot's kick rises at once and rides back down", () => {
  const recoil = new Recoil();
  recoil.punch(FEEL.kick);
  const first = recoil.step(0.01);
  assert.ok(first > 0 && first <= FEEL.kick);
  assert.ok(Math.abs(recoil.step(1)) < 0.05);
});
