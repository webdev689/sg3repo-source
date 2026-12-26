import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Overhead } from './g.ts';
import { overhead } from './overhead.ts';

test('the vessels over a mission give way to the ground and hide nothing drawn later, the farthest first', async () => {
  let made: GPURenderPipelineDescriptor | undefined;
  let placed: number[] = [];
  const device = {
    createRenderPipelineAsync: (desc: GPURenderPipelineDescriptor) => Promise.resolve((made = desc)),
    createBuffer: () => ({}),
    queue: { writeBuffer: (_to: unknown, _from: number, data: Float32Array) => void (placed = [...data]) },
  } as unknown as GPUDevice;
  const bound: unknown[] = [];
  let groups = 0;
  const hang = await overhead(
    device,
    {} as GPUShaderModule,
    {} as GPUPipelineLayout,
    (picture) => (groups++, picture),
    { format: 'bgra8unorm', depth: 'depth32float' },
  );
  assert.equal(made!.depthStencil!.depthCompare, 'greater-equal', 'the ground drawn before hides them');
  assert.equal(made!.depthStencil!.depthWriteEnabled, false);
  const pass = {
    setPipeline() {},
    setVertexBuffer() {},
    setBindGroup: (_group: number, picture: unknown) => bound.push(picture),
    draw: (count: number, _instances: number, _first: number, start: number) => bound.push([count, start]),
  } as unknown as GPURenderPassEncoder;
  const ship = (far: number): Overhead => ({ at: [0, 0, -far], half: 9, picture: {} as GPUTexture });
  const [near, far] = [ship(50), ship(90)];
  hang(pass, [near, far]);
  hang(pass, [near, far]);
  assert.deepEqual(bound.slice(0, 4), [far.picture, [6, 0], near.picture, [6, 1]]);
  assert.deepEqual(placed, [0, 0, -90, 9, 0, 0, -50, 9]);
  assert.equal(groups, 2, 'each picture is bound once');
  hang(pass, []);
  assert.equal(bound.length, 8);
});
