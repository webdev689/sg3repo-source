// The orbit's worlds read back on Chrome's own GPU, beside the crawl's scenes: Node has no WebGPU to draw them with.
import { BRIDGE_SHADER } from '../../client/src/gpu/bridgeShader.ts';
import { WORLDS } from '../../client/src/gpu/conquestWorlds.ts';
import { BUFFER_USAGE, MAP_READ, TEXTURE_USAGE } from '../../client/src/gpu/usage.ts';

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

// The same two sites as the chart, viewed through the windows after the
// Axis leaves. Cross the longitude seam, then sample the opposite region.
const SHORE =
  BRIDGE_SHADER +
  `
@fragment fn shore(pixel: SkyVertex) -> @location(0) vec4f {
  readSites(pixel);
  let i = i32(pixel.pos.x);
  let lon = select(0., select(-.5, .5, i == 1) * orbTau, i < 2);
  let body = Spot(vec2f((lon-orbOffset(0))/orbTau, 0.), vec2f(0.), vec2f(0.));
  let land = changedGround(0, vec3f(.7,.8,.9), vec3f(0.,1.,0.), body, .42,.42,.42,1.,.0002);
  return vec4f(land.land, progressAt(vec3f(0.,0.,cos(lon)), .42));
}`;

/** Draws eight points of a world, and throws unless the selected region has its current holder's color, a ring draws
 *  beyond the atmosphere, and a pixel's two halves read the same light. */
export async function orbit(device: GPUDevice): Promise<void> {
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
  async function sample(surface: GPURenderPipeline, group: GPUBindGroup) {
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: target.createView(), loadOp: 'clear', clearValue: [0, 0, 0, 0], storeOp: 'store' }],
    });
    pass.setPipeline(surface);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
    encoder.copyTextureToBuffer({ texture: target }, { buffer: output }, [8, 1]);
    device.queue.submit([encoder.finish()]);
    await output.mapAsync(MAP_READ);
    const pixels = [...new Uint8Array(output.getMappedRange())];
    output.unmap();
    return pixels;
  }
  const pixels = await sample(pipeline, binding);
  const point = (index: number) => pixels.slice(index * 4, index * 4 + 4);
  const drawn = (index: number, color: readonly number[]) => point(index).join() === color.join();
  const wrong = Object.entries({
    'the bare world': drawn(0, [6, 6, 12, 255]),
    'a region in its first holder’s color': drawn(1, [60, 30, 36, 255]),
    'the same region in its second’s': drawn(2, [24, 48, 66, 255]),
    'nothing past the air': point(3)[3] === 0,
    'the ring there': point(4)[3]! > 200,
    'the region on the far side': drawn(5, [30, 54, 48, 255]),
    'the light at the middle': point(6)[0]! > 140,
    'both halves of the middle alike': drawn(6, point(7)),
  }).flatMap(([what, held]) => (held ? [] : [what]));
  if (wrong.length > 0) throw new Error(`the orbit's worlds draw wrong: ${wrong.join('; ')} (${pixels.join(' ')})`);

  const bridge = device.createShaderModule({ code: SHORE });
  const deck = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module: bridge, entryPoint: 'windowVertex' },
    fragment: { module: bridge, entryPoint: 'shore', targets: [{ format }] },
  });
  const view = new Float32Array(104);
  view[16] = view[17] = 1;
  view[93] = 1; // The far side belongs to the Lattice.
  view[99] = 2;
  const uniform = device.createBuffer({
    size: view.byteLength,
    usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
  });
  const berth = device.createBindGroup({
    layout: deck.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniform } },
      { binding: 2, resource: maps.createView() },
    ],
  });
  device.queue.writeBuffer(uniform, 0, view);
  const held = await sample(deck, berth);
  view[93] = 0;
  device.queue.writeBuffer(uniform, 0, view);
  const reclaimed = await sample(deck, berth);
  uniform.destroy();
  output.destroy();
  target.destroy();
  maps.destroy();
  if (
    held[3] !== 255 ||
    held[11] !== 0 ||
    held[1]! >= held[9]! ||
    !held.slice(0, 4).every((channel, i) => Math.abs(channel - held[4 + i]!) <= 1) ||
    !reclaimed.every((channel, i) => channel === held[8 + (i % 4)])
  ) {
    throw new Error(`bridge ground disagrees with the war: ${held.join(' ')} then ${reclaimed.join(' ')}`);
  }
}
