import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, sub } from '../ordnance/kit.ts';
import { basis, project } from '../render/geometry.ts';
import { barrelSight, SIGHT_SCALE } from './barrelSight.ts';
import { compose, move, tilt, turn } from './pantherRig.ts';

test('the roof and all three periscope tubes stay below the reticle and clear of the console', () => {
  for (const [arms, bore, stroke, radius] of [
    ['roof', 1.4, 0.069, 0.118],
    ['cannon', 1.66, 0.3, 0.086],
    ['auto', 1.44, 0.085, 0.043],
    ['launcher', 0.76, 0.12, 0.094],
  ] as const) {
    for (const [yaw, pitch, roll, lag] of [
      [3.13, -0.53, 0.25, 0.19],
      [-3.12, 0.64, -0.23, -0.31],
      [0, 0, 0, 0],
      [2.1, -0.4, -0.29, 1.2],
    ] as const) {
      const world = compose(turn(yaw + lag), tilt(pitch - lag * 0.54));
      for (const zoom of [0, 0.5, 1]) {
        const fov = arms === 'roof' ? 1.09 - zoom * 0.45 : 1.04 - zoom * 0.5;
        const cam = { x: 43, y: 2.38, z: -97, yaw, pitch, roll, fov };
        const m = basis(cam);
        const ready = barrelSight(cam, arms, world, bore, 0);
        const back = barrelSight(cam, arms, world, bore, stroke);
        assert.deepEqual(ready.joint, back.joint);
        const travel = sub(back.muzzle, ready.muzzle);
        assert.ok(Math.abs(dot(travel, ready.way) + stroke * SIGHT_SCALE) < 1e-8);
        for (const view of [ready, back]) {
          const lip = move(view.gun, [0, radius, 0], view.muzzle);
          for (const [w, h] of [
            [768, 432],
            [768, 576],
            [960, 432],
            [768, 768],
          ] as const) {
            const high = project(cam, m, ...lip, w, h);
            const tip = project(cam, m, ...view.muzzle, w, h);
            assert.ok(high.depth > 0.045 && high.y > h / 2 + 32, arms);
            assert.ok(tip.x > w / 2 && tip.x < w - 44 && tip.y < h - 90 * (1 - zoom) - 8, arms);
          }
        }
      }
    }
  }
});
