import assert from 'node:assert/strict';
import { test } from 'node:test';
import { levels, mipmapper } from './mipmaps.ts';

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
