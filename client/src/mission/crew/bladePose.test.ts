import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldFrame } from './fieldPose.ts';
import type { Run } from '../run.ts';

test('a blade before the armory and a squadmate guard both respect the motion of the carrier', () => {
  const actor = (vx: number, observer: number, kind = 'ground', gun: string | null = null) => {
    const run = {
      p: { x: 0, z: 0, vx, vz: 0, bob: 0, pitch: 0, yaw: 0, motion: { kind, tick: 1, impact: 0 } },
      walk: observer,
      step: 'search',
      gun,
      action: 'idle',
      act: 0,
      blade: { drawn: true },
    } as unknown as Run;
    return fieldFrame(run, 0, false);
  };
  assert.equal(actor(0, 0).bladeHeld, true);
  assert.equal(actor(0, 1, 'ground', 'Dorset').walking, false);
  assert.equal(actor(1, 0, 'ground', 'Jovian').walking, true);
  for (const kind of ['climb', 'mantle']) {
    for (const gun of [null, 'Crimson', 'Gatling']) {
      const frame = actor(2, 1, kind, gun);
      assert.equal(frame.bladeHeld, false);
      assert.equal(frame.walking, false);
      assert.equal(frame.gun, null);
    }
  }
});
