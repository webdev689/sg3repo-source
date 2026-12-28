import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderer } from './renderer.ts';
import { AIR } from './focus.ts';
import { STRIKE_AT } from './strikeGround.ts';
import type { Camera } from './g.ts';
import { recordingDevice, screen, CAM, type Texture } from './rendererForTests.ts';

test('a scope draws the world into a picture of its own, then once across the screen; no scope costs nothing', async () => {
  const gpu = recordingDevice();
  let view = screen;
  const g = await renderer(gpu.device, () => view);
  const paint = (glass?: Camera['glass']) => {
    g.begin({ ...CAM, ...(glass && { glass }) }, false);
    g.end();
    return gpu.drawnInto.at(-1)!.resolveTarget as unknown as string | { texture: Texture };
  };
  assert.equal(paint(), 'screen');
  // The bodies' shadow map, the frame's two and the blank one.
  assert.deepEqual([gpu.textures.length, gpu.buffers.length, gpu.copies.length], [4, 1, 0]);
  const scoped = paint([188, 188, 188, 14]);
  assert.ok(typeof scoped === 'object');
  const { texture } = scoped;
  assert.deepEqual([texture.width, texture.height], [768, 432]);
  // Its three smaller copies, then the screen.
  assert.deepEqual(gpu.copies, [
    [texture, 1],
    [texture, 2],
    [texture, 3],
    [undefined, undefined],
  ]);
  assert.deepEqual([...gpu.buffers.at(-1)!.data].slice(0, 4), [188, 188, 188, 14]);
  assert.deepEqual(paint([188, 188, 188, 7]), scoped, 'one picture for every frame of the aim');
  view = { ...screen, width: 1032 };
  const wide = paint([188, 188, 188, 14]);
  assert.ok(texture.destroyed);
  assert.equal(typeof wide === 'object' && wide.texture.width, 1032);
  assert.equal(paint(), 'screen');
});

test('hot air over a fire bends the picture in the same pass, and only while there is some', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen, undefined, true);
  const paint = (hot: readonly number[], shown = true) => {
    g.begin(CAM, true);
    g.strikes!.air.fill(0);
    g.strikes!.air.set(hot);
    g.strikes!.shown = shown;
    g.end();
    return gpu.drawnInto.at(-1)!.resolveTarget;
  };
  assert.equal(paint([]), 'screen');
  const copies = gpu.copies.length;
  assert.notEqual(paint([300, 200, 40, 0.5]), 'screen');
  assert.equal(gpu.copies.length, copies + 1, 'no smaller copies: nothing is blurred');
  assert.deepEqual([...gpu.buffers.at(-1)!.data].slice(4, 8), [300, 200, 40, 0.5]);
  assert.equal(paint([300, 200, 40, 0.5], false), 'screen', 'nothing burns in a frame without strikes');
});

test('offscreen heat, reduced rendering and steady motion bypass the distortion pass', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen, undefined, true);
  const draw = (cam: Camera, x: number) => {
    g.begin(cam, true);
    g.strikes!.shown = true;
    g.strikes!.air.set([x, 220, 40, 0.7]);
    g.end();
    return gpu.drawnInto.at(-1)!.resolveTarget;
  };
  assert.equal(draw(CAM, -900), 'screen');
  assert.equal(draw({ ...CAM, visualTier: 0 }, 380), 'screen');
  assert.equal(draw({ ...CAM, steadyLeaves: true }, 380), 'screen');
  assert.equal(gpu.copies.length, 0);
  assert.notEqual(draw(CAM, -35), 'screen', 'heat at the edge is still visible');
});

test('the shock follows the matching blast projection in the existing heat pass', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen, undefined, true);
  for (const tier of [2, 1] as const) {
    g.begin({ ...CAM, visualTier: tier }, true);
    const { air, uniform } = g.strikes!;
    g.strikes!.shown = true;
    air.set([380, 220, 40, 0.7]);
    uniform.set([3, 5, -24, 0.72], STRIKE_AT.blasts);
    uniform.set([3, -24, 9, 0.6], STRIKE_AT.shock);
    g.end();
    const data = gpu.buffers.at(-1)!.data;
    const { x, y, k } = g.project(3, 5, -24);
    assert.deepEqual([...data.slice(AIR.pulse)], [x, y, k * 9, 0.6].map(Math.fround));
    assert.equal(data[AIR.clock + 1], tier === 1 ? 32 : 64);
  }
  assert.equal(gpu.copies.length, 2);
  g.begin({ ...CAM, visualTier: 0, glass: [120, 120, 120, 9] }, true);
  g.end();
  const lens = gpu.buffers.at(-1)!.data;
  assert.equal(lens[AIR.clock + 1], 16);
  assert.equal(lens[AIR.pulse + 3], 0);
});
