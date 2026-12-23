import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART, artAt } from '../../platform/art.ts';
import { BRIDGE_Z } from '../../platform/vessel.ts';
import { joinedDeck } from './frame.ts';
import { gpuRenderer } from './renderer.ts';

// Capture the actual renderer's depth pass without a browser, including the map pane, pigment and orbit it sends.
test('the joined deck draws the passage, restored bridge and open sky in one pass, leaving the hull alone', async (t) => {
  const mesh = artAt('mission/keel/bridge');
  const bytes = ART['mission/keel/bridge'][2];
  const files: string[] = [];
  t.mock.method(globalThis, 'fetch', (url: string) => {
    files.push(url);
    return Promise.resolve(new Response(new Uint8Array(url === mesh ? bytes : 1)));
  });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: () => Promise.resolve({ width: 1, height: 1, close() {} }),
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'createImageBitmap', original);
    else Reflect.deleteProperty(globalThis, 'createImageBitmap');
  });
  const draws: number[] = [];
  const frames: Float32Array[] = [];
  const pass = {
    setPipeline() {},
    setVertexBuffer() {},
    setBindGroup() {},
    end() {},
    draw(count: number) {
      draws.push(count);
    },
  };
  const device = {
    createShaderModule() {},
    createSampler() {},
    createBindGroup() {},
    createRenderPipelineAsync: () => Promise.resolve({ getBindGroupLayout() {} }),
    createTexture: () => ({ width: 1, height: 1, createView() {} }),
    createBuffer: ({ size }: { size: number }) => ({ size, getMappedRange: () => new ArrayBuffer(size), unmap() {} }),
    createCommandEncoder: () => ({
      beginRenderPass: ({ depthStencilAttachment }: GPURenderPassDescriptor) =>
        depthStencilAttachment ? pass : { ...pass, draw() {} },
      finish() {},
    }),
    queue: {
      copyExternalImageToTexture() {},
      submit() {},
      writeTexture() {},
      writeBuffer(_buffer: GPUBuffer, _offset: number, data: Float32Array) {
        if (data.length > 20) frames.push(data.slice());
      },
    },
  } as unknown as GPUDevice;
  const paint = [0.25, 0.32, 0.33];
  const draw = await gpuRenderer(device, 'bgra8unorm', { x: 12, y: 8, w: 432, h: 192 });
  const passage = { name: 'Bulkhead', zone: 'passage', slot: 'fixed', tier: 0, first: 0, count: 9 };
  const scene = joinedDeck({
    ext: false,
    paint,
    atlas: { tiles: {} },
    buffer: new ArrayBuffer(20 * 12),
    texture: { width: 1, height: 1, data: new Uint8ClampedArray(4) } as ImageData,
    groups: [{ ...passage, zone: 'command', first: 9, count: 3 }, passage],
    blocks: [{ z: -5.78 }, { z: -5.126 }],
  });
  assert.deepEqual(scene.blocks, [{ z: -5.126 }]);
  const cam = { eye: [0, 1.61, -6.15] as const, yaw: Math.PI, pitch: 0, hfov: 95 };
  const target = { width: 768, height: 432, createView() {} } as unknown as GPUTexture;
  for (const planet of ['Raum', 'Nacre', 'Unknown']) {
    draws.length = 0;
    draw(scene, { ...cam, orbit: { planet, time: 7 } }, {}, target);
    assert.deepEqual(draws, [9, bytes / 48, 3]);
  }
  draws.length = 0;
  const mate = { id: '7', x: 0, z: -9, portrait: {} as OffscreenCanvas, revision: 1 };
  draw(scene, { ...cam, orbit: { planet: 'Raum', time: 7 } }, {}, target, [mate]);
  assert.deepEqual(draws, [9, bytes / 48, 3, 12], 'one aboard stands in the deck’s own pass, walls and all');
  draws.length = 0;
  draw({ ...scene, ext: true }, cam, {}, target, [mate]);
  assert.deepEqual(draws, [9], 'and none on the hull');
  assert.deepEqual(files.sort(), [mesh, artAt('mission/keel/bridge-atlas'), artAt('mission/keel/worlds')].sort());
  assert.deepEqual(
    frames.map((frame) => frame[25]),
    [0, 5, -1, 0],
  );
  const first = frames[0]!;
  assert.ok(Math.abs(first[2]! - (cam.eye[2] - BRIDGE_Z)) < 1e-6);
  assert.deepEqual(first.slice(20, 28), Float32Array.of(12, 8, 432, 192, 7, 0, 0, 1));
  assert.deepEqual(first.slice(-4), Float32Array.of(...paint, 0));
  assert.ok(frames[2]!.slice(26, -4).every((value) => value === 0));
});
