// Conquest WebGPU 2.1's fitted bridge. It shares the Keel's view and depth buffer
// with the passage. The window pass only shades pixels left open by the ship.
import { ART, artAt, type ArtName } from '../platform/art.ts';
import { SKY_WORLDS, skyAt } from '../platform/skyCatalog.ts';
import { BRIDGE_Z } from '../platform/vessel.ts';
import { BRIDGE_SHADER } from './bridgeShader.ts';
import { BUFFER_USAGE, TEXTURE_USAGE } from './usage.ts';

const ringed = new Set([
  'aurum',
  'kestrel',
  'sylva',
  'brindle',
  'suture',
  'orra',
  'oxbow',
  'eidolon',
  'ember',
  'umbra',
  'farwatch',
]);
const bodies = 6; // At most three siblings and three moons in a system.
const stride = 48;

/** First four floats are time, atlas index, ring flag and count. The subsequent
 *  records run far to near. Unknown saves keep their name and see stars alone. */
export function orbitalView(planet: string) {
  const values = new Float32Array(4 + bodies * 8);
  const sky = skyAt(planet);
  values[1] = -1;
  if (!sky) return values;
  values[1] = SKY_WORLDS.indexOf(sky.primary);
  values[2] = Number(ringed.has(sky.primary.id));
  let count = 0;
  function add(direction: readonly number[], radius: number, world: number, seed: number) {
    values.set(
      [...direction, Math.sin(radius), (seed & 65535) * 0.001, (seed >>> 16) * 0.001, world, 0],
      4 + count * 8,
    );
    count++;
  }
  for (const other of sky.planets) {
    if (other.resolved)
      add(
        other.direction,
        other.radius,
        SKY_WORLDS.findIndex((entry) => entry.id === other.id),
        0,
      );
  }
  for (const moon of sky.moons) add(moon.direction, moon.radius, -1, moon.seed);
  values[3] = count;
  return values;
}

async function fetchPart(name: ArtName) {
  const response = await fetch(artAt(name));
  if (!response.ok) throw new Error('Could not restore ' + name + ' (' + response.status + ')');
  return response;
}

async function atlas(device: GPUDevice, name: ArtName) {
  const bitmap = await createImageBitmap(await (await fetchPart(name)).blob(), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  try {
    const size = [bitmap.width, bitmap.height];
    const texture = device.createTexture({
      size,
      format: 'rgba8unorm',
      usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment,
    });
    device.queue.copyExternalImageToTexture({ source: bitmap }, { texture }, size);
    return texture.createView();
  } finally {
    bitmap.close();
  }
}

async function mesh(device: GPUDevice) {
  const bytes = await (await fetchPart('mission/keel/bridge')).arrayBuffer();
  if (bytes.byteLength !== ART['mission/keel/bridge'][2] || bytes.byteLength % (3 * stride))
    throw new Error('Incomplete Iron Vow bridge');
  const buffer = device.createBuffer({ size: bytes.byteLength, usage: BUFFER_USAGE.vertex, mappedAtCreation: true });
  new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(bytes));
  buffer.unmap();
  return buffer;
}

interface Pane {
  x: number;
  y: number;
  w: number;
  h: number;
}

export async function prepareBridge(device: GPUDevice, format: GPUTextureFormat, pane: Pane, paint: readonly number[]) {
  const module = device.createShaderModule({ code: BRIDGE_SHADER });
  const targets = [{ format }, { format }];
  const depth = { format: 'depth24plus' as const };
  const vertices: GPUVertexBufferLayout = {
    arrayStride: stride,
    attributes: [
      { shaderLocation: 0, offset: 0, format: 'float32x3' },
      { shaderLocation: 1, offset: 12, format: 'float32x3' },
      { shaderLocation: 2, offset: 24, format: 'float32x2' },
      { shaderLocation: 3, offset: 32, format: 'float32x4' },
    ],
  };
  const [room, sky, geometry, steel, worlds] = await Promise.all([
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'place', buffers: [vertices] },
      fragment: { module, entryPoint: 'steel', targets },
      depthStencil: { ...depth, depthWriteEnabled: true, depthCompare: 'less' },
    }),
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'windowVertex' },
      fragment: { module, entryPoint: 'windowColor', targets },
      depthStencil: { ...depth, depthWriteEnabled: false, depthCompare: 'less-equal' },
    }),
    mesh(device),
    atlas(device, 'mission/keel/bridge-atlas'),
    atlas(device, 'mission/keel/worlds'),
  ]);
  const data = new Float32Array(32 + bodies * 8);
  data.set(paint, 28 + bodies * 8);
  data.set([pane.x, pane.y, pane.w, pane.h], 20);
  const uniform = device.createBuffer({
    size: data.byteLength,
    usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
  });
  const linear = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
  const windowGroup = device.createBindGroup({
    layout: sky.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniform } },
      { binding: 2, resource: worlds },
      { binding: 3, resource: linear },
    ],
  });
  let observed: string | undefined;
  let roomGroup: GPUBindGroup | undefined;
  return function drawBridge(
    pass: GPURenderPassEncoder,
    view: Float32Array,
    chart: GPUTexture,
    time: number,
    planet: string,
  ) {
    roomGroup ??= device.createBindGroup({
      layout: room.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniform } },
        { binding: 1, resource: steel },
        { binding: 3, resource: linear },
        { binding: 4, resource: chart.createView() },
      ],
    });
    data.set(view);
    data[2] = view[2]! - BRIDGE_Z;
    if (observed !== planet) {
      data.set(orbitalView(planet), 24);
      observed = planet;
    }
    data[24] = time;
    device.queue.writeBuffer(uniform, 0, data);
    pass.setPipeline(room);
    pass.setVertexBuffer(0, geometry);
    pass.setBindGroup(0, roomGroup);
    pass.draw(geometry.size / stride);
    pass.setPipeline(sky);
    pass.setBindGroup(0, windowGroup);
    pass.draw(3);
  };
}
