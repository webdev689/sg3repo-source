// The player's own vessel as the ground far below sees it: the hull, its paint and its fitted modules, and its lit
// ports apart, each one small picture. It is drawn once a mission, for the sky the orbital ordnance falls from.
import { HULL_PAINT } from '../../gpu/hullPaint.ts';
import { BUFFER_USAGE, MAP_READ, TEXTURE_USAGE } from '../../gpu/usage.ts';
import { shown, type Tiers, VERTEX } from './frame.ts';
import type { Ship } from './renderer.ts';

type Vector = readonly [number, number, number];
const { hypot } = Math;
const unit = ([x, y, z]: Vector): Vector => {
  const long = hypot(x, y, z);
  return [x / long, y / long, z / long];
};
const cross = ([a, b, c]: Vector, [x, y, z]: Vector): Vector => [b * z - c * y, c * x - a * z, a * y - b * x];
const dot = ([a, b, c]: Vector, [x, y, z]: Vector) => a * x + b * y + c * z;

/** The way from the ground up to where it hangs, the way its bow points there, and the way to its sun. */
export const SEE = unit([0.27, 0.82, -0.51]);
const BOW = unit([-0.83, 0, -0.56]);
const SUN = unit([-0.64, 0.69, -0.41]);

/** The picture's size, how many times finer it is drawn first, and how much of the ship's own space it reaches. */
const [WIDE, HIGH, FINE, REACH] = [384, 192, 4, 11.2];

/** The world's `v` in the hull's own space, whose bow is its -x and whose roof is its +y. */
function local(v: Vector): number[] {
  const x = unit([-BOW[0], 0, -BOW[2]]);
  return [dot(v, x), v[1], dot(v, cross(x, [0, 1, 0]))];
}

export const ALOFT_SHADER = /* wgsl */ `
${HULL_PAINT}
struct Sight { across: vec3f, up: vec3f, away: vec3f, sun: vec3f, reach: vec4f }
@group(0) @binding(0) var<uniform> sight: Sight;
@group(0) @binding(1) var atlas: texture_2d<f32>;
@group(0) @binding(2) var smoothed: sampler;
struct Placed { @builtin(position) position: vec4f, @location(0) uv: vec2f, @location(1) light: vec4f, @location(2) at: vec3f }
@vertex fn place(@location(0) at: vec3f, @location(1) uv: vec2f, @location(2) light: vec4f) -> Placed {
  let flat = vec2f(dot(at, sight.across), dot(at, sight.up)) / sight.reach.xy;
  return Placed(vec4f(flat, dot(at, sight.away) / 80. + .5, 1.), uv, light, at);
}
struct Seen { @location(0) hull: vec4f, @location(1) lamps: vec4f }
@fragment fn seen(placed: Placed) -> Seen {
  let ink = textureSample(atlas, smoothed, placed.uv);
  var n = normalize(cross(dpdx(placed.at), dpdy(placed.at)));
  if (ink.a < .5) { discard; }
  if (dot(n, sight.away) > 0.) { n = -n; }
  let c = hullPaint(atlas, placed.uv, placed.at, ink.rgb) * placed.light.rgb;
  let strength = mix(max(c.r, max(c.g, c.b)), dot(c, vec3f(.299, .587, .114)), .6);
  // The sun's own side, the planet's light coming back up from under, and a thin lit edge.
  let hot = max(0., dot(n, sight.sun));
  let below = max(0., -n.y);
  let edge = pow(1. - abs(dot(n, sight.away)), 3.) * .35;
  return Seen(
    vec4f(c * (.62 + 1.1 * hot + .95 * below) + vec3f(.34, .42, .5) * edge, 1.),
    vec4f(c * (placed.light.a * smoothstep(.28, .89, strength)), 1.),
  );
}
`;

export interface Aloft {
  readonly hull: ImageBitmap;
  readonly lamps: ImageBitmap;
}

/** The pictures of `ship`, fitted out as `state`. */
export async function aloft(device: GPUDevice, ship: Ship, state: Tiers): Promise<Aloft> {
  const [width, height] = [WIDE * FINE, HIGH * FINE];
  const format = 'rgba8unorm';
  const module = device.createShaderModule({ code: ALOFT_SHADER });
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'place', buffers: [VERTEX] },
    fragment: { module, entryPoint: 'seen', targets: [{ format }, { format }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const across = unit(cross(SEE, [0, 1, 0]));
  const sight = new Float32Array(20);
  for (const [i, way] of [across, cross(across, SEE), SEE, SUN].entries()) sight.set(local(way), i * 4);
  sight.set([REACH, (REACH * HIGH) / WIDE], 16);
  const made: { destroy(): void }[] = [];
  const kept = <T extends { destroy(): void }>(one: T): T => {
    made.push(one);
    return one;
  };
  const uniform = kept(
    device.createBuffer({ size: sight.byteLength, usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination }),
  );
  device.queue.writeBuffer(uniform, 0, sight);
  const mesh = kept(
    device.createBuffer({ size: ship.buffer.byteLength, usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination }),
  );
  device.queue.writeBuffer(mesh, 0, ship.buffer);
  const { texture: sheet } = ship;
  const atlas = kept(
    device.createTexture({
      size: [sheet.width, sheet.height],
      format,
      usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination,
    }),
  );
  device.queue.writeTexture({ texture: atlas }, sheet.data, { bytesPerRow: sheet.width * 4 }, [
    sheet.width,
    sheet.height,
  ]);
  const pictures = [0, 1].map(() =>
    kept(
      device.createTexture({
        size: [width, height],
        format,
        usage: TEXTURE_USAGE.renderAttachment | TEXTURE_USAGE.copySource,
      }),
    ),
  );
  const depth = kept(
    device.createTexture({ size: [width, height], format: 'depth24plus', usage: TEXTURE_USAGE.renderAttachment }),
  );
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({
    colorAttachments: pictures.map((picture) => ({
      view: picture.createView(),
      loadOp: 'clear' as const,
      storeOp: 'store' as const,
      clearValue: [0, 0, 0, 0],
    })),
    depthStencilAttachment: {
      view: depth.createView(),
      depthLoadOp: 'clear',
      depthStoreOp: 'discard',
      depthClearValue: 1,
    },
  });
  pass.setPipeline(pipeline);
  pass.setBindGroup(
    0,
    device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniform } },
        { binding: 1, resource: atlas.createView() },
        { binding: 2, resource: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }) },
      ],
    }),
  );
  pass.setVertexBuffer(0, mesh);
  for (const group of ship.groups) if (shown(group, state)) pass.draw(group.count, 1, group.first);
  pass.end();
  const size = width * height * 4;
  const read = pictures.map((texture) => {
    const buffer = kept(device.createBuffer({ size, usage: BUFFER_USAGE.mapRead | BUFFER_USAGE.copyDestination }));
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow: width * 4 }, [width, height]);
    return buffer;
  });
  device.queue.submit([encoder.finish()]);
  const [hull, lamps] = await Promise.all(
    read.map(async (buffer) => {
      await buffer.mapAsync(MAP_READ);
      const drawn = new ImageData(new Uint8ClampedArray(buffer.getMappedRange().slice(0)), width, height);
      return createImageBitmap(drawn, { resizeWidth: WIDE, resizeHeight: HIGH, resizeQuality: 'high' });
    }),
  );
  for (const one of made) one.destroy();
  return { hull: hull!, lamps: lamps! };
}
