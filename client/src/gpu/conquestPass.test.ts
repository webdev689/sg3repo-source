import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART, artAt } from '../platform/art.ts';
import { prepareBridge } from './bridge.ts';
import { ConquestPass } from './conquestPass.ts';
import { TEXTURE_USAGE } from './usage.ts';

test('the console and bridge share one world atlas and bind only a completed glass projection', async (t) => {
  const files: string[] = [];
  t.mock.method(globalThis, 'fetch', (url: string) => {
    files.push(url);
    const bytes = url === artAt('mission/keel/bridge') ? ART['mission/keel/bridge'][2] : 1;
    return Promise.resolve(new Response(new Uint8Array(bytes)));
  });
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  const sprite = { width: 2, height: 1, close() {} } as ImageBitmap;
  Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, value: () => Promise.resolve(sprite) });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'createImageBitmap', previous);
    else Reflect.deleteProperty(globalThis, 'createImageBitmap');
  });

  const maps: GPUBindingResource[] = [];
  const glass: GPUBindingResource[] = [];
  const panels: number[][] = [];
  const clips: number[][] = [];
  const starts: unknown[] = [];
  const released = new Set<GPUTexture>();
  const frame = {
    setPipeline() {},
    setVertexBuffer() {},
    setBindGroup() {},
    setScissorRect(...box: number[]) {
      clips.push(box);
    },
    draw() {},
    end() {},
  } as unknown as GPURenderPassEncoder;
  const device = {
    createShaderModule() {},
    createSampler() {},
    createBindGroup({ entries }: GPUBindGroupDescriptor) {
      for (const { binding, resource } of entries) {
        if (binding === 2) maps.push(resource);
        if (binding === 4) glass.push(resource);
      }
      return {};
    },
    createRenderPipelineAsync: () => Promise.resolve({ getBindGroupLayout() {} }),
    createTexture: ({ size, format, usage, mipLevelCount = 1 }: GPUTextureDescriptor & { size: number[] }) => ({
      width: size[0],
      height: size[1],
      depthOrArrayLayers: 1,
      format,
      usage,
      mipLevelCount,
      createView(this: GPUTexture) {
        return this;
      },
      destroy(this: GPUTexture) {
        released.add(this);
      },
    }),
    createBuffer: ({ size }: { size: number }) => ({
      size,
      getMappedRange: () => new ArrayBuffer(size),
      unmap() {},
      destroy() {},
    }),
    createCommandEncoder: () => ({
      beginRenderPass({ colorAttachments }: GPURenderPassDescriptor) {
        const target = [...colorAttachments][0]!;
        if (target.clearValue) starts.push(target.loadOp === 'load' ? 'bridge' : target.clearValue);
        return frame;
      },
      finish() {},
    }),
    queue: {
      copyExternalImageToTexture() {},
      submit() {},
      writeTexture() {},
      writeBuffer(_buffer: GPUBuffer, _offset: number, data: Float32Array) {
        if (data.length === 104) panels.push([...data.subarray(20, 24)]);
      },
    },
  } as unknown as GPUDevice;

  const [deck, pass] = await Promise.all([
    prepareBridge(device, 'rgba8unorm', { x: 38, y: 76, w: 432, h: 192 }),
    ConquestPass.create(device, 'bgra8unorm', sprite),
  ]);
  assert.equal(files.filter((file) => file === artAt('mission/keel/worlds')).length, 1);
  assert.equal(maps.length, 2);
  assert.equal(maps[0], maps[1]);
  assert.equal(pass.screen.format, 'bgra8unorm');
  assert.equal(pass.screen.usage, TEXTURE_USAGE.renderAttachment | TEXTURE_USAGE.textureBinding);
  const view = { width: 768, height: 480, ratio: 1 };
  const pane = device.createTexture({ size: [2048, 2048], format: 'rgba8unorm', usage: TEXTURE_USAGE.textureBinding });
  const canvas = device.createTexture({
    size: [1536, 960],
    format: 'bgra8unorm',
    usage: TEXTURE_USAGE.renderAttachment,
  });
  const bridge = () => deck.draw(frame, new Float32Array(20), pane, [1, 1, 1], { time: 0, planet: 'Raum' });
  const draw = (target: GPUTexture, scale: number, overlay = false) =>
    pass.draw(
      target,
      { ...view, width: 768 * scale, height: 480 * scale, ratio: scale },
      new Float32Array(18),
      3,
      new Float32Array(1024),
      [{ x: 1, y: 2, w: 809, h: 523, start: 0 }],
      undefined,
      overlay,
    );

  bridge();
  draw(canvas, 2);
  bridge();
  draw(pass.screen, 1);
  bridge();
  draw(pass.screen, 1);
  bridge();
  draw(canvas, 2, true);
  pass.destroy();
  bridge();
  assert.deepEqual(starts, [[0, 0, 0, 0], [0, 0, 0, 1], [0, 0, 0, 1], 'bridge']);
  assert.deepEqual(clips, [
    [2, 4, 1534, 956],
    [1, 2, 767, 478],
    [1, 2, 767, 478],
    [2, 4, 1534, 956],
  ]);
  assert.deepEqual(glass, [pane, pass.screen, pane]);
  const original = [38, 76, 432, 192];
  const full = [0, 0, 768, 480];
  assert.deepEqual(panels, [original, original, full, full, original]);
  assert.ok(released.has(pass.screen));
  assert.equal(released.size, 2);
  assert.ok(!released.has(maps[0] as GPUTexture));
});
