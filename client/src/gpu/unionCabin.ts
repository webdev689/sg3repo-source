// What a Union's frigate brings into the city's pass: its deck, and on it the vessel's own galaxy map table, with the
// same mesh, steel, glass and projector light. The table stands to starboard, its long side to the deck.
import { chartGlass, atlas } from './conquestAtlas.ts';
import { BRIDGE_DATA, BRIDGE_MESH, bridgeCorners, sheetSlots } from './bridge.ts';
import { BRIDGE_SHADER } from './bridgeShader.ts';
import type { View } from './raumPath.ts';
import { SAMPLES } from './surface.ts';
import type { UnionDeck } from './unionDeck.ts';
import { BUFFER_USAGE, TEXTURE_USAGE } from './usage.ts';
import { FRIGATE_TABLE } from '../platform/vessel.ts';

/** The numbers of a corner in the bridge's mesh. */
const CORNER = BRIDGE_MESH.arrayStride / 4;
/** The table's room in that mesh, from the middle of its foot, metres: nothing else of the bridge reaches into it. */
const [ACROSS, TALL, DEEP] = [1.5, 1.12, 1.05];

/** The table's triangles of the bridge's mesh, without the floor under it. */
export function tableOf(corners: Float32Array): Float32Array {
  const triangle = 3 * CORNER;
  const found: Float32Array[] = [];
  for (let first = 0; first < corners.length; first += triangle) {
    const one = corners.subarray(first, first + triangle);
    const ends = [0, CORNER, 2 * CORNER].map((start) => one.subarray(start, start + 3));
    const inside = ends.every(([x, y, z]) => Math.abs(x!) <= ACROSS && y! <= TALL && Math.abs(z!) <= DEEP);
    if (inside && ends.some(([, y]) => y! > 0.001)) found.push(one);
  }
  const table = new Float32Array(found.length * triangle);
  found.forEach((one, i) => table.set(one, i * triangle));
  return table;
}

/** A way across the deck as the bridge has it, where the table's long side faces aft. */
const turned = ([x, y, z]: readonly number[]) => [z!, y!, -x!] as const;

/** The eye over the deck as the bridge's shader reads it, the table's foot its origin. */
export function tableView({ eye, right, up, front }: View, aspect: number, tan: number, lift: number): number[] {
  // The lamps over the table, each of their inks beside one of the directions.
  const [red, green, blue] = [0.9, 0.95, 1];
  const [x, y, z] = eye;
  return [
    ...[...turned([x - FRIGATE_TABLE.x, y, z - FRIGATE_TABLE.z]), lift],
    ...[...turned(right), red],
    ...[...turned(up), green],
    ...[...turned(front), blue],
    ...[1 / (tan * aspect), 1 / tan],
  ];
}

async function mapTableOf(device: GPUDevice, format: GPUTextureFormat, depth: GPUDepthStencilState) {
  const module = device.createShaderModule({ code: BRIDGE_SHADER });
  const light: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one' };
  const constants = { city: 1 };
  const multisample = { count: SAMPLES };
  const [table, shafts, corners, steel] = await Promise.all([
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'place', constants, buffers: [BRIDGE_MESH] },
      fragment: { module, entryPoint: 'steel', targets: [{ format }] },
      depthStencil: depth,
      multisample,
    }),
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'projector', constants },
      primitive: { topology: 'triangle-strip' },
      fragment: {
        module,
        entryPoint: 'shafts',
        targets: [{ format, blend: { color: light, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }],
      },
      depthStencil: { ...depth, depthWriteEnabled: false },
      multisample,
    }),
    bridgeCorners(),
    atlas(device, 'mission/keel/bridge-atlas', 4),
  ]);
  const shape = tableOf(corners);
  const mesh = device.createBuffer({
    size: shape.byteLength,
    usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
  });
  device.queue.writeBuffer(mesh, 0, shape);
  const data = new Float32Array(BRIDGE_DATA.floats);
  const uniform = device.createBuffer({
    size: data.byteLength,
    usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
  });
  const slots = sheetSlots(device, steel, shape).createView();
  const linear = device.createSampler({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' });
  const beam = device.createBindGroup({
    layout: shafts.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniform } }],
  });
  // The glass is dark until the map's first picture is on it.
  const dark = device.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: TEXTURE_USAGE.textureBinding });
  let shown: GPUTexture | undefined;
  let bound: GPUBindGroup | undefined;
  return (pass: GPURenderPassEncoder, view: readonly number[], time: number, trim: readonly number[]) => {
    const glass = chartGlass.get(device) ?? dark;
    if (!bound || glass !== shown) {
      shown = glass;
      bound = device.createBindGroup({
        layout: table.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: uniform } },
          { binding: 1, resource: steel.createView() },
          { binding: 3, resource: linear },
          { binding: 4, resource: glass.createView() },
          { binding: 6, resource: slots },
        ],
      });
    }
    data.set(view);
    data.set([0, 0, glass.width, glass.height, time], BRIDGE_DATA.chart);
    data.set(trim, BRIDGE_DATA.paint);
    device.queue.writeBuffer(uniform, 0, data);
    pass.setPipeline(table);
    pass.setVertexBuffer(0, mesh);
    pass.setBindGroup(0, bound);
    pass.draw(shape.length / CORNER);
    if (Math.abs(view[3]!) <= 0.32) return;
    pass.setPipeline(shafts);
    pass.setBindGroup(0, beam);
    pass.draw(4, 6);
  };
}

/** The deck underfoot, for a renderer whose pass has `format` and `depth`. Its table's art comes with the first. */
export function unionCabin(device: GPUDevice, format: GPUTextureFormat, depth: GPUDepthStencilState) {
  let held: { deck: UnionDeck; mesh: GPUBuffer } | undefined;
  let table: Awaited<ReturnType<typeof mapTableOf>> | undefined;
  let asked = false;
  function fetchTable() {
    if (asked) return;
    asked = true;
    mapTableOf(device, format, depth).then(
      (made) => (table = made),
      // The next deck asks again. Until then the map opens over the bare deck.
      () => (asked = false),
    );
  }
  return {
    get mesh() {
      return held?.mesh;
    },
    load(deck?: UnionDeck) {
      if (held?.deck === deck) return;
      held?.mesh.destroy();
      held = undefined;
      if (!deck) return;
      fetchTable();
      const mesh = device.createBuffer({
        size: deck.vertices.byteLength,
        usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
      });
      device.queue.writeBuffer(mesh, 0, deck.vertices);
      held = { deck, mesh };
    },
    /** Draws the table over the deck's own surfaces, its projector lifted by `lift`. */
    draw(pass: GPURenderPassEncoder, cam: View, aspect: number, tan: number, time: number, lift = 0) {
      if (held) table?.(pass, tableView(cam, aspect, tan, lift), time, held.deck.trim);
    },
  };
}
