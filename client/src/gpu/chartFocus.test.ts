import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ChartFocus } from './chartFocus.ts';
import { TEXTURE_USAGE } from './usage.ts';

test('a moving chart draws over the deck, reuses its native surface and retires it on resize or completion', async () => {
  const seen: GPUTexture[] = [];
  const retired: GPUTexture[] = [];
  const order: string[] = [];
  const pass = {
    setPipeline() {},
    setBindGroup() {},
    draw(count: number) {
      assert.equal(count, 4);
      order.push('pane');
    },
    end() {},
  };
  const device = {
    createShaderModule() {},
    createRenderPipelineAsync: () => Promise.resolve({ getBindGroupLayout() {} }),
    createBindGroup() {},
    createBuffer() {},
    createSampler() {},
    createTexture: ({ size, format, usage }: { size: number[]; format: GPUTextureFormat; usage: number }) => ({
      width: size[0],
      height: size[1],
      format,
      usage,
      createView(this: GPUTexture) {
        return this;
      },
      destroy(this: GPUTexture) {
        retired.push(this);
      },
    }),
    createCommandEncoder: () => ({
      beginRenderPass({ colorAttachments }: GPURenderPassDescriptor) {
        const color = [...colorAttachments][0]!;
        assert.equal(color.loadOp, 'load');
        assert.equal(color.storeOp, 'store');
        assert.equal(color.view, canvas);
        return pass;
      },
      finish() {},
    }),
    queue: {
      writeBuffer(_buffer: GPUBuffer, _start: number, data: Float32Array) {
        assert.equal(data.byteLength, 64);
      },
      submit() {},
    },
  } as unknown as GPUDevice;
  const format = 'bgra8unorm';
  const canvas = device.createTexture({ size: [1688, 780], format, usage: TEXTURE_USAGE.renderAttachment });
  const focus = await ChartFocus.create(device, format);
  const draw = () =>
    focus.draw(canvas, new Float32Array(16), (surface) => {
      assert.notEqual(surface, canvas);
      assert.equal(surface.format, canvas.format);
      assert.equal(surface.usage, TEXTURE_USAGE.renderAttachment | TEXTURE_USAGE.textureBinding);
      assert.equal(surface.width, canvas.width);
      assert.equal(surface.height, canvas.height);
      seen.push(surface);
      order.push('map');
    });
  draw();
  draw();
  assert.equal(seen[0], seen[1]);
  assert.equal(retired.length, 0);
  Object.assign(canvas, { width: 1024, height: 768 });
  draw();
  assert.notEqual(seen[1], seen[2]);
  assert.deepEqual(retired, [seen[0]]);
  focus.release();
  focus.release();
  assert.deepEqual(retired, [seen[0], seen[2]]);
  assert.deepEqual(order, ['map', 'pane', 'map', 'pane', 'map', 'pane']);
});
