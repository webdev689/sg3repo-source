import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Sprite, SpriteBatch, type SpriteCrop } from './spriteBatch.ts';
import { BUFFER_USAGE, MAP_READ, TEXTURE_USAGE } from './usage.ts';
import { requestDevice } from './start.ts';

const CROWN = { x: 1, y: 2, w: 4, h: 3, px: 2, py: 6 };
const BOOTS = { x: 9, y: 4, w: 2, h: 3, px: 1, py: 3 };
const ACTOR = { x: 64, y: 32, scale: 1.5, parts: [CROWN, BOOTS] };
const TARGET = { width: 128, height: 64, createView: () => ({}) } as unknown as GPUTexture;

async function recorded() {
  const writes: number[][] = [];
  const draws: number[][] = [];
  const loads: string[] = [];
  let allocated = 0;
  let released = 0;
  const pass = {
    setPipeline: () => undefined,
    setBindGroup: () => undefined,
    setVertexBuffer: () => undefined,
    draw: (vertices: number, instances: number) => draws.push([vertices, instances]),
    end: () => undefined,
  };
  const encoder = {
    beginRenderPass: ({ colorAttachments }: { colorAttachments: [{ loadOp: string }] }) => {
      loads.push(colorAttachments[0].loadOp);
      return pass;
    },
    finish: () => ({}),
  };
  const device = {
    limits: { maxBufferSize: 256 },
    createShaderModule: () => ({}),
    createRenderPipelineAsync: () => Promise.resolve({ getBindGroupLayout: () => ({}) }),
    createBindGroup: () => ({}),
    createBuffer: ({ size }: { size: number }) => {
      allocated++;
      assert.ok(size <= 256);
      return { destroy: () => released++ };
    },
    createCommandEncoder: () => encoder,
    queue: {
      writeBuffer: (_buffer: unknown, _offset: number, data: Float32Array, start: number, count: number) => {
        writes.push([...data.subarray(start, start + count)]);
      },
      submit: () => undefined,
    },
  } as unknown as GPUDevice;
  const batch = await SpriteBatch.create(device, 'rgba8unorm', TARGET);
  return { batch, writes, draws, loads, counts: () => [allocated, released] };
}

test('shared edges stay closed at fractional scale, with an independent anchor for each strip', async () => {
  const { batch, writes, draws, loads } = await recorded();
  batch.draw(TARGET, [ACTOR]);
  assert.deepEqual(loads, ['load']);
  assert.deepEqual(draws, [[4, 2]]);
  assert.deepEqual(writes[0], [-3 / 64, 9 / 32, 3 / 64, 4 / 32, 1, 2, 4, 3, -1 / 64, 4 / 32, 2 / 64, 0, 9, 4, 2, 3]);
});

test('only populated strips are sent, in order, with one draw per sheet', async () => {
  const { batch, draws, writes, counts } = await recorded();
  batch.draw(TARGET, []);
  batch.draw(TARGET, [{ ...ACTOR, parts: [] }]);
  assert.deepEqual(counts(), [0, 0]);
  batch.draw(TARGET, [ACTOR]);
  batch.draw(TARGET, [ACTOR, ACTOR]);
  assert.deepEqual(counts(), [1, 0]);
  batch.draw(TARGET, [ACTOR, ACTOR, ACTOR]);
  batch.draw(TARGET, [ACTOR]);
  assert.deepEqual(counts(), [2, 1]);
  assert.deepEqual(draws, [
    [4, 2],
    [4, 4],
    [4, 6],
    [4, 2],
  ]);
  assert.deepEqual(
    writes.map((values) => values.length),
    [16, 32, 48, 16],
  );
  assert.throws(() => batch.draw(TARGET, Array<Sprite>(5).fill(ACTOR)), RangeError);
  batch.destroy();
  batch.destroy();
  assert.deepEqual(counts(), [2, 2]);
});

test('bad crops and anchors never reach the GPU queue', async () => {
  const { batch, draws, writes } = await recorded();
  const invalid: Partial<SpriteCrop>[] = [{ x: -1 }, { y: 62 }, { h: 0 }, { w: 0.5 }, { px: NaN }];
  for (const part of invalid) {
    assert.throws(() => batch.draw(TARGET, [{ ...ACTOR, parts: [BOOTS, { ...CROWN, ...part }] }]), RangeError);
  }
  for (const scale of [-1, 0, NaN, Infinity]) {
    assert.throws(() => batch.draw(TARGET, [{ ...ACTOR, scale }]), RangeError);
  }
  assert.deepEqual(draws, []);
  assert.deepEqual(writes, []);
});

test(
  'WebGPU reads exact texels, respects crop boundaries and composites in order',
  { skip: !globalThis.navigator?.gpu },
  async () => {
    const device = await requestDevice(navigator);
    try {
      device.pushErrorScope('validation');
      const format = 'rgba8unorm';
      const sheet = device.createTexture({
        size: [4, 2],
        format,
        usage: TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.textureBinding,
      });
      const target = device.createTexture({
        size: [4, 2],
        format,
        usage: TEXTURE_USAGE.copySource | TEXTURE_USAGE.renderAttachment,
      });
      const pixels = new Uint8Array([
        255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 0, 255, 0, 0, 0, 255, 128, 255, 255, 0, 255, 0, 255, 255,
        255, 255, 255, 255, 255,
      ]);
      device.queue.writeTexture({ texture: sheet }, pixels, { bytesPerRow: 16 }, [4, 2]);
      const batch = await SpriteBatch.create(device, format, sheet);
      const rect = { x: 0, y: 0, w: 1, h: 1, px: 0, py: 0 };
      batch.draw(target, [
        { x: 0, y: 0, scale: 2, parts: [{ ...rect, w: 2 }] },
        { x: 0, y: 1, scale: 1, parts: [{ ...rect, x: 3 }] },
        { x: 1, y: 1, scale: 1, parts: [{ ...rect, y: 1 }] },
        { x: 3, y: 1, scale: 1, parts: [{ ...rect, x: 2 }] },
      ]);
      const readback = device.createBuffer({ size: 512, usage: BUFFER_USAGE.mapRead | BUFFER_USAGE.copyDestination });
      const encoder = device.createCommandEncoder();
      encoder.copyTextureToBuffer({ texture: target }, { buffer: readback, bytesPerRow: 256 }, [4, 2]);
      device.queue.submit([encoder.finish()]);
      const error = await device.popErrorScope();
      assert.equal(error?.message, undefined);
      await readback.mapAsync(MAP_READ);
      const result = new Uint8Array(readback.getMappedRange());
      assert.deepEqual([...result.slice(0, 16)], [255, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255]);
      assert.deepEqual([...result.slice(256, 272)], [255, 0, 0, 255, 127, 0, 128, 255, 0, 255, 0, 255, 0, 0, 255, 255]);
      readback.unmap();
      readback.destroy();
      batch.destroy();
      sheet.destroy();
      target.destroy();
    } finally {
      device.destroy();
    }
  },
);
