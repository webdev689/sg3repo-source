import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import { beams } from './layout.ts';
import { room } from './rooms.ts';
import { ventDust } from './ventDust.ts';

test('motes stay in the lifted vent shaft, settle in steady mode and cull outside the bay', () => {
  const at = (z: number, t: number, steady: boolean) => {
    const motes: Parameters<G['glow']>[] = [];
    const g = {
      cam: { x: 0, y: 1.65, z, yaw: 0, pitch: 0 },
      glow(...point: Parameters<G['glow']>) {
        motes.push(point);
      },
    };
    ventDust(room(g as G, 430), beams[0]!, t, steady);
    return motes;
  };
  const still = at(431, 0, false);
  assert.ok(still.length > 0 && still.length <= 16);
  assert.deepEqual(at(431, 13, true), still);
  assert.notDeepEqual(at(431, 13, false), still);
  assert.deepEqual(at(380, 0, false), []);
  const [side, z, x, y] = beams[0]!;
  for (const [u, h, v] of still) {
    const drop = y - 0.21 - h;
    assert.ok(Math.abs(side * u - x + 0.731 * drop) < 0.53);
    assert.ok(Math.abs(v - z - 430 + 0.115 * drop) < 0.6);
  }
});
