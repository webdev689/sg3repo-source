// Conquest WebGPU 2.1's fitted bridge. It shares the Keel's view and depth buffer
// with the passage. The window pass only shades pixels left open by the ship.
import { ART } from '../platform/art.ts';
import { fetchArt } from '../platform/fetchArt.ts';
import { SKY_WORLDS, skyAt } from '../platform/skyCatalog.ts';
import { BRIDGE_Z } from '../platform/vessel.ts';
import { BRIDGE_SHADER } from './bridgeShader.ts';
import { atlas, chartGlass, worldAtlas } from './conquestAtlas.ts';
import { type Box, boxOf, joined, SAMPLES, slotsOf } from './surface.ts';
import { BUFFER_USAGE } from './usage.ts';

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

async function mesh(device: GPUDevice) {
  const bytes = await (await fetchArt('mission/keel/bridge')).arrayBuffer();
  if (bytes.byteLength !== ART['mission/keel/bridge'][2] || bytes.byteLength % (3 * stride))
    throw new Error('Incomplete Iron Vow bridge');
  const buffer = device.createBuffer({ size: bytes.byteLength, usage: BUFFER_USAGE.vertex, mappedAtCreation: true });
  new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(bytes));
  buffer.unmap();
  return { buffer, corners: new Float32Array(bytes) };
}

/** Each triangle's box on a sheet `size` pixels to a side. */
function* boxes(corners: Float32Array, size: number): Generator<Box> {
  const floats = stride / 4;
  for (let i = 0; i < corners.length; i += 3 * floats) yield boxOf(corners, i, floats, 6, size, size);
}

interface Pane {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What the sky round a vessel shows: its clock, the planet it is over, how far under way the vessel is, and how hard
 *  the place where the Axis struck burns, 0 to 1 each. */
export interface Orbit {
  time: number;
  planet: string;
  streaks?: number;
  wound?: number;
}

/** `draw` draws the bridge and its windows' sky, or with `outside` the sky alone, behind a vessel seen from space.
 *  `sheet` is what its steel is read from. */
export async function prepareBridge(device: GPUDevice, format: GPUTextureFormat, pane: Pane) {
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
  const [room, sky, { buffer: geometry, corners }, steel, worlds] = await Promise.all([
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'place', buffers: [vertices] },
      fragment: { module, entryPoint: 'steel', targets },
      depthStencil: { ...depth, depthWriteEnabled: true, depthCompare: 'less' },
      multisample: { count: SAMPLES },
    }),
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'windowVertex' },
      fragment: { module, entryPoint: 'windowColor', targets },
      depthStencil: { ...depth, depthWriteEnabled: false, depthCompare: 'less-equal' },
      multisample: { count: SAMPLES },
    }),
    mesh(device),
    // Four pixels lie between a tile and the next, which keeps them apart three smaller copies down.
    atlas(device, 'mission/keel/bridge-atlas', 4),
    worldAtlas(device),
  ]);
  const data = new Float32Array(32 + bodies * 8);
  const uniform = device.createBuffer({
    size: data.byteLength,
    usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
  });
  const slots = slotsOf(device, steel.width, steel.height, joined(boxes(corners, steel.width))).createView();
  const linear = device.createSampler({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' });
  // The ground lies almost edge on: its maps are read along that longer side.
  const grain = device.createSampler({
    minFilter: 'linear',
    magFilter: 'linear',
    mipmapFilter: 'linear',
    maxAnisotropy: 16,
  });
  const windowGroup = device.createBindGroup({
    layout: sky.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniform } },
      { binding: 2, resource: worlds.createView() },
      { binding: 5, resource: grain },
    ],
  });
  let observed: string | undefined;
  let bound: GPUTexture | undefined;
  let roomGroup: GPUBindGroup | undefined;
  function draw(
    pass: GPURenderPassEncoder,
    view: Float32Array,
    chart: GPUTexture,
    paint: readonly number[],
    { time, planet, streaks = 0, wound = 0 }: Orbit,
    outside = false,
  ) {
    const projected = chartGlass.get(device);
    const source = projected ?? chart;
    if (!roomGroup || source !== bound) {
      bound = source;
      data.set(projected ? [0, 0, projected.width, projected.height] : [pane.x, pane.y, pane.w, pane.h], 20);
      roomGroup = device.createBindGroup({
        layout: room.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: uniform } },
          { binding: 1, resource: steel.createView() },
          { binding: 3, resource: linear },
          { binding: 4, resource: source.createView() },
          { binding: 6, resource: slots },
        ],
      });
    }
    data.set(view);
    data[18] = wound;
    data[2] = view[2]! - BRIDGE_Z;
    if (observed !== planet) {
      data.set(orbitalView(planet), 24);
      observed = planet;
    }
    data[24] = time;
    data.set(paint, 28 + bodies * 8);
    data[31 + bodies * 8] = streaks;
    device.queue.writeBuffer(uniform, 0, data);
    if (!outside) {
      pass.setPipeline(room);
      pass.setVertexBuffer(0, geometry);
      pass.setBindGroup(0, roomGroup);
      pass.draw(geometry.size / stride);
    }
    pass.setPipeline(sky);
    pass.setBindGroup(0, windowGroup);
    pass.draw(3);
  }
  return { draw, sheet: steel };
}
