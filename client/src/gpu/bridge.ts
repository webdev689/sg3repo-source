// Conquest WebGPU 2.1's fitted bridge. It shares the Keel's view and depth buffer
// with the passage. The window pass only shades pixels left open by the ship.
import { ART } from '../platform/art.ts';
import { fetchArt } from '../platform/fetchArt.ts';
import { SKY_WORLDS, skyAt } from '../platform/skyCatalog.ts';
import { BRIDGE_Z } from '../platform/vessel.ts';
import { ORBIT, type WindowStrike, type WindowWar } from './bridgeAxis.ts';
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

/** A corner of the bridge's mesh. */
export const BRIDGE_MESH: GPUVertexBufferLayout = {
  arrayStride: stride,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'float32x3' },
    { shaderLocation: 2, offset: 24, format: 'float32x2' },
    { shaderLocation: 3, offset: 32, format: 'float32x4' },
  ],
};
/** Where the shader's `BridgeView` has what is drawn on the glass, the strike and the deck's paint, and its length. */
const strikeAt = 28 + bodies * 8;
export const BRIDGE_DATA = { chart: 20, strike: strikeAt, paint: strikeAt + 24, floats: strikeAt + 28 } as const;

export async function bridgeCorners() {
  const bytes = await (await fetchArt('mission/keel/bridge')).arrayBuffer();
  if (bytes.byteLength !== ART['mission/keel/bridge'][2] || bytes.byteLength % (3 * stride))
    throw new Error('Incomplete Iron Vow bridge');
  return new Float32Array(bytes);
}

async function mesh(device: GPUDevice) {
  const corners = await bridgeCorners();
  const buffer = device.createBuffer({ size: corners.byteLength, usage: BUFFER_USAGE.vertex, mappedAtCreation: true });
  new Float32Array(buffer.getMappedRange()).set(corners);
  buffer.unmap();
  return { buffer, corners };
}

/** Each triangle's box on a sheet `size` pixels to a side. */
function* boxes(corners: Float32Array, size: number): Generator<Box> {
  const floats = stride / 4;
  for (let i = 0; i < corners.length; i += 3 * floats) yield boxOf(corners, i, floats, 6, size, size);
}

/** The tiles of the steel's sheet that a part of the bridge's mesh reads. */
export const sheetSlots = (device: GPUDevice, sheet: GPUTexture, corners: Float32Array) =>
  slotsOf(device, sheet.width, sheet.height, joined(boxes(corners, sheet.width)));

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
  /** Signed lift of the galaxy chart. Negative only while gathering a warp order. */
  projection?: number;
  streaks?: number;
  wound?: number;
  war?: WindowWar | undefined;
  skyTime?: number | undefined;
}

/** A visit may show a host's sky and the guest's own ship preview on the same frame. */
export function atWindow({ planet, war, streaks, wound }: Orbit) {
  return war && war.planet === planet && !streaks && !wound ? war : undefined;
}

/** `draw` draws the bridge and its windows' sky, or with `outside` the sky alone, behind a vessel seen from space.
 *  `sheet` is what its steel is read from. */
