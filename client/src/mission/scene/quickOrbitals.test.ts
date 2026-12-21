import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Run } from '../run.ts';
import { edges, REF_SCREEN } from './screen.ts';
import { orbitalHit, orbitalSlots, orbitalStatus } from './quickOrbitals.ts';

function surface() {
  return {
    step: 'pad' as Run['step'],
    profile: { boostPack: false, practice: false, drill: false },
    support: {
      selected: 0,
      available: [false, true, true, true],
      strikes: 2,
      cooldown: [0, 0, 0, 0],
      flight: null,
      crate: null,
      target: null,
      impact: null,
    } as NonNullable<Run['support']>,
  };
}

test('quick calls keep the same slots through cooldown, deployment, empty charges and flight', () => {
  const run = surface();
  assert.deepEqual(orbitalSlots(run), [2, 3, 4]);
  assert.equal(orbitalStatus(run, 3), 'X2');
  run.support.available.fill(false);
  run.support.cooldown[1] = 5.01;
  run.support.strikes = 0;
  assert.equal(orbitalStatus(run, 2), '6S');
  assert.equal(orbitalStatus(run, 3), 'EMPTY');
  run.support.crate = { x: 1, z: -97 };
  assert.equal(orbitalStatus(run, 2), 'DEPLOYED');
  run.support.flight = { x: 1, z: -97, age: 0.2, slot: 4 };
  assert.equal(orbitalStatus(run, 4), 'INBOUND');
  assert.deepEqual(orbitalSlots(run), [2, 3, 4]);
  run.profile.boostPack = true;
  run.support.flight = null;
  assert.deepEqual(orbitalSlots(run), [2, 3]);
  run.step = 'throw';
  assert.deepEqual(orbitalSlots(run), [1]);
  run.step = 'breach';
  assert.deepEqual(orbitalSlots(run), []);
  run.profile.boostPack = false;
  run.support.available[3] = true;
  assert.deepEqual(orbitalSlots(run), [4]);
  run.step = 'orbit';
  assert.deepEqual(orbitalSlots(run), []);
});

test('the tab and rows have separate hit areas and respect notches, pause and the pickup feed', () => {
  const run = surface();
  for (const e of [edges(REF_SCREEN), edges({ width: 977, height: 432, safe: [9, 33, 2, 0] })]) {
    for (const touch of [true, false]) {
      const at = (x: number, y: number, open = true) => orbitalHit(run, e, x + e.r, y + e.t, touch, open);
      assert.equal(at(675, 23, false), 'tab');
      assert.equal(at(675, 52, false), null);
      for (let i = 0; i < 3; i++) assert.equal(at(675, 49 + i * (touch ? 32 : 23)), i + 2);
      if (touch) assert.equal(at(733, 79), null);
      else assert.equal(at(675, 114), null);
    }
  }
});
