import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AT } from './frameUniform.ts';
import { renderer } from './renderer.ts';
import { frameOf, recordingDevice, screen, picture, CAM } from './rendererForTests.ts';

test('a chase view bends shrubs at the actor and leaves an unoccupied view still', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen);
  const wake = () => Array.from(frameOf(gpu)!.data.slice(AT.wake, AT.wake + 4));
  g.begin({ ...CAM, x: -2, z: -5, wake: [11, 2, 4, 2.5] }, true);
  g.end();
  assert.deepEqual(wake(), [11, 2, 4, 2.5]);
  g.begin(CAM, true);
  g.end();
  assert.deepEqual(wake(), [0, 0, 0, 0]);
});

test('the first frame on another world releases old pictures and retains shared pictures', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen, undefined, true);
  const shared = picture('driver');
  const road = picture('old paving');
  function frame(terrainKey: string, drawRoad: boolean) {
    const air = { haze: 0, zenith: 0, water: 0, visibility: 900, front: 0, moons: [], sunKey: 'day' };
    g.begin({ ...CAM, atmosphere: { ...air, terrainKey } }, true);
    if (drawRoad) g.sprite(road, 0, 0, -4, 1, 1);
    g.sprite(shared, 0, 0, -4, 1, 1);
    g.end();
  }
  frame('spar', true);
  const texture = (image: OffscreenCanvas) => gpu.uploads.find(([source]) => source === image)?.[1];
  frame('spar', false);
  assert.equal(texture(road)?.destroyed, false);
  frame('tern', false);
  assert.equal(texture(road)?.destroyed, true);
  assert.equal(texture(shared)?.destroyed, false);
  assert.equal(gpu.uploads.filter(([source]) => source === shared).length, 1);
  g.release();
});

test('the intro has the cards of the ground once it asks for them, and a mission has those of its strikes', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen);
  const before = gpu.pipelines.length;
  assert.equal(g.cards(), undefined);
  assert.equal(g.cards(), undefined);
  await new Promise((made) => setImmediate(made));
  const layer = g.cards()!;
  assert.ok(gpu.pipelines.length > before);
  assert.equal(g.strikes, undefined);
  g.begin(CAM, true);
  g.end();
  assert.equal(g.cards(), layer);
  const mission = await renderer(recordingDevice().device, () => screen, undefined, true);
  assert.equal(mission.cards(), mission.strikes);
});

test('low power never allocates the full sun map until a camera asks for it', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen, undefined, true);
  const atmosphere = { haze: 0, zenith: 0, water: 0, visibility: 405, front: 0, moons: [], sunKey: 'day' };
  const frame = (economy: boolean) => {
    g.begin({ ...CAM, atmosphere, economy }, true);
    g.end();
  };
  const maps = () => gpu.textures.filter((tx) => tx.width === tx.height && [768, 2048].includes(tx.width));
  frame(true);
  frame(true);
  assert.deepEqual(
    maps().map((tx) => tx.width),
    [768],
  );
  frame(false);
  frame(true);
  assert.deepEqual(
    maps().map((tx) => tx.width),
    [768, 2048, 768],
  );
  assert.deepEqual(
    maps().map((tx) => tx.destroyed),
    [true, true, false],
  );
  g.release();
  assert.ok(maps().every((tx) => tx.destroyed));
});
