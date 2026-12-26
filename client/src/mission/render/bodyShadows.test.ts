// The shadows of a mission's people: the map of them from its one light, and the soft one under each boot.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AT } from './frameUniform.ts';
import { renderer } from './renderer.ts';
import { CAM, made, picture, recordingDevice, screen } from './rendererForTests.ts';

test('a mission, whose people cast no shadow, makes no map of their shadows', async () => {
  for (const field of [true, false]) {
    const { device, textures } = recordingDevice();
    await renderer(device, () => screen, undefined, field);
    assert.equal(textures.filter(({ label }) => label === 'Actor shadows').length, field ? 0 : 1);
  }
});

test('only the active crops enter the light map, sharing the body upload and clearing on an empty frame', async () => {
  const { g, passes, frame, uploads, pipelines, drawnInto } = await made();
  const atlas = picture('patrol');
  const pipeline = pipelines.find(({ desc }) => desc.label === 'Cast actors')!.desc;
  assert.equal(pipeline.depthStencil?.depthCompare, 'less');
  assert.equal(pipeline.depthStencil?.format, 'depth16unorm');
  assert.deepEqual(pipeline.fragment?.targets, []);
  g.begin(CAM, true);
  g.cast(atlas, 2, -0.25, -8, 3, 2.5, [0.125, 0.25, 0.25, 0.5]);
  g.cast(atlas, 3, -0.25, -9, 3, 2.5, [0.625, 0.5, 0.75, 0.75]);
  g.sprite(atlas, 2, -0.25, -8, 3, 2.5);
  g.contact(2, 0.02, -8, 0.5, 0.25);
  g.end();
  assert.equal(uploads.length, 1);
  assert.equal(frame()[AT.hasActors], 1);
  assert.equal(passes.length, 2);
  assert.equal(drawnInto[0], undefined);
  const light = passes[0]!;
  assert.deepEqual(
    light.filter((step) => 'draw' in step),
    [{ draw: 12, first: 12 }],
  );
  const vertices = light.find((step) => 'vertices' in step)!.vertices;
  assert.deepEqual([...vertices.data.slice(12 * 8, 13 * 8)], [2, -0.25, -8, -1.5, 2.5, 0, 0.125, 0.25]);
  assert.deepEqual(
    passes[1]!.flatMap((s) => ('pipeline' in s ? [s.pipeline] : [])),
    [4, 2, 3],
  );
  g.begin(CAM, false);
  g.end();
  assert.equal(frame()[AT.hasActors], 0);
  assert.equal(passes.length, 3);
});

test('a contact shadow over uneven ground lies on it at every corner, and over level ground is one flat quad', async () => {
  const { g, passes } = await made();
  let asked = 0;
  const rise = (x: number, z: number) => {
    asked++;
    return 0.2 * x - 0.1 * z;
  };
  for (const over of [undefined, rise]) {
    g.begin(CAM, true);
    g.contact(2, 0.02, -8, 0.6, 0.3, 1, undefined, over);
    g.end();
    const { vertices } = passes.at(-1)!.find((step) => 'vertices' in step)!;
    const { draw } = passes.at(-1)!.find((step) => 'draw' in step && step.draw !== 3) as { draw: number };
    assert.equal(draw, over ? 6 * 4 * 4 : 6);
    assert.equal(asked, over ? 5 * 5 : 0, 'the ground is asked for once at each corner of its cuts');
    for (let i = 0; i < draw * 8; i += 8) {
      const [x, y, z] = vertices.data.slice(i, i + 3);
      assert.ok(Math.abs(y! - 0.02 - (over?.(x!, z!) ?? 0)) < 1e-6);
    }
  }
});

test('a falling soldier casts the full cell with the spray filter enabled', async () => {
  const { g, passes } = await made();
  g.begin(CAM, false);
  g.cast(picture('fall'), 1, 0, -3, 4, 2, 'fall');
  g.end();
  const vertices = passes[0]!.find((step) => 'vertices' in step)!.vertices;
  assert.deepEqual([...vertices.data.slice(0, 8)], [1, 0, -3, -2, 2, 2, 0, 0]);
  assert.deepEqual([...vertices.data.slice(16, 24)], [1, 0, -3, 2, 0, 2, 1, 1]);
});

test('an outdoor pen, which casts no body, neither builds nor sends its shadow', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen, undefined, true);
  assert.equal(g.casts, false);
  const frame = (cast: boolean) => {
    const [buffers, writes, passes] = [gpu.buffers.length, gpu.writes.length, gpu.passes.length];
    g.begin(CAM, true);
    if (cast) g.cast(picture('soldier'), 1, 0, -3, 1, 2, [0, 0, 1, 1]);
    g.end();
    return [gpu.buffers.length - buffers, gpu.writes.length - writes, gpu.passes.length - passes];
  };
  frame(false);
  assert.deepEqual(frame(true), frame(false));
  assert.equal((await made()).g.casts, true);
});
