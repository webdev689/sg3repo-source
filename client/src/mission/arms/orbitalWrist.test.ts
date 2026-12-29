import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutBox } from './bladeMargin.ts';
import { bladeView, striking } from './bladeReach.ts';
import { advanceOrbitalWrist, bladeStow, mapStow, orbitalPose } from './orbitalWrist.ts';

const hands = { action: 'idle', act: 2, p: {}, dead: false, paused: false } as const;
test('the orbitals wrist reverses a short hold and settles at every frame rate', () => {
  for (const hz of [24, 30, 60, 120]) {
    const dt = 1 / hz;
    let k = 0;
    for (let f = 0; f < Math.ceil(0.4 * hz); f++) {
      const next = advanceOrbitalWrist(k, dt, true, hands, false);
      assert.ok(next >= k && next <= 1);
      k = next;
    }
    assert.deepEqual(orbitalPose(k, false), { stow: 1, lift: 1 });
    const released = advanceOrbitalWrist(k, dt, false, hands, false);
    assert.ok(released < 1 && released > 0);
    assert.ok(advanceOrbitalWrist(released, dt, true, hands, false) > released);
    for (let f = 0; f < Math.ceil(0.3 * hz); f++) k = advanceOrbitalWrist(k, dt, false, hands, false);
    assert.deepEqual(orbitalPose(k, false), { stow: 0, lift: 0 });
  }
});
test('a selected orbital drops the wrist directly into the throw without raising the weapon', () => {
  let k = 1;
  for (let i = 0; i < 10; i++) {
    const prev = k;
    k = advanceOrbitalWrist(k, 1 / 60, false, { ...hands, action: 'throw', act: i / 60 }, false);
    assert.ok(k > 0 && k <= prev);
    assert.equal(orbitalPose(k, true).stow, 1);
  }
  const throwing = { ...hands, action: 'throw', act: 10 / 60 } as const;
  assert.equal(advanceOrbitalWrist(k, 1 / 60, false, throwing, false), 0);
  assert.equal(advanceOrbitalWrist(0, 1 / 60, true, throwing, false), 0);
});
test('the quick wrist respects steady mode, active hand poses and interruptions', () => {
  const step = (v: Parameters<typeof advanceOrbitalWrist>[3], open = true, steady = false) =>
    advanceOrbitalWrist(0.7, 1 / 60, open, v, steady);
  assert.equal(step(hands, true, true), 1);
  assert.equal(step(hands, false, true), 0);
  assert.equal(step({ ...hands, paused: true }), 0);
  assert.equal(step({ ...hands, dead: true }), 0);
  assert.equal(step({ ...hands, action: 'frag' }), 0);
  assert.equal(step({ ...hands, action: 'fire' }, false), 0);
  for (const kind of ['mantle', 'climb'] as const) assert.equal(step({ ...hands, p: { motion: { kind } } }), 0);
  assert.ok(step({ ...hands, p: { motion: { kind: 'ground' } } }) > 0.7);
});
test('the blade has left a screen of any shape by the last picture of it under the map and the list', () => {
  // The wrist is still a frame short of where the weapon is gone.
  const last = [mapStow(0.355), orbitalPose(0.455, false).stow];
  for (const [w, h] of [
    [768, 432],
    [1536, 432],
    [2304, 432],
    [768, 768],
  ] as const)
    for (let key = 0; key <= 92; key++)
      for (const stow of last) {
        const { y, height } = bladeView({ w, h }, key);
        // Even the top of the padded drawing has to be clear of the screen.
        const margin = striking(key) ? cutBox.top : 10;
        const first = y - Math.round((margin * height) / 108);
        assert.ok(stow < 1 && first + stow * bladeStow({ w, h }) >= h, `pose ${key} on ${w} x ${h}`);
      }
});
