import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ChartFocus, chartCollapse, gatherChart } from './chartFocus.ts';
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
    createRenderPipelineAsync({ fragment }: GPURenderPipelineDescriptor) {
      const target = [...fragment!.targets][0]!;
      assert.deepEqual(target.blend?.color, { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
      return Promise.resolve({ getBindGroupLayout() {} });
    },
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

test('warp closure preserves oblique glass perspective as one filament gathers toward its centre', () => {
  const base = Float32Array.of(-1.2, 0.6, 1, 1.3, 1.2, 0.6, 1, 1.3, -0.8, -0.6, 1, 0.7, 1.6, -0.6, 1, 0.7);
  const center = (points: Float32Array, offset: number) =>
    (points[offset]! + points[offset + 4]! + points[offset + 8]! + points[offset + 12]!) * 0.25;
  const start = chartCollapse(1);
  assert.deepEqual(start, { width: 1, height: 1, energy: 0, opacity: 1 });
  let lastWidth = 1,
    lastHeight = 1;
  for (let i = 100; i >= 37; i--) {
    const t = i / 100;
    const points = base.slice();
    gatherChart(points, t);
    const { width, height, energy, opacity } = chartCollapse(t);
    assert(width <= lastWidth && height <= lastHeight);
    lastWidth = width;
    lastHeight = height;
    for (const channel of [0, 1, 3]) {
      assert(Math.abs(center(points, channel) - center(base, channel)) < 1e-6);
      if (i === 100) for (const k of [0, 4, 8, 12]) assert(Math.abs(points[k + channel]! - base[k + channel]!) < 1e-6);
    }
    assert(points[3]! >= points[11]! && points[11]! > 0);
    assert.equal(points[6], -1);
    assert.equal(points[10], Math.fround(energy));
    assert.equal(points[14], Math.fround(opacity));
  }
  assert.equal(chartCollapse(0.37).opacity, 0);
  assert.equal(chartCollapse(0.5).energy, 1);
});
