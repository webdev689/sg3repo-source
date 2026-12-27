import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Layers } from './layers.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';

// Model only which canvas gets each draw, so dropping or moving a pass is visible even without a GPU.
class ContextForTests {
  active: GPUCanvasAlphaMode | undefined;
  configure({ alphaMode }: GPUCanvasConfiguration) {
    this.active = alphaMode;
  }
  unconfigure() {
    this.active = undefined;
  }
  getCurrentTexture() {
    assert.ok(this.active);
    return { createView: () => this.active };
  }
}
Object.assign(globalThis, { GPUCanvasContext: ContextForTests });
Object.defineProperty(navigator, 'gpu', {
  value: { getPreferredCanvasFormat: () => 'rgba8unorm' },
  configurable: true,
});

test('the hull crosses over the title and one transparent pixel retires a full-cover scan', () => {
  const passes: string[] = [];
  const clears: GPUColor[] = [];
  const context = new ContextForTests(),
    front = new ContextForTests();
  const canvas = { getContext: () => context, width: 1280, height: 720 } as unknown as OffscreenCanvas;
  const made: number[][] = [];
  const foreground = { getContext: () => front } as unknown as OffscreenCanvas;
  const scales: number[][] = [];
  const pen = { setTransform: (...scale: number[]) => scales.push(scale) };
  const overlay = { getContext: () => pen } as unknown as OffscreenCanvas;
  const encoder = {
    beginRenderPass({
      colorAttachments: [{ view, clearValue }],
    }: {
      colorAttachments: [{ view: string; clearValue: GPUColor }];
    }) {
      if (view === 'premultiplied') clears.push(clearValue);
      let shader = '';
      return {
        setPipeline(name: { entry: string }) {
          shader = name.entry;
        },
        setBindGroup() {},
        draw() {
          passes.push(view + '/' + shader);
        },
        end() {},
      };
    },
    finish() {},
  };
  const device = {
    createShaderModule() {},
    createRenderPipeline: ({ fragment: { entryPoint } }: { fragment: { entryPoint: string } }) => ({
      entry: entryPoint,
      getBindGroupLayout() {},
    }),
    createBuffer() {},
    createBindGroup() {},
    createSampler() {},
    createTexture: ({ size }: { size: number[] }) => {
      made.push(size);
      return { width: size[0], height: size[1], createView: () => 'held', destroy() {} };
    },
    createCommandEncoder: () => encoder,
    queue: { writeBuffer() {}, submit() {} },
  } as unknown as GPUDevice;
  const layers = new Layers(device, canvas, overlay, foreground);
  const none = () => undefined;
  const deck = { screenHidden: true, bridgeHidden: false };
  layers.draw({ ...deck, crossing: true }, none);
  // Drawn at the layers' size, then across the foreground at the screen's.
  assert.deepEqual(passes.splice(0), ['held/shown', 'premultiplied/shown']);
  assert.deepEqual(made.at(-1), [REF_SCREEN.width, REF_SCREEN.height]);
  assert.deepEqual([foreground.width, foreground.height], [1280, 720]);
  layers.fit({ ...REF_SCREEN, width: 1040 });
  layers.draw(deck, none, 1.5);
  assert.deepEqual(passes.splice(0), ['opaque/shown', 'held/transfer', 'premultiplied/shown']);
  assert.deepEqual(made.at(-1), [1040, REF_SCREEN.height]);
  assert.equal(foreground.width, 1280);
  clears.length = 0;
  layers.draw(deck, none);
  assert.deepEqual(passes.splice(0), ['opaque/shown']);
  assert.deepEqual(clears.splice(0), [[0, 0, 0, 0]]);
  assert.equal(front.active, 'premultiplied');
  assert.equal(foreground.width, 1);
  assert.equal(foreground.height, 1);
  layers.draw(deck, none);
  assert.deepEqual(clears, []);
  assert.deepEqual(passes.splice(0), ['opaque/shown']);
  layers.draw(deck, none, 0.25);
  assert.equal(foreground.width, 1280);
  assert.deepEqual(passes.splice(0), ['opaque/shown', 'held/transfer', 'premultiplied/shown']);
  scales.length = overlay.width = 0;
  layers.recover();
  assert.deepEqual([overlay.width, overlay.height], [2080, 2 * REF_SCREEN.height], 'sized again, which clears it');
  assert.deepEqual(scales, [[2, 0, 0, 2, 0, 0]]);
});