export async function prepareBridge(device: GPUDevice, format: GPUTextureFormat, pane: Pane) {
  const module = device.createShaderModule({ code: BRIDGE_SHADER });
  const targets = [{ format }, { format }];
  const depth = { format: 'depth24plus' as const };
  const needle = async (glow: boolean) => {
    const add: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one' };
    const pipeline = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: {
        module,
        entryPoint: 'needleVertex',
        constants: { softLight: Number(glow) },
        buffers: [
          {
            arrayStride: 32,
            attributes: [
              { shaderLocation: 0, offset: 0, format: 'float32x3' },
              { shaderLocation: 1, offset: 12, format: 'float32x3' },
              { shaderLocation: 2, offset: 24, format: 'float32x2' },
            ],
          },
        ],
      },
      fragment: {
        module,
        entryPoint: glow ? 'needleGlow' : 'needleColor',
        targets: glow ? targets.map((target) => ({ ...target, blend: { color: add, alpha: add } })) : targets,
      },
      depthStencil: { ...depth, depthWriteEnabled: !glow, depthCompare: 'less-equal' },
      multisample: { count: SAMPLES },
    });
    return pipeline;
  };
  // The projector's fan and its five rays share one depth-tested additive draw. They
  // reuse the deck pass and its uniform without an offscreen light buffer.
  const add: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one' };
  const [room, sky, { buffer: geometry, corners }, steel, worlds, body, light, shafts] = await Promise.all([
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'place', buffers: [BRIDGE_MESH] },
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
    needle(false),
    needle(true),
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'projector' },
      primitive: { topology: 'triangle-strip' },
      fragment: {
        module,
        entryPoint: 'shafts',
        targets: targets.map((target) => ({ ...target, blend: { color: add, alpha: add } })),
      },
      depthStencil: { ...depth, depthWriteEnabled: false, depthCompare: 'less-equal' },
      multisample: { count: SAMPLES },
    }),
  ]);
  const { strike: offset, paint: painted } = BRIDGE_DATA;
  const data = new Float32Array(BRIDGE_DATA.floats);
  const uniform = device.createBuffer({
    size: data.byteLength,
    usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
  });
  const slots = sheetSlots(device, steel, corners).createView();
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
  const binding = (pipeline: GPURenderPipeline) =>
    device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniform } }],
    });
  const metal = binding(body),
    shine = binding(light),
    emit = binding(shafts);
  let points: GPUBuffer | undefined;
  let uploaded: WindowStrike['mesh'] | undefined;
  function drawAxis(pass: GPURenderPassEncoder, mesh: NonNullable<WindowStrike['mesh']>) {
    if (!points || points.size < mesh.data.byteLength) {
      points?.destroy();
      points = device.createBuffer({
        size: mesh.data.byteLength,
        usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
      });
    }
    if (uploaded !== mesh) {
      device.queue.writeBuffer(points, 0, mesh.data, 0, mesh.count);
      uploaded = mesh;
    }
    pass.setVertexBuffer(0, points);
    for (const part of mesh.specs) {
      pass.setPipeline(part.mode === 5 ? light : body);
      pass.setBindGroup(0, part.mode === 5 ? shine : metal);
      pass.draw(part.len, 1, part.off);
    }
  }
  let observed: string | undefined;
  let bound: GPUTexture | undefined;
  let roomGroup: GPUBindGroup | undefined;
  function draw(
    pass: GPURenderPassEncoder,
    view: Float32Array,
    chart: GPUTexture,
    paint: readonly number[],
    orbit: Orbit,
    outside = false,
    strike?: WindowStrike,
  ) {
    const { time, planet, streaks = 0, wound = 0 } = orbit;
    const war = outside ? undefined : atWindow(orbit);
    const projected = chartGlass.get(device);
    const source = projected ?? chart;
    if (!roomGroup || source !== bound) {
      bound = source;
      data.set(
        projected ? [0, 0, projected.width, projected.height] : [pane.x, pane.y, pane.w, pane.h],
        BRIDGE_DATA.chart,
      );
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
    // The bridge overlay owns eye.w. The passage retains its own view.
    data[3] = outside || streaks ? 0 : (orbit.projection ?? 0);
    data[18] = wound;
    data[2] = view[2]! - BRIDGE_Z;
    if (observed !== planet) {
      data.set(orbitalView(planet), 24);
      observed = planet;
    }
    // Keep spin in radians before converting to f32. The planet and its last
    // three impact normals must advance on the same clock after a suspended tab.
    const clock = outside || wound ? undefined : orbit.skyTime;
    const spinTime = clock ?? (war ? war.hour * 3600 : time);
    const steady = war?.steady || clock === 0;
    data[19] = steady ? 0 : (spinTime * ORBIT.spin) % (2 * Math.PI);
    data[24] = steady ? 0 : time;
    data.fill(0, offset, offset + 24);
    if (war && war.regions.some((value) => value > 0)) {
      data.set(war.regions, offset + 16);
      data[offset + 23] = war.regions.length;
    }
    if (strike) {
      data.set([strike.scale, strike.width, strike.flash, strike.force], offset);
      strike.hits.forEach((hit, i) => data.set(hit, offset + 4 + i * 4));
    }
    data.set(paint, painted);
    data[painted + 3] = streaks;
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
    if (strike?.mesh) drawAxis(pass, strike.mesh);
    if (Math.abs(data[3]) > 0.32) {
      pass.setPipeline(shafts);
      pass.setBindGroup(0, emit);
      pass.draw(4, 6);
    }
  }
  return { draw, sheet: steel };
}
