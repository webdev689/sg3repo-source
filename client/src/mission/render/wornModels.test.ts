import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from './g.ts';
import { renderer } from './renderer.ts';
import { CAM, picture, recordingDevice, screen } from './rendererForTests.ts';
import { WORN, wornAs } from './wornShader.ts';

test("a vehicle's clear glass goes over all there is behind it: its hull, the sky, and whoever stands past it", async () => {
  const { device, passes } = recordingDevice();
  const g = await renderer(device, () => screen, undefined, true);
  const [glass, hull] = [1, 2].map((mark) => ({
    texture: picture('rig'),
    vertices: new Float32Array(24).fill(mark, 3),
  }));
  const place = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
    [0, 1, -9],
    [1, 1, 1],
  ] as const satisfies readonly Point[];
  const paint = () => {
    g.begin(CAM, true);
    g.model(glass!, ...place, wornAs({ sides: [0, 0, 0, 0], dirt: 0 }, WORN.panther, WORN.glass));
    g.model(hull!, ...place, wornAs({ sides: [0, 0, 0, 0], dirt: 0 }, WORN.panther, WORN.hull));
    g.sprite(picture('trooper'), 0, 0, -12, 1, 2);
    g.end();
  };
  // The first frame asks for the pipelines of wear, and the next has them.
  paint();
  let initial = NaN;
  for (const step of passes.at(-1)!) {
    if ('vertices' in step) initial = step.vertices.data[3]!;
    if ('instances' in step) assert.notEqual(initial, 1, 'no opaque fallback window');
  }
  await new Promise(setImmediate);
  paint();
  let [pipeline, part] = [NaN, NaN];
  const drawn = passes.at(-1)!.flatMap((step) => {
    if ('pipeline' in step) pipeline = step.pipeline;
    if ('vertices' in step) part = step.vertices.data[3]!;
    if ('instances' in step) return [part === 1 ? 'glass' : 'hull'];
    return 'draw' in step ? [{ 4: 'sky', 2: 'trooper' }[pipeline]] : [];
  });
  assert.deepEqual(drawn, ['hull', 'sky', 'trooper', 'glass']);
});
