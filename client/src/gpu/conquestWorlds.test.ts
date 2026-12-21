import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORLDS } from './conquestWorlds.ts';
import { BUFFER_USAGE, MAP_READ, TEXTURE_USAGE } from './usage.ts';

// One empty synthetic world. The atlas contains only two site normals, so each
// faction must come from each draw's packed snapshot and cannot be a baked tint.
const PROBE =
  WORLDS +
  `
@vertex fn position(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  return vec4f(f32(index % 2u) * 4.0 - 1.0, f32(index / 2u) * 4.0 - 1.0, 0.0, 1.0);
}
@fragment fn sample_point(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let sample = i32(pos.x);
  let facingAway = sample == 5;
  let longitude = select(0.0, 3.14159265, facingAway);
  let info = vec4f(0.0, 96.0, select(longitude, 0.78539816, sample >= 6), 0.0);
  let ring = select(0.0, 1.0, sample == 4);
  let site = select(0.0, 1.0, sample == 1 || sample == 2);
  let owner = select(1.0, 2.0, sample == 2);
  let offset = 1.42 * vec2f(cos(-0.41), sin(-0.41));
  let centre = vec2f(select(0.0, (f32(sample) - 6.5) * 0.005, sample >= 6), 0.0);
  let point = select(centre, offset, sample == 3 || sample == 4);
  let control = vec4f(0.0, ring, select(site, 2.0, facingAway), owner + 3.0 * 8.0);
  return drawWorld(point, info, control);
}`;

test('orbit uses the current holder for the selected site and draws rings beyond the atmosphere', async (t) => {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return t.skip('WebGPU adapter required for readback');
  const device = await adapter.requestDevice();
  t.after(() => device.destroy());
  const module = device.createShaderModule({ code: PROBE });
  const format = 'rgba8unorm';
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'position' },
    fragment: { module, entryPoint: 'sample_point', targets: [{ format }] },
  });
  const maps = device.createTexture({
    size: [512, 2049],
    format,
    usage: TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.textureBinding,
  });
  // Opposite sites at the equator, packed across the high and low bytes of unit vectors.
  device.queue.writeTexture(
    { texture: maps, origin: [259, 2048] },
    new Uint8Array([2, 0, 0, 255, 128, 128, 255, 255, 0, 0, 255, 255, 128, 128, 0, 255, 0, 0, 0, 255]),
    {},
    [5, 1],
  );
  // A bright 2 × 2 patch around longitude π/4. Both subpixel halves of the
  // centre column must sample it, even where rounding produced negative zero.
  device.queue.writeTexture(
    { texture: maps, origin: [319, 127] },
    new Uint8Array(16).fill(255),
    { bytesPerRow: 8 },
    [2, 2],
  );
  const binding = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 2, resource: maps.createView() }],
  });
  const target = device.createTexture({
    size: [8, 1],
    format,
    usage: TEXTURE_USAGE.renderAttachment | TEXTURE_USAGE.copySource,
  });
  const output = device.createBuffer({ size: 32, usage: BUFFER_USAGE.mapRead | BUFFER_USAGE.copyDestination });
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({
    colorAttachments: [{ view: target.createView(), loadOp: 'clear', clearValue: [0, 0, 0, 0], storeOp: 'store' }],
  });
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, binding);
  pass.draw(3);
  pass.end();
  encoder.copyTextureToBuffer({ texture: target }, { buffer: output }, [8, 1]);
  device.queue.submit([encoder.finish()]);
  await output.mapAsync(MAP_READ);
  const pixels = new Uint8Array(output.getMappedRange()).slice();
  output.unmap();
  // Bare world, first region with two different holders, air, a ring, then the antipodal region.
  assert.deepEqual([...pixels.subarray(0, 4)], [6, 6, 12, 255]);
  assert.deepEqual([...pixels.subarray(4, 8)], [60, 30, 36, 255]);
  assert.deepEqual([...pixels.subarray(8, 12)], [24, 48, 66, 255]);
  assert.equal(pixels[15], 0);
  assert.ok((pixels[19] ?? 0) > 200);
  assert.deepEqual([...pixels.subarray(20, 24)], [30, 54, 48, 255]);
  assert.ok((pixels[24] ?? 0) > 140);
  assert.deepEqual(pixels.subarray(24, 28), pixels.subarray(28, 32));
});
