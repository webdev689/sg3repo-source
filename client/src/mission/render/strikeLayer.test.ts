// The burns and warnings of a strike as the renderer draws them: which are sent to the shader, and which texels.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderer } from './renderer.ts';
import { CAM, recordingDevice, screen } from './rendererForTests.ts';
import { showScorches, STRIKE_AT, touched, TOUCHED } from './strikeGround.ts';

test('artillery uses the live field haze, sight and viewport, retaining marks across a turn', async () => {
  const { device } = recordingDevice();
  const target = { ...screen, width: 768, height: 432 } as GPUTexture;
  const g = await renderer(device, () => target, undefined, true);
  const { uniform } = g.strikes!;
  const air = { haze: 0, zenith: 0, water: 0, visibility: 950, front: 0, moons: [] };
  const camera = { ...CAM, x: 0, y: 2, z: 0, atmosphere: air };
  const marks = [
    { at: [0, 0, -820] as const, born: 1 },
    { at: [150, 0, -100] as const, born: 2 },
  ];
  const draw = (width: number, height: number, yaw = 0, fov = 1.23) => {
    Object.assign(target, { width, height });
    g.begin({ ...camera, yaw, fov }, true);
    uniform.fill(0);
    uniform.fill(-1, STRIKE_AT.scorch, STRIKE_AT.decks);
    uniform[STRIKE_AT.misc + 3] = 1;
    showScorches(uniform, marks, g.strikes!.view, 1800);
    const state = touched(uniform, false);
    const ages = [0, 1].map((i) => uniform[STRIKE_AT.scorch + 3 + 4 * i]);
    g.end();
    return [state, ...ages];
  };
  assert.deepEqual(draw(768, 432), [TOUCHED.lit, 1799, 1798], 'a grazing mark and ground beyond the model plane');
  air.visibility = 400;
  assert.deepEqual(draw(576, 432, 0, 0.5), [TOUCHED.not, -1, -1]);
  assert.deepEqual(draw(960, 432), [TOUCHED.lit, -1, 1798], 'the wide phone keeps the second ray seed');
  assert.deepEqual(draw(1024, 432, Math.PI), [TOUCHED.not, -1, -1]);
  air.visibility = 950;
  assert.deepEqual(draw(768, 432), [TOUCHED.lit, 1799, 1798]);
});

test('the strike layer uploads both channels tightly at the correct wrapped origin', async () => {
  const { device } = recordingDevice();
  const { strikes } = await renderer(device, () => screen, undefined, true);
  const sent: unknown[] = [];
  device.queue.writeTexture = (to, data, layout, size) => {
    assert.ok(data instanceof Float32Array);
    sent.push([to.origin, Array.from(data), layout.bytesPerRow, size]);
  };
  strikes!.scars.set([0.5, 12, 1, 9], 2 * (1022 * 1024 + 1022));
  strikes!.scars.set([0.25, 13, 1, 10], 2 * (1023 * 1024 + 1022));
  strikes!.scarred(1022, 2, 1022, 2);
  strikes!.scarred(0, 1, 0, 1);
  assert.deepEqual(sent, [
    [[1022, 1022], [0.5, 12, 1, 9, 0.25, 13, 1, 10], 16, [2, 2]],
    [[0, 0], [0, 0], 8, [1, 1]],
  ]);
});
