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

test('the hull crosses over the title, the scan covers the HUD and neither occupies a foreground texture in play', () => {
  const passes: string[] = [];
  const context = new ContextForTests(),
    front = new ContextForTests();
  const canvas = { getContext: () => context } as unknown as OffscreenCanvas;
  const foreground = { getContext: () => front } as unknown as OffscreenCanvas;
  const overlay = { getContext: () => ({ setTransform() {} }) } as unknown as OffscreenCanvas;
  const encoder = {
    beginRenderPass({ colorAttachments: [{ view }] }: { colorAttachments: [{ view: string }] }) {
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
    createTexture: ({ size }: { size: number[] }) => ({
      width: size[0],
      height: size[1],
      createView() {},
      destroy() {},
    }),
    createCommandEncoder: () => encoder,
    queue: { writeBuffer() {}, submit() {} },
  } as unknown as GPUDevice;
  const layers = new Layers(device, canvas, overlay, foreground);
  const none = () => undefined;
  const deck = { screenHidden: true, bridgeHidden: false };
  layers.draw({ ...deck, crossing: true }, none);
  assert.deepEqual(passes.splice(0), ['premultiplied/shown']);
  assert.equal(foreground.width, REF_SCREEN.width);
  layers.fit({ ...REF_SCREEN, width: 1040 });
  layers.draw(deck, none, 0.8);
  assert.deepEqual(passes.splice(0), ['opaque/shown', 'premultiplied/transfer']);
  assert.equal(foreground.width, 1040);
  layers.draw(deck, none);
  assert.deepEqual(passes.splice(0), ['opaque/shown']);
  assert.equal(front.active, undefined);
  assert.equal(foreground.width, 1);
  assert.equal(foreground.height, 1);
});
