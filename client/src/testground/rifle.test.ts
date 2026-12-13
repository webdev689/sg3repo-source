import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEEL, PLACEHOLDER_ROUNDS, Recoil, Rifle } from './rifle.ts';

const FRAME = 1 / FEEL.fps;

test('a click fires one round, shown at once on its shot frame, and the frames settle back to rest', () => {
  const rifle = new Rifle();
  assert.ok(rifle.fire());
  assert.equal(rifle.frame, FEEL.hitFrame);
  assert.equal(rifle.step(0), true);
  assert.equal(rifle.step(0), false);
  for (let frame = 0; frame < FEEL.frames; frame++) rifle.step(FRAME);
  assert.equal(rifle.firing, false);
  assert.equal(rifle.frame, 0);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS - 1);
});

test('semi-automatic: a second click fires once the last round has shown its frames, never sooner', () => {
  const rifle = new Rifle();
  rifle.fire();
  rifle.step(0);
  assert.equal(rifle.fire(), false);
  rifle.step(FEEL.pellet * FRAME);
  assert.equal(rifle.fire(), true);
  assert.equal(rifle.step(0), true);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS - 2);
});

test('the last round changes the magazine over the reload, and nothing fires through it', () => {
  const rifle = new Rifle();
  for (let round = 0; round < PLACEHOLDER_ROUNDS; round++) {
    assert.ok(rifle.fire(), `round ${round}`);
    rifle.step(FEEL.pellet * FRAME + 0.001);
  }
  assert.equal(rifle.fire(), false);
  for (let frame = 0; frame < FEEL.frames && rifle.reloading === null; frame++) rifle.step(FRAME);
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
  for (let frame = 0; frame <= FEEL.frames; frame++) rifle.step(FRAME);
  rifle.reload();
  assert.equal(rifle.reloading, 0);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS - 1);
  rifle.step(FEEL.reload);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS);
});

test('the reload key during a shot holds the rounds left and stops the run, changing as the shot settles', () => {
  const rifle = new Rifle();
  rifle.fire();
  rifle.step(FEEL.pellet * FRAME + 0.001);
  rifle.reload();
  assert.equal(rifle.fire(), false);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS - 1);
  for (let frame = 0; frame < FEEL.frames && rifle.reloading === null; frame++) rifle.step(FRAME);
  assert.equal(rifle.reloading, 0);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS - 1);
  rifle.step(FEEL.reload);
  assert.equal(rifle.rounds, PLACEHOLDER_ROUNDS);
});

test("a shot's kick rises at once and rides back down", () => {
  const recoil = new Recoil();
  recoil.punch(FEEL.kick);
  const first = recoil.step(0.01);
  assert.ok(first > 0 && first <= FEEL.kick);
  assert.ok(Math.abs(recoil.step(1)) < 0.05);
});
