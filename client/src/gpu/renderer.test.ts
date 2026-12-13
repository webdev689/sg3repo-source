import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Renderer } from './renderer.ts';

const LOOK = { ground: [0, 0, 0], marker: [1, 0.5, 0.25], markerRadius: 6, unit: 32 } as const;
const VIEW = { width: 800, height: 600, ratio: 2 };
const TARGET = { createView: () => ({}) } as unknown as GPUTexture;

/** A buffer the fake GPU made: its size and usage, and whether it was destroyed. */
interface Made {
  readonly size: number;
  readonly usage: number;
  destroyed: boolean;
}

/** A GPU that counts what is asked of it: the shader it was given, each buffer made, each write as the values
 *  written, and each draw as its vertices and instances. A write past its data throws, as WebGPU's does. */
function countingDevice() {
  const made: Made[] = [];
  const writes: { buffer: Made; values: number[] }[] = [];
  const draws: [number, number][] = [];
  let shader = '';
  const pass = {
    setPipeline: () => undefined,
    setBindGroup: () => undefined,
    setVertexBuffer: () => undefined,
    draw: (vertices: number, instances: number) => draws.push([vertices, instances]),
    end: () => undefined,
  };
  const device = {
    createShaderModule: ({ code }: { code: string }) => ((shader = code), {}),
    createRenderPipelineAsync: () => Promise.resolve({ getBindGroupLayout: () => ({}) }),
    createBuffer: ({ size, usage }: { size: number; usage: number }) => {
      const buffer = { size, usage, destroyed: false, destroy: () => (buffer.destroyed = true) };
      made.push(buffer);
      return buffer;
    },
    createBindGroup: () => ({}),
    createCommandEncoder: () => ({ beginRenderPass: () => pass, finish: () => ({}) }),
    queue: {
      writeBuffer: (buffer: Made, _offset: number, data: Float32Array, from = 0, count = data.length - from) => {
        if (from + count > data.length) throw new RangeError('a write past its data');
        writes.push({ buffer, values: [...data.subarray(from, from + count)] });
      },
      submit: () => undefined,
    },
  };
  return { device: device as unknown as GPUDevice, made, writes, draws, shader: () => shader };
}

/** The bytes of the WGSL struct `name` in `shader`, laid out as WGSL lays out a uniform's struct. */
function structBytes(shader: string, name: string): number {
  const layout: Record<string, [number, number]> = { f32: [4, 4], vec2f: [8, 8], vec3f: [12, 16], vec4f: [16, 16] };
  const fields = new RegExp(`struct ${name} \\{([^}]*)\\}`).exec(shader)?.[1] ?? '';
  let [end, widest] = [0, 0];
  for (const [, type] of fields.matchAll(/:\s*(\w+)/g)) {
    const [size, align] = layout[type ?? ''] ?? [Number.NaN, 1];
    end = Math.ceil(end / align) * align + size;
    widest = Math.max(widest, align);
  }
  return Math.ceil(end / widest) * widest;
}

const bodies = (count: number) => Array.from({ length: count }, (_body, index) => ({ x: index, y: -index }));

test("the bodies' buffer grows to twice what is needed, the old one destroyed, and each draw writes its bodies only", async () => {
  const { device, made, writes, draws } = countingDevice();
  const renderer = await Renderer.create(device, 'bgra8unorm', LOOK);
  for (const count of [1, 2, 3, 2]) renderer.draw(TARGET, bodies(count), VIEW, undefined);
  const placesBuffers = made.slice(1);
  assert.deepEqual(
    placesBuffers.map((buffer) => [buffer.size, buffer.destroyed]),
    [
      [16, true],
      [48, false],
    ],
  );
  const placesWritten = writes.filter((write) => write.buffer !== made[0]).map((write) => write.values);
  assert.deepEqual(placesWritten, [
    [0, -0],
    [0, -0, 1, -1],
    [0, -0, 1, -1, 2, -2],
    [0, -0, 1, -1],
  ]);
  assert.deepEqual(draws, [
    [6, 1],
    [6, 2],
    [6, 3],
    [6, 2],
  ]);
});

test('with no bodies the ground is cleared and nothing is drawn', async () => {
  const { device, made, draws } = countingDevice();
  const renderer = await Renderer.create(device, 'bgra8unorm', LOOK);
  renderer.draw(TARGET, [], VIEW, undefined);
  assert.deepEqual(draws, []);
  assert.equal(made.length, 1, 'no buffer for bodies');
});

test("the uniform holds the shader's whole Drawn, written again only for a new view", async () => {
  const { device, made, writes, shader } = countingDevice();
  const renderer = await Renderer.create(device, 'bgra8unorm', LOOK);
  renderer.draw(TARGET, [], VIEW, undefined);
  renderer.draw(TARGET, [], VIEW, undefined);
  const uniformWrites = () => writes.filter((write) => write.buffer === made[0]).map((write) => write.values);
  assert.equal(made[0]?.size, structBytes(shader(), 'Drawn'));
  assert.deepEqual(uniformWrites(), [[400, 300, 64, 12, 1, 0.5, 0.25, 1]]);
  assert.equal(uniformWrites()[0]?.length, structBytes(shader(), 'Drawn') / 4);
  renderer.draw(TARGET, [], { ...VIEW, width: 400 }, undefined);
  assert.equal(uniformWrites().length, 2);
});
