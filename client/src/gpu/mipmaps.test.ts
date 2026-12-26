import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inked, levels, mipmapper, shrunk, type Box } from './mipmaps.ts';

test('a texture has a level for each halving of its longer side, down to one pixel', () => {
  assert.deepEqual(
    [levels(1, 1), levels(4, 4), levels(8, 4), levels(96, 56), levels(128, 128), levels(260, 52)],
    [1, 3, 4, 7, 8, 9],
  );
});

test('each layer of a texture has its levels drawn from its own level above', async () => {
  const drawn: string[] = [];
  const device = {
    createShaderModule: () => ({}),
    createRenderPipelineAsync: () => Promise.resolve({ getBindGroupLayout: () => ({}) }),
    createSampler: () => ({}),
    createBindGroup: ({ entries }: { entries: { resource: { at: string } }[] }) => ({ from: entries[0]!.resource.at }),
  } as unknown as GPUDevice;
  let group = '';
  const encoder = {
    beginRenderPass: ({ colorAttachments }: { colorAttachments: { view: { at: string } }[] }) => ({
      setPipeline: () => undefined,
      setBindGroup: (...bound: [number, { from: string }]) => (group = bound[1].from),
      draw: () => undefined,
      end: () => drawn.push(`${group} → ${colorAttachments[0]!.view.at}`),
    }),
  } as unknown as GPUCommandEncoder;
  const texture = {
    mipLevelCount: 3,
    depthOrArrayLayers: 2,
    createView: (view: GPUTextureViewDescriptor) => ({ at: `${view.baseArrayLayer}:${view.baseMipLevel}` }),
  } as unknown as GPUTexture;
  (await mipmapper(device, 'rgba8unorm'))(encoder, texture);
  assert.deepEqual(drawn, ['0:0 → 0:1', '0:1 → 0:2', '1:0 → 1:1', '1:1 → 1:2']);
});

test('one device makes one pipeline for each format, whoever asks, and one that failed is made again', async () => {
  const made: string[] = [];
  let broken = false;
  const device = {
    createShaderModule: () => ({}),
    createRenderPipelineAsync: ({ fragment }: GPURenderPipelineDescriptor) => {
      made.push([...fragment!.targets][0]!.format);
      return broken ? Promise.reject(new Error('lost')) : Promise.resolve({});
    },
    createSampler: () => ({}),
  } as unknown as GPUDevice;
  const [one, two] = await Promise.all([mipmapper(device, 'rgba8unorm'), mipmapper(device, 'rgba8unorm')]);
  assert.equal(one, two);
  broken = true;
  await assert.rejects(mipmapper(device, 'bgra8unorm'), /lost/);
  broken = false;
  await mipmapper(device, 'bgra8unorm');
  assert.deepEqual(made, ['rgba8unorm', 'bgra8unorm', 'bgra8unorm']);
});

test('a picture in memory has the levels the GPU would draw of it, each pixel the average under its middle', () => {
  const pixels = (reds: number[], alpha = 255) => new Uint8ClampedArray(reds.flatMap((red) => [red, 0, 0, alpha]));
  const reds = (made: ReturnType<typeof shrunk>) =>
    made.map(({ data, width, height }) => [width, height, [...data].map((pixel) => pixel & 255)]);
  // Two by two at a time where both sides halve evenly.
  assert.deepEqual(reds(shrunk(pixels([0, 40, 80, 120, 20, 60, 100, 141]), 4, 2)), [
    [4, 2, [0, 40, 80, 120, 20, 60, 100, 141]],
    [2, 1, [30, 110]],
    [1, 1, [70]],
  ]);
  // A side that does not is read between its pixels, as a filtered read does: 5 to 2 at 0.75 and 3.25.
  assert.deepEqual(reds(shrunk(pixels([0, 100, 0, 200, 40]), 5, 1)), [
    [5, 1, [0, 100, 0, 200, 40]],
    [2, 1, [75, 160]],
    [1, 1, [118]],
  ]);
  // Its colour is weighed by how solid it is, as an upload weighs it, so what is clear lends no colour to an edge.
  const [whole, half] = shrunk(new Uint8ClampedArray([200, 100, 50, 255, 255, 255, 255, 0]), 2, 1);
  const bytes = ({ data }: { data: Uint32Array<ArrayBuffer> }) => [...new Uint8Array(data.buffer)];
  assert.deepEqual(bytes(whole!), [200, 100, 50, 255, 0, 0, 0, 0]);
  assert.deepEqual(bytes(half!), [100, 50, 25, 128]);
  assert.deepEqual(bytes(shrunk(pixels([200], 128), 1, 1)[0]!), [100, 0, 0, 128]);
});

test('of a picture mostly clear only the painted part is worked through, and every level comes out the same', () => {
  const [w, h, count] = [32, 16, 4];
  const paint = () => {
    const pixels = new Uint32Array(w * h);
    for (const [x, y, colour] of [
      [9, 6, 0xff102030],
      [10, 6, 0x80ff8040],
      [14, 7, 0xffc0b0a0],
    ] as const)
      pixels[y * w + x] = colour;
    return pixels;
  };
  const box = inked(paint(), w, h, 8);
  assert.deepEqual(box, [8, 0, 16, 8]);
  const levelsOf = (within?: Box) =>
    shrunk(new Uint8ClampedArray(paint().buffer), w, h, count, within).map(({ data }) => [...data]);
  assert.deepEqual(levelsOf(box), levelsOf());
  assert.deepEqual(inked(new Uint32Array(w * h), w, h, 8), [0, 0, 0, 0]);
});
